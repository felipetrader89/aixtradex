import "server-only";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { getAdminEmails, getSetting, logEvent } from "@/lib/config";
import { partnerBrokers } from "@/lib/site-config";
import { optOutUrl } from "@/lib/mail-optout";

// 17/12 (Alesson): FUNIL EXNESS - cliente que opera numa conta Exness (servidor do MT4 com "exness") e NÃO está no IB do Alesson
// (users.exness_ib <> 'ok', conferido sozinho a cada 3 dias pela API de parceiro) recebe 3 emails pra mudar o parceiro pro código
// da Ai X: dias 3, 5 e 7 depois que a conta Exness apareceu no portal. O que ganha: desconto nos planos (20% todo mês no Start/Pro/
// VIP, Vitalícia -US$100, Pro da Vitalícia -20%) e o Ai X Cloud de graça (só pra quem está no IB). Nada muda na conta dele.
// Regras de sempre: MARCA ANTES DE ENVIAR (contact_log.key única), 48 h entre emails automáticos pro mesmo cliente, até 8 por
// minuto, só com o interruptor ligado em Admin → Atendimento (setting exness_nudge).
const STEPS = [3, 5, 7] as const;
const GAP_H = 48;
const PER_RUN = 8;
const EX = partnerBrokers.find((b) => b.slug === "exness")!;

const T = {
  pt: {
    3: { subject: "Você usa a Exness: tem desconto e um bônus esperando por você", title: (n: string) => `${n || "Olá"}, você já usa a Exness`, intro: "Vi que a sua conta do MT4 é da Exness. A Exness é uma das nossas corretoras parceiras - e quem fica no nosso código de parceiro ganha vantagens na Ai X TradeX." },
    5: { subject: "Como mudar o parceiro da sua conta Exness em 2 minutos", title: (n: string) => `${n || "Olá"}, é rápido e nada muda na sua conta`, intro: "Mudar o parceiro (IB) é só um pedido pro suporte da Exness. A sua conta, o seu dinheiro, o spread e o robô continuam exatamente iguais." },
    7: { subject: "Último lembrete: desconto + Ai X Cloud grátis pra quem usa a Exness", title: (n: string) => `${n || "Olá"}, só pra não passar batido`, intro: "Esse é o último email sobre isso. Se fizer sentido pra você, o desconto e o Ai X Cloud ficam liberados assim que a Exness confirmar a troca." },
    gainsTitle: "O que você ganha no nosso código",
    gains: ["20% de desconto todo mês nos planos Start, Pro e VIP", "Vitalícia US$100 mais barata (e 20% a menos nas ferramentas Pro)", "Ai X Cloud de graça: sinais e estratégias rodando direto na sua conta Exness, sem MT4, sem VPS e sem computador ligado", "Atendimento direto comigo pra configurar tudo"],
    stepsTitle: "Como mudar (2 minutos)",
    steps: (code: string) => [`Entre na Área Pessoal da Exness e abra o chat do suporte (Ajuda → Fale conosco).`, `Escreva: "Quero mudar o meu parceiro (IB) para o código ${code}".`, `A Exness confirma em alguns minutos. Pronto: o desconto já vale na próxima compra ou renovação.`],
    nothing: "Nada muda na sua conta: mesmo número, mesmo saldo, mesmas condições. Muda só quem é o seu parceiro na Exness.",
    newAcc: "Prefere abrir uma conta nova pelo nosso link? Também vale:",
    button: "Ver o passo a passo no painel",
    help: "Ficou dúvida? Responda este email ou fale com a gente no Telegram: t.me/AiXTradeXBot",
  },
  en: {
    3: { subject: "You use Exness: a discount and a bonus are waiting for you", title: (n: string) => `${n || "Hi"}, you already use Exness`, intro: "I noticed your MT4 account is with Exness. Exness is one of our partner brokers - and clients under our partner code get extra benefits at Ai X TradeX." },
    5: { subject: "How to change your Exness partner in 2 minutes", title: (n: string) => `${n || "Hi"}, it's quick and nothing changes in your account`, intro: "Changing your partner (IB) is just a request to Exness support. Your account, your money, the spread and the robot stay exactly the same." },
    7: { subject: "Last reminder: discount + free Ai X Cloud for Exness users", title: (n: string) => `${n || "Hi"}, just so you don't miss it`, intro: "This is the last email about it. If it makes sense for you, the discount and Ai X Cloud unlock as soon as Exness confirms the change." },
    gainsTitle: "What you get under our code",
    gains: ["20% off every month on the Start, Pro and VIP plans", "Lifetime US$100 cheaper (and 20% off the Pro tools)", "Free Ai X Cloud: signals and strategies running straight on your Exness account - no MT4, no VPS, no computer on", "Direct help from me to set everything up"],
    stepsTitle: "How to change it (2 minutes)",
    steps: (code: string) => [`Log in to your Exness Personal Area and open the support chat (Help → Contact us).`, `Write: "I want to change my partner (IB) to the code ${code}".`, `Exness confirms within minutes. Done: the discount applies on your next purchase or renewal.`],
    nothing: "Nothing changes in your account: same number, same balance, same conditions. Only your Exness partner changes.",
    newAcc: "Rather open a new account through our link? That works too:",
    button: "See the step by step in the dashboard",
    help: "Questions? Reply to this email or talk to us on Telegram: t.me/AiXTradeXBot",
  },
  es: {
    3: { subject: "Usas Exness: tienes un descuento y un bono esperándote", title: (n: string) => `${n || "Hola"}, ya usas Exness`, intro: "Vi que tu cuenta de MT4 es de Exness. Exness es uno de nuestros brókers asociados - y quien está bajo nuestro código de socio tiene ventajas en Ai X TradeX." },
    5: { subject: "Cómo cambiar el socio de tu cuenta Exness en 2 minutos", title: (n: string) => `${n || "Hola"}, es rápido y nada cambia en tu cuenta`, intro: "Cambiar el socio (IB) es solo un pedido al soporte de Exness. Tu cuenta, tu dinero, el spread y el robot siguen exactamente iguales." },
    7: { subject: "Último recordatorio: descuento + Ai X Cloud gratis para quien usa Exness", title: (n: string) => `${n || "Hola"}, para que no se te pase`, intro: "Este es el último email sobre esto. Si te sirve, el descuento y el Ai X Cloud se liberan en cuanto Exness confirme el cambio." },
    gainsTitle: "Lo que ganas con nuestro código",
    gains: ["20% de descuento cada mes en los planes Start, Pro y VIP", "Vitalicia US$100 más barata (y 20% menos en las herramientas Pro)", "Ai X Cloud gratis: señales y estrategias funcionando directo en tu cuenta Exness, sin MT4, sin VPS y sin computadora encendida", "Atención directa conmigo para configurar todo"],
    stepsTitle: "Cómo cambiarlo (2 minutos)",
    steps: (code: string) => [`Entra en tu Área Personal de Exness y abre el chat de soporte (Ayuda → Contáctanos).`, `Escribe: "Quiero cambiar mi socio (IB) al código ${code}".`, `Exness lo confirma en minutos. Listo: el descuento vale en tu próxima compra o renovación.`],
    nothing: "Nada cambia en tu cuenta: mismo número, mismo saldo, mismas condiciones. Solo cambia tu socio en Exness.",
    newAcc: "¿Prefieres abrir una cuenta nueva con nuestro enlace? También vale:",
    button: "Ver el paso a paso en el panel",
    help: "¿Dudas? Responde este email o háblanos por Telegram: t.me/AiXTradeXBot",
  },
} as const;

