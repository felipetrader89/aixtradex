import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf } from "@/lib/email-layout";
import { SITE_URL } from "@/lib/notify";
import { getAdminEmails, logEvent } from "@/lib/config";

// ROBÔ DESLIGOU (2026-12-08, aprovado pelo Alesson): o robô já conectou nessa conta, mas está sem dar sinal há 24 h de dia útil
// (sábado e domingo não contam - muita gente desliga no fim de semana). Um email por "desligada" de cada conta (chave
// off:<login>:<dia da última conexão> em licenses.onboard_mail), respeitando 48 h entre um email e outro pro mesmo cliente
// (licenses.onboard_mail_at, o mesmo relógio dos emails do primeiro acesso). Vale pra licença paga e pro teste grátis valendo.
const OFF_H = 24;
const GAP_H = 48;

function weekdayHours(from: number, to: number) {
  let h = 0;
  for (let t = from; t < to; t += 3_600_000) {
    const d = new Date(t).getUTCDay();
    if (d !== 0 && d !== 6) h++;
  }
  return h;
}

const b = (s: string) => `<b style="color:#fff">${s}</b>`;
const OFF = {
  pt: {
    subject: "Seu robô está desligado",
    title: (n: string) => `${n || "Olá"}, seu robô parou de conectar`,
    intro: (l: string, at: string) => `O Ai X PULSE RS da conta ${l} não dá sinal desde ${at}. Enquanto ele estiver desligado, a conta não opera.`,
    why: "Os motivos mais comuns:",
    steps: [
      `O MT4 foi fechado ou o computador desligou/dormiu - abra o MT4 de novo (numa ${b("VPS")} ele fica ligado 24 h).`,
      `O botão ${b("AutoTrading")} ficou desligado (precisa estar verde).`,
      "O robô saiu do gráfico ou o MT4 perdeu a conexão com a corretora (canto de baixo do MT4).",
      "A conta mudou de servidor ou de senha na corretora.",
    ],
    button: "Ver a situação da conta",
    note: "Desligou de propósito? Pode ignorar este email. Se precisar de ajuda, responda ou me chame no Telegram @AlessonFelipe89.",
  },
  en: {
    subject: "Your robot is offline",
    title: (n: string) => `${n || "Hi"}, your robot stopped connecting`,
    intro: (l: string, at: string) => `Ai X PULSE RS on account ${l} hasn't checked in since ${at}. While it's off, the account doesn't trade.`,
    why: "The most common reasons:",
    steps: [
      `MT4 was closed or the computer shut down/went to sleep - open MT4 again (on a ${b("VPS")} it stays on 24/7).`,
      `The ${b("AutoTrading")} button is off (it must be green).`,
      "The robot was removed from the chart or MT4 lost the connection to the broker (bottom corner of MT4).",
      "The account changed server or password at the broker.",
    ],
    button: "See the account status",
    note: "Turned it off on purpose? Just ignore this email. If you need help, reply or message me on Telegram @AlessonFelipe89.",
  },
  es: {
    subject: "Tu robot está apagado",
    title: (n: string) => `${n || "Hola"}, tu robot dejó de conectarse`,
    intro: (l: string, at: string) => `El Ai X PULSE RS de la cuenta ${l} no da señal desde ${at}. Mientras esté apagado, la cuenta no opera.`,
    why: "Los motivos más comunes:",
    steps: [
      `El MT4 se cerró o la computadora se apagó/suspendió - abre el MT4 de nuevo (en un ${b("VPS")} queda encendido 24 h).`,
      `El botón ${b("AutoTrading")} quedó apagado (debe estar en verde).`,
      "El robot salió del gráfico o el MT4 perdió la conexión con la corredora (esquina de abajo del MT4).",
      "La cuenta cambió de servidor o de contraseña en la corredora.",
    ],
    button: "Ver la situación de la cuenta",
    note: "¿Lo apagaste a propósito? Ignora este email. Si necesitas ayuda, responde o escríbeme por Telegram @AlessonFelipe89.",
  },
} as const;

