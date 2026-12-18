import "server-only";
import { customerLang } from "@/lib/tg-lang";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { TgGroupSettings, TgRights } from "@/lib/db/schema";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import { botToken, tg } from "@/lib/inbox";
import { trackLead } from "@/lib/tg-funnel";
import { userByTgUsername } from "@/lib/tg-link";

// 18/12 (Alesson: "gerenciar o grupo de clientes e o grupo aberto também, aquele de +4k membros"): o bot como ADMINISTRADOR
// dos grupos. Aberto (@AiXTradeX) = conversão: boas-vindas com o botão do bot, entrada por aprovação com mensagem no privado,
// limpeza (avisos de entrou/saiu, links de quem não é admin), comandos /resultado /sinais /gratis /planos e respostas das
// perguntas mais comuns. Clientes (privado) = entrada só com plano pago ativo e Telegram ligado ao cadastro; plano venceu =
// sai sozinho (só quem entrou pela licença - os membros antigos do grupo não são mexidos).
type Lang = "pt" | "en" | "es";
const SITE = "https://app.aixtradex.com";
const BOT = "AiXTradeXBot";
const OPEN_USERNAME = "aixtradex"; // grupo aberto (o Alesson confirmou em 18/12: t.me/AiXTradeX)
const DEFAULTS: TgGroupSettings = { posts: true, clean: true, antiLink: true, welcome: true, approve: true, faq: true, polls: true };
export const settingsOf = (g: { settings: TgGroupSettings | null }) => ({ ...DEFAULTS, ...(g.settings ?? {}) });

type TgUser = { id: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string; language_code?: string };
type TgChat = { id: number; type: string; title?: string; username?: string; is_forum?: boolean };
type ChatMember = { status: string; user: TgUser; can_post_messages?: boolean; can_delete_messages?: boolean; can_restrict_members?: boolean; can_invite_users?: boolean; can_pin_messages?: boolean; can_manage_topics?: boolean };
export type TgGroupMessage = {
  message_id: number;
  chat: TgChat;
  from?: TgUser;
  sender_chat?: { id: number };
  is_automatic_forward?: boolean;
  text?: string;
  caption?: string;
  entities?: { type: string }[];
  caption_entities?: { type: string }[];
  new_chat_members?: TgUser[];
  left_chat_member?: TgUser;
  forward_origin?: unknown;
  message_thread_id?: number;
};
export type MemberUpdate = { chat: TgChat; from: TgUser; date: number; old_chat_member: ChatMember; new_chat_member: ChatMember; invite_link?: { name?: string; invite_link?: string } };
export type JoinRequest = { chat: TgChat; from: TgUser; user_chat_id: number; date: number; invite_link?: { name?: string; invite_link?: string } };

const langOf = (code?: string): Lang => (code?.startsWith("pt") ? "pt" : code?.startsWith("es") ? "es" : "en");
const groupLang = (g: { lang: string }) => (["pt", "en", "es"].includes(g.lang) ? g.lang : "pt") as Lang;

// ---------------------------------------------------------------- cadastro do grupo
async function upsertGroup(chat: TgChat) {
  const id = String(chat.id);
  const [old] = await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.chatId, id));
  if (old) {
    if (old.title !== (chat.title ?? null) || old.username !== (chat.username ?? null) || old.isForum !== Boolean(chat.is_forum)) {
      await db().update(schema.tgGroups).set({ title: chat.title ?? old.title, username: chat.username ?? null, isForum: Boolean(chat.is_forum), type: chat.type, updatedAt: new Date() }).where(eq(schema.tgGroups.chatId, id));
    }
    return { ...old, title: chat.title ?? old.title };
  }
  const role = chat.username?.toLowerCase() === OPEN_USERNAME ? "open" : null;
  const [row] = await db()
    .insert(schema.tgGroups)
    .values({ chatId: id, title: chat.title ?? null, username: chat.username ?? null, type: chat.type, isForum: Boolean(chat.is_forum), role, settings: DEFAULTS })
    .onConflictDoNothing()
    .returning();
  await logEvent("sistema", "tg.group", `bot no grupo ${chat.title ?? id}`);
  // descobre as permissões do bot na hora
  void refreshGroup(id).catch(() => 0);
  return row ?? (await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.chatId, id)))[0];
}

