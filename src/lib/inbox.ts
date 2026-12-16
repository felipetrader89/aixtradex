import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/config";
import { decryptSecret } from "@/lib/secret-box";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, type EmailLang } from "@/lib/email-layout";

// 16/12 CENTRAL DE ATENDIMENTO: o bot do Telegram (API oficial de bots - grátis, sem limite de conversa) e o formulário de Contato
// do site caem no mesmo lugar (Admin → Atendimento), organizados por situação. O bot responde sozinho a 1ª mensagem com o menu
// (Comece grátis, painel, sinais, falar com o Alesson) e pede o telefone (botão do próprio Telegram) pra ligar ao cadastro.
// WhatsApp: a API oficial (Cloud API da Meta) precisa de conta Business verificada + número só pra ela; o canal já está previsto.
type Lang = EmailLang;
const SITE = "https://app.aixtradex.com";

export async function botSettings() {
  return (await getSetting("telegram_bot")) ?? {};
}
export async function botToken() {
  return decryptSecret((await botSettings()).tokenBox);
}

export async function tg<T = unknown>(token: string, method: string, body?: unknown): Promise<{ ok: boolean; result?: T; description?: string }> {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  return (await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }))) as { ok: boolean; result?: T; description?: string };
}

// conecta: confere o token (getMe) e aponta o webhook pro portal com um segredo (o Telegram manda no cabeçalho)
export async function connectBot(token: string) {
  const me = await tg<{ username: string }>(token, "getMe");
  if (!me.ok || !me.result) return { ok: false as const, error: me.description ?? "token recusado" };
  const secret = randomBytes(24).toString("hex");
  const hook = await tg(token, "setWebhook", { url: `${SITE}/api/telegram/webhook`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: false });
  if (!hook.ok) return { ok: false as const, error: hook.description ?? "webhook recusado" };
  await tg(token, "setMyCommands", { commands: [{ command: "start", description: "Menu / Menu / Menú" }] });
  return { ok: true as const, username: me.result.username, secret };
}

const langOfTg = (code?: string): Lang => (code?.startsWith("pt") ? "pt" : code?.startsWith("es") ? "es" : "en");

const WELCOME: Record<Lang, { text: (n: string) => string; free: string; panel: string; signals: string; human: string; phone: string; thanks: string; got: string }> = {
  pt: {
    text: (n) => `Olá${n ? `, ${n}` : ""}! Aqui é o atendimento da Ai X TradeX 🤖\n\nRobô de trading com inteligência artificial pro MetaTrader 4, sala de sinais e resultados abertos.\n\nEscolha uma opção abaixo ou escreva a sua dúvida - o Alesson responde aqui mesmo.`,
    free: "🎁 Comece grátis",
    panel: "🔐 Entrar no painel",
    signals: "📡 Sala de sinais",
    human: "Se quiser, toque em \"Compartilhar meu telefone\" pra eu achar o seu cadastro mais rápido.",
    phone: "📱 Compartilhar meu telefone",
    thanks: "Recebi! Já te respondo por aqui.",
    got: "Obrigado! Achei o seu cadastro.",
  },
  en: {
    text: (n) => `Hi${n ? ` ${n}` : ""}! This is Ai X TradeX support 🤖\n\nAI trading robot for MetaTrader 4, a signals room and open results.\n\nPick an option below or type your question - Alesson replies right here.`,
    free: "🎁 Start free",
    panel: "🔐 Open the dashboard",
    signals: "📡 Signals room",
    human: "If you like, tap \"Share my phone\" so I can find your account faster.",
    phone: "📱 Share my phone",
    thanks: "Got it! I'll reply here shortly.",
    got: "Thanks! I found your account.",
  },
  es: {
    text: (n) => `¡Hola${n ? `, ${n}` : ""}! Aquí es la atención de Ai X TradeX 🤖\n\nRobot de trading con inteligencia artificial para MetaTrader 4, sala de señales y resultados abiertos.\n\nElige una opción abajo o escribe tu duda - Alesson responde aquí mismo.`,
    free: "🎁 Empieza gratis",
    panel: "🔐 Entrar al panel",
    signals: "📡 Sala de señales",
    human: "Si quieres, toca \"Compartir mi teléfono\" para encontrar tu registro más rápido.",
    phone: "📱 Compartir mi teléfono",
    thanks: "¡Recibido! Te respondo por aquí.",
    got: "¡Gracias! Encontré tu registro.",
  },
};

