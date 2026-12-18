import "server-only";
import { and, desc, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { getAdminEmails, getSetting, logEvent, setSetting } from "@/lib/config";
import { getScoreUnit, signalReport } from "@/lib/signals";
import { fmtScore, fromPips } from "@/lib/score-unit";
import { strategyScoreboard } from "@/lib/strategy-scoreboard";
import { optOutUrl } from "@/lib/mail-optout";

// 17/12 (Alesson): EMAIL SEMANAL - toda segunda (a partir das 12h UTC) o resumo da semana anterior: placar da sala de sinais,
// os melhores sinais, as estratégias que mais acertaram nas contas da casa (contando as ordens abertas) e como ligar o mesmo na
// conta do cliente. Pra todos os cadastrados com email de verdade que não pediram pra sair (users.mail_opt_out_at). MARCA ANTES
// DE ENVIAR (contact_log key wk:<semana>:<cliente>), até 20 por minuto, só com o interruptor ligado em Admin → Atendimento.
const PER_RUN = 20;

const T = {
  pt: {
    subject: (d: string) => `Os melhores resultados da semana · ${d}`,
    title: "Os melhores resultados da semana",
    intro: (a: string, b: string) => `Resumo de ${a} a ${b}: o que funcionou melhor no robô e na sala de sinais, e como ligar o mesmo na sua conta.`,
    room: "Sala de sinais (Ai X Signals)",
    rows: { pub: "Sinais publicados", closed: "Encerrados", wr: "Acerto", net: "Resultado da sala" },
    best: "Melhores sinais da semana",
    side: ["compra", "venda"],
    strat: "Estratégias que mais acertaram (contas da casa)",
    stratRow: (n: string, ops: number, wr: number) => `${n} - ${ops} operações, ${wr}% de acerto`,
    none: "Semana fraca pras estratégias: nenhuma bateu o mínimo de acerto. Seguimos medindo.",
    how: "Como ter o mesmo na sua conta",
    steps: ["Abra Ai X Estratégias no painel e ative a estratégia que você escolheu (o passo a passo faz tudo).", "Ligue a sala de sinais em Ai X Signals pra receber os sinais na sua conta.", "Ajuste o risco e a meta do dia no Dashboard."],
    button: "Abrir o painel",
    risk: "Resultado passado não garante resultado futuro. Opere só com o risco que você aceita perder.",
    out: "Não quer mais receber este resumo?",
    outLink: "Clique aqui",
  },
  en: {
    subject: (d: string) => `The week's best results · ${d}`,
    title: "The week's best results",
    intro: (a: string, b: string) => `Summary from ${a} to ${b}: what worked best in the robot and the signals room, and how to turn the same on in your account.`,
    room: "Signals room (Ai X Signals)",
    rows: { pub: "Signals published", closed: "Closed", wr: "Win rate", net: "Room result" },
    best: "Best signals of the week",
    side: ["buy", "sell"],
    strat: "Strategies with the highest win rate (house accounts)",
    stratRow: (n: string, ops: number, wr: number) => `${n} - ${ops} trades, ${wr}% win rate`,
    none: "A weak week for the strategies: none reached the minimum win rate. We keep measuring.",
    how: "How to get the same in your account",
    steps: ["Open Ai X Strategies in the dashboard and turn on the strategy you chose (the step by step does it all).", "Turn on the signals room in Ai X Signals to get the signals in your account.", "Set the risk and the daily goal on the Dashboard."],
    button: "Open the dashboard",
    risk: "Past results do not guarantee future results. Only trade with risk you can afford to lose.",
    out: "Don't want this summary anymore?",
    outLink: "Click here",
  },
  es: {
    subject: (d: string) => `Los mejores resultados de la semana · ${d}`,
    title: "Los mejores resultados de la semana",
    intro: (a: string, b: string) => `Resumen del ${a} al ${b}: lo que mejor funcionó en el robot y en la sala de señales, y cómo activar lo mismo en tu cuenta.`,
    room: "Sala de señales (Ai X Signals)",
    rows: { pub: "Señales publicadas", closed: "Cerradas", wr: "Acierto", net: "Resultado de la sala" },
    best: "Mejores señales de la semana",
    side: ["compra", "venta"],
    strat: "Estrategias con más acierto (cuentas de la casa)",
    stratRow: (n: string, ops: number, wr: number) => `${n} - ${ops} operaciones, ${wr}% de acierto`,
    none: "Semana floja para las estrategias: ninguna alcanzó el acierto mínimo. Seguimos midiendo.",
    how: "Cómo tener lo mismo en tu cuenta",
    steps: ["Abre Ai X Estrategias en el panel y activa la estrategia que elegiste (el paso a paso hace todo).", "Activa la sala de señales en Ai X Signals para recibir las señales en tu cuenta.", "Ajusta el riesgo y la meta del día en el Dashboard."],
    button: "Abrir el panel",
    risk: "Resultados pasados no garantizan resultados futuros. Opera solo con el riesgo que aceptas perder.",
    out: "¿No quieres recibir más este resumen?",
    outLink: "Haz clic aquí",
  },
} as const;

// semana anterior (segunda 00h UTC até a segunda seguinte)
export function lastWeek(now = new Date()) {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const thisMon = day - ((now.getUTCDay() + 6) % 7) * 86_400_000;
  const from = new Date(thisMon - 7 * 86_400_000);
  return { from, to: new Date(thisMon), key: from.toISOString().slice(0, 10) };
}

// os números da semana (calculados uma vez por envio)
export async function digestData(now = new Date()) {
  const w = lastWeek(now);
  const unit = await getScoreUnit();
  const report = await signalReport(w.from, w.to);
  const best = await db()
    .select()
    .from(schema.signals)
    .where(and(gte(schema.signals.closedAt, w.from), lt(schema.signals.closedAt, w.to), sql`${schema.signals.resultPips} > 0`))
    .orderBy(desc(schema.signals.resultPips))
    .limit(40);
  const strats = (await strategyScoreboard({ days: 7 }).catch(() => []))
    .filter((s) => s.closed >= 3 && s.wrReal >= 60 && s.realNet > 0)
    .sort((a, b) => b.wrReal - a.wrReal || b.realNet - a.realNet);
  const seen = new Set<string>();
  const top = strats.filter((s) => (seen.has(s.name) ? false : (seen.add(s.name), true))).slice(0, 3);
  return {
    week: w,
    unit,
    room: { signals: report.signals, closed: report.closed, wr: report.closed ? Math.round((report.wins / report.closed) * 100) : 0, net: report.net },
    // ordem pelo resultado na unidade do placar (em pips o BTC sempre ganhava do ouro)
    best: best.map((s) => ({ symbol: s.symbol, side: s.side, status: s.status, result: fromPips(Number(s.resultPips ?? 0), s, unit) })).sort((x, y) => y.result - x.result).slice(0, 3),
    top: top.map((s) => ({ name: s.name, ops: s.closed + s.openLosing, wr: s.wrReal })),
  };
}
type Data = Awaited<ReturnType<typeof digestData>>;

export function digestEmail(lang: EmailLang, d: Data, userId: string | null) {
  const t = T[lang];
  const df = (x: Date) => x.toLocaleDateString(lang === "en" ? "en-GB" : lang, { day: "2-digit", month: "2-digit", timeZone: "UTC" });
  const a = df(d.week.from);
  const b = df(new Date(d.week.to.getTime() - 86_400_000));
  const sc = (v: number) => fmtScore(v, d.unit, lang);
  const out = userId ? optOutUrl(userId, lang) : "https://app.aixtradex.com";
  const href = `https://app.aixtradex.com/${lang}/account`;
  const html = brandEmail({
    lang,
    preheader: t.intro(a, b),
    eyebrow: "Ai X TradeX",
    title: t.title,
    blocks: [
      { kind: "p", html: esc(t.intro(a, b)) },
      { kind: "facts", title: t.room, rows: [[t.rows.pub, String(d.room.signals)], [t.rows.closed, String(d.room.closed)], [t.rows.wr, `${d.room.wr}%`], [t.rows.net, sc(d.room.net)]] },
      ...(d.best.length ? [{ kind: "steps" as const, title: t.best, items: d.best.map((s) => esc(`${s.symbol} ${t.side[s.side] ?? ""} · ${s.status.toUpperCase()} · ${sc(s.result)}`)) }] : []),
      d.top.length ? { kind: "steps" as const, title: t.strat, items: d.top.map((s) => esc(t.stratRow(s.name, s.ops, s.wr))) } : { kind: "note" as const, html: esc(t.none) },
      { kind: "steps", title: t.how, items: t.steps.map(esc) },
      { kind: "button", href, label: t.button },
      { kind: "note", html: esc(t.risk) },
      { kind: "p", html: `<span style="font-size:12px;color:#8b98a9">${esc(t.out)} <a href="${out}" style="color:#8b98a9">${esc(t.outLink)}</a></span>` },
    ],
  });
  const text = [
    t.title,
    t.intro(a, b),
    `${t.room}: ${t.rows.pub} ${d.room.signals} · ${t.rows.closed} ${d.room.closed} · ${t.rows.wr} ${d.room.wr}% · ${t.rows.net} ${sc(d.room.net)}`,
    d.best.length ? `${t.best}:\n${d.best.map((s) => `- ${s.symbol} ${t.side[s.side] ?? ""} · ${s.status.toUpperCase()} · ${sc(s.result)}`).join("\n")}` : "",
    d.top.length ? `${t.strat}:\n${d.top.map((s) => `- ${t.stratRow(s.name, s.ops, s.wr)}`).join("\n")}` : t.none,
    `${t.how}:\n${t.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}`,
    `${t.button}: ${href}`,
    t.risk,
    `${t.out} ${out}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject: t.subject(`${a} - ${b}`), html, text };
}

type Row = { id: string; email: string; name: string | null; phone: string | null; country: string | null };

// segunda a partir das 12h UTC: manda o resumo da semana anterior, 20 por minuto, até acabar a lista
export async function runWeeklyDigest(now = new Date(), opts: { dry?: boolean } = {}) {
  const cfg = await getSetting("weekly_digest");
  if (!opts.dry && cfg?.enabled !== true) return [];
  if (!opts.dry && (now.getUTCDay() !== 1 || now.getUTCHours() < 12)) return [];
  const w = lastWeek(now);
  const rows = await db().execute<Row>(sql`
    select u.id::text, u.email, u.name, u.phone, u.country from users u
    where u.email not like '%.invalid' and u.mail_opt_out_at is null
      and not exists (select 1 from contact_log c where c.key = ${"wk:" + w.key + ":"} || u.id::text)
    order by u.created_at limit 500`);
  const admins = new Set((await getAdminEmails()).all);
  const list = rows.filter((r) => !admins.has(r.email.toLowerCase()));
  if (opts.dry) return list.map((r) => ({ email: r.email }));
  if (!list.length) return [];
  const data = await digestData(now);
  const out: { email: string }[] = [];
  for (const r of list.slice(0, PER_RUN)) {
    const key = `wk:${w.key}:${r.id}`;
    const marked = await db().insert(schema.contactLog).values({ userId: r.id, channel: "email", kind: "weekly", key, by: "auto", note: `resumo da semana ${w.key}` }).onConflictDoNothing().returning({ id: schema.contactLog.id });
    if (!marked.length) continue;
    const mail = digestEmail(langOf(r.phone, r.country), data, r.id);
    try {
      await sendEmail({ to: r.email, subject: mail.subject, html: mail.html, text: mail.text });
      out.push({ email: r.email });
    } catch (e) {
      console.error("weekly digest send", r.email, e);
    }
  }
  if (out.length) await logEvent("sistema", "weekly.mail", `resumo ${w.key}: ${out.length} enviados`);
  await setSetting("weekly_digest", { ...(cfg ?? {}), lastRun: new Date().toISOString() });
  return out;
}

// teste: manda o resumo pros emails do admin (nos 3 idiomas, pra conferir)
export async function sendDigestTest(to: string) {
  const data = await digestData();
  for (const lang of ["pt", "en", "es"] as const) {
    const mail = digestEmail(lang, data, null);
    await sendEmail({ to, subject: `[TESTE ${lang.toUpperCase()}] ${mail.subject}`, html: mail.html, text: mail.text });
  }
  return data;
}