const firstName = (name: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

const OUT = { pt: ["Não quer mais receber estes emails?", "Clique aqui"], en: ["Don't want these emails anymore?", "Click here"], es: ["¿No quieres recibir más estos emails?", "Haz clic aquí"] } as const;

export function exnessNudgeEmail(lang: EmailLang, step: (typeof STEPS)[number], name: string | null, userId: string | null = null) {
  const t = T[lang];
  const c = t[step];
  const href = `https://app.aixtradex.com/${lang}/account/go-live`;
  const steps = t.steps(EX.ibCode);
  const html = brandEmail({
    lang,
    preheader: c.intro,
    eyebrow: "Ai X TradeX + Exness",
    title: c.title(firstName(name)),
    blocks: [
      { kind: "p", html: esc(c.intro) },
      { kind: "steps", title: t.gainsTitle, items: t.gains.map(esc) },
      { kind: "steps", title: t.stepsTitle, items: steps.map(esc) },
      // o quadro "code" é feito pra 6 dígitos grandes - os 19 números do IB estouravam o celular
      { kind: "p", html: `<span style="display:inline-block;max-width:100%;padding:10px 14px;border:1px solid #2ee6a6;border-radius:12px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:18px;font-weight:700;color:#2ee6a6;word-break:break-all">${EX.ibCode}</span>` },
      { kind: "note", html: esc(t.nothing) },
      { kind: "p", html: `${esc(t.newAcc)} <a href="${EX.link}" style="color:#2ee6a6">${esc(EX.link)}</a>` },
      { kind: "button", href, label: t.button },
      { kind: "p", html: esc(t.help) },
      { kind: "p", html: `<span style="font-size:12px;color:#8b98a9">${esc(OUT[lang][0])} <a href="${userId ? optOutUrl(userId, lang) : "https://app.aixtradex.com"}" style="color:#8b98a9">${esc(OUT[lang][1])}</a></span>` },
    ],
  });
  const text = `${c.title(firstName(name))}\n\n${c.intro}\n\n${t.gainsTitle}:\n- ${t.gains.join("\n- ")}\n\n${t.stepsTitle}:\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\n${t.nothing}\n\n${t.newAcc} ${EX.link}\n\n${t.button}: ${href}\n\n${t.help}`;
  return { subject: c.subject, html, text };
}

type Row = { id: string; email: string; name: string | null; phone: string | null; country: string | null; first_exness: string; last_auto: string | null; onboard_at: string | null };

// clientes com conta Exness fora do IB (o primeiro relatório do robô numa conta Exness marca o "dia 0")
async function candidates() {
  return db().execute<Row>(sql`
    select u.id::text, u.email, u.name, u.phone, u.country, min(s.reported_at)::text first_exness,
      (select max(c.created_at) from contact_log c where c.user_id = u.id and c.by = 'auto')::text last_auto,
      (select max(l2.onboard_mail_at) from licenses l2 where l2.user_id = u.id)::text onboard_at
    from users u
    join licenses l on l.user_id = u.id
    join license_accounts a on a.license_id = l.id
    join account_stats s on s.login = a.login and s.server ilike '%exness%'
    where u.email not like '%.invalid' and coalesce(u.exness_ib, '') <> 'ok' and u.mail_opt_out_at is null
    group by u.id
    limit 300`);
}

export async function runExnessNudge(now = Date.now(), opts: { dry?: boolean } = {}) {
  if (!opts.dry && (await getSetting("exness_nudge"))?.enabled !== true) return [];
  const rows = await candidates();
  const admins = new Set((await getAdminEmails()).all);
  const out: { email: string; key: string; step: number }[] = [];
  for (const r of rows) {
    if (!opts.dry && out.length >= PER_RUN) break;
    if (admins.has(r.email.toLowerCase())) continue;
    const days = Math.floor((now - Date.parse(r.first_exness)) / 86_400_000);
    const recent = [r.last_auto, r.onboard_at].filter(Boolean).map((d) => Date.parse(d!));
    if (recent.some((t) => now - t < GAP_H * 3_600_000)) continue;
    const sent = await db()
      .select({ key: schema.contactLog.key })
      .from(schema.contactLog)
      .where(sql`${schema.contactLog.userId} = ${r.id} and ${schema.contactLog.key} like ${"exib%:" + r.id}`);
    const done = new Set(sent.map((s) => Number(s.key?.slice(4).split(":")[0])));
    // o próximo passo que ainda não foi, e só quando chegou o dia dele (nunca pula dois de uma vez)
    const step = STEPS.find((s) => !done.has(s));
    if (!step || days < step) continue;
    const key = `exib${step}:${r.id}`;
    out.push({ email: r.email, key, step });
    if (opts.dry) continue;
    // MARCA ANTES DE ENVIAR
    const marked = await db().insert(schema.contactLog).values({ userId: r.id, channel: "email", kind: `exib${step}`, key, by: "auto", note: `Exness fora do IB (dia ${days})` }).onConflictDoNothing().returning({ id: schema.contactLog.id });
    if (!marked.length) continue;
    const mail = exnessNudgeEmail(langOf(r.phone, r.country), step, r.name, r.id);
    try {
      await sendEmail({ to: r.email, subject: mail.subject, html: mail.html, text: mail.text });
      await logEvent("sistema", "exness.nudge", `passo ${step} (dia ${days}) → ${r.email}`);
    } catch (e) {
      console.error("exness nudge send", r.email, e);
    }
  }
  return out;
}

// pra tela do admin: quantos estão no funil e em que passo
export async function exnessFunnel() {
  const rows = await candidates();
  return { total: rows.length };
}

// teste: os 3 emails do funil pro email do admin (no idioma escolhido)
export async function sendExnessTest(to: string, lang: EmailLang) {
  for (const step of STEPS) {
    const mail = exnessNudgeEmail(lang, step, "Alesson");
    await sendEmail({ to, subject: `[TESTE ${step}º] ${mail.subject}`, html: mail.html, text: mail.text });
  }
}