async function upsertConversation(v: { channel: "telegram" | "site"; externalId: string; name?: string | null; username?: string | null; email?: string | null; phone?: string | null; lang?: string | null; userId?: string | null }) {
  const [row] = await db()
    .insert(schema.conversations)
    .values({ ...v, status: "new" })
    .onConflictDoUpdate({
      target: [schema.conversations.channel, schema.conversations.externalId],
      set: {
        name: sql`coalesce(excluded.name, ${schema.conversations.name})`,
        username: sql`coalesce(excluded.username, ${schema.conversations.username})`,
        email: sql`coalesce(excluded.email, ${schema.conversations.email})`,
        phone: sql`coalesce(excluded.phone, ${schema.conversations.phone})`,
        lang: sql`coalesce(excluded.lang, ${schema.conversations.lang})`,
        userId: sql`coalesce(excluded.user_id, ${schema.conversations.userId})`,
      },
    })
    .returning();
  return row;
}

async function addMessage(conversationId: number, direction: "in" | "out" | "bot", text: string, by?: string) {
  await db().insert(schema.messages).values({ conversationId, direction, text: text.slice(0, 4000), by: by ?? null });
  await db()
    .update(schema.conversations)
    .set(
      direction === "in"
        ? { lastText: text.slice(0, 300), lastAt: new Date(), unread: sql`${schema.conversations.unread} + 1`, status: sql`case when ${schema.conversations.status} = 'new' then 'new' else 'pending' end` }
        : { lastText: text.slice(0, 300), lastAt: new Date(), ...(direction === "out" ? { status: "answered" as const, unread: 0 } : {}) }
    )
    .where(eq(schema.conversations.id, conversationId));
}

async function notifyAdmin(title: string, body: string) {
  try {
    const { pushAdmin } = await import("@/lib/push");
    await pushAdmin("inbox", { title, body, url: "/admin/inbox", tag: "inbox" });
  } catch (e) {
    console.error("inbox push", e);
  }
}

async function userByPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(sql`regexp_replace(coalesce(${schema.users.phone}, ''), '\\D', '', 'g') = ${digits}`).limit(1);
  return u?.id ?? null;
}

type TgMessage = { chat: { id: number; type: string }; from?: { first_name?: string; last_name?: string; username?: string; language_code?: string; is_bot?: boolean }; text?: string; caption?: string; contact?: { phone_number: string; user_id?: number }; photo?: unknown; document?: unknown; voice?: unknown };

