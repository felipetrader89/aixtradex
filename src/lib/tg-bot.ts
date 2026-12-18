import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import { partnerBrokers } from "@/lib/site-config";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";

// 17/12 (Alesson: "era exatamente isso que eu queria pro Telegram"): o bot da Ai X atende, vende e avisa.
//  1. DÚVIDAS no próprio bot (botões, resposta na hora, 24 h)       5. RECUPERAR PEDIDO não pago (1 h depois, pelo bot)
//  2. CADASTRO GRÁTIS dentro do Telegram (email, celular, demo, código) 6. FUNIL DO QUADRO (recebi / conseguiu resolver? / fecha)
//  3. CONECTAR TELEGRAM ao cadastro (botão no Perfil)                 7. MENSAGEM EM MASSA (admin, por idioma e por grupo)
//  4. AVISOS pelo Telegram (os mesmos do sininho)                     + respostas prontas no Atendimento (QUICK_REPLIES)
type Lang = "pt" | "en" | "es";
const SITE = "https://app.aixtradex.com";
const BOT = "AiXTradeXBot";
const EX = partnerBrokers.find((b) => b.slug === "exness")!;

async function tgCall(token: string, method: string, body: unknown) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000), cache: "no-store" });
    return (await r.json()) as { ok: boolean; description?: string; result?: unknown };
  } catch (e) {
    return { ok: false, description: e instanceof Error ? e.message : String(e) };
  }
}

// ======================================================================= 1. DÚVIDAS (FAQ no bot)
const FAQ_KEYS = ["install", "demo", "plans", "pay", "signals", "cloud", "broker", "safe"] as const;
type FaqKey = (typeof FAQ_KEYS)[number];
const FAQ: Record<Lang, { title: string; back: string; human: string; q: Record<FaqKey, string>; a: Record<FaqKey, string> }> = {
  pt: {
    title: "❓ Escolha a sua dúvida:",
    back: "⬅️ Outras dúvidas",
    human: "✍️ Falar com o Alesson",
    q: { install: "Como instalar o robô", demo: "Começar grátis (conta demo)", plans: "Planos e preços", pay: "Como pagar", signals: "Sala de sinais", cloud: "Ai X Cloud (sem MT4)", broker: "Qual corretora usar", safe: "Riscos e segurança" },
    a: {
      install: "🤖 Instalar o robô (5 min):\n1. Baixe o robô em Downloads, no painel.\n2. No MT4: Ferramentas → Opções → Expert Advisors → marque \"Permitir WebRequest\" e adicione https://license.aixtradex.com\n3. Arraste o robô pro gráfico do XAUUSD (M5), marque \"Permitir negociação automática\" e ligue o botão AutoTrading.\n4. No painel, escolha a estratégia em Ai X Estratégias.\nO guia completo com fotos está no painel (Guia de instalação).",
      demo: "🎁 O plano Grátis é sem prazo, numa conta DEMO do MT4: o robô opera de verdade, sem risco. Toque em \"Criar conta grátis aqui\" que eu faço o seu cadastro agora mesmo, ou use o site.",
      plans: "💳 Tem o plano Grátis (sem prazo, conta demo) e os planos pagos com mais contas, estratégias e sinais. Os preços ficam dentro do painel (Planos) - e quem está na 1ª semana paga menos no 1º mês.",
      pay: "💰 O pagamento é em USDT ou USDC (rede Tron, BNB, Base ou Ethereum) pelo painel: o valor exato aparece no pedido e a licença libera sozinha quando o pagamento cai.",
      signals: "📡 A sala Ai X Signals publica entrada, stop e até 5 alvos. O Ai X Connector (no MT4) ou o Ai X Cloud (sem MT4, na Exness) executam sozinhos na sua conta, com o seu gerenciamento.",
      cloud: "☁️ Ai X Cloud: os sinais rodam direto na sua conta da plataforma Exness, pelo nosso servidor - sem MT4, sem VPS e sem computador ligado. É grátis pra quem está no nosso código de parceiro na Exness.",
      broker: `🏦 O robô funciona em qualquer corretora com MT4 (conta Raw/Zero/ECN é a melhor). Nas parceiras (Exness, FP Markets, Tickmill, Vantage) você paga 20% menos todo mês. Exness pelo nosso link: ${EX.link}`,
      safe: "🛡️ O robô tem stop em toda ordem, limite de perda do dia e meta do dia, e você controla tudo pelo painel. O dinheiro fica sempre na SUA conta da corretora - ninguém saca nada. Operar envolve risco: comece na demo.",
    },
  },
  en: {
    title: "❓ Pick your question:",
    back: "⬅️ Other questions",
    human: "✍️ Talk to Alesson",
    q: { install: "How to install the robot", demo: "Start free (demo account)", plans: "Plans and prices", pay: "How to pay", signals: "Signals room", cloud: "Ai X Cloud (no MT4)", broker: "Which broker to use", safe: "Risks and safety" },
    a: {
      install: "🤖 Install the robot (5 min):\n1. Download the robot in Downloads, in the dashboard.\n2. In MT4: Tools → Options → Expert Advisors → tick \"Allow WebRequest\" and add https://license.aixtradex.com\n3. Drag the robot onto the XAUUSD chart (M5), tick \"Allow live trading\" and switch AutoTrading on.\n4. In the dashboard, pick the strategy in Ai X Strategies.\nThe full guide with pictures is in the dashboard (Installation guide).",
      demo: "🎁 The Free plan has no end date, on an MT4 DEMO account: the robot really trades, with no risk. Tap \"Create free account here\" and I'll sign you up right now, or use the website.",
      plans: "💳 There's the Free plan (no end date, demo account) and paid plans with more accounts, strategies and signals. Prices are inside the dashboard (Plans) - and in your 1st week the 1st month costs less.",
      pay: "💰 Payment is in USDT or USDC (Tron, BNB, Base or Ethereum network) from the dashboard: the exact amount shows on the order and the license unlocks by itself when the payment arrives.",
      signals: "📡 The Ai X Signals room posts entry, stop and up to 5 targets. Ai X Connector (on MT4) or Ai X Cloud (no MT4, on Exness) execute them on your account by themselves, with your management.",
      cloud: "☁️ Ai X Cloud: signals run straight on your Exness platform account, from our server - no MT4, no VPS and no computer on. It's free for clients under our Exness partner code.",
      broker: `🏦 The robot works with any MT4 broker (Raw/Zero/ECN accounts are best). With partner brokers (Exness, FP Markets, Tickmill, Vantage) you pay 20% less every month. Exness through our link: ${EX.link}`,
      safe: "🛡️ The robot uses a stop on every order, a daily loss limit and a daily goal, and you control everything from the dashboard. The money always stays in YOUR broker account - nobody withdraws anything. Trading involves risk: start on demo.",
    },
  },
  es: {
    title: "❓ Elige tu duda:",
    back: "⬅️ Otras dudas",
    human: "✍️ Hablar con Alesson",
    q: { install: "Cómo instalar el robot", demo: "Empezar gratis (cuenta demo)", plans: "Planes y precios", pay: "Cómo pagar", signals: "Sala de señales", cloud: "Ai X Cloud (sin MT4)", broker: "Qué bróker usar", safe: "Riesgos y seguridad" },
    a: {
      install: "🤖 Instalar el robot (5 min):\n1. Descarga el robot en Descargas, en el panel.\n2. En MT4: Herramientas → Opciones → Asesores Expertos → marca \"Permitir WebRequest\" y agrega https://license.aixtradex.com\n3. Arrastra el robot al gráfico de XAUUSD (M5), marca \"Permitir trading en vivo\" y activa AutoTrading.\n4. En el panel, elige la estrategia en Ai X Estrategias.\nLa guía completa con fotos está en el panel (Guía de instalación).",
      demo: "🎁 El plan Gratis no tiene plazo, en una cuenta DEMO de MT4: el robot opera de verdad, sin riesgo. Toca \"Crear cuenta gratis aquí\" y hago tu registro ahora mismo, o usa el sitio.",
      plans: "💳 Está el plan Gratis (sin plazo, cuenta demo) y los planes pagos con más cuentas, estrategias y señales. Los precios están dentro del panel (Planes) - y en tu 1ª semana el 1er mes cuesta menos.",
      pay: "💰 El pago es en USDT o USDC (red Tron, BNB, Base o Ethereum) desde el panel: el valor exacto aparece en el pedido y la licencia se libera sola cuando llega el pago.",
      signals: "📡 La sala Ai X Signals publica entrada, stop y hasta 5 objetivos. Ai X Connector (en MT4) o Ai X Cloud (sin MT4, en Exness) las ejecutan solos en tu cuenta, con tu gestión.",
      cloud: "☁️ Ai X Cloud: las señales funcionan directo en tu cuenta de la plataforma Exness, desde nuestro servidor - sin MT4, sin VPS y sin computadora encendida. Es gratis para quien está en nuestro código de socio en Exness.",
      broker: `🏦 El robot funciona en cualquier bróker con MT4 (las cuentas Raw/Zero/ECN son las mejores). En los asociados (Exness, FP Markets, Tickmill, Vantage) pagas 20% menos cada mes. Exness con nuestro enlace: ${EX.link}`,
      safe: "🛡️ El robot usa stop en cada orden, límite de pérdida del día y meta del día, y tú controlas todo desde el panel. El dinero siempre queda en TU cuenta del bróker - nadie retira nada. Operar implica riesgo: empieza en demo.",
    },
  },
};
const FAQ_LINK: Partial<Record<FaqKey, string>> = { install: "account/guide", plans: "account/plans", pay: "account/orders", signals: "signals", cloud: "account/cloud" };

