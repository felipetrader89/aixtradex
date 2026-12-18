import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import { botToken, tg } from "@/lib/inbox";
import { faqAnswerText, faqGuess } from "@/lib/tg-bot";
import { appLang, customerLang, textLang } from "@/lib/tg-lang";
import { answerConversation } from "@/lib/chat-ai";

// 18/12 (Alesson: "aqueles que vierem ao meu privado, o bot atender, tirar as dúvidas"): TELEGRAM BUSINESS - com o Telegram
// Premium, o Alesson liga o @AiXTradeXBot como "chatbot" da conta pessoal (Configurações → Telegram Business → Chatbots).
// O bot responde NO PRIVADO DO ALESSON, como ele: 1ª mensagem = boas-vindas com os botões; depois, dúvida conhecida = resposta
// na hora; o resto vai pro Atendimento do admin (card "privado"). O Alesson escreveu na conversa = o bot fica quieto 12 h ali.
// Só botões de link (o botão de callback não funciona em mensagem do Business).
type Lang = "pt" | "en" | "es";
const SITE = "https://app.aixtradex.com";
const BOT = "AiXTradeXBot";
const QUIET_MS = 12 * 3600_000;
type TgUser = { id: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string; language_code?: string };
export type BusinessConnection = { id: string; user: TgUser; user_chat_id: number; date: number; can_reply?: boolean; rights?: { can_reply?: boolean }; is_enabled: boolean };
export type BusinessMessage = { message_id: number; business_connection_id: string; chat: { id: number; type: string; first_name?: string; last_name?: string; username?: string }; from?: TgUser; text?: string; caption?: string; photo?: unknown; document?: unknown; voice?: unknown };

const HELLO: Record<Lang, { text: (n: string) => string; free: string; faq: string; results: string }> = {
  pt: { text: (n) => `Olá${n ? `, ${n}` : ""}! 👋 Obrigado pela mensagem. Eu respondo pessoalmente assim que puder.\n\nEnquanto isso:\n🎁 Dá pra começar grátis numa conta demo (sem prazo)\n❓ As dúvidas mais comuns têm resposta na hora no bot\n📊 Os resultados reais ficam abertos no site`, free: "🎁 Começar grátis", faq: "❓ Dúvidas frequentes", results: "📊 Resultados reais" },
  en: { text: (n) => `Hi${n ? ` ${n}` : ""}! 👋 Thanks for your message. I'll reply personally as soon as I can.\n\nMeanwhile:\n🎁 You can start free on a demo account (no end date)\n❓ The most common questions get an instant answer in the bot\n📊 Real results are open on the website`, free: "🎁 Start free", faq: "❓ Frequent questions", results: "📊 Real results" },
  es: { text: (n) => `¡Hola${n ? `, ${n}` : ""}! 👋 Gracias por tu mensaje. Respondo personalmente en cuanto pueda.\n\nMientras tanto:\n🎁 Puedes empezar gratis en una cuenta demo (sin plazo)\n❓ Las dudas más comunes tienen respuesta al instante en el bot\n📊 Los resultados reales están abiertos en el sitio`, free: "🎁 Empezar gratis", faq: "❓ Preguntas frecuentes", results: "📊 Resultados reales" },
};

export async function businessSettings() {
  return (await getSetting("tg_business")) ?? {};
}

export async function onBusinessConnection(c: BusinessConnection) {
  const canReply = Boolean(c.rights?.can_reply ?? c.can_reply);
  await setSetting("tg_business", { ...(await businessSettings()), id: c.id, owner: c.user.id, canReply, enabled: c.is_enabled, at: new Date().toISOString() });
  await logEvent("sistema", "tg.business", c.is_enabled ? `Telegram Business ligado (${c.user.first_name ?? c.user.id}${canReply ? ", pode responder" : ", SEM permissão de responder"})` : "Telegram Business desligado");
}

async function sendBiz(token: string, conn: string, chat: number, text: string, buttons?: { text: string; url: string }[][]) {
  return tg(token, "sendMessage", { business_connection_id: conn, chat_id: chat, text, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}), disable_web_page_preview: true });
}