type Row = { id: string; user_id: string; email: string; name: string | null; phone: string | null; country: string | null; login: string; last: string; sent: string[] | null; last_at: string | null; other_online: boolean };

export async function runOfflineNudge(now = Date.now(), opts: { dry?: boolean } = {}) {
  const rows = await db().execute<Row>(sql`
    select l.id::text, u.id::text user_id, u.email, u.name, u.phone, u.country, a.login, a.last_check_at::text last, l.onboard_mail sent, l.onboard_mail_at::text last_at,
           exists (select 1 from license_accounts x where x.login = a.login and x.last_check_at > now() - interval '2 hours') other_online
    from license_accounts a join licenses l on l.id = a.license_id join users u on u.id = l.user_id
    where l.status = 'active' and (l.expires_at is null or l.expires_at > now())
      and a.last_check_at is not null and a.last_check_at < now() - interval '24 hours' and a.last_check_at > now() - interval '30 days'
      and u.email not like '%@sem-email.invalid'
    order by u.id, a.login`);
  const admins = new Set((await getAdminEmails()).all);
  const byUser = new Map<string, Row[]>();
  const key = (r: Row) => `off:${r.login}:${r.last.slice(0, 10)}`;
  for (const r of rows) {
    if (r.other_online || admins.has(r.email.toLowerCase())) continue;
    if (weekdayHours(Date.parse(r.last), now) < OFF_H) continue;
    if ((r.sent ?? []).includes(key(r))) continue;
    if (r.last_at && now - Date.parse(r.last_at) < GAP_H * 3_600_000) continue;
    byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);
  }
  const out: { email: string; logins: string[] }[] = [];
  for (const list of byUser.values()) {
    const r0 = list[0];
    out.push({ email: r0.email, logins: list.map((r) => r.login) });
    if (opts.dry) continue;
    // MARCA ANTES DE ENVIAR (lição de 06/12)
    let ok = true;
    for (const r of list) {
      try {
        const done = await db()
          .update(schema.licenses)
          .set({ onboardMail: sql`array_append(${schema.licenses.onboardMail}, ${key(r)})`, onboardMailAt: new Date(now) })
          .where(and(eq(schema.licenses.id, r.id), sql`not (${key(r)} = any(${schema.licenses.onboardMail}))`))
          .returning({ id: schema.licenses.id });
        if (!done.length) ok = false;
      } catch (e) {
        console.error("offline nudge mark", r.email, e);
        ok = false;
      }
    }
    if (!ok) continue;
    const lang = langOf(r0.phone, r0.country);
    const t = OFF[lang];
    const first = (r0.name ?? "").trim().split(/\s+/)[0] ?? "";
    const oldest = Math.min(...list.map((r) => Date.parse(r.last)));
    const at = `${new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : lang === "es" ? "es-ES" : "en-US", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(oldest)} UTC`;
    const intro = t.intro(list.map((r) => r.login).join(", "), at);
    const href = `${SITE_URL.replace(/\/$/, "")}/${lang}/account`;
    try {
      await sendEmail({
        to: r0.email,
        subject: t.subject,
        html: brandEmail({
          lang,
          preheader: intro,
          eyebrow: lang === "pt" ? "Robô desligado" : lang === "es" ? "Robot apagado" : "Robot offline",
          title: t.title(first),
          blocks: [
            { kind: "p", html: esc(intro) },
            { kind: "steps", title: t.why, items: [...t.steps] },
            { kind: "button", href, label: t.button },
            { kind: "note", html: esc(t.note) },
          ],
        }),
        text: `${t.title(first)}\n\n${intro}\n\n${t.why}\n${t.steps.map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, "")}`).join("\n")}\n\n${t.button}: ${href}\n\n${t.note}`,
      });
      await logEvent("sistema", "offline.mail", `${list.map((r) => r.login).join(", ")} → ${r0.email}`);
    } catch (e) {
      console.error("offline nudge send", r0.email, e);
    }
  }
  return out;
}