export function faqMenu(lang: Lang) {
  const f = FAQ[lang];
  const rows = FAQ_KEYS.map((k) => [{ text: f.q[k], callback_data: `faq:${k}` }]);
  return { text: f.title, reply_markup: { inline_keyboard: [...rows, [{ text: f.human, callback_data: "human" }]] } };
}
// 18/12: resposta de dúvida por PALAVRA (grupo e privado do Alesson pelo Telegram Business - lá não tem botão de callback)
const FAQ_WORDS: [FaqKey, RegExp][] = [
  ["plans", /\b(pre[cç]o|quanto custa|valor|planos?|price|how much|cost|plans?|precio|cu[aá]nto cuesta|planes)\b/i],
  ["pay", /\b(pagar|pagamento|pix|usdt|usdc|cart[aã]o|pay|payment|card|pago)\b/i],
  ["install", /\b(instal|configur|webrequest|autotrading|install|setup|set up)\w*/i],
  ["demo", /\b(gr[aá]tis|teste|testar|demo|free|trial|prueba|probar)\b/i],
  ["signals", /\b(sinais|sinal|signals?|se[nñ]ales?|connector)\b/i],
  ["cloud", /\b(cloud|nuvem|sem mt4|without mt4|sin mt4)\b/i],
  ["broker", /\b(corretora|broker|br[oó]ker|exness|fp ?markets|tickmill|vantage)\b/i],
  ["safe", /\b(risco|seguro|seguran[cç]a|golpe|confi[aá]vel|risk|safe|scam|legit|riesgo|estafa)\b/i],
];
export function faqGuess(text: string): FaqKey | null {
  return FAQ_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}
export const faqAnswerText = (lang: Lang, k: FaqKey) => FAQ[lang].a[k];
export type { FaqKey };
function faqAnswer(lang: Lang, k: FaqKey) {
  const f = FAQ[lang];
  const extra: { text: string; url?: string; callback_data?: string }[][] = [];
  const link = FAQ_LINK[k];
  if (link) extra.push([{ text: "🔗 " + f.q[k], url: `${SITE}/${lang}/${link}` }]);
  if (k === "demo") extra.push([{ text: SIGNUP[lang].start, callback_data: "signup" }]);
  return { text: f.a[k], reply_markup: { inline_keyboard: [...extra, [{ text: f.back, callback_data: "faq" }], [{ text: f.human, callback_data: "human" }]] } };
}