const rightsOf = (m: ChatMember): TgRights => ({
  admin: m.status === "administrator" || m.status === "creator",
  post: m.status === "administrator" ? m.can_post_messages !== false : m.status === "member",
  delete: Boolean(m.can_delete_messages),
  ban: Boolean(m.can_restrict_members),
  invite: Boolean(m.can_invite_users),
  pin: Boolean(m.can_pin_messages),
  topics: Boolean(m.can_manage_topics),
});

// lê do Telegram: nome, membros, permissões do bot (botão "Atualizar" do admin e 1x por dia)
export async function refreshGroup(chatId: string) {
  const token = await botToken();
  if (!token) return { ok: false, error: "bot desligado" };
  const me = await tg<{ id: number }>(token, "getMe");
  const [chat, count, member] = await Promise.all([
    tg<TgChat & { join_by_request?: boolean }>(token, "getChat", { chat_id: chatId }),
    tg<number>(token, "getChatMemberCount", { chat_id: chatId }),
    tg<ChatMember>(token, "getChatMember", { chat_id: chatId, user_id: me.result?.id }),
  ]);
  if (!chat.ok) {
    await db().update(schema.tgGroups).set({ botStatus: "left", updatedAt: new Date() }).where(eq(schema.tgGroups.chatId, chatId));
    return { ok: false, error: chat.description ?? "grupo não encontrado" };
  }
  const members = typeof count.result === "number" ? count.result : null;
  await db()
    .update(schema.tgGroups)
    .set({ title: chat.result!.title ?? null, username: chat.result!.username ?? null, isForum: Boolean(chat.result!.is_forum), botStatus: member.result?.status ?? null, rights: member.result ? rightsOf(member.result) : null, ...(members != null ? { members, membersAt: new Date() } : {}), updatedAt: new Date() })
    .where(eq(schema.tgGroups.chatId, chatId));
  if (members != null) await dayRow(chatId, { members });
  return { ok: true, members, joinByRequest: Boolean(chat.result!.join_by_request) };
}

async function dayRow(chatId: string, v: { members?: number; join?: number; leave?: number }) {
  const day = new Date().toISOString().slice(0, 10);
  await db()
    .insert(schema.tgGroupDays)
    .values({ chatId, day, members: v.members ?? null, joins: v.join ?? 0, leaves: v.leave ?? 0 })
    .onConflictDoUpdate({
      target: [schema.tgGroupDays.chatId, schema.tgGroupDays.day],
      set: {
        members: v.members != null ? v.members : sql`${schema.tgGroupDays.members}`,
        joins: sql`${schema.tgGroupDays.joins} + ${v.join ?? 0}`,
        leaves: sql`${schema.tgGroupDays.leaves} + ${v.leave ?? 0}`,
      },
    });
}

// ---------------------------------------------------------------- o bot entrou/saiu/mudou de permissão
export async function onMyChatMember(u: MemberUpdate) {
  if (u.chat.type === "private") return;
  await upsertGroup(u.chat);
  await db().update(schema.tgGroups).set({ botStatus: u.new_chat_member.status, rights: rightsOf(u.new_chat_member), updatedAt: new Date() }).where(eq(schema.tgGroups.chatId, String(u.chat.id)));
  await logEvent("sistema", "tg.group", `${u.chat.title ?? u.chat.id}: bot ${u.new_chat_member.status}`);
}

