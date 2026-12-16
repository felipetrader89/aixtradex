import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { getAdminEmails, logEvent } from "@/lib/config";
import { displayPhone } from "@/lib/phone";

// 16/12 (Alesson): CLIENTE SUMIDO - quem não entra no painel há 3 dias ou mais (ou nunca entrou) recebe um email de retorno.
// 3 passos por ausência: 3, 7 e 14 dias (chave away<N>:<id>:<dia do último acesso>), cada um uma vez só. Marca ANTES de enviar
// (contact_log.key é única - lição de 06/12). 48 h entre emails automáticos pro mesmo cliente, contando os do robô desligado e do
// primeiro acesso (licenses.onboard_mail_at). Muitos caem no spam: o email pede pra marcar como contato, e a ficha do cliente
// tem a mensagem pronta pro WhatsApp e pro Telegram (contactTemplates).
const STEPS = [14, 7, 3] as const;
const GAP_H = 48;
const PER_RUN = 8;

const TPL = {
  pt: {
    never: { subject: "Seu painel da Ai X TradeX está pronto", title: (n: string) => `${n || "Olá"}, você ainda não entrou no painel`, intro: "Seu cadastro está ativo, mas você ainda não abriu o painel. Lá ficam o robô da sua conta, as estratégias, a sala de sinais e o resultado de cada dia." },
    3: { subject: "Tudo certo com a sua conta?", title: (n: string) => `${n || "Olá"}, faz alguns dias que você não aparece`, intro: "Passei pra saber se está tudo certo. No painel você vê na hora como o robô está, o resultado do dia e os sinais da sala." },
    7: { subject: "Posso te ajudar a deixar tudo rodando?", title: (n: string) => `${n || "Olá"}, precisa de ajuda?`, intro: "Faz uma semana que você não entra no painel. Se travou em algum passo (MT4, robô, estratégia, sinais), me chama que eu resolvo com você." },
    14: { subject: "Seu acesso continua aqui", title: (n: string) => `${n || "Olá"}, seu acesso continua aqui`, intro: "Faz duas semanas que você não entra. Seu cadastro e as suas configurações estão guardados - é só entrar com o seu email." },
    login: "Pra entrar: digite o seu email e use o código que chega no email. Não tem senha.",
    spam: "Se este email caiu no spam ou em Promoções, marque como \"Não é spam\" e salve support@aixtradex.com nos contatos - assim os avisos do robô chegam.",
    button: "Entrar no painel",
    help: "Prefere falar direto? Me chame no Telegram @AlessonFelipe89 ou responda este email.",
    hi: (n: string) => `Olá ${n}, aqui é o Alesson da Ai X TradeX. Tudo certo com a sua conta e com o robô? Se precisar de qualquer ajuda, me fala por aqui. Painel: https://app.aixtradex.com/pt/login`,
    wa: (n: string) => `Olá ${n}, aqui é o Alesson da Ai X TradeX. Vi que você não entra no painel há alguns dias - está tudo certo com a sua conta? Se travou em algum passo, me fala que eu te ajudo. Painel: https://app.aixtradex.com/pt/login`,
  },
  en: {
    never: { subject: "Your Ai X TradeX dashboard is ready", title: (n: string) => `${n || "Hi"}, you haven't opened your dashboard yet`, intro: "Your account is active, but you haven't opened the dashboard yet. That's where your account's robot, the strategies, the signals room and each day's result live." },
    3: { subject: "Is everything OK with your account?", title: (n: string) => `${n || "Hi"}, haven't seen you for a few days`, intro: "Just checking that everything is OK. In the dashboard you see right away how the robot is doing, today's result and the room's signals." },
    7: { subject: "Can I help you get everything running?", title: (n: string) => `${n || "Hi"}, need a hand?`, intro: "It's been a week since you last opened the dashboard. If you got stuck on a step (MT4, robot, strategy, signals), message me and I'll sort it out with you." },
    14: { subject: "Your access is still here", title: (n: string) => `${n || "Hi"}, your access is still here`, intro: "It's been two weeks since you last came in. Your account and settings are saved - just sign in with your email." },
    login: "To sign in: type your email and use the code we email you. There's no password.",
    spam: "If this email landed in spam or Promotions, mark it as \"Not spam\" and add support@aixtradex.com to your contacts - so the robot's alerts reach you.",
    button: "Open the dashboard",
    help: "Rather talk directly? Message me on Telegram @AlessonFelipe89 or reply to this email.",
    hi: (n: string) => `Hi ${n}, this is Alesson from Ai X TradeX. Is everything OK with your account and the robot? If you need any help, just tell me here. Dashboard: https://app.aixtradex.com/en/login`,
    wa: (n: string) => `Hi ${n}, this is Alesson from Ai X TradeX. I noticed you haven't opened the dashboard for a few days - is everything OK with your account? If you got stuck on a step, tell me and I'll help. Dashboard: https://app.aixtradex.com/en/login`,
  },
  es: {
    never: { subject: "Tu panel de Ai X TradeX está listo", title: (n: string) => `${n || "Hola"}, todavía no entraste al panel`, intro: "Tu registro está activo, pero todavía no abriste el panel. Ahí están el robot de tu cuenta, las estrategias, la sala de señales y el resultado de cada día." },
    3: { subject: "¿Todo bien con tu cuenta?", title: (n: string) => `${n || "Hola"}, hace unos días que no te vemos`, intro: "Paso a saber si todo está bien. En el panel ves al instante cómo va el robot, el resultado del día y las señales de la sala." },
    7: { subject: "¿Te ayudo a dejar todo funcionando?", title: (n: string) => `${n || "Hola"}, ¿necesitas ayuda?`, intro: "Hace una semana que no entras al panel. Si te trabaste en algún paso (MT4, robot, estrategia, señales), escríbeme y lo resolvemos juntos." },
    14: { subject: "Tu acceso sigue aquí", title: (n: string) => `${n || "Hola"}, tu acceso sigue aquí`, intro: "Hace dos semanas que no entras. Tu registro y tus configuraciones están guardados - solo entra con tu email." },
    login: "Para entrar: escribe tu email y usa el código que llega al email. No hay contraseña.",
    spam: "Si este email cayó en spam o Promociones, márcalo como \"No es spam\" y guarda support@aixtradex.com en tus contactos - así te llegan los avisos del robot.",
    button: "Entrar al panel",
    help: "¿Prefieres hablar directo? Escríbeme por Telegram @AlessonFelipe89 o responde este email.",
    hi: (n: string) => `Hola ${n}, soy Alesson de Ai X TradeX. ¿Todo bien con tu cuenta y con el robot? Si necesitas cualquier ayuda, dime por aquí. Panel: https://app.aixtradex.com/es/login`,
    wa: (n: string) => `Hola ${n}, soy Alesson de Ai X TradeX. Vi que no entras al panel hace unos días - ¿todo bien con tu cuenta? Si te trabaste en algún paso, dime y te ayudo. Panel: https://app.aixtradex.com/es/login`,
  },
} as const;

