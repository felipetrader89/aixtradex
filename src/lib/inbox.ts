import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/config";
import { TG_SIGNUP_TEXT, faqMenu, linkFromStart, signupMessage, startSignup, tgCallback } from "@/lib/tg-bot";
const FAQ_BTN = { pt: "Dúvidas", en: "Questions", es: "Dudas" } as const;
const FAQ_CMDS = new Set(["duvidas", "faq", "duvida", "dudas", "preguntas", "questions"]);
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

// 18/12: grupos (bot entrou/saiu, membros, pedidos de entrada) e Telegram Business (privado do Alesson)
const ALLOWED_UPDATES = ["message", "callback_query", "my_chat_member", "chat_member", "chat_join_request", "business_connection", "business_message"];
// reaponta o webhook com a lista nova de avisos (mesmo segredo) - botão do Admin → Telegram e depois de publicar
export async function refreshWebhook() {
  const token = await botToken();
  const { secret } = await botSettings();
  if (!token || !secret) return { ok: false, error: "bot não conectado" };
  const hook = await tg(token, "setWebhook", { url: `${SITE}/api/telegram/webhook`, secret_token: secret, allowed_updates: ALLOWED_UPDATES, drop_pending_updates: false });
  if (hook.ok) await applyBotProfile(token);
  return hook.ok ? { ok: true } : { ok: false, error: hook.description ?? "erro" };
}

// conecta: confere o token (getMe) e aponta o webhook pro portal com um segredo (o Telegram manda no cabeçalho)
export async function connectBot(token: string) {
  const me = await tg<{ username: string }>(token, "getMe");
  if (!me.ok || !me.result) return { ok: false as const, error: me.description ?? "token recusado" };
  const secret = randomBytes(24).toString("hex");
  const hook = await tg(token, "setWebhook", { url: `${SITE}/api/telegram/webhook`, secret_token: secret, allowed_updates: ALLOWED_UPDATES, drop_pending_updates: false });
  if (!hook.ok) return { ok: false as const, error: hook.description ?? "webhook recusado" };
  await applyBotProfile(token);
  return { ok: true as const, username: me.result.username, secret };
}

// 16/12 (Alesson): PERFIL DO BOT dentro do Telegram - a descrição que aparece na conversa vazia ("O que este bot pode fazer?"),
// a frase curta do perfil e o menu de comandos (/), cada um no idioma do Telegram do cliente (sem idioma = inglês).
const PROFILE: Record<Lang, { description: string; short: string; commands: [string, string][] }> = {
  pt: {
    description:
      "Atendimento oficial da Ai X TradeX.\n\n🤖 Robô de trading pro MetaTrader 4\n📡 Sala de sinais Ai X Signals\n📊 Resultados reais e abertos\n\nTire as suas dúvidas, comece grátis numa conta demo e fale direto com o Alesson. Toque em INICIAR.",
    short: "Atendimento oficial da Ai X TradeX: robô pro MT4, sala de sinais e suporte direto com o Alesson.",
    commands: [
      ["start", "Menu principal"],
      ["gratis", "Começar grátis numa conta demo"],
      ["painel", "Entrar no painel"],
      ["sinais", "Sala de sinais Ai X Signals"],
      ["resultados", "Resultados reais"],
      ["contareal", "Ir pra conta real numa corretora parceira"],
      ["ajuda", "Falar com o Alesson"],
      ["duvidas", "Dúvidas frequentes"],
      ["idioma", "Trocar o idioma"],
    ],
  },
  en: {
    description:
      "Official Ai X TradeX support.\n\n🤖 Trading robot for MetaTrader 4\n📡 Ai X Signals room\n📊 Real, open results\n\nAsk your questions, start free on a demo account and talk straight to Alesson. Tap START.",
    short: "Official Ai X TradeX support: MT4 robot, signals room and direct help from Alesson.",
    commands: [
      ["start", "Main menu"],
      ["free", "Start free on a demo account"],
      ["dashboard", "Open the dashboard"],
      ["signals", "Ai X Signals room"],
      ["results", "Real results"],
      ["live", "Go live with a partner broker"],
      ["help", "Talk to Alesson"],
      ["faq", "Frequent questions"],
      ["language", "Change language"],
    ],
  },
  es: {
    description:
      "Atención oficial de Ai X TradeX.\n\n🤖 Robot de trading para MetaTrader 4\n📡 Sala de señales Ai X Signals\n📊 Resultados reales y abiertos\n\nResuelve tus dudas, empieza gratis en una cuenta demo y habla directo con Alesson. Toca INICIAR.",
    short: "Atención oficial de Ai X TradeX: robot para MT4, sala de señales y soporte directo con Alesson.",
    commands: [
      ["start", "Menú principal"],
      ["gratis", "Empezar gratis en una cuenta demo"],
      ["panel", "Entrar al panel"],
      ["senales", "Sala de señales Ai X Signals"],
      ["resultados", "Resultados reales"],
      ["cuentareal", "Pasar a cuenta real en un bróker asociado"],
      ["ayuda", "Hablar con Alesson"],
      ["dudas", "Preguntas frecuentes"],
      ["idioma", "Cambiar idioma"],
    ],
  },
};