// webhook do Telegram (só conversa privada)
export async function ingestTelegram(update: { message?: TgMessage }) {
  const m = update.message;
  if (!m || m.chat.type !== "private" || m.from?.is_bot) return;
  const token = await botToken();
  if (!token) return;
  const cfg = await botSettings();
  const lang = langOfTg(m.from?.language_code);
  const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(" ") || null;
  const conv = await upsertConversation({ channel: "telegram", externalId: String(m.chat.id), name, username: m.from?.username ?? null, lang });
  const w = WELCOME[lang];
  const chat = m.chat.id;

  // telefone compartilhado pelo botão = liga ao cadastro
  if (m.contact && (!m.contact.user_id || m.contact.user_id === m.chat.id)) {
    const phone = m.contact.phone_number.startsWith("+") ? m.contact.phone_number : `+${m.contact.phone_number}`;
    const userId = await userByPhone(phone);
    await db().update(schema.conversations).set({ phone, ...(userId ? { userId } : {}) }).where(eq(schema.conversations.id, conv.id));
    await addMessage(conv.id, "in", `📱 ${phone}`);
    await tg(token, "sendMessage", { chat_id: chat, text: userId ? w.got : w.thanks, reply_markup: { remove_keyboard: true } });
    return;
  }

  const text = m.text ?? m.caption ?? (m.photo ? "[foto]" : m.document ? "[arquivo]" : m.voice ? "[áudio]" : "[mensagem]");
  const isStart = /^\/start\b/.test(text);
  const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.messages).where(eq(schema.messages.conversationId, conv.id));
  if (!isStart) await addMessage(conv.id, "in", text);
  // 1ª mensagem ou /start = menu automático (se o atendimento automático estiver ligado)
  if ((isStart || n === 0) && cfg.autoReply !== false) {
    const welcome = cfg.welcome?.[lang]?.trim() || w.text(m.from?.first_name ?? "");
    await tg(token, "sendMessage", {
      chat_id: chat,
      text: welcome,
      reply_markup: {
        inline_keyboard: [
          [{ text: w.free, url: `${SITE}/${lang}/trial?utm_source=telegram_bot` }],
          [{ text: w.panel, url: `${SITE}/${lang}/login` }, { text: w.signals, url: `${SITE}/${lang}/signals` }],
        ],
      },
    });
    await tg(token, "sendMessage", { chat_id: chat, text: w.human, reply_markup: { keyboard: [[{ text: w.phone, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
    await addMessage(conv.id, "bot", welcome);
  }
  if (!isStart) await notifyAdmin(`💬 Telegram: ${name ?? m.from?.username ?? "cliente"}`, text.slice(0, 140));
}

// formulário de Contato do site
export async function ingestSiteContact(v: { name: string; email: string; phone?: string | null; text: string; lang: Lang }) {
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, v.email)).limit(1);
  const conv = await upsertConversation({ channel: "site", externalId: v.email, name: v.name, email: v.email, phone: v.phone ?? null, lang: v.lang, userId: u?.id ?? null });
  await addMessage(conv.id, "in", v.text);
  await notifyAdmin(`✉️ Contato do site: ${v.name}`, v.text.slice(0, 140));
  return conv.id;
}

const REPLY_MAIL: Record<Lang, { subject: string; eyebrow: string; title: (n: string) => string; foot: string }> = {
  pt: { subject: "Resposta da Ai X TradeX", eyebrow: "Atendimento", title: (n) => `${n || "Olá"}, respondendo a sua mensagem`, foot: "Pode responder este email ou falar comigo no Telegram @AlessonFelipe89." },
  en: { subject: "Reply from Ai X TradeX", eyebrow: "Support", title: (n) => `${n || "Hi"}, replying to your message`, foot: "You can reply to this email or message me on Telegram @AlessonFelipe89." },
  es: { subject: "Respuesta de Ai X TradeX", eyebrow: "Atención", title: (n) => `${n || "Hola"}, respondiendo a tu mensaje`, foot: "Puedes responder este email o escribirme por Telegram @AlessonFelipe89." },
};

// resposta do admin: Telegram pelo bot, site por email (modelo da marca)
export async function replyConversation(id: number, text: string, by: string) {
  const [c] = await db().select().from(schema.conversations).where(eq(schema.conversations.id, id));
  if (!c) return { ok: false, error: "Conversa não encontrada." };
  if (c.channel === "telegram") {
    const token = await botToken();
    if (!token) return { ok: false, error: "O bot do Telegram não está conectado." };
    const r = await tg(token, "sendMessage", { chat_id: Number(c.externalId), text });
    if (!r.ok) return { ok: false, error: `O Telegram recusou: ${r.description ?? "erro"}` };
  } else if (c.channel === "site") {
    const lang = (["pt", "en", "es"].includes(c.lang ?? "") ? c.lang : "en") as Lang;
    const t = REPLY_MAIL[lang];
    const first = (c.name ?? "").split(/\s+/)[0] ?? "";
    const [orig] = await db().select({ text: schema.messages.text }).from(schema.messages).where(and(eq(schema.messages.conversationId, id), eq(schema.messages.direction, "in"))).orderBy(desc(schema.messages.createdAt)).limit(1);
    await sendEmail({
      to: c.email ?? c.externalId,
      subject: t.subject,
      html: brandEmail({
        lang,
        preheader: text.slice(0, 120),
        eyebrow: t.eyebrow,
        title: t.title(first),
        blocks: [
          { kind: "p", html: esc(text).replace(/\n/g, "<br>") },
          ...(orig ? [{ kind: "note" as const, html: `“${esc(orig.text.slice(0, 400))}”` }] : []),
          { kind: "p", html: esc(t.foot) },
        ],
      }),
      text: `${t.title(first)}\n\n${text}\n\n${orig ? `> ${orig.text.slice(0, 400)}\n\n` : ""}${t.foot}`,
    });
  } else return { ok: false, error: "Canal ainda não conectado." };
  await addMessage(id, "out", text, by);
  return { ok: true };
}

export async function setConversationStatus(id: number, status: "new" | "pending" | "answered" | "done") {
  await db().update(schema.conversations).set({ status, ...(status === "done" ? { unread: 0 } : {}) }).where(eq(schema.conversations.id, id));
}

export async function saveBot(token: string, by: string) {
  const r = await connectBot(token);
  if (!r.ok) return r;
  const { encryptSecret } = await import("@/lib/secret-box");
  await setSetting("telegram_bot", { ...(await botSettings()), tokenBox: encryptSecret(token), username: r.username, secret: r.secret, savedAt: new Date().toISOString(), savedBy: by });
  return r;
}