// ======================================================================= 2. CADASTRO GRÁTIS NO BOT
type Flow = { step: "email" | "phone" | "name" | "mt4" | "code"; lang: Lang; email?: string; phone?: string; name?: string; login?: string; at: number };
const SIGNUP: Record<Lang, Record<string, string>> = {
  pt: {
    start: "🎁 Criar conta grátis aqui",
    email: "Vamos criar a sua conta grátis (sem prazo, numa conta demo). 1/4 - Qual o seu email? É por ele que você entra no painel.",
    badEmail: "Esse email não parece certo. Manda de novo, por favor (ex.: nome@gmail.com).",
    phone: "2/4 - Agora o seu celular com WhatsApp. Toque no botão abaixo ou escreva com o código do país (ex.: +55 11 91234-5678).",
    badPhone: "Não consegui entender o número. Escreva com o código do país, ex.: +55 11 91234-5678.",
    share: "📱 Compartilhar meu celular",
    name: "Qual o seu nome completo (nome e sobrenome)?",
    badName: "Preciso do nome e do sobrenome, por favor.",
    mt4: "3/4 - Qual o número da sua conta DEMO do MT4? (só números, ex.: 74034980)",
    noDemo: "Ainda não tenho conta demo",
    howDemo: `Sem problema. Abra uma conta DEMO de MT4 numa corretora (a Exness pelo nosso link já dá desconto depois: ${EX.link}). Escolha MT4, tipo Raw Spread, e me mande aqui o número da conta.`,
    badMt4: "O número da conta tem só números (de 4 a 12). Manda de novo, por favor.",
    sent: "4/4 - Mandei um código de 6 números pro seu email. Digite o código aqui. (Não chegou? Olhe o spam ou Promoções.)",
    badCode: "Código errado ou vencido. Confira o email e digite de novo (ou /cancelar pra recomeçar).",
    used: "Esse email, celular ou conta já tem plano grátis. Entre no painel com o seu email:",
    wait: "Mandei muitos códigos agora. Espere alguns minutos e toque em /gratis de novo.",
    done: "🎉 Pronto, {name}! A sua conta grátis está criada e o Telegram ficou ligado ao seu cadastro (você vai receber os avisos por aqui).\n\nPróximos passos:\n1. Entre no painel com o seu email.\n2. Baixe o robô em Downloads e coloque no MT4 da conta {login}.\n3. Escolha a estratégia em Ai X Estratégias.",
    open: "🔐 Entrar no painel",
    cancel: "Cadastro cancelado. Quando quiser, toque em /gratis.",
    error: "Algo deu errado aqui. Tente de novo em alguns minutos ou fale comigo.",
  },
  en: {
    start: "🎁 Create free account here",
    email: "Let's create your free account (no end date, on a demo account). 1/4 - What's your email? You'll sign in with it.",
    badEmail: "That email doesn't look right. Please send it again (e.g. name@gmail.com).",
    phone: "2/4 - Now your mobile with WhatsApp. Tap the button below or type it with the country code (e.g. +1 415 555 2671).",
    badPhone: "I couldn't read the number. Type it with the country code, e.g. +1 415 555 2671.",
    share: "📱 Share my phone number",
    name: "What's your full name (first and last name)?",
    badName: "I need your first and last name, please.",
    mt4: "3/4 - What's your MT4 DEMO account number? (numbers only, e.g. 74034980)",
    noDemo: "I don't have a demo account yet",
    howDemo: `No problem. Open an MT4 DEMO account with a broker (Exness through our link gives you a discount later: ${EX.link}). Pick MT4, Raw Spread type, and send me the account number here.`,
    badMt4: "The account number has only digits (4 to 12). Please send it again.",
    sent: "4/4 - I emailed you a 6-digit code. Type the code here. (Not there? Check spam or Promotions.)",
    badCode: "Wrong or expired code. Check the email and type it again (or /cancel to start over).",
    used: "This email, phone or account already has a free plan. Sign in to the dashboard with your email:",
    wait: "Too many codes right now. Wait a few minutes and tap /free again.",
    done: "🎉 Done, {name}! Your free account is ready and Telegram is linked to it (you'll get the alerts here).\n\nNext steps:\n1. Sign in to the dashboard with your email.\n2. Download the robot in Downloads and put it on the MT4 of account {login}.\n3. Pick the strategy in Ai X Strategies.",
    open: "🔐 Open the dashboard",
    cancel: "Sign-up cancelled. Tap /free whenever you want.",
    error: "Something went wrong here. Try again in a few minutes or talk to me.",
  },
  es: {
    start: "🎁 Crear cuenta gratis aquí",
    email: "Vamos a crear tu cuenta gratis (sin plazo, en una cuenta demo). 1/4 - ¿Cuál es tu email? Con él entras al panel.",
    badEmail: "Ese email no parece correcto. Envíalo de nuevo, por favor (ej.: nombre@gmail.com).",
    phone: "2/4 - Ahora tu celular con WhatsApp. Toca el botón de abajo o escríbelo con el código del país (ej.: +34 612 34 56 78).",
    badPhone: "No pude entender el número. Escríbelo con el código del país, ej.: +34 612 34 56 78.",
    share: "📱 Compartir mi celular",
    name: "¿Cuál es tu nombre completo (nombre y apellido)?",
    badName: "Necesito tu nombre y apellido, por favor.",
    mt4: "3/4 - ¿Cuál es el número de tu cuenta DEMO de MT4? (solo números, ej.: 74034980)",
    noDemo: "Todavía no tengo cuenta demo",
    howDemo: `Sin problema. Abre una cuenta DEMO de MT4 en un bróker (Exness con nuestro enlace te da descuento después: ${EX.link}). Elige MT4, tipo Raw Spread, y envíame aquí el número de la cuenta.`,
    badMt4: "El número de la cuenta tiene solo números (de 4 a 12). Envíalo de nuevo, por favor.",
    sent: "4/4 - Te envié un código de 6 números al email. Escribe el código aquí. (¿No llegó? Revisa spam o Promociones.)",
    badCode: "Código incorrecto o vencido. Revisa el email y escríbelo de nuevo (o /cancelar para empezar de nuevo).",
    used: "Ese email, celular o cuenta ya tiene plan gratis. Entra al panel con tu email:",
    wait: "Envié muchos códigos ahora. Espera unos minutos y toca /gratis de nuevo.",
    done: "🎉 ¡Listo, {name}! Tu cuenta gratis está creada y Telegram quedó vinculado a tu registro (recibirás los avisos por aquí).\n\nPróximos pasos:\n1. Entra al panel con tu email.\n2. Descarga el robot en Descargas y ponlo en el MT4 de la cuenta {login}.\n3. Elige la estrategia en Ai X Estrategias.",
    open: "🔐 Entrar al panel",
    cancel: "Registro cancelado. Cuando quieras, toca /gratis.",
    error: "Algo salió mal aquí. Inténtalo de nuevo en unos minutos o habla conmigo.",
  },
};
async function flowOf(chat: number): Promise<Flow | null> {
  const all = (await getSetting("tg_flow")) ?? {};
  const f = all[String(chat)] as Flow | undefined;
  return f && Date.now() - f.at < 2 * 3600_000 ? f : null;
}
async function setFlow(chat: number, f: Flow | null) {
  const all = { ...((await getSetting("tg_flow")) ?? {}) } as Record<string, Flow>;
  if (f) all[String(chat)] = { ...f, at: Date.now() };
  else delete all[String(chat)];
  // limpa os abandonados (mais de 2 h)
  for (const [k, v] of Object.entries(all)) if (Date.now() - v.at > 2 * 3600_000) delete all[k];
  await setSetting("tg_flow", all as never);
}
const send = (token: string, chat: number, text: string, extra: Record<string, unknown> = {}) => tgCall(token, "sendMessage", { chat_id: chat, text, ...extra });