export async function applyBotProfile(token: string) {
  const out: string[] = [];
  for (const l of ["en", "pt", "es"] as const) {
    const p = PROFILE[l];
    const code = l === "en" ? {} : { language_code: l };
    const r = await Promise.all([
      tg(token, "setMyDescription", { description: p.description, ...code }),
      tg(token, "setMyShortDescription", { short_description: p.short, ...code }),
      tg(token, "setMyCommands", { commands: p.commands.map(([command, description]) => ({ command, description })), ...code }),
    ]);
    out.push(`${l}:${r.map((x) => (x.ok ? "ok" : x.description ?? "erro")).join("/")}`);
  }
  await tg(token, "setChatMenuButton", { menu_button: { type: "commands" } });
  return out;
}

// comandos do menu (/) em qualquer idioma -> o que o bot manda
const CMD: Record<string, "free" | "panel" | "signals" | "results" | "live" | "help"> = {
  gratis: "free", free: "free",
  painel: "panel", dashboard: "panel", panel: "panel", login: "panel",
  sinais: "signals", signals: "signals", senales: "signals",
  resultados: "results", results: "results",
  contareal: "live", live: "live", cuentareal: "live",
  ajuda: "help", help: "help", ayuda: "help", suporte: "help", support: "help", soporte: "help",
};

const langOfTg = (code?: string): Lang => (code?.startsWith("pt") ? "pt" : code?.startsWith("es") ? "es" : "en");

type BotText = {
  text: (n: string) => string;
  free: string;
  panel: string;
  signals: string;
  results: string;
  live: string;
  human: string;
  phone: string;
  thanks: string;
  got: string;
  cmd: Record<"free" | "panel" | "signals" | "results" | "live" | "help", string>;
};
// texto padrão das boas-vindas ({nome} = primeiro nome do Telegram); o Admin → Atendimento pode trocar por idioma
export const WELCOME_DEFAULT: Record<Lang, string> = {
  pt: "Olá, {nome}! 👋 Bem-vindo à Ai X TradeX.\n\n🤖 PULSE RS - robô de trading pro MetaTrader 4, com proteção da conta\n📡 Ai X Signals - sala de sinais com entrada, stop e alvos\n📊 Resultados reais e abertos no site\n\n🎁 Dá pra começar grátis numa conta demo, sem pagar nada.\n\nToque num botão abaixo ou escreva a sua dúvida aqui. Eu, Alesson, respondo pessoalmente.",
  en: "Hi {nome}! 👋 Welcome to Ai X TradeX.\n\n🤖 PULSE RS - trading robot for MetaTrader 4, with account protection\n📡 Ai X Signals - signals room with entry, stop and targets\n📊 Real, open results on the website\n\n🎁 You can start free on a demo account, without paying anything.\n\nTap a button below or type your question here. I, Alesson, reply personally.",
  es: "¡Hola, {nome}! 👋 Bienvenido a Ai X TradeX.\n\n🤖 PULSE RS - robot de trading para MetaTrader 4, con protección de la cuenta\n📡 Ai X Signals - sala de señales con entrada, stop y objetivos\n📊 Resultados reales y abiertos en el sitio\n\n🎁 Puedes empezar gratis en una cuenta demo, sin pagar nada.\n\nToca un botón abajo o escribe tu duda aquí. Yo, Alesson, respondo personalmente.",
};
const fillName = (tpl: string, n: string) =>
  tpl
    .replace(/,?\s*\{(nome|name|nombre)\}/gi, (m) => (n ? m.replace(/\{(nome|name|nombre)\}/i, n) : ""))
    .replace(/\s+!/g, "!");