// ---------------------------------------------------------------- membros entrando e saindo
const IN = new Set(["member", "administrator", "creator", "restricted"]);
export async function onChatMember(u: MemberUpdate) {
  if (u.chat.type === "private" || u.new_chat_member.user.is_bot) return;
  const g = await upsertGroup(u.chat);
  const was = IN.has(u.old_chat_member.status);
  const now = IN.has(u.new_chat_member.status);
  if (was === now) return;
  const user = u.new_chat_member.user;
  await memberMove(g, user, now, u.invite_link?.name ?? null);
}
async function memberMove(g: { chatId: string; role: string | null }, user: TgUser, joined: boolean, via: string | null) {
  const id = String(user.id);
  const uid = joined ? await userByTgUsername(user.username) : null; // 18/12: @ que o admin pôs na ficha
  await db()
    .insert(schema.tgMembers)
    .values({ chatId: g.chatId, tgUser: id, status: joined ? "member" : "left", firstName: user.first_name ?? null, username: user.username ?? null, via, userId: uid, joinedAt: joined ? new Date() : null, leftAt: joined ? null : new Date() })
    .onConflictDoUpdate({
      target: [schema.tgMembers.chatId, schema.tgMembers.tgUser],
      set: joined
        ? { status: "member", joinedAt: new Date(), leftAt: null, firstName: user.first_name ?? null, username: user.username ?? null, ...(via ? { via } : {}), ...(uid ? { userId: sql`coalesce(${schema.tgMembers.userId}, ${uid}::uuid)` } : {}), updatedAt: new Date() }
        : { status: "left", leftAt: new Date(), updatedAt: new Date() },
    });
  await dayRow(g.chatId, joined ? { join: 1 } : { leave: 1 });
  if (joined && g.role === "open") await trackLead(user, via ? `link:${via}` : "group", "join");
}

// ---------------------------------------------------------------- pedido de entrada (grupo com aprovação)
const JOIN: Record<Lang, { open: string; btn: string; ok: string; noLink: string; noPlan: string; link: string; plans: string }> = {
  pt: {
    open: "👋 Olá, {name}! O seu pedido pra entrar no grupo Ai X TradeX foi aprovado. Bem-vindo!\n\n🎁 Enquanto isso: dá pra começar GRÁTIS numa conta demo - o robô opera de verdade, sem risco. Toque abaixo que eu faço o seu cadastro aqui mesmo, em 1 minuto.",
    btn: "🎁 Começar grátis",
    ok: "✅ Pronto, {name}! Você entrou no grupo de clientes da Ai X TradeX.",
    noLink: "👋 Olá, {name}! O grupo de clientes é só pra quem tem plano pago ativo. Pra eu te reconhecer, ligue o seu Telegram ao cadastro: no painel, Perfil → Conectar Telegram. Depois peça pra entrar de novo.",
    noPlan: "👋 Olá, {name}! O grupo de clientes é só pra quem tem plano pago ativo (Start, Pro, VIP ou Vitalícia). Quando o seu plano estiver ativo, peça pra entrar de novo.",
    link: "🔗 Conectar Telegram",
    plans: "💳 Ver os planos",
  },
  en: {
    open: "👋 Hi {name}! Your request to join the Ai X TradeX group was approved. Welcome!\n\n🎁 Meanwhile: you can start FREE on a demo account - the robot really trades, with no risk. Tap below and I'll sign you up right here, in 1 minute.",
    btn: "🎁 Start free",
    ok: "✅ Done, {name}! You joined the Ai X TradeX clients group.",
    noLink: "👋 Hi {name}! The clients group is only for active paid plans. So I can recognize you, link your Telegram to your account: in the dashboard, Profile → Connect Telegram. Then ask to join again.",
    noPlan: "👋 Hi {name}! The clients group is only for active paid plans (Start, Pro, VIP or Lifetime). When your plan is active, ask to join again.",
    link: "🔗 Connect Telegram",
    plans: "💳 See the plans",
  },
  es: {
    open: "👋 ¡Hola, {name}! Tu solicitud para entrar al grupo Ai X TradeX fue aprobada. ¡Bienvenido!\n\n🎁 Mientras tanto: puedes empezar GRATIS en una cuenta demo - el robot opera de verdad, sin riesgo. Toca abajo y te registro aquí mismo, en 1 minuto.",
    btn: "🎁 Empezar gratis",
    ok: "✅ ¡Listo, {name}! Entraste al grupo de clientes de Ai X TradeX.",
    noLink: "👋 ¡Hola, {name}! El grupo de clientes es solo para planes pagos activos. Para reconocerte, vincula tu Telegram a tu registro: en el panel, Perfil → Conectar Telegram. Después pide entrar de nuevo.",
    noPlan: "👋 ¡Hola, {name}! El grupo de clientes es solo para planes pagos activos (Start, Pro, VIP o Vitalicia). Cuando tu plan esté activo, pide entrar de nuevo.",
    link: "🔗 Conectar Telegram",
    plans: "💳 Ver los planes",
  },
};
const fill = (s: string, name: string) => s.replace(/,?\s*\{name\}/, name ? (s.includes(", {name}") ? `, ${name}` : ` ${name}`) : "").replace(/\s+!/g, "!");