const firstName = (name: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

// Mensagem pronta pro WhatsApp/Telegram (ficha do cliente e Atendimento)
export function contactTemplates(u: { name: string | null; phone: string | null; country: string | null }, daysAway: number | null = null) {
  const lang = langOf(u.phone, u.country);
  // entrou há menos de 3 dias = só "tudo certo?"; sumido ou nunca entrou = mensagem de retorno
  const text = daysAway != null && daysAway < 3 ? TPL[lang].hi(firstName(u.name)) : TPL[lang].wa(firstName(u.name));
  const ph = displayPhone(u.phone);
  return {
    lang,
    text,
    whatsapp: ph ? `https://wa.me/${ph.digits}?text=${encodeURIComponent(text)}` : null,
    // t.me/+<número> abre a conversa quando o cliente deixa ser achado pelo número no Telegram
    telegram: ph ? `https://t.me/+${ph.digits}` : null,
  };
}

export function awayStep(lastSeen: Date | null, created: Date, now = Date.now()): { step: (typeof STEPS)[number]; days: number } | null {
  const from = (lastSeen ?? created).getTime();
  const days = Math.floor((now - from) / 86_400_000);
  const step = STEPS.find((s) => days >= s);
  return step ? { step, days } : null;
}

export function reengageEmail(lang: EmailLang, step: 3 | 7 | 14 | "never", name: string | null) {
  const t = TPL[lang];
  const c = t[step];
  const n = firstName(name);
  const href = `https://app.aixtradex.com/${lang}/login`;
  const html = brandEmail({
    lang,
    preheader: c.intro,
    eyebrow: "Ai X TradeX",
    title: c.title(n),
    blocks: [
      { kind: "p", html: esc(c.intro) },
      { kind: "p", html: esc(t.login) },
      { kind: "button", href, label: t.button },
      { kind: "note", html: esc(t.spam) },
      { kind: "p", html: esc(t.help) },
    ],
  });
  const text = `${c.title(n)}\n\n${c.intro}\n\n${t.login}\n\n${t.button}: ${href}\n\n${t.spam}\n\n${t.help}`;
  return { subject: c.subject, html, text };
}

type Row = { id: string; email: string; name: string | null; phone: string | null; country: string | null; last_seen: string | null; created_at: string; last_auto: string | null; onboard_at: string | null };

export async function runReengage(now = Date.now(), opts: { dry?: boolean } = {}) {
  const { getSetting } = await import("@/lib/config");
  if (!opts.dry && (await getSetting("reengage"))?.enabled !== true) return [];
  const rows = await db().execute<Row>(sql`
    select u.id::text, u.email, u.name, u.phone, u.country, u.last_seen_at::text last_seen, u.created_at::text,
      (select max(c.created_at) from contact_log c where c.user_id = u.id and c.by = 'auto')::text last_auto,
      (select max(l.onboard_mail_at) from licenses l where l.user_id = u.id)::text onboard_at
    from users u
    where u.email not like '%.invalid'
      and coalesce(u.last_seen_at, u.created_at) < now() - interval '3 days'
      and coalesce(u.last_seen_at, u.created_at) > now() - interval '60 days'
    order by coalesce(u.last_seen_at, u.created_at) desc
    limit 200`);
  const admins = new Set((await getAdminEmails()).all);
  const out: { email: string; key: string }[] = [];
  for (const r of rows) {
    if (!opts.dry && out.length >= PER_RUN) break;
    if (admins.has(r.email.toLowerCase())) continue;
    const recent = [r.last_auto, r.onboard_at].filter(Boolean).map((d) => Date.parse(d!));
    if (recent.some((t) => now - t < GAP_H * 3_600_000)) continue;
    const away = awayStep(r.last_seen ? new Date(r.last_seen) : null, new Date(r.created_at), now);
    if (!away) continue;
    const kind = `away${away.step}`;
    const key = `${kind}:${r.id}:${(r.last_seen ?? "never").slice(0, 10)}`;
    // já mandou um passo maior nesta ausência = não volta pro menor
    const sent = await db()
      .select({ key: schema.contactLog.key })
      .from(schema.contactLog)
      .where(and(eq(schema.contactLog.userId, r.id), sql`${schema.contactLog.key} like ${"away%:" + r.id + ":" + (r.last_seen ?? "never").slice(0, 10)}`));
    if (sent.some((s) => Number(s.key?.slice(4).split(":")[0]) >= away.step)) continue;
    out.push({ email: r.email, key });
    if (opts.dry) continue;
    // MARCA ANTES DE ENVIAR
    const marked = await db().insert(schema.contactLog).values({ userId: r.id, channel: "email", kind, key, by: "auto", note: `${away.days} dias sem entrar` }).onConflictDoNothing().returning({ id: schema.contactLog.id });
    if (!marked.length) continue;
    const lang = langOf(r.phone, r.country);
    // nunca entrou e é o 1º email desta ausência = texto de "ainda não entrou"; depois seguem os passos normais
    const mail = reengageEmail(lang, !r.last_seen && sent.length === 0 ? "never" : away.step, r.name);
    try {
      await sendEmail({ to: r.email, subject: mail.subject, html: mail.html, text: mail.text });
      await logEvent("sistema", "reengage.mail", `${kind} (${away.days} d) → ${r.email}`);
    } catch (e) {
      console.error("reengage send", r.email, e);
    }
  }
  return out;
}