export async function onBusinessMessage(m: BusinessMessage) {
  let cfg = await businessSettings();
  if (!m.from || m.chat.type !== "private") return;
  // conexão que não vimos chegar (ligada antes do bot ouvir o Business): pergunta ao Telegram quem é o dono
  if (m.business_connection_id !== cfg.id) {
    const token = await botToken();
    const r = token ? await tg<BusinessConnection>(token, "getBusinessConnection", { business_connection_id: m.business_connection_id }) : null;
    if (!r?.ok || !r.result) return;
    await onBusinessConnection(r.result);
    cfg = await businessSettings();
  }
  const ext = `biz:${m.chat.id}`;
  const text = m.text ?? m.caption ?? (m.photo ? "[foto]" : m.document ? "[arquivo]" : m.voice ? "[áudio]" : "[mensagem]");
  // o próprio Alesson escreveu: registra e deixa o bot quieto nessa conversa
  if (cfg.owner && m.from.id === cfg.owner) {
    const quiet = { ...(cfg.quiet ?? {}) };
    for (const [k, v] of Object.entries(quiet)) if (v < Date.now()) delete quiet[k];
    quiet[String(m.chat.id)] = Date.now() + QUIET_MS;
    await setSetting("tg_business", { ...cfg, quiet });
    const [conv] = await db().select().from(schema.conversations).where(and(eq(schema.conversations.channel, "telegram"), eq(schema.conversations.externalId, ext)));
    if (conv) {
      await db().insert(schema.messages).values({ conversationId: conv.id, direction: "out", text: text.slice(0, 4000), by: "Alesson (Telegram)" });
      await db().update(schema.conversations).set({ status: "answered", unread: 0, lastText: text.slice(0, 300), lastAt: new Date(), needsHuman: false, followupAt: null }).where(eq(schema.conversations.id, conv.id));
    }
    return;
  }
  if (m.from.is_bot) return;
  // idioma: cadastro do cliente > o que ele escreveu > o já guardado na conversa > idioma do aplicativo (lib/tg-lang.ts)
  const sure = (await customerLang({ tgUser: m.from.id, username: m.from.username, text })) ?? textLang(text);
  const name = [m.from.first_name, m.from.last_name].filter(Boolean).join(" ") || null;
  const [conv] = await db()
    .insert(schema.conversations)
    .values({ channel: "telegram", externalId: ext, name: name ? `${name} (seu privado)` : "Seu privado", username: m.from.username ?? null, lang: sure ?? appLang(m.from.language_code), status: "new" })
    .onConflictDoUpdate({ target: [schema.conversations.channel, schema.conversations.externalId], set: { username: sql`coalesce(excluded.username, ${schema.conversations.username})`, ...(sure ? { lang: sure } : {}) } })
    .returning();
  const lang = (["pt", "en", "es"].includes(conv.lang ?? "") ? conv.lang : appLang(m.from.language_code)) as Lang;
  const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.messages).where(eq(schema.messages.conversationId, conv.id));
  const [lastBot] = await db().select({ at: sql<string | null>`max(${schema.messages.createdAt})` }).from(schema.messages).where(and(eq(schema.messages.conversationId, conv.id), eq(schema.messages.direction, "bot")));
  await db().insert(schema.messages).values({ conversationId: conv.id, direction: "in", text: text.slice(0, 4000) });
  await db()
    .update(schema.conversations)
    .set({ lastText: text.slice(0, 300), lastAt: new Date(), unread: sql`${schema.conversations.unread} + 1`, status: sql`case when ${schema.conversations.status} = 'new' then 'new' else 'pending' end` })
    .where(eq(schema.conversations.id, conv.id));

  const token = await botToken();
  if (!token || cfg.auto === false || !cfg.enabled || !cfg.canReply || m.business_connection_id !== cfg.id) return;
  if ((cfg.quiet?.[String(m.chat.id)] ?? 0) > Date.now()) return;
  const H = HELLO[lang];
  const first = (m.from.first_name ?? "").trim().slice(0, 30);
  let reply: string | null = null;
  let buttons: { text: string; url: string }[][] | undefined;
  const lastBotAt = lastBot?.at ? new Date(lastBot.at).getTime() : 0;
  const fresh = n === 0 || Date.now() - lastBotAt > 24 * 3600_000;
  const freeButtons = [[{ text: H.free, url: `${SITE}/${lang}/trial?utm_source=telegram_private` }, { text: H.results, url: `${SITE}/${lang}/results?utm_source=telegram_private` }]];

  // 18/12 (Alesson aprovou): ATENDIMENTO COM IA - lê a conversa e as fotos, responde no idioma da pessoa, marca a conversa e
  // passa pro Alesson quando precisa. Interruptor em Admin → Telegram → Seu privado (cfg.ai). Sem IA = respostas antigas.
  if (cfg.ai !== false) {
    const ai = await answerConversation({ token, convId: conv.id, photo: m.photo, tgUser: m.from.id, username: m.from.username, lang, name }).catch((e) => {
      console.error("chat ai", e);
      return null;
    });
    if (ai === "limit") return;
    if (ai) {
      // a IA respondeu (ou decidiu que não há o que dizer): não cai nas respostas antigas
      reply = ai.reply || null;
      if (!reply) return;
      if (fresh && !ai.customer && !ai.handoff) buttons = freeButtons;
      const r = await sendBiz(token, cfg.id!, m.chat.id, reply, buttons);
      if (r.ok) await db().insert(schema.messages).values({ conversationId: conv.id, direction: "bot", text: reply.slice(0, 4000) });
      return;
    }
    // IA fora do ar / sem chave: segue com as respostas antigas abaixo
  }
  if (fresh) {
    reply = H.text(first);
    buttons = [[{ text: H.free, url: `https://t.me/${BOT}?start=gb` }, { text: H.faq, url: `https://t.me/${BOT}?start=gb` }], [{ text: H.results, url: `${SITE}/${lang}/results?utm_source=telegram_private` }]];
  } else {
    const k = faqGuess(text);
    if (k) reply = faqAnswerText(lang, k);
  }
  if (!reply) return;
  const r = await sendBiz(token, cfg.id!, m.chat.id, reply, buttons);
  if (r.ok) await db().insert(schema.messages).values({ conversationId: conv.id, direction: "bot", text: reply.slice(0, 4000) });
}