// plano pago ativo do cadastro ligado a esse Telegram
// 18/12: ou o cadastro cujo @ do Telegram o admin pôs na ficha (lib/tg-link.ts)
async function paidUserOf(tgUser: number, username?: string) {
  const [byChat] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.tgChat, String(tgUser)));
  const byName = byChat ? null : await userByTgUsername(username);
  const u = byChat ?? (byName ? { id: byName } : null);
  if (!u) return { user: null, paid: false };
  const { userTier } = await import("@/lib/entitlements");
  const tier = await userTier({ id: u.id });
  return { user: u.id, paid: Boolean(tier && tier !== "free") };
}

export async function onJoinRequest(r: JoinRequest) {
  const g = await upsertGroup(r.chat);
  const token = await botToken();
  if (!token || !g) return;
  // 18/12: cliente cadastrado = idioma do cadastro; senão o idioma do aplicativo Telegram
  const lang = ((await customerLang({ tgUser: r.from.id, username: r.from.username })) ?? langOf(r.from.language_code)) as Lang;
  const J = JOIN[lang];
  const name = (r.from.first_name ?? "").trim().slice(0, 40);
  const via = r.invite_link?.name ?? null;
  if (g.role === "clients") {
    const { user, paid } = await paidUserOf(r.from.id, r.from.username);
    if (!user || !paid) {
      await tg(token, "sendMessage", { chat_id: r.user_chat_id, text: fill(user ? J.noPlan : J.noLink, name), reply_markup: { inline_keyboard: [[user ? { text: J.plans, url: `${SITE}/${lang}/account/plans` } : { text: J.link, url: `${SITE}/${lang}/account/profile` }]] } });
      await tg(token, "declineChatJoinRequest", { chat_id: g.chatId, user_id: r.from.id });
      return;
    }
    await tg(token, "approveChatJoinRequest", { chat_id: g.chatId, user_id: r.from.id });
    await db()
      .insert(schema.tgMembers)
      .values({ chatId: g.chatId, tgUser: String(r.from.id), status: "member", firstName: r.from.first_name ?? null, username: r.from.username ?? null, via: via ?? "license", byLicense: true, userId: user, joinedAt: new Date() })
      .onConflictDoUpdate({ target: [schema.tgMembers.chatId, schema.tgMembers.tgUser], set: { status: "member", byLicense: true, userId: user, joinedAt: new Date(), leftAt: null, updatedAt: new Date() } });
    await tg(token, "sendMessage", { chat_id: r.user_chat_id, text: fill(J.ok, name) });
    return;
  }
  // grupo aberto: manda a mensagem no privado ANTES de aprovar (o Telegram só deixa enquanto o pedido está aberto) e aprova
  if (settingsOf(g).approve === false) return; // o Alesson aprova na mão
  await tg(token, "sendMessage", { chat_id: r.user_chat_id, text: fill(J.open, name), reply_markup: { inline_keyboard: [[{ text: J.btn, url: `https://t.me/${BOT}?start=gj` }]] } });
  await tg(token, "approveChatJoinRequest", { chat_id: g.chatId, user_id: r.from.id });
  await trackLead(r.from, via ? `link:${via}` : "join", "join");
}