export async function startSignup(token: string, chat: number, lang: Lang) {
  const [linked] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.tgChat, String(chat)));
  if (linked) {
    await send(token, chat, SIGNUP[lang].used, { reply_markup: { inline_keyboard: [[{ text: SIGNUP[lang].open, url: `${SITE}/${lang}/login` }]] } });
    return;
  }
  await setFlow(chat, { step: "email", lang, at: Date.now() });
  await send(token, chat, SIGNUP[lang].email, { reply_markup: { remove_keyboard: true } });
}

// mensagem de quem está no meio do cadastro; true = tratou (não vai pro quadro do Atendimento)
export async function signupMessage(token: string, chat: number, m: { text?: string; contact?: { phone_number: string; user_id?: number }; from?: { first_name?: string; last_name?: string } }): Promise<boolean> {
  const f = await flowOf(chat);
  if (!f) return false;
  const T = SIGNUP[f.lang];
  const text = (m.text ?? "").trim();
  if (/^\/(cancelar|cancel)\b/i.test(text)) {
    await setFlow(chat, null);
    await send(token, chat, T.cancel, { reply_markup: { remove_keyboard: true } });
    return true;
  }
  if (text.startsWith("/")) return false; // outro comando: deixa o bot tratar (o cadastro continua guardado)
  const { EMAIL_RE, isPlaceholderEmail, normalizeEmail, findOrCreateUser, verifyLoginCode } = await import("@/lib/auth");
  const { normalizePhone } = await import("@/lib/phone");
  const { cleanName, isValidFullName } = await import("@/lib/names");
  const { allow } = await import("@/lib/rate-limit");
  try {
    if (f.step === "email") {
      const email = normalizeEmail(text);
      if (!EMAIL_RE.test(email) || isPlaceholderEmail(email)) { await send(token, chat, T.badEmail); return true; }
      await setFlow(chat, { ...f, step: "phone", email });
      await send(token, chat, T.phone, { reply_markup: { keyboard: [[{ text: T.share, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
      return true;
    }
    if (f.step === "phone") {
      const raw = m.contact && (!m.contact.user_id || m.contact.user_id === chat) ? (m.contact.phone_number.startsWith("+") ? m.contact.phone_number : `+${m.contact.phone_number}`) : text;
      const phone = normalizePhone(raw);
      if (!phone) { await send(token, chat, T.badPhone); return true; }
      const full = cleanName([m.from?.first_name, m.from?.last_name].filter(Boolean).join(" "));
      if (isValidFullName(full)) {
        await setFlow(chat, { ...f, step: "mt4", phone, name: full });
        await send(token, chat, T.mt4, { reply_markup: { inline_keyboard: [[{ text: T.noDemo, callback_data: "signup:nodemo" }]] } });
      } else {
        await setFlow(chat, { ...f, step: "name", phone });
        await send(token, chat, T.name, { reply_markup: { remove_keyboard: true } });
      }
      return true;
    }
    if (f.step === "name") {
      const name = cleanName(text);
      if (!isValidFullName(name)) { await send(token, chat, T.badName); return true; }
      await setFlow(chat, { ...f, step: "mt4", name });
      await send(token, chat, T.mt4, { reply_markup: { inline_keyboard: [[{ text: T.noDemo, callback_data: "signup:nodemo" }]] } });
      return true;
    }
    if (f.step === "mt4") {
      const login = text.replace(/\D/g, "");
      if (!/^\d{4,12}$/.test(login)) { await send(token, chat, T.badMt4); return true; }
      const { trialBlockedBy } = await import("@/lib/trial");
      if (await trialBlockedBy({ email: f.email!, phone: f.phone!, login })) {
        await setFlow(chat, null);
        await send(token, chat, T.used, { reply_markup: { inline_keyboard: [[{ text: T.open, url: `${SITE}/${f.lang}/login` }]] } });
        return true;
      }
      if (!allow(`tg-trial:${chat}`, 4, 24 * 3_600_000) || !allow(`trial-email:${f.email}`, 4, 24 * 3_600_000)) { await send(token, chat, T.wait); return true; }
      const country = countryName(f.phone!, f.lang);
      await findOrCreateUser(f.email!, { name: f.name, country, phone: f.phone, fillOnly: true, track: true });
      const { sendLoginCode } = await import("@/lib/login-code");
      const sent = await sendLoginCode(f.email!, f.lang);
      if (!sent.ok) { await send(token, chat, T.wait); return true; }
      await setFlow(chat, { ...f, step: "code", login });
      await send(token, chat, T.sent);
      return true;
    }
    if (f.step === "code") {
      const code = text.replace(/\D/g, "");
      if (!/^\d{6}$/.test(code) || !(await verifyLoginCode(f.email!, code))) { await send(token, chat, T.badCode); return true; }
      const { trialBlockedBy, createFreeTrial } = await import("@/lib/trial");
      if (await trialBlockedBy({ email: f.email!, phone: f.phone!, login: f.login! })) {
        await setFlow(chat, null);
        await send(token, chat, T.used, { reply_markup: { inline_keyboard: [[{ text: T.open, url: `${SITE}/${f.lang}/login` }]] } });
        return true;
      }
      const user = await findOrCreateUser(f.email!, { name: f.name, country: countryName(f.phone!, f.lang), phone: f.phone, fillOnly: true });
      await createFreeTrial(user.id, f.login!);
      await linkChat(user.id, chat);
      const { linkLead } = await import("@/lib/tg-funnel");
      await linkLead(chat, user.id, true);
      const { recordActivity } = await import("@/lib/activity");
      await recordActivity("trial", user, `Plano grátis pelo Telegram · conta ${f.login}`);
      await setFlow(chat, null);
      const first = (f.name ?? "").split(/\s+/)[0];
      await send(token, chat, T.done.replace("{name}", first).replace("{login}", f.login!), { reply_markup: { inline_keyboard: [[{ text: T.open, url: `${SITE}/${f.lang}/login?utm_source=telegram_bot` }]] } });
      return true;
    }
  } catch (e) {
    console.error("tg signup", e);
    await send(token, chat, T.error);
    return true;
  }
  return false;
}
function countryName(phone: string, lang: Lang) {
  // país pelo número (o cadastro do site guarda o nome do país)
  try {
    const cc = parsePhoneNumberFromString(phone)?.country;
    return cc ? (new Intl.DisplayNames([lang], { type: "region" }).of(cc) ?? cc) : "";
  } catch {
    return "";
  }
}

// ======================================================================= 3. CONECTAR TELEGRAM AO CADASTRO
// link do Perfil: t.me/AiXTradeXBot?start=L<id sem traços><assinatura> (até 64 letras/números, regra do Telegram)
const linkKey = () => `aix-tglink:${process.env.SETTINGS_KEY || process.env.LICENSE_SECRET || ""}`;
const linkSig = (id: string) => createHmac("sha256", linkKey()).update(id).digest("hex").slice(0, 20);
export const telegramLinkUrl = (userId: string) => `https://t.me/${BOT}?start=L${userId.replace(/-/g, "")}${linkSig(userId.replace(/-/g, ""))}`;
async function linkChat(userId: string, chat: number) {
  await db().update(schema.users).set({ tgChat: null }).where(and(eq(schema.users.tgChat, String(chat))));
  await db().update(schema.users).set({ tgChat: String(chat), tgNotify: true }).where(eq(schema.users.id, userId));
}
const LINKED: Record<Lang, { ok: string; bad: string }> = {
  pt: { ok: "✅ Pronto, {name}! O seu Telegram está ligado à sua conta da Ai X TradeX. Os avisos (sinais, alvos, meta do dia, robô parado, plano vencendo) chegam por aqui. Dá pra desligar no Perfil do painel.", bad: "Esse link venceu ou está errado. Abra de novo pelo botão \"Conectar Telegram\" no Perfil do painel." },
  en: { ok: "✅ Done, {name}! Your Telegram is linked to your Ai X TradeX account. Alerts (signals, targets, daily goal, robot stopped, plan expiring) arrive here. You can turn them off in the dashboard Profile.", bad: "This link expired or is wrong. Open it again from the \"Connect Telegram\" button in the dashboard Profile." },
  es: { ok: "✅ ¡Listo, {name}! Tu Telegram quedó vinculado a tu cuenta de Ai X TradeX. Los avisos (señales, objetivos, meta del día, robot detenido, plan por vencer) llegan por aquí. Puedes apagarlos en el Perfil del panel.", bad: "Este enlace venció o es incorrecto. Ábrelo de nuevo desde el botón \"Conectar Telegram\" en el Perfil del panel." },
};
export async function linkFromStart(token: string, chat: number, payload: string, lang: Lang) {
  const m = /^L([0-9a-f]{32})([0-9a-f]{20})$/.exec(payload);
  const ok = m && m[2].length === linkSig(m[1]).length && timingSafeEqual(Buffer.from(m[2]), Buffer.from(linkSig(m[1])));
  if (!m || !ok) { await send(token, chat, LINKED[lang].bad); return; }
  const id = `${m[1].slice(0, 8)}-${m[1].slice(8, 12)}-${m[1].slice(12, 16)}-${m[1].slice(16, 20)}-${m[1].slice(20)}`;
  const [u] = await db().select({ id: schema.users.id, name: schema.users.name, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, id));
  if (!u) { await send(token, chat, LINKED[lang].bad); return; }
  await linkChat(u.id, chat);
  const { linkLead } = await import("@/lib/tg-funnel");
  await linkLead(chat, u.id, false);
  // a conversa do Atendimento desse chat passa a mostrar o cliente
  await db().update(schema.conversations).set({ userId: u.id, email: u.email }).where(and(eq(schema.conversations.channel, "telegram"), eq(schema.conversations.externalId, String(chat))));
  await logEvent("sistema", "tg.link", `${u.email} ligou o Telegram`);
  await send(token, chat, LINKED[lang].ok.replace("{name}", (u.name ?? "").split(/\s+/)[0] || ""), { reply_markup: { inline_keyboard: [[{ text: "📊 Dashboard", url: `${SITE}/${lang}/account` }]] } });
}

// ======================================================================= 4. AVISOS PELO TELEGRAM (os mesmos do sininho)
export async function tgNotifyUser(userId: string, items: { title: string; body: string; url: string }[]) {
  if (!items.length) return;
  const [u] = await db().select({ chat: schema.users.tgChat, on: schema.users.tgNotify }).from(schema.users).where(eq(schema.users.id, userId));
  if (!u?.chat || !u.on) return;
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return;
  for (const n of items.slice(0, 3)) {
    const r = await send(token, Number(u.chat), `${n.title}\n${n.body}`, { reply_markup: { inline_keyboard: [[{ text: "🔗 Abrir / Open", url: `${SITE}${n.url}` }]] }, disable_web_page_preview: true });
    // bloqueou o bot = desliga os avisos (não insiste)
    if (!r.ok && /blocked|deactivated|not found/i.test(r.description ?? "")) {
      await db().update(schema.users).set({ tgNotify: false }).where(eq(schema.users.id, userId));
      return;
    }
  }
}

// ======================================================================= 5. RECUPERAR PEDIDO NÃO PAGO (rotina de cada minuto)
const PAY: Record<Lang, { text: string; pay: string; help: string }> = {
  pt: { text: "👋 O seu pedido {code} (US$ {amount}) está esperando o pagamento. Ficou alguma dúvida? O valor exato e o endereço estão no painel - e a licença libera sozinha quando o pagamento cai.", pay: "💳 Ver o pedido e pagar", help: "✍️ Tirar uma dúvida" },
  en: { text: "👋 Your order {code} (US$ {amount}) is waiting for payment. Any questions? The exact amount and the address are in the dashboard - and the license unlocks by itself when the payment arrives.", pay: "💳 See the order and pay", help: "✍️ Ask a question" },
  es: { text: "👋 Tu pedido {code} (US$ {amount}) está esperando el pago. ¿Te quedó alguna duda? El valor exacto y la dirección están en el panel - y la licencia se libera sola cuando llega el pago.", pay: "💳 Ver el pedido y pagar", help: "✍️ Hacer una pregunta" },
};
// onlyUserId: só os pedidos deste cliente (teste)
export async function runTgRecovery(opts: { onlyUserId?: string } = {}) {
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return 0;
  const rows = await db()
    .select({ order: schema.orders, chat: schema.users.tgChat, userId: schema.users.id })
    .from(schema.orders)
    .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
    .where(and(eq(schema.orders.status, "pending"), isNotNull(schema.users.tgChat), opts.onlyUserId ? eq(schema.users.id, opts.onlyUserId) : undefined, lt(schema.orders.createdAt, new Date(Date.now() - 60 * 60_000)), gte(schema.orders.createdAt, new Date(Date.now() - 20 * 3600_000))))
    .limit(10);
  let sent = 0;
  for (const r of rows) {
    const key = `tgpay:${r.order.id}`;
    const marked = await db().insert(schema.contactLog).values({ userId: r.userId, channel: "telegram", kind: "tgpay", key, by: "auto", note: `pedido ${r.order.code} sem pagamento` }).onConflictDoNothing().returning({ id: schema.contactLog.id });
    if (!marked.length) continue;
    const lang = (["pt", "en", "es"].includes(r.order.locale ?? "") ? r.order.locale : "en") as Lang;
    const t = PAY[lang];
    await send(token, Number(r.chat), t.text.replace("{code}", r.order.code).replace("{amount}", Number(r.order.payAmount ?? r.order.amountUsd).toFixed(2)), {
      reply_markup: { inline_keyboard: [[{ text: t.pay, url: `${SITE}/${lang}/account/orders` }], [{ text: t.help, callback_data: "human" }]] },
    });
    sent++;
  }
  return sent;
}

// ======================================================================= 6. FUNIL DO QUADRO (Atendimento)
const FUNNEL: Record<Lang, { ack: string; follow: string }> = {
  pt: { ack: "👍 Recebi a sua mensagem! Eu (Alesson) respondo pessoalmente em até 12 h. Enquanto isso, talvez a resposta já esteja aqui:", follow: "Oi! Conseguiu resolver? Se ficou alguma dúvida, é só responder aqui que eu continuo com você. 🙂" },
  en: { ack: "👍 Got your message! I (Alesson) reply personally within 12 h. Meanwhile, the answer may already be here:", follow: "Hi! Did it work out? If anything is still unclear, just reply here and I'll keep helping. 🙂" },
  es: { ack: "👍 ¡Recibí tu mensaje! Yo (Alesson) respondo personalmente en hasta 12 h. Mientras tanto, quizás la respuesta ya esté aquí:", follow: "¡Hola! ¿Pudiste resolverlo? Si quedó alguna duda, responde aquí y sigo contigo. 🙂" },
};
// onlyConversationId: só esta conversa (teste)
export async function runTgFunnel(opts: { onlyConversationId?: number } = {}) {
  const cfg = (await getSetting("telegram_bot")) ?? {};
  if (cfg.funnel === false) return;
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return;
  const convs = await db()
    .select()
    .from(schema.conversations)
    .where(and(eq(schema.conversations.channel, "telegram"), opts.onlyConversationId ? eq(schema.conversations.id, opts.onlyConversationId) : undefined, inArray(schema.conversations.status, ["new", "pending", "answered"]), gte(schema.conversations.lastAt, new Date(Date.now() - 6 * 86_400_000))))
    .limit(100);
  for (const c of convs) {
    const msgs = await db().select().from(schema.messages).where(eq(schema.messages.conversationId, c.id)).orderBy(desc(schema.messages.createdAt)).limit(6);
    const last = msgs[0];
    if (!last) continue;
    const lang = (["pt", "en", "es"].includes(c.lang ?? "") ? c.lang : "en") as Lang;
    const age = Date.now() - last.createdAt.getTime();
    // (a) o cliente escreveu e ninguém respondeu em 10 min: "recebi" + dúvidas (no máximo 1 a cada 12 h)
    if (last.direction === "in" && age > 10 * 60_000 && age < 12 * 3600_000) {
      const ackRecent = msgs.some((x) => x.direction === "bot" && x.text.startsWith(FUNNEL[lang].ack.slice(0, 20)) && Date.now() - x.createdAt.getTime() < 12 * 3600_000);
      if (!ackRecent) {
        const r = await send(token, Number(c.externalId), FUNNEL[lang].ack, { reply_markup: faqMenu(lang).reply_markup });
        if (r.ok) await db().insert(schema.messages).values({ conversationId: c.id, direction: "bot", text: FUNNEL[lang].ack });
      }
      continue;
    }
    // (b) você respondeu e o cliente sumiu 24 h: "conseguiu resolver?" (uma vez)
    if (c.status === "answered" && last.direction === "out" && age > 24 * 3600_000) {
      const r = await send(token, Number(c.externalId), FUNNEL[lang].follow);
      if (r.ok) await db().insert(schema.messages).values({ conversationId: c.id, direction: "bot", text: FUNNEL[lang].follow });
      continue;
    }
    // (c) perguntou "conseguiu resolver?" e 48 h sem resposta: vai pra Resolvidas
    if (c.status === "answered" && last.direction === "bot" && last.text === FUNNEL[lang].follow && age > 48 * 3600_000) {
      await db().update(schema.conversations).set({ status: "done" }).where(eq(schema.conversations.id, c.id));
    }
  }
}

// ======================================================================= 7. MENSAGEM EM MASSA
export type Audience = "all" | "pt" | "en" | "es" | "linked" | "free" | "nobot" | "expiring";
export const AUDIENCE_LABEL: Record<Audience, string> = {
  all: "Todos que falaram com o bot",
  pt: "Só quem fala português",
  en: "Só quem fala inglês",
  es: "Só quem fala espanhol",
  linked: "Clientes com o Telegram ligado ao cadastro",
  free: "Clientes do plano Grátis (Telegram ligado)",
  nobot: "Clientes sem o robô conectado (Telegram ligado)",
  expiring: "Plano vencendo em até 7 dias (Telegram ligado)",
};
type Target = { chat: string; lang: Lang };
export async function broadcastTargets(aud: Audience): Promise<Target[]> {
  const langMap = (await getSetting("tg_lang")) ?? {};
  const convs = await db().select({ chat: schema.conversations.externalId, lang: schema.conversations.lang }).from(schema.conversations).where(eq(schema.conversations.channel, "telegram"));
  const users = await db().select({ id: schema.users.id, chat: schema.users.tgChat }).from(schema.users).where(isNotNull(schema.users.tgChat));
  const byChat = new Map<string, Target>();
  const lg = (chat: string, fallback?: string | null): Lang => (langMap[chat] ?? (["pt", "en", "es"].includes(fallback ?? "") ? fallback : "en")) as Lang;
  if (["all", "pt", "en", "es"].includes(aud)) {
    for (const k of Object.keys(langMap)) byChat.set(k, { chat: k, lang: lg(k) });
    for (const c of convs) byChat.set(c.chat, { chat: c.chat, lang: lg(c.chat, c.lang) });
    for (const u of users) if (u.chat && !byChat.has(u.chat)) byChat.set(u.chat, { chat: u.chat, lang: lg(u.chat) });
    const all = [...byChat.values()].filter((t) => /^\d+$/.test(t.chat) && !t.chat.startsWith("999000"));
    return aud === "all" ? all : all.filter((t) => t.lang === aud);
  }
  let ids = users.map((u) => u.id);
  if (aud === "free" || aud === "expiring") {
    const lics = ids.length ? await db().select().from(schema.licenses).where(inArray(schema.licenses.userId, ids)) : [];
    const now = Date.now();
    ids = ids.filter((id) => {
      const mine = lics.filter((l) => l.userId === id && l.status === "active" && (!l.expiresAt || l.expiresAt.getTime() > now));
      if (aud === "free") return mine.length > 0 && mine.every((l) => l.freeTrial);
      return mine.some((l) => l.expiresAt && l.expiresAt.getTime() - now < 7 * 86_400_000);
    });
  }
  if (aud === "nobot") {
    const live = ids.length
      ? await db().execute<{ user_id: string }>(sql`select distinct l.user_id::text from licenses l join license_accounts a on a.license_id = l.id join account_stats s on s.login = a.login where s.reported_at > now() - interval '2 days'`)
      : [];
    const on = new Set(live.map((r) => r.user_id));
    ids = ids.filter((id) => !on.has(id));
  }
  return users.filter((u) => u.chat && ids.includes(u.id)).map((u) => ({ chat: u.chat!, lang: lg(u.chat!) }));
}
export async function sendBroadcast(aud: Audience, text: Partial<Record<Lang, string>>, by: string) {
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return { sent: 0, failed: 0, skipped: 0 };
  const targets = await broadcastTargets(aud);
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const t of targets) {
    const msg = (text[t.lang] ?? "").trim() || (text.en ?? "").trim() || (text.pt ?? "").trim();
    if (!msg) {
      skipped++;
      continue;
    }
    const r = await send(token, Number(t.chat), msg, { disable_web_page_preview: false });
    if (r.ok) sent++;
    else failed++;
    await new Promise((res) => setTimeout(res, 60)); // bem abaixo do limite do Telegram (30 por segundo)
  }
  await logEvent(by, "tg.broadcast", `Mensagem em massa (${AUDIENCE_LABEL[aud]}): ${sent} enviadas, ${failed} falharam, ${skipped} sem texto no idioma`);
  return { sent, failed, skipped };
}

// ======================================================================= RESPOSTAS PRONTAS (Atendimento)
export const QUICK_REPLIES: { key: string; label: string; text: Record<Lang, string> }[] = [
  { key: "install", label: "Como instalar o robô", text: { pt: FAQ.pt.a.install, en: FAQ.en.a.install, es: FAQ.es.a.install } },
  {
    key: "webrequest",
    label: "Robô não conecta (WebRequest)",
    text: {
      pt: "O robô precisa de licença pra conectar: no MT4 vá em Ferramentas → Opções → Expert Advisors, marque \"Permitir WebRequest\" e adicione https://license.aixtradex.com. Depois tire o robô do gráfico e coloque de novo, com o AutoTrading ligado (verde). Se continuar, me mande um print da aba Experts.",
      en: "The robot needs the license to connect: in MT4 go to Tools → Options → Expert Advisors, tick \"Allow WebRequest\" and add https://license.aixtradex.com. Then remove the robot from the chart and put it back, with AutoTrading on (green). If it keeps happening, send me a screenshot of the Experts tab.",
      es: "El robot necesita la licencia para conectar: en MT4 ve a Herramientas → Opciones → Asesores Expertos, marca \"Permitir WebRequest\" y agrega https://license.aixtradex.com. Luego quita el robot del gráfico y ponlo de nuevo, con AutoTrading activado (verde). Si sigue, mándame una captura de la pestaña Expertos.",
    },
  },
  { key: "demo", label: "Começar grátis (demo)", text: { pt: `${FAQ.pt.a.demo}\n${SITE}/pt/trial`, en: `${FAQ.en.a.demo}\n${SITE}/en/trial`, es: `${FAQ.es.a.demo}\n${SITE}/es/trial` } },
  { key: "plans", label: "Planos e preços", text: { pt: `${FAQ.pt.a.plans}\n${SITE}/pt/account/plans`, en: `${FAQ.en.a.plans}\n${SITE}/en/account/plans`, es: `${FAQ.es.a.plans}\n${SITE}/es/account/plans` } },
  { key: "pay", label: "Como pagar (USDT/USDC)", text: { pt: FAQ.pt.a.pay, en: FAQ.en.a.pay, es: FAQ.es.a.pay } },
  {
    key: "exness",
    label: "Desconto Exness (trocar IB)",
    text: {
      pt: `Pra ter 20% de desconto todo mês (e o Ai X Cloud grátis), a sua conta Exness precisa estar no nosso código de parceiro. No chat da Exness (Ajuda → Fale conosco) escreva: "Quero mudar o meu parceiro (IB) para o código ${EX.ibCode}". Ou abra uma conta nova pelo nosso link: ${EX.link}`,
      en: `To get 20% off every month (and free Ai X Cloud), your Exness account must be under our partner code. In the Exness chat (Help → Contact us) write: "I want to change my partner (IB) to the code ${EX.ibCode}". Or open a new account through our link: ${EX.link}`,
      es: `Para tener 20% de descuento cada mes (y el Ai X Cloud gratis), tu cuenta Exness debe estar en nuestro código de socio. En el chat de Exness (Ayuda → Contáctanos) escribe: "Quiero cambiar mi socio (IB) al código ${EX.ibCode}". O abre una cuenta nueva con nuestro enlace: ${EX.link}`,
    },
  },
  { key: "cloud", label: "Ai X Cloud", text: { pt: `${FAQ.pt.a.cloud}\n${SITE}/pt/account/cloud`, en: `${FAQ.en.a.cloud}\n${SITE}/en/account/cloud`, es: `${FAQ.es.a.cloud}\n${SITE}/es/account/cloud` } },
  { key: "signals", label: "Sala de sinais", text: { pt: FAQ.pt.a.signals, en: FAQ.en.a.signals, es: FAQ.es.a.signals } },
  {
    key: "print",
    label: "Pedir um print",
    text: {
      pt: "Me manda um print da tela do MT4 (o gráfico com o robô e a aba Experts embaixo) que eu já te digo o que fazer.",
      en: "Send me a screenshot of the MT4 screen (the chart with the robot and the Experts tab below) and I'll tell you what to do.",
      es: "Mándame una captura de la pantalla de MT4 (el gráfico con el robot y la pestaña Expertos abajo) y te digo qué hacer.",
    },
  },
  {
    key: "thanks",
    label: "Resolvido / obrigado",
    text: { pt: "Que bom que deu certo! Qualquer coisa, é só chamar aqui. Bons trades! 🚀", en: "Glad it worked! Anything else, just message me here. Good trades! 🚀", es: "¡Qué bueno que funcionó! Cualquier cosa, escríbeme aquí. ¡Buenos trades! 🚀" },
  },
];

// ======================================================================= roteador dos botões do bot (chamado pelo inbox.ts)
export async function tgCallback(token: string, chat: number, data: string, lang: Lang): Promise<boolean> {
  if (data === "faq") { await send(token, chat, faqMenu(lang).text, { reply_markup: faqMenu(lang).reply_markup }); return true; }
  const fk = /^faq:(\w+)$/.exec(data)?.[1] as FaqKey | undefined;
  if (fk && FAQ_KEYS.includes(fk)) {
    const a = faqAnswer(lang, fk);
    await send(token, chat, a.text, { reply_markup: a.reply_markup, disable_web_page_preview: true });
    return true;
  }
  if (data === "signup") { await startSignup(token, chat, lang); return true; }
  if (data === "signup:nodemo") { await send(token, chat, SIGNUP[lang].howDemo, { disable_web_page_preview: true }); return true; }
  if (data === "human") {
    const t = { pt: "✍️ Escreva a sua dúvida numa mensagem só (pode mandar print). Eu respondo pessoalmente aqui mesmo.", en: "✍️ Write your question in one message (screenshots welcome). I'll answer personally right here.", es: "✍️ Escribe tu duda en un solo mensaje (puedes mandar captura). Respondo personalmente aquí mismo." };
    { await send(token, chat, t[lang]); return true; }
  }
  return false;
}
export { SIGNUP as TG_SIGNUP_TEXT };