// resposta do admin numa conversa do privado (sai como o Alesson, pela conexão do Business)
export async function replyBusiness(externalId: string, text: string) {
  const cfg = await businessSettings();
  const token = await botToken();
  if (!token || !cfg.id || !cfg.enabled) return { ok: false, error: "O Telegram Business não está ligado." };
  const chat = Number(externalId.slice(4));
  const r = await sendBiz(token, cfg.id, chat, text);
  if (r.ok) await setSetting("tg_business", { ...cfg, quiet: { ...(cfg.quiet ?? {}), [String(chat)]: Date.now() + QUIET_MS } });
  return r.ok ? { ok: true } : { ok: false, error: `O Telegram recusou: ${r.description ?? "erro"}` };
}

// 18/12 (ideia 2 aprovada pelo Alesson): RETOMADA DENTRO DAS 24 H - a IA marcou interesse (followup_at) e a pessoa não respondeu.
// Uma mensagem gentil antes de a janela do Telegram fechar (o Business só responde conversa com mensagem do cliente nas últimas
// 24 h). Uma vez só por conversa; marca ANTES de enviar. Roda na rotina de cada minuto.
const NUDGE: Record<Lang, (link: string) => string> = {
  pt: (l) => `Conseguiu dar uma olhada? 🙂 Se quiser, é só criar a conta grátis aqui, leva 1 minutinho e você testa numa conta demo:
${l}
Qualquer dúvida é só me chamar.`,
  en: (l) => `Did you get a chance to take a look? 🙂 If you like, just create your free account here, it takes 1 minute and you test it on a demo account:
${l}
Any question, just message me.`,
  es: (l) => `¿Pudiste echar un vistazo? 🙂 Si quieres, crea tu cuenta gratis aquí, toma 1 minuto y lo pruebas en una cuenta demo:
${l}
Cualquier duda, escríbeme.`,
};
export async function runChatFollowups() {
  const cfg = await businessSettings();
  if (cfg.ai === false) return;
  const token = await botToken();
  if (!token) return;
  const due = await db().execute<{ id: number; ext: string; lang: string | null }>(sql`select c.id, c.external_id ext, c.lang from conversations c
    where c.followup_at is not null and c.followup_at <= now() and c.status <> 'done' and not c.needs_human and c.channel = 'telegram'
      and (select m.direction from messages m where m.conversation_id = c.id order by m.created_at desc limit 1) = 'bot'
      and exists (select 1 from messages m where m.conversation_id = c.id and m.direction = 'in' and m.created_at > now() - interval '23 hours 30 minutes')
    limit 5`);
  for (const c of due) {
    // marca antes de enviar (só uma retomada por conversa)
    const done = await db().update(schema.conversations).set({ followupAt: null }).where(and(eq(schema.conversations.id, c.id), sql`${schema.conversations.followupAt} is not null`)).returning({ id: schema.conversations.id });
    if (!done.length) continue;
    const lang = (["pt", "en", "es"].includes(c.lang ?? "") ? c.lang : "en") as Lang;
    const text = NUDGE[lang](`${SITE}/${lang}/trial?utm_source=telegram_followup`);
    const biz = c.ext.startsWith("biz:");
    if (biz && (!cfg.id || !cfg.enabled || !cfg.canReply || cfg.auto === false)) continue;
    if (biz && (cfg.quiet?.[c.ext.slice(4)] ?? 0) > Date.now()) continue;
    const r = biz ? await sendBiz(token, cfg.id!, Number(c.ext.slice(4)), text) : await tg(token, "sendMessage", { chat_id: Number(c.ext), text, disable_web_page_preview: true });
    if (r.ok) await db().insert(schema.messages).values({ conversationId: c.id, direction: "bot", text });
  }
}