const WELCOME: Record<Lang, BotText> = {
  pt: {
    text: (n) => fillName(WELCOME_DEFAULT.pt, n),
    free: "🎁 Comece grátis",
    panel: "🔐 Entrar no painel",
    signals: "📡 Sala de sinais",
    results: "📊 Resultados reais",
    live: "💰 Ir pra conta real",
    cmd: {
      free: "🎁 Comece grátis: crie a sua conta, coloque o número da sua conta demo do MT4 e o robô começa a operar nela. Sem pagar nada.",
      panel: "🔐 Entre com o seu email - o código de acesso chega na hora.",
      signals: "📡 Sinais ao vivo e o placar da sala Ai X Signals:",
      results: "📊 Resultados reais, com as contas abertas:",
      live: "💰 Passo a passo pra levar o robô da demo pra conta real numa corretora parceira - e pagar 20% menos no plano:",
      help: "✍️ Escreva a sua dúvida numa mensagem só (pode mandar print). Eu respondo pessoalmente aqui mesmo.",
    },
    human: "Se quiser, toque em \"Compartilhar meu telefone\" pra eu achar o seu cadastro mais rápido.",
    phone: "📱 Compartilhar meu telefone",
    thanks: "Recebi! Já te respondo por aqui.",
    got: "Obrigado! Achei o seu cadastro.",
  },
  en: {
    text: (n) => fillName(WELCOME_DEFAULT.en, n),
    free: "🎁 Start free",
    panel: "🔐 Open the dashboard",
    signals: "📡 Signals room",
    results: "📊 Real results",
    live: "💰 Go live",
    cmd: {
      free: "🎁 Start free: create your account, enter your MT4 demo account number and the robot starts trading on it. No payment.",
      panel: "🔐 Sign in with your email - the access code arrives right away.",
      signals: "📡 Live signals and the Ai X Signals scoreboard:",
      results: "📊 Real results, with the accounts open:",
      live: "💰 Step by step to take the robot from demo to a live account at a partner broker - and pay 20% less on your plan:",
      help: "✍️ Type your question in one message (screenshots are welcome). I reply personally right here.",
    },
    human: "If you like, tap \"Share my phone\" so I can find your account faster.",
    phone: "📱 Share my phone",
    thanks: "Got it! I'll reply here shortly.",
    got: "Thanks! I found your account.",
  },
  es: {
    text: (n) => fillName(WELCOME_DEFAULT.es, n),
    free: "🎁 Empieza gratis",
    panel: "🔐 Entrar al panel",
    signals: "📡 Sala de señales",
    results: "📊 Resultados reales",
    live: "💰 Pasar a cuenta real",
    cmd: {
      free: "🎁 Empieza gratis: crea tu cuenta, pon el número de tu cuenta demo de MT4 y el robot empieza a operar en ella. Sin pagar nada.",
      panel: "🔐 Entra con tu email - el código de acceso llega al instante.",
      signals: "📡 Señales en vivo y el marcador de la sala Ai X Signals:",
      results: "📊 Resultados reales, con las cuentas abiertas:",
      live: "💰 Paso a paso para llevar el robot de la demo a una cuenta real en un bróker asociado - y pagar 20% menos en tu plan:",
      help: "✍️ Escribe tu duda en un solo mensaje (puedes mandar captura). Respondo personalmente aquí mismo.",
    },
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
        : { lastText: text.slice(0, 300), lastAt: new Date(), ...(direction === "out" ? { status: "answered" as const, unread: 0, needsHuman: false, followupAt: null } : {}) }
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

type TgCallback = { id: string; data?: string; from?: { first_name?: string; language_code?: string }; message?: { chat: { id: number; type: string } } };

// 17/12 (Alesson: "quem entrar já seleciona o idioma"): idioma escolhido por conversa (settings tg_lang). Sem escolha ainda = o
// 1º contato recebe os 3 botões (Português / English / Español); depois tudo segue no escolhido. /idioma /language troca.
const LANG_CMDS = new Set(["idioma", "language", "lang", "lingua", "língua"]);
async function chatLang(chat: number): Promise<Lang | null> {
  const map = (await getSetting("tg_lang")) ?? {};
  return map[String(chat)] ?? null;
}
async function setChatLang(chat: number, lang: Lang) {
  const map = (await getSetting("tg_lang")) ?? {};
  await setSetting("tg_lang", { ...map, [String(chat)]: lang });
}
async function sendLangPicker(token: string, chat: number) {
  await tg(token, "sendMessage", {
    chat_id: chat,
    text: "🌍 Escolha o seu idioma · Choose your language · Elige tu idioma",
    reply_markup: { inline_keyboard: [[{ text: "🇧🇷 Português", callback_data: "lang:pt" }, { text: "🇺🇸 English", callback_data: "lang:en" }, { text: "🇪🇸 Español", callback_data: "lang:es" }]] },
  });
}
const linksOf = (lang: Lang) => ({
  free: `${SITE}/${lang}/trial?utm_source=telegram_bot`,
  panel: `${SITE}/${lang}/login`,
  signals: `${SITE}/${lang}/signals`,
  results: `${SITE}/${lang}/results`,
  live: `${SITE}/${lang}/account/go-live`,
});
// boas-vindas com os botões + o pedido do telefone (no idioma da conversa)
async function sendWelcome(token: string, chat: number, lang: Lang, first: string) {
  const cfg = await botSettings();
  const w = WELCOME[lang];
  const LINK = linksOf(lang);
  const custom = cfg.welcome?.[lang]?.trim();
  const welcome = custom ? fillName(custom, first) : w.text(first);
  await tg(token, "sendMessage", {
    chat_id: chat,
    text: welcome,
    reply_markup: {
      inline_keyboard: [
        [{ text: TG_SIGNUP_TEXT[lang].start, callback_data: "signup" }],
        [{ text: w.free, url: LINK.free }, { text: "❓ " + FAQ_BTN[lang], callback_data: "faq" }],
        [{ text: w.panel, url: LINK.panel }, { text: w.signals, url: LINK.signals }],
        [{ text: w.results, url: LINK.results }, { text: w.live, url: LINK.live }],
      ],
    },
  });
  await tg(token, "sendMessage", { chat_id: chat, text: w.human, reply_markup: { keyboard: [[{ text: w.phone, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
  return welcome;
}
// toque num botão de idioma
async function onCallback(q: TgCallback) {
  const token = await botToken();
  if (!token || !q.message || q.message.chat.type !== "private") return;
  const lang = /^lang:(pt|en|es)$/.exec(q.data ?? "")?.[1] as Lang | undefined;
  await tg(token, "answerCallbackQuery", { callback_query_id: q.id });
  if (!lang) {
    // dúvidas, cadastro grátis, falar com o Alesson (lib/tg-bot.ts)
    const cur = (await chatLang(q.message.chat.id)) ?? langOfTg(q.from?.language_code);
    await tgCallback(token, q.message.chat.id, q.data ?? "", cur);
    return;
  }
  const chat = q.message.chat.id;
  await setChatLang(chat, lang);
  const first = (q.from?.first_name ?? "").trim().slice(0, 40);
  const welcome = await sendWelcome(token, chat, lang, first);
  const [conv] = await db().select().from(schema.conversations).where(and(eq(schema.conversations.channel, "telegram"), eq(schema.conversations.externalId, String(chat))));
  if (conv) {
    await db().update(schema.conversations).set({ lang }).where(eq(schema.conversations.id, conv.id));
    await addMessage(conv.id, "bot", welcome);
  }
}

// webhook do Telegram: conversa privada aqui; grupos em lib/tg-groups.ts; privado do Alesson (Business) em lib/tg-business.ts
type AnyUpdate = {
  message?: TgMessage;
  callback_query?: TgCallback;
  my_chat_member?: unknown;
  chat_member?: unknown;
  chat_join_request?: unknown;
  business_connection?: unknown;
  business_message?: unknown;
};
export async function ingestTelegram(update: AnyUpdate) {
  if (update.callback_query) return onCallback(update.callback_query);
  if (update.my_chat_member || update.chat_member || update.chat_join_request || (update.message && update.message.chat.type !== "private")) {
    const g = await import("@/lib/tg-groups");
    if (update.my_chat_member) return g.onMyChatMember(update.my_chat_member as Parameters<typeof g.onMyChatMember>[0]);
    if (update.chat_member) return g.onChatMember(update.chat_member as Parameters<typeof g.onChatMember>[0]);
    if (update.chat_join_request) return g.onJoinRequest(update.chat_join_request as Parameters<typeof g.onJoinRequest>[0]);
    if (update.message && /group/.test(update.message.chat.type)) return g.onGroupMessage(update.message as unknown as Parameters<typeof g.onGroupMessage>[0]);
    return;
  }
  if (update.business_connection || update.business_message) {
    const b = await import("@/lib/tg-business");
    if (update.business_connection) return b.onBusinessConnection(update.business_connection as Parameters<typeof b.onBusinessConnection>[0]);
    return b.onBusinessMessage(update.business_message as Parameters<typeof b.onBusinessMessage>[0]);
  }
  const m = update.message;
  if (!m || m.chat.type !== "private" || m.from?.is_bot) return;
  const token = await botToken();
  if (!token) return;
  const cfg = await botSettings();
  const pref = await chatLang(m.chat.id);
  const lang = pref ?? langOfTg(m.from?.language_code);
  const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(" ") || null;
  const w = WELCOME[lang];
  const chat = m.chat.id;
  const LINK = linksOf(lang);
  // comando do menu (/gratis, /sinais...): responde com o atalho e não abre card no quadro (a dúvida escrita depois abre)
  const cmd = /^\/([a-z]+)/i.exec(m.text ?? "")?.[1]?.toLowerCase();
  const act = cmd ? CMD[cmd] : undefined;
  // /start L... = botão "Conectar Telegram" do Perfil
  const startPayload = /^\/start\s+(\S+)/.exec(m.text ?? "")?.[1];
  // 18/12: funil - de onde veio (post do grupo, entrada no grupo, comando...)
  if (/^\/start\b/.test(m.text ?? "") && m.from) {
    const { noteStart } = await import("@/lib/tg-funnel");
    await noteStart({ id: chat, first_name: m.from.first_name, username: m.from.username, language_code: m.from.language_code }, startPayload && !startPayload.startsWith("L") ? startPayload : undefined).catch((e) => console.error("tg funnel", e));
  }
  // 18/12: "Entrar pelo Telegram" (página de login) e /painel = entra sem código
  // 18/12: botão de idioma do post do grupo -> o mesmo post no privado, no idioma escolhido (e o bot passa a falar nesse idioma)
  const tr = /^t(\d{1,9})_(pt|en|es)$/.exec(startPayload ?? "");
  if (tr) {
    const tl = tr[2] as Lang;
    await setChatLang(chat, tl);
    const { sendPostTranslated } = await import("@/lib/tg-posts");
    await sendPostTranslated(token, chat, Number(tr[1]), tl).catch((e) => console.error("tg post traduzido", e));
    const [had] = await db().select({ id: schema.conversations.id }).from(schema.conversations).where(and(eq(schema.conversations.channel, "telegram"), eq(schema.conversations.externalId, String(chat))));
    if (!had && cfg.autoReply !== false) {
      const conv = await upsertConversation({ channel: "telegram", externalId: String(chat), name, username: m.from?.username ?? null, lang: tl });
      const welcome = await sendWelcome(token, chat, tl, (m.from?.first_name ?? "").trim().slice(0, 40));
      await addMessage(conv.id, "bot", welcome);
    }
    return;
  }
  if (startPayload === "login" || act === "panel") {
    const { sendLoginButtons } = await import("@/lib/tg-login");
    await sendLoginButtons(token, chat, lang);
    return;
  }
  if (startPayload?.startsWith("L")) {
    await linkFromStart(token, chat, startPayload, lang);
    return;
  }
  // cadastro grátis em andamento (email, celular, conta demo, código) - não vai pro quadro
  if (await signupMessage(token, chat, m)) return;
  if (cmd && LANG_CMDS.has(cmd)) {
    await sendLangPicker(token, chat);
    return;
  }
  if (cmd && FAQ_CMDS.has(cmd)) {
    const f = faqMenu(lang);
    await tg(token, "sendMessage", { chat_id: chat, text: f.text, reply_markup: f.reply_markup });
    return;
  }
  if (cmd === "cadastro" || cmd === "signup" || cmd === "registro") {
    await startSignup(token, chat, lang);
    return;
  }
  if (act) {
    await tg(token, "sendMessage", {
      chat_id: chat,
      text: w.cmd[act],
      ...(act !== "help"
        ? { reply_markup: { inline_keyboard: [...(act === "free" ? [[{ text: TG_SIGNUP_TEXT[lang].start, callback_data: "signup" }]] : []), [{ text: w[act], url: LINK[act] }]] } }
        : {}),
    });
    return;
  }
  const conv = await upsertConversation({ channel: "telegram", externalId: String(m.chat.id), name, username: m.from?.username ?? null, lang });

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
    if (!pref) await sendLangPicker(token, chat);
    else {
      const first = (m.from?.first_name ?? "").trim().slice(0, 40);
      const welcome = await sendWelcome(token, chat, lang, first);
      await addMessage(conv.id, "bot", welcome);
    }
  } else if (!isStart && cfg.autoReply !== false && (await getSetting("tg_business"))?.ai !== false) {
    // 18/12: depois do menu, o bot responde com a IA (mesmo cérebro do privado do Alesson - lib/chat-ai.ts)
    try {
      const { answerConversation } = await import("@/lib/chat-ai");
      const ai = await answerConversation({ token, convId: conv.id, photo: m.photo, tgUser: chat, username: m.from?.username, lang, name: name ?? null });
      if (ai && ai !== "limit" && ai.reply) {
        const r = await tg(token, "sendMessage", { chat_id: chat, text: ai.reply, disable_web_page_preview: true });
        if (r.ok) await addMessage(conv.id, "bot", ai.reply);
      }
    } catch (e) {
      console.error("bot chat ai", e);
    }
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
  pt: { subject: "Resposta da Ai X TradeX", eyebrow: "Atendimento", title: (n) => `${n || "Olá"}, respondendo a sua mensagem`, foot: "Pode responder este email ou falar comigo no Telegram @AiXTradeXBot." },
  en: { subject: "Reply from Ai X TradeX", eyebrow: "Support", title: (n) => `${n || "Hi"}, replying to your message`, foot: "You can reply to this email or message me on Telegram @AiXTradeXBot." },
  es: { subject: "Respuesta de Ai X TradeX", eyebrow: "Atención", title: (n) => `${n || "Hola"}, respondiendo a tu mensaje`, foot: "Puedes responder este email o escribirme por Telegram @AiXTradeXBot." },
};

// resposta do admin: Telegram pelo bot, site por email (modelo da marca)
export async function replyConversation(id: number, text: string, by: string) {
  const [c] = await db().select().from(schema.conversations).where(eq(schema.conversations.id, id));
  if (!c) return { ok: false, error: "Conversa não encontrada." };
  if (c.channel === "telegram" && c.externalId.startsWith("biz:")) {
    const { replyBusiness } = await import("@/lib/tg-business");
    const r = await replyBusiness(c.externalId, text);
    if (!r.ok) return r;
  } else if (c.channel === "telegram") {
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
  await db().update(schema.conversations).set({ status, ...(status === "done" ? { unread: 0, needsHuman: false, followupAt: null } : {}) }).where(eq(schema.conversations.id, id));
}

export async function saveBot(token: string, by: string) {
  const r = await connectBot(token);
  if (!r.ok) return r;
  const { encryptSecret } = await import("@/lib/secret-box");
  await setSetting("telegram_bot", { ...(await botSettings()), tokenBox: encryptSecret(token), username: r.username, secret: r.secret, savedAt: new Date().toISOString(), savedBy: by });
  return r;
}
