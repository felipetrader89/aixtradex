import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { SITE_URL } from "@/lib/notify";
import { getAdminEmails, logEvent } from "@/lib/config";
import { PRODUCT } from "@/lib/plans";
import { CONNECTOR, connLabel, connOlder, currentConnector, currentRobotVersion, getConnectorSunset, getRobotSunset, isOutdated, versionLabel, type RobotSunset } from "@/lib/robot-update";

// EMAIL DE VERSÃO NOVA (2026-12-08, pedido do Alesson: "quando tiver uma nova versão do robô ou do Connector no painel, email
// automático pros clientes baixarem e atualizarem"). Roda na rotina de cada minuto:
//  • robô: cliente com alguma conta rodando versão mais velha que a atual (robô conectou nos últimos 7 dias);
//  • Connector: cliente com a sala ligada numa conta cujo Connector é mais velho que o atual.
// Um email por cliente por versão (tabela release_mails, MARCA ANTES DE ENVIAR); robô e Connector juntos no mesmo email quando
// os dois estão atrasados. Só começa 10 min depois da publicação (dá tempo de subir os 3 idiomas) e manda no máximo 15 por rodada.
const WAIT_MS = 10 * 60_000;
const PER_RUN = 15;

type Need = { product: string; version: string; label: string; from: string; fromRaw: string; logins: string[] };

const L = {
  pt: {
    subject: (n: string) => `Versão nova disponível: ${n}`,
    title: "Tem versão nova pra você instalar",
    intro: "Saiu uma versão nova no seu painel. Atualizar leva 2 minutos e os seus ajustes continuam iguais (ficam salvos no site).",
    facts: "O que atualizar",
    acc: (l: string[]) => `conta ${l.join(", ")}`,
    news: "O que mudou",
    deadline: (d: string) => `A versão antiga para de funcionar em ${d}. Atualize antes pra não ficar sem operar.`,
    steps: [
      `No painel, abra <b style="color:#fff">Downloads</b> e baixe a versão nova no seu idioma.`,
      `No MT4: <b style="color:#fff">Arquivo → Abrir pasta de dados → MQL4 → Experts</b> e cole o arquivo novo (pode apagar o antigo).`,
      `Feche e abra o MT4 de novo e coloque a versão nova no gráfico no lugar da antiga, com o AutoTrading verde.`,
      `Pronto: em alguns minutos o painel mostra a versão nova e o aviso de atualização some.`,
    ],
    button: "Baixar a versão nova",
    note: "Ficou com dúvida em algum passo? Responda este email ou me chame no Telegram @AlessonFelipe89.",
    robot: "Robô Ai X PULSE RS",
    conn: "Ai X Connector (sinais)",
  },
  en: {
    subject: (n: string) => `New version available: ${n}`,
    title: "There's a new version for you to install",
    intro: "A new version is out in your dashboard. Updating takes 2 minutes and your settings stay the same (they're saved on the site).",
    facts: "What to update",
    acc: (l: string[]) => `account ${l.join(", ")}`,
    news: "What's new",
    deadline: (d: string) => `The old version stops working on ${d}. Update before then so you don't stop trading.`,
    steps: [
      `In the dashboard, open <b style="color:#fff">Downloads</b> and download the new version in your language.`,
      `In MT4: <b style="color:#fff">File → Open Data Folder → MQL4 → Experts</b> and paste the new file (you can delete the old one).`,
      `Close and reopen MT4, then put the new version on the chart in place of the old one, with AutoTrading green.`,
      `Done: within a few minutes the dashboard shows the new version and the update notice goes away.`,
    ],
    button: "Download the new version",
    note: "Stuck on a step? Reply to this email or message me on Telegram @AlessonFelipe89.",
    robot: "Ai X PULSE RS robot",
    conn: "Ai X Connector (signals)",
  },
  es: {
    subject: (n: string) => `Nueva versión disponible: ${n}`,
    title: "Hay una versión nueva para instalar",
    intro: "Salió una versión nueva en tu panel. Actualizar toma 2 minutos y tus ajustes siguen iguales (quedan guardados en el sitio).",
    facts: "Qué actualizar",
    acc: (l: string[]) => `cuenta ${l.join(", ")}`,
    news: "Qué cambió",
    deadline: (d: string) => `La versión antigua deja de funcionar el ${d}. Actualiza antes para no quedarte sin operar.`,
    steps: [
      `En el panel, abre <b style="color:#fff">Descargas</b> y descarga la versión nueva en tu idioma.`,
      `En MT4: <b style="color:#fff">Archivo → Abrir carpeta de datos → MQL4 → Experts</b> y pega el archivo nuevo (puedes borrar el antiguo).`,
      `Cierra y abre el MT4 de nuevo y pon la versión nueva en el gráfico en lugar de la antigua, con el AutoTrading en verde.`,
      `Listo: en unos minutos el panel muestra la versión nueva y el aviso de actualización desaparece.`,
    ],
    button: "Descargar la versión nueva",
    note: "¿Dudas en algún paso? Responde este email o escríbeme por Telegram @AlessonFelipe89.",
    robot: "Robot Ai X PULSE RS",
    conn: "Ai X Connector (señales)",
  },
} as const;