// ---------------------------------------------------------------- mensagens dentro do grupo
const adminsMemo = new Map<string, { at: number; ids: Set<number> }>();
async function adminIds(token: string, chatId: string) {
  const hit = adminsMemo.get(chatId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.ids;
  const r = await tg<{ user: { id: number } }[]>(token, "getChatAdministrators", { chat_id: chatId });
  const ids = new Set((r.result ?? []).map((a) => a.user.id));
  adminsMemo.set(chatId, { at: Date.now(), ids });
  return ids;
}

// links que podem (o nosso site, o bot, as corretoras parceiras)
const OK_LINK = /(aixtradex\.com|t\.me\/aixtradex|t\.me\/aixtradexbot|@aixtradex|exness|fpmarkets|tickmill|vantage)/i;
const LINKY = /(https?:\/\/|www\.|t\.me\/|telegram\.me\/|\b[a-z0-9-]+\.(com|net|io|org|me|xyz|top|link|site|online|club|info|biz|ru|cc)\b)/i;

const CMDS: Record<string, "results" | "signals" | "free" | "plans" | "help"> = {
  resultado: "results", resultados: "results", results: "results", result: "results",
  sinais: "signals", sinal: "signals", signals: "signals", senales: "signals", señales: "signals",
  gratis: "free", free: "free", start: "free", comecar: "free", empezar: "free",
  planos: "plans", plans: "plans", planes: "plans", precos: "plans", precio: "plans", prices: "plans", price: "plans",
  ajuda: "help", help: "help", ayuda: "help", duvidas: "help", faq: "help", dudas: "help",
};
const GCMD: Record<Lang, Record<"results" | "signals" | "free" | "plans" | "help", { text: string; btn: string; url: string }>> = {
  pt: {
    results: { text: "📊 Resultados reais, com as contas abertas e as perdas também:", btn: "📊 Ver os resultados", url: `${SITE}/pt/results?utm_source=telegram_group` },
    signals: { text: "📡 Sala Ai X Signals: entrada, stop e até 5 alvos. Placar ao vivo no site:", btn: "📡 Ver a sala", url: `${SITE}/pt/signals?utm_source=telegram_group` },
    free: { text: "🎁 Plano grátis sem prazo numa conta demo. O bot faz o seu cadastro no privado em 1 minuto:", btn: "🎁 Começar grátis", url: `https://t.me/${BOT}?start=gc` },
    plans: { text: "💳 Os planos e os preços ficam dentro do painel - e na 1ª semana o 1º mês sai mais barato. Comece pelo grátis no bot:", btn: "💳 Ver no bot", url: `https://t.me/${BOT}?start=gc` },
    help: { text: "❓ As dúvidas mais comuns têm resposta na hora no bot (instalar, planos, pagamento, corretora, riscos):", btn: "❓ Abrir as dúvidas", url: `https://t.me/${BOT}?start=gc` },
  },
  en: {
    results: { text: "📊 Real results, accounts open and losses included:", btn: "📊 See the results", url: `${SITE}/en/results?utm_source=telegram_group` },
    signals: { text: "📡 Ai X Signals room: entry, stop and up to 5 targets. Live scoreboard on the website:", btn: "📡 See the room", url: `${SITE}/en/signals?utm_source=telegram_group` },
    free: { text: "🎁 Free plan with no end date on a demo account. The bot signs you up in private in 1 minute:", btn: "🎁 Start free", url: `https://t.me/${BOT}?start=gc` },
    plans: { text: "💳 Plans and prices are inside the dashboard - and in your 1st week the 1st month costs less. Start free in the bot:", btn: "💳 See in the bot", url: `https://t.me/${BOT}?start=gc` },
    help: { text: "❓ The most common questions get an instant answer in the bot (install, plans, payment, broker, risks):", btn: "❓ Open the questions", url: `https://t.me/${BOT}?start=gc` },
  },
  es: {
    results: { text: "📊 Resultados reales, con las cuentas abiertas y las pérdidas también:", btn: "📊 Ver los resultados", url: `${SITE}/es/results?utm_source=telegram_group` },
    signals: { text: "📡 Sala Ai X Signals: entrada, stop y hasta 5 objetivos. Marcador en vivo en el sitio:", btn: "📡 Ver la sala", url: `${SITE}/es/signals?utm_source=telegram_group` },
    free: { text: "🎁 Plan gratis sin plazo en una cuenta demo. El bot te registra en privado en 1 minuto:", btn: "🎁 Empezar gratis", url: `https://t.me/${BOT}?start=gc` },
    plans: { text: "💳 Los planes y precios están dentro del panel - y en la 1ª semana el 1er mes sale más barato. Empieza gratis en el bot:", btn: "💳 Ver en el bot", url: `https://t.me/${BOT}?start=gc` },
    help: { text: "❓ Las dudas más comunes tienen respuesta al instante en el bot (instalar, planes, pago, bróker, riesgos):", btn: "❓ Abrir las dudas", url: `https://t.me/${BOT}?start=gc` },
  },
};
// perguntas comuns escritas no grupo (sem comando) -> resposta curta com o botão do bot (no máximo 1 a cada 20 min por assunto)
const ASK: { key: "plans" | "free" | "help"; re: RegExp }[] = [
  { key: "plans", re: /\b(quanto custa|qual o pre[cç]o|valor do rob[oô]|how much|price\??$|pricing|cu[aá]nto cuesta|precio)\b/i },
  { key: "free", re: /\b(como (eu )?(come[cç]o|entro|participo|testo)|tem teste|teste gr[aá]tis|free trial|how (do i|can i) (start|join|test)|c[oó]mo (empiezo|empezar|pruebo))\b/i },
  { key: "help", re: /\b(como (instala|funciona|configura)|how does it work|how to install|c[oó]mo (funciona|se instala))\b/i },
];
const askMemo = new Map<string, number>();

async function scheduleDelete(chat: string, msg: number, inMin: number) {
  const list = ((await getSetting("tg_cleanup")) ?? []).filter((x) => Date.now() - x.at < 24 * 3600_000);
  list.push({ chat, msg, at: Date.now() + inMin * 60_000 });
  await setSetting("tg_cleanup", list.slice(-400));
}
const welcomeMemo = new Map<string, number>();

export async function onGroupMessage(m: TgGroupMessage) {
  const g = await upsertGroup(m.chat);
  if (!g) return;
  const token = await botToken();
  if (!token) return;
  const st = settingsOf(g);
  const lang = groupLang(g);
  const canDelete = Boolean(g.rights?.delete);

  // entrou/saiu: conta, dá as boas-vindas (1 a cada 10 min, apaga depois) e some com o aviso do Telegram
  if (m.new_chat_members?.length || m.left_chat_member) {
    // a contagem de quem entra/sai vem do aviso chat_member (com o link usado) - aqui não conta de novo
    if (st.clean && canDelete) await tg(token, "deleteMessage", { chat_id: g.chatId, message_id: m.message_id });
    if (m.new_chat_members?.length && g.role === "open" && st.welcome && Date.now() - (welcomeMemo.get(g.chatId) ?? 0) > 10 * 60_000) {
      welcomeMemo.set(g.chatId, Date.now());
      const W = { pt: "👋 Bem-vindo(a) ao grupo Ai X TradeX! Aqui saem os resultados reais do robô e da sala de sinais todos os dias.\n\n🎁 Dá pra começar grátis numa conta demo - o bot faz o seu cadastro em 1 minuto:", en: "👋 Welcome to the Ai X TradeX group! The robot's and the signals room's real results are posted here every day.\n\n🎁 You can start free on a demo account - the bot signs you up in 1 minute:", es: "👋 ¡Bienvenido(a) al grupo Ai X TradeX! Aquí salen los resultados reales del robot y de la sala de señales todos los días.\n\n🎁 Puedes empezar gratis en una cuenta demo - el bot te registra en 1 minuto:" }[lang];
      const r = await tg<{ message_id: number }>(token, "sendMessage", { chat_id: g.chatId, text: W, reply_markup: { inline_keyboard: [[{ text: GCMD[lang].free.btn, url: `https://t.me/${BOT}?start=gw` }]] }, ...(m.message_thread_id ? { message_thread_id: m.message_thread_id } : {}) });
      if (r.ok && r.result) await scheduleDelete(g.chatId, r.result.message_id, 30);
    }
    return;
  }
  const from = m.from;
  if (!from || from.is_bot || m.is_automatic_forward) return;
  // mensagem do próprio grupo/canal (admin anônimo) = é admin
  const isAdmin = m.sender_chat?.id === m.chat.id || (await adminIds(token, g.chatId)).has(from.id);
  const text = (m.text ?? m.caption ?? "").trim();
  const noMail = text.replace(/\S+@\S+\.\S+/g, " "); // email escrito não é link

  // comandos (/resultado, /sinais, /gratis, /planos, /ajuda - também com @AiXTradeXBot)
  const cmd = /^\/([a-zçñ]+)(@\w+)?/i.exec(text);
  if (cmd && (!cmd[2] || cmd[2].toLowerCase() === `@${BOT.toLowerCase()}`)) {
    const k = CMDS[cmd[1].toLowerCase()];
    if (k) {
      const c = GCMD[lang][k];
      const r = await tg<{ message_id: number }>(token, "sendMessage", { chat_id: g.chatId, text: c.text, reply_markup: { inline_keyboard: [[{ text: c.btn, url: c.url }]] }, disable_web_page_preview: true, ...(m.message_thread_id ? { message_thread_id: m.message_thread_id } : {}) });
      if (canDelete) {
        await tg(token, "deleteMessage", { chat_id: g.chatId, message_id: m.message_id });
        if (r.ok && r.result) await scheduleDelete(g.chatId, r.result.message_id, 10);
      }
      return;
    }
  }
  if (isAdmin) return;

  // link de fora (ou mensagem encaminhada de canal) de quem não é admin = apaga; quem acabou de entrar e já manda link = spam, sai
  const ents = [...(m.entities ?? []), ...(m.caption_entities ?? [])];
  const hasLink = ents.some((e) => e.type === "url" || e.type === "text_link") || LINKY.test(noMail);
  if (st.antiLink && canDelete && hasLink && !OK_LINK.test(noMail)) {
    await tg(token, "deleteMessage", { chat_id: g.chatId, message_id: m.message_id });
    const [mem] = await db().select().from(schema.tgMembers).where(and(eq(schema.tgMembers.chatId, g.chatId), eq(schema.tgMembers.tgUser, String(from.id))));
    const fresh = mem?.joinedAt && Date.now() - mem.joinedAt.getTime() < 24 * 3600_000;
    if (fresh && g.rights?.ban) {
      await tg(token, "banChatMember", { chat_id: g.chatId, user_id: from.id, revoke_messages: true });
      await logEvent("sistema", "tg.spam", `${g.title}: removido ${from.first_name ?? from.id} (link no 1º dia)`);
    }
    return;
  }

  // perguntas comuns -> resposta curta com o botão do bot
  if (st.faq && g.role === "open" && text.length < 300) {
    const hit = ASK.find((a) => a.re.test(text));
    if (hit && Date.now() - (askMemo.get(`${g.chatId}:${hit.key}`) ?? 0) > 20 * 60_000) {
      askMemo.set(`${g.chatId}:${hit.key}`, Date.now());
      const c = GCMD[lang][hit.key];
      await tg(token, "sendMessage", { chat_id: g.chatId, text: c.text, reply_to_message_id: m.message_id, reply_markup: { inline_keyboard: [[{ text: c.btn, url: c.url }]] }, disable_web_page_preview: true });
    }
  }
}

// ---------------------------------------------------------------- rotina de cada minuto: apaga o que venceu, membros 1x por dia, grupo de clientes
let lastSweep = 0;
export async function runTgGroups() {
  const token = await botToken();
  if (!token) return;
  const list = (await getSetting("tg_cleanup")) ?? [];
  const due = list.filter((x) => x.at <= Date.now());
  if (due.length) {
    await setSetting("tg_cleanup", list.filter((x) => x.at > Date.now()));
    for (const d of due.slice(0, 30)) await tg(token, "deleteMessage", { chat_id: d.chat, message_id: d.msg });
  }
  if (Date.now() - lastSweep < 30 * 60_000) return;
  lastSweep = Date.now();
  const groups = await db().select().from(schema.tgGroups);
  for (const g of groups) if (!g.membersAt || Date.now() - g.membersAt.getTime() > 20 * 3600_000) await refreshGroup(g.chatId).catch(() => 0);
  await sweepClients(token, groups.filter((g) => g.role === "clients" && g.rights?.ban));
}

// plano pago venceu = sai do grupo de clientes (só quem entrou pela licença)
const GONE: Record<Lang, string> = {
  pt: "Seu plano pago venceu, então você saiu do grupo de clientes da Ai X TradeX. Renovou? Peça pra entrar de novo pelo painel (Perfil → Grupo de clientes).",
  en: "Your paid plan expired, so you left the Ai X TradeX clients group. Renewed? Ask to join again from the dashboard (Profile → Clients group).",
  es: "Tu plan pago venció, así que saliste del grupo de clientes de Ai X TradeX. ¿Renovaste? Pide entrar de nuevo desde el panel (Perfil → Grupo de clientes).",
};
async function sweepClients(token: string, groups: (typeof schema.tgGroups.$inferSelect)[]) {
  if (!groups.length) return;
  const mem = await db().select().from(schema.tgMembers).where(and(inArray(schema.tgMembers.chatId, groups.map((g) => g.chatId)), eq(schema.tgMembers.status, "member"), eq(schema.tgMembers.byLicense, true)));
  const { userTier } = await import("@/lib/entitlements");
  for (const m of mem) {
    if (!m.userId) continue;
    const tier = await userTier({ id: m.userId });
    if (tier && tier !== "free") continue;
    const ban = await tg(token, "banChatMember", { chat_id: m.chatId, user_id: Number(m.tgUser), until_date: Math.floor(Date.now() / 1000) + 60 });
    if (!ban.ok) continue;
    await tg(token, "unbanChatMember", { chat_id: m.chatId, user_id: Number(m.tgUser), only_if_banned: true });
    await db().update(schema.tgMembers).set({ status: "removed", leftAt: new Date(), updatedAt: new Date() }).where(and(eq(schema.tgMembers.chatId, m.chatId), eq(schema.tgMembers.tgUser, m.tgUser)));
    const lang = ((await getSetting("tg_lang")) ?? {})[m.tgUser] ?? "pt";
    await tg(token, "sendMessage", { chat_id: Number(m.tgUser), text: GONE[lang] });
    await logEvent("sistema", "tg.clients", `saiu do grupo de clientes (plano venceu): ${m.firstName ?? m.tgUser}`);
  }
}

// ---------------------------------------------------------------- grupo de clientes: link de entrada (com aprovação do bot)
export async function ensureClientsLink(chatId: string) {
  const [g] = await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.chatId, chatId));
  if (!g || g.role !== "clients") return null;
  if (g.inviteLink) return g.inviteLink;
  const token = await botToken();
  if (!token) return null;
  const r = await tg<{ invite_link: string }>(token, "createChatInviteLink", { chat_id: chatId, name: "Clientes (painel)", creates_join_request: true });
  if (!r.ok || !r.result) return null;
  await db().update(schema.tgGroups).set({ inviteLink: r.result.invite_link, updatedAt: new Date() }).where(eq(schema.tgGroups.chatId, chatId));
  return r.result.invite_link;
}
// pro painel do cliente: o link do grupo de clientes (só com plano pago)
export async function clientsGroupLink() {
  const [g] = await db().select().from(schema.tgGroups).where(and(eq(schema.tgGroups.role, "clients"), eq(schema.tgGroups.botStatus, "administrator")));
  return g ? ensureClientsLink(g.chatId) : null;
}

// links de convite com nome (Instagram, YouTube, indicação de fulano) - quem entra por cada um fica contado em tg_members.via
export async function createNamedLink(chatId: string, name: string, approval: boolean) {
  const token = await botToken();
  if (!token) return { ok: false as const, error: "bot desligado" };
  const r = await tg<{ invite_link: string }>(token, "createChatInviteLink", { chat_id: chatId, name: name.slice(0, 32), creates_join_request: approval });
  return r.ok && r.result ? { ok: true as const, link: r.result.invite_link } : { ok: false as const, error: r.description ?? "erro" };
}

