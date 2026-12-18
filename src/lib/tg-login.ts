import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/config";

// 18/12 (Alesson aprovou): ENTRAR PELO TELEGRAM - quem ligou o Telegram ao cadastro entra no painel sem o código do email:
//  1. link de entrada (10 min, uma vez só) mandado pelo bot no privado -> abre o painel no navegador já logado
//  2. Mini App: botão "Abrir aqui no Telegram" -> o painel abre dentro do Telegram (o Telegram assina quem é a pessoa)
// O link só chega no Telegram da própria pessoa (mesma segurança do código no email).
type Lang = "pt" | "en" | "es";
const SITE = "https://app.aixtradex.com";
const key = () => `aix-tglogin:${process.env.SETTINGS_KEY || process.env.LICENSE_SECRET || ""}`;
const sign = (s: string) => createHmac("sha256", key()).update(s).digest("hex").slice(0, 32);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function magicLoginUrl(userId: string, lang: Lang) {
  const e = Date.now() + 10 * 60_000;
  const n = randomBytes(9).toString("hex");
  return `${SITE}/api/tg/login?u=${userId}&e=${e}&n=${n}&l=${lang}&s=${sign(`${userId}.${e}.${n}`)}`;
}

// confere o link e gasta (uma vez só); devolve o cadastro
export async function consumeMagicLogin(q: URLSearchParams) {
  const u = q.get("u") ?? "";
  const e = Number(q.get("e") ?? 0);
  const n = q.get("n") ?? "";
  const s = q.get("s") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(u) || !/^[0-9a-f]{18}$/.test(n) || !e || e < Date.now() || !same(s, sign(`${u}.${e}.${n}`))) return null;
  const used = { ...((await getSetting("tg_magic")) ?? {}) };
  if (used[n]) return null;
  for (const [k, v] of Object.entries(used)) if (v < Date.now()) delete used[k];
  used[n] = e;
  await setSetting("tg_magic", used);
  return activeUser(u);
}

// só quem tem cadastro de verdade (licença ou pedido - a mesma regra do login por código)
async function activeUser(id: string) {
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, id));
  if (!u) return null;
  const [r] = await db().execute<{ ok: boolean }>(sql`select exists (select 1 from licenses where user_id = ${id}) or exists (select 1 from orders where user_id = ${id}) as ok`);
  return r?.ok ? u.id : null;
}

// Mini App: confere a assinatura do Telegram (initData) e acha o cadastro ligado a esse Telegram
export async function webAppUser(initData: string): Promise<{ userId: string | null; lang: Lang; tgUser: number | null }> {
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  const p = new URLSearchParams(initData);
  const hash = p.get("hash") ?? "";
  p.delete("hash");
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  let user: { id?: number; language_code?: string } = {};
  try {
    user = JSON.parse(p.get("user") ?? "{}");
  } catch {}
  const lang: Lang = user.language_code?.startsWith("pt") ? "pt" : user.language_code?.startsWith("es") ? "es" : "en";
  if (!token || !hash) return { userId: null, lang, tgUser: null };
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const ok = same(createHmac("sha256", secret).update(check).digest("hex"), hash);
  const age = Date.now() / 1000 - Number(p.get("auth_date") ?? 0);
  if (!ok || age > 24 * 3600 || !user.id) return { userId: null, lang, tgUser: null };
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.tgChat, String(user.id))));
  return { userId: u ? await activeUser(u.id) : null, lang, tgUser: user.id };
}

// mensagem do bot com os 2 jeitos de entrar (pra quem tem o Telegram ligado)
const TXT: Record<Lang, { text: string; app: string; web: string; none: string; connect: string; login: string }> = {
  pt: { text: "🔐 Entrar no painel sem código:\n\n📱 \"Abrir aqui\" abre o painel dentro do Telegram.\n🌐 \"Abrir no navegador\" entra direto (o link vale 10 minutos e só uma vez).", app: "📱 Abrir aqui no Telegram", web: "🌐 Abrir no navegador", none: "Ainda não achei um cadastro ligado a este Telegram. Entre com o seu email e, no Perfil, toque em \"Conectar Telegram\" - depois disso você entra por aqui sem código. Ainda não tem conta? Toque em Começar grátis.", connect: "🔐 Entrar com o email", login: "🎁 Começar grátis" },
  en: { text: "🔐 Sign in to the dashboard without a code:\n\n📱 \"Open here\" opens the dashboard inside Telegram.\n🌐 \"Open in browser\" signs you in right away (the link works for 10 minutes, only once).", app: "📱 Open here in Telegram", web: "🌐 Open in browser", none: "I couldn't find an account linked to this Telegram yet. Sign in with your email and, in Profile, tap \"Connect Telegram\" - after that you sign in here without a code. No account yet? Tap Start free.", connect: "🔐 Sign in with email", login: "🎁 Start free" },
  es: { text: "🔐 Entrar al panel sin código:\n\n📱 \"Abrir aquí\" abre el panel dentro de Telegram.\n🌐 \"Abrir en el navegador\" entra directo (el enlace vale 10 minutos y una sola vez).", app: "📱 Abrir aquí en Telegram", web: "🌐 Abrir en el navegador", none: "Todavía no encontré un registro vinculado a este Telegram. Entra con tu email y, en Perfil, toca \"Conectar Telegram\" - después entras por aquí sin código. ¿Aún no tienes cuenta? Toca Empezar gratis.", connect: "🔐 Entrar con el email", login: "🎁 Empezar gratis" },
};
export async function sendLoginButtons(token: string, chat: number, lang: Lang) {
  const { tg } = await import("@/lib/inbox");
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.tgChat, String(chat)));
  const id = u ? await activeUser(u.id) : null;
  const t = TXT[lang];
  if (!id) {
    await tg(token, "sendMessage", { chat_id: chat, text: t.none, reply_markup: { inline_keyboard: [[{ text: t.connect, url: `${SITE}/${lang}/login` }], [{ text: t.login, callback_data: "signup" }]] } });
    return;
  }
  await tg(token, "sendMessage", { chat_id: chat, text: t.text, reply_markup: { inline_keyboard: [[{ text: t.app, web_app: { url: `${SITE}/api/tg/webapp?l=${lang}` } }], [{ text: t.web, url: magicLoginUrl(id, lang) }]] } });
}