function deadlineText(s: RobotSunset | null, running: string, older: (a: string, b: string) => boolean, lang: EmailLang): string | null {
  if (!s?.enforce) return null;
  const at = new Date(s.deadline).getTime();
  if (!(at > Date.now())) return null;
  // o prazo só interessa se ele trava a versão que o cliente está rodando
  if (older(running, s.version)) {
    const d = new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : lang === "es" ? "es-ES" : "en-US", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(at);
    return L[lang].deadline(`${d} UTC`);
  }
  return null;
}

export async function runReleaseMail(now = Date.now()) {
  const [robot, conn] = await Promise.all([currentRobotVersion(), currentConnector()]);
  const ready = (v: { createdAt: Date } | null) => v && now - v.createdAt.getTime() >= WAIT_MS;
  const users = await db().execute<{ user_id: string; email: string; name: string | null; phone: string | null; country: string | null; robot: { login: string; v: string }[] | null; conn: { login: string; v: string }[] | null }>(sql`
    select u.id::text user_id, u.email, u.name, u.phone, u.country,
      (select json_agg(json_build_object('login', a.login, 'v', a.last_ea_version)) from license_accounts a join licenses x on x.id = a.license_id
        where x.user_id = u.id and x.status = 'active' and a.last_ea_version is not null and a.last_check_at > now() - interval '7 days') robot,
      (select json_agg(json_build_object('login', s.login, 'v', s.conn_version)) from signal_settings s
        where s.user_id = u.id and s.active and s.conn_version is not null) conn
    from users u
    where u.email not like '%@sem-email.invalid'
      and exists (select 1 from licenses l where l.user_id = u.id and l.status = 'active' and (l.expires_at is null or l.expires_at > now()))
      -- recebeu outro email automático (primeiro acesso / robô desligado / boas-vindas) há menos de 12 h: espera, pra não chegar 2 juntos
      and not exists (select 1 from licenses l where l.user_id = u.id and l.onboard_mail_at > now() - interval '12 hours')`);
  const admins = new Set((await getAdminEmails()).all);
  const [robotSunset, connSunset] = await Promise.all([getRobotSunset(), getConnectorSunset()]);
  let sent = 0;
  for (const u of users) {
    if (sent >= PER_RUN) break;
    if (admins.has(u.email.toLowerCase())) continue;
    const needs: Need[] = [];
    if (robot && ready(robot)) {
      const old = (u.robot ?? []).filter((r) => isOutdated(r.v, robot.version));
      if (old.length) needs.push({ product: PRODUCT.slug, version: robot.version, label: versionLabel(robot.version), from: versionLabel(old[0].v), fromRaw: old[0].v, logins: [...new Set(old.map((r) => r.login))] });
    }
    if (conn && ready(conn)) {
      const old = (u.conn ?? []).filter((r) => connOlder(r.v, conn.version));
      if (old.length) needs.push({ product: CONNECTOR, version: conn.version, label: connLabel(conn.version), from: connLabel(old[0].v), fromRaw: old[0].v, logins: [...new Set(old.map((r) => r.login))] });
    }
    if (!needs.length) continue;
    // marca antes de enviar: só fica o que ainda não tinha sido marcado (outra rodada pode ter pego)
    const marked: Need[] = [];
    for (const n of needs) {
      const r = await db().execute<{ user_id: string }>(sql`
        insert into release_mails (user_id, product, version) values (${u.user_id}::uuid, ${n.product}, ${n.version})
        on conflict do nothing returning user_id::text`);
      if (r.length) marked.push(n);
    }
    if (!marked.length) continue;
    sent++;
    const lang = langOf(u.phone, u.country);
    const t = L[lang];
    const vers = (await db().execute<{ product: string; notes: string | null; i18n: Record<string, string> | null }>(sql`
      select product, notes, notes_i18n i18n from product_versions where is_current and product in (${PRODUCT.slug}, ${CONNECTOR})`)) as { product: string; notes: string | null; i18n: Record<string, string> | null }[];
    const notesOf = (p: string) => {
      const v = vers.find((x) => x.product === p);
      return (v?.i18n?.[lang] ?? v?.notes ?? "").trim();
    };
    const name = (n: Need) => (n.product === CONNECTOR ? `${t.conn} ${n.label}` : `${t.robot} ${n.label}`);
    const rows: [string, string][] = marked.map((n) => [name(n), `${n.from} → ${n.label} · ${t.acc(n.logins)}`]);
    const dl = marked
      .map((n) => (n.product === CONNECTOR ? deadlineText(connSunset, n.fromRaw, connOlder, lang) : deadlineText(robotSunset, n.fromRaw, isOutdated, lang)))
      .filter(Boolean) as string[];
    const notes = marked.map((n) => [name(n), notesOf(n.product)] as const).filter(([, x]) => x);
    const href = `${SITE_URL.replace(/\/$/, "")}/${lang}/account/downloads`;
    const blocks = [
      { kind: "p" as const, html: esc(t.intro) },
      { kind: "facts" as const, title: t.facts, rows },
      ...notes.map(([n, x]) => ({ kind: "p" as const, html: `<b style="color:#fff">${esc(t.news)} · ${esc(n)}</b><br>${esc(x).replace(/\n/g, "<br>")}` })),
      ...dl.map((d) => ({ kind: "note" as const, html: esc(d) })),
      { kind: "steps" as const, items: [...t.steps] },
      { kind: "button" as const, href, label: t.button },
      { kind: "note" as const, html: esc(t.note) },
    ];
    const subject = t.subject(marked.map(name).join(" + "));
    try {
      await sendEmail({
        to: u.email,
        subject,
        html: brandEmail({ lang, preheader: t.intro, eyebrow: lang === "pt" ? "Atualização" : lang === "es" ? "Actualización" : "Update", title: t.title, blocks }),
        text: `${t.title}\n\n${t.intro}\n\n${rows.map(([a, b]) => `${a}: ${b}`).join("\n")}\n\n${notes.map(([n, x]) => `${t.news} · ${n}\n${x}`).join("\n\n")}${dl.length ? `\n\n${dl.join("\n")}` : ""}\n\n${t.steps.map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, "")}`).join("\n")}\n\n${t.button}: ${href}\n\n${t.note}`,
      });
      await logEvent("sistema", "release.mail", `${marked.map((n) => `${n.product} ${n.version}`).join(" + ")} → ${u.email}`);
    } catch (e) {
      console.error("release mail send", u.email, e);
    }
  }
}
