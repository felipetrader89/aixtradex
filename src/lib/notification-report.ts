import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, lt } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { isDemoServer } from "@/lib/panel";
import { noticeText, type NoticeKind } from "@/lib/notices";

// RELATÓRIO DAS NOTIFICAÇÕES (2026-12-06, pedido do Alesson: "visualizar tudo, uma página só com o relatório das notificações,
// filtros ontem/hoje/semana/mês e real/demo"). Junta o que o sininho mostra - operações do robô e do Ai X Signals (Connector),
// avisos (user_notices), alertas de preço e, no admin, os acontecimentos (activity) - num período inteiro, sem o limite do sino.

export const NOTIF_PERIODS = ["today", "yesterday", "week", "month", "30d"] as const;
export type NotifPeriod = (typeof NOTIF_PERIODS)[number];
export const parsePeriod = (v: string | undefined): NotifPeriod => (NOTIF_PERIODS.includes(v as NotifPeriod) ? (v as NotifPeriod) : "today");
export type NotifScope = "all" | "real" | "demo";
export const parseTzo = (v: string | undefined) => {
  const n = Number(v);
  return v != null && v !== "" && Number.isInteger(n) && Math.abs(n) <= 840 ? n : null;
};
export const parseNotifScope = (v: string | undefined): NotifScope => (v === "real" || v === "demo" ? v : "all");

// início/fim do período no fuso de quem vê (offset em minutos, como Date.getTimezoneOffset; cookie aix_tzo). Semana começa no domingo.
export function periodRange(p: NotifPeriod, tzo = 0, now = Date.now()) {
  const local = new Date(now - tzo * 60_000); // "relógio local" lido em UTC
  const day0 = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + tzo * 60_000;
  const D = 86_400_000;
  if (p === "today") return { from: new Date(day0), to: new Date(now + 60_000) };
  if (p === "yesterday") return { from: new Date(day0 - D), to: new Date(day0) };
  if (p === "week") return { from: new Date(day0 - local.getUTCDay() * D), to: new Date(now + 60_000) };
  if (p === "month") return { from: new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + tzo * 60_000), to: new Date(now + 60_000) };
  return { from: new Date(day0 - 29 * D), to: new Date(now + 60_000) };
}

export type NotifCat = "trades" | "signals" | "notices" | "affiliates" | "sales" | "clients" | "system";
export type NotifTone = "win" | "loss" | "sky" | "amber" | "violet" | "red" | "green" | "dim";
export type NotifRow = {
  key: string;
  cat: NotifCat;
  tone: NotifTone;
  icon: string;
  title: string;
  body: string;
  at: string;
  href: string | null;
  login?: string;
  demo?: boolean;
  net?: number;
  currency?: string | null;
};

const NOTICE_CAT: Record<string, NotifCat> = { signalNew: "signals", signalTarget: "signals", signalClosed: "signals", commission: "affiliates" };
const NOTICE_LOOK: Record<string, [string, NotifTone]> = {
  signalNew: ["🛰️", "sky"],
  signalTarget: ["🎯", "green"],
  signalClosed: ["📡", "sky"],
  goal: ["🏆", "green"],
  dayLoss: ["🛑", "red"],
  offline: ["⚠️", "amber"],
  news: ["📰", "amber"],
  analysis: ["🧠", "violet"],
  commission: ["🎁", "violet"],
  license: ["🔑", "amber"],
  update: ["⬆️", "sky"],
};
const SIDE: Record<string, [string, string]> = { pt: ["compra", "venda"], en: ["buy", "sell"], es: ["compra", "venta"] };
const ALERT: Record<string, (s: string, p: string, up: boolean) => [string, string]> = {
  pt: (s, p, up) => [`${s} chegou em ${p}`, up ? "O preço subiu até o seu alerta." : "O preço desceu até o seu alerta."],
  en: (s, p, up) => [`${s} reached ${p}`, up ? "Price rose to your alert." : "Price fell to your alert."],
  es: (s, p, up) => [`${s} llegó a ${p}`, up ? "El precio subió hasta tu alerta." : "El precio bajó hasta tu alerta."],
};
const fmtNum = (v: number) => String(Number(v.toFixed(5)));
const LIMIT = 3000;

// ------------------------------------------------------------------ cliente
export async function clientNotifications(userId: string, logins: string[], locale: string, from: Date, to: Date) {
  const lang = locale === "pt" || locale === "es" ? locale : "en";
  const stats = logins.length
    ? await db()
        .select({ login: schema.accountStats.login, server: schema.accountStats.server, currency: schema.accountStats.currency })
        .from(schema.accountStats)
        .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins)))
    : [];
  const demo = new Map(stats.map((s) => [s.login, isDemoServer(s.server)]));
  const cur = new Map(stats.map((s) => [s.login, s.currency]));
  const [trades, conn, notices, alerts] = await Promise.all([
    logins.length
      ? db()
          .select({ id: schema.robotTrades.id, login: schema.robotTrades.login, symbol: schema.robotTrades.symbol, side: schema.robotTrades.side, lots: schema.robotTrades.lots, net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt })
          .from(schema.robotTrades)
          .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, logins), gte(schema.robotTrades.closeAt, from), lt(schema.robotTrades.closeAt, to)))
          .orderBy(desc(schema.robotTrades.closeAt))
          .limit(LIMIT)
      : [],
    logins.length
      ? db()
          .select({ login: schema.connectorTrades.login, ticket: schema.connectorTrades.ticket, symbol: schema.connectorTrades.symbol, side: schema.connectorTrades.side, lots: schema.connectorTrades.lots, net: schema.connectorTrades.profit, currency: schema.connectorTrades.currency, closeAt: schema.connectorTrades.closeAt, signalId: schema.connectorTrades.signalId })
          .from(schema.connectorTrades)
          .where(and(inArray(schema.connectorTrades.login, logins), gte(schema.connectorTrades.closeAt, from), lt(schema.connectorTrades.closeAt, to)))
          .orderBy(desc(schema.connectorTrades.closeAt))
          .limit(LIMIT)
      : [],
    db()
      .select()
      .from(schema.userNotices)
      .where(and(eq(schema.userNotices.userId, userId), gte(schema.userNotices.createdAt, from), lt(schema.userNotices.createdAt, to)))
      .orderBy(desc(schema.userNotices.createdAt))
      .limit(LIMIT),
    db()
      .select()
      .from(schema.priceAlerts)
      .where(and(eq(schema.priceAlerts.userId, userId), isNotNull(schema.priceAlerts.triggeredAt), gte(schema.priceAlerts.triggeredAt, from), lt(schema.priceAlerts.triggeredAt, to)))
      .limit(200),
  ]);
  const rows: NotifRow[] = [];
  for (const t of trades) {
    const net = Number(t.net);
    rows.push({
      key: `r${t.id}`,
      cat: "trades",
      tone: net >= 0 ? "win" : "loss",
      icon: net >= 0 ? "💰" : "🛡️",
      title: t.symbol,
      body: `${SIDE[lang][t.side === 0 ? 0 : 1]} ${Number(t.lots).toFixed(2)}`,
      at: t.closeAt.toISOString(),
      href: "/account/room",
      login: t.login,
      demo: demo.get(t.login) ?? false,
      net,
      currency: cur.get(t.login) ?? null,
    });
  }
  for (const c of conn) {
    const net = Number(c.net);
    rows.push({
      key: `c${c.login}-${c.ticket}`,
      cat: "trades",
      tone: net >= 0 ? "win" : "loss",
      icon: net >= 0 ? "💰" : "🛡️",
      title: `📡 ${c.symbol}`,
      body: `${SIDE[lang][c.side === 0 ? 0 : 1]} ${Number(c.lots).toFixed(2)}${c.signalId ? ` · #${c.signalId}` : ""}`,
      at: c.closeAt.toISOString(),
      href: "/account/signals",
      login: c.login,
      demo: demo.get(c.login) ?? false,
      net,
      currency: c.currency ?? cur.get(c.login) ?? null,
    });
  }
  for (const n of notices) {
    const tx = noticeText(n.kind as NoticeKind, n.params, lang);
    const [icon, tone] = NOTICE_LOOK[n.kind] ?? ["🔔", "dim"];
    const sigTone: NotifTone = n.kind === "signalClosed" ? (Number(n.params.pips ?? 0) >= 0 ? "win" : "loss") : tone;
    rows.push({ key: `n${n.id}`, cat: NOTICE_CAT[n.kind] ?? "notices", tone: sigTone, icon, title: tx.title, body: tx.body, at: new Date(Number(n.params.at ?? n.createdAt.getTime())).toISOString(), href: n.href });
  }
  for (const a of alerts) {
    const [title, body] = ALERT[lang](a.symbol, fmtNum(Number(a.price)), a.direction === "above");
    rows.push({ key: `a${a.id}`, cat: "notices", tone: "amber", icon: "🔔", title, body, at: a.triggeredAt!.toISOString(), href: `/account/tools#${a.symbol}` });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

// ------------------------------------------------------------------ admin
const ACT: Record<string, { icon: string; label: string; cat: NotifCat; tone: NotifTone }> = {
  paid: { icon: "💰", label: "Pagamento confirmado", cat: "sales", tone: "win" },
  order: { icon: "🛒", label: "Pedido novo", cat: "sales", tone: "amber" },
  ai: { icon: "🤖", label: "Gasto da IA", cat: "system", tone: "amber" },
  signup: { icon: "✨", label: "Cadastro novo", cat: "clients", tone: "sky" },
  trial: { icon: "🎁", label: "Teste grátis ativado", cat: "clients", tone: "green" },
  claim: { icon: "🔑", label: "Pedido de acesso", cat: "clients", tone: "violet" },
  online: { icon: "🟢", label: "Cliente entrou no portal", cat: "clients", tone: "dim" },
  download: { icon: "⬇️", label: "Cliente baixou o robô", cat: "clients", tone: "dim" },
  offline: { icon: "⚠️", label: "Robô de cliente parou", cat: "system", tone: "amber" },
  engine: { icon: "🚨", label: "Motor de sinais parado", cat: "system", tone: "red" },
  signal: { icon: "📡", label: "Sinal encerrado", cat: "signals", tone: "sky" },
  signalNew: { icon: "🛰️", label: "Sinal novo publicado", cat: "signals", tone: "sky" },
  payout: { icon: "🏧", label: "Pedido de saque (indicação)", cat: "affiliates", tone: "amber" },
  commission: { icon: "🎁", label: "Comissão gerada", cat: "affiliates", tone: "violet" },
  referral: { icon: "🤝", label: "Cadastro por indicação", cat: "affiliates", tone: "violet" },
};
export const ADMIN_ACT = ACT;

export async function adminNotifications(from: Date, to: Date, scope: NotifScope) {
  const P = PRODUCT.slug;
  const [acts, trades] = await Promise.all([
    db()
      .select({ item: schema.activity, name: schema.users.name })
      .from(schema.activity)
      .leftJoin(schema.users, eq(schema.users.id, schema.activity.userId))
      .where(and(gte(schema.activity.createdAt, from), lt(schema.activity.createdAt, to)))
      .orderBy(desc(schema.activity.id))
      .limit(1500),
    db().execute<{ uid: string; login: string; symbol: string; side: number; lots: string; net: string; currency: string | null; demo: boolean; close_at: string; src: string; sig: number | null }>(sql`
      select * from (
        select ('r' || t.id) uid, t.login, t.symbol, t.side, t.lots::text, t.net::text, s.currency, coalesce(s.server, '') ~* '(demo|trial|contest|virtual|practice)' demo, t.close_at::text, 'robot' src, null::int sig
        from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
        where t.product = ${P} and t.close_at >= ${from.toISOString()}::timestamptz and t.close_at < ${to.toISOString()}::timestamptz
        union all
        select ('c' || c.login || '-' || c.ticket), c.login, c.symbol, c.side, c.lots::text, c.profit::text, c.currency, coalesce(s.server, '') ~* '(demo|trial|contest|virtual|practice)', c.close_at::text, 'sig', c.signal_id
        from connector_trades c left join account_stats s on s.product = ${P} and s.login = c.login
        where c.close_at >= ${from.toISOString()}::timestamptz and c.close_at < ${to.toISOString()}::timestamptz
      ) x order by close_at desc limit 8000`),
  ]);
  const rows: NotifRow[] = [];
  for (const { item: i, name } of acts) {
    const k = ACT[i.kind];
    if (!k) continue;
    const who = name || (i.email && !i.email.endsWith("@sem-email.invalid") ? i.email : "") || "";
    // sinal encerrado: "#12 XAUUSD compra · tp2 · +180 pips" -> verde no + e vermelho no -
    const tone: NotifTone = i.kind === "signal" ? (/· -\d/.test(i.detail ?? "") ? "loss" : /· \+\d/.test(i.detail ?? "") ? "win" : "sky") : k.tone;
    rows.push({ key: `a${i.id}`, cat: k.cat, tone, icon: k.icon, title: k.label, body: [who, i.detail].filter(Boolean).join(" · "), at: i.createdAt.toISOString(), href: i.userId ? `/admin/customers/${i.userId}` : null });
  }
  for (const t of trades) {
    if (scope === "real" && t.demo) continue;
    if (scope === "demo" && !t.demo) continue;
    const net = Number(t.net);
    rows.push({
      key: t.uid,
      cat: "trades",
      tone: net >= 0 ? "win" : "loss",
      icon: net >= 0 ? "💰" : "🛡️",
      title: t.src === "sig" ? `📡 ${t.symbol}` : t.symbol,
      body: `${t.side === 0 ? "compra" : "venda"} ${Number(t.lots).toFixed(2)}${t.sig ? ` · sinal #${t.sig}` : ""}`,
      at: new Date(t.close_at).toISOString(),
      href: `/admin/trades?l=${t.login}`,
      login: t.login,
      demo: Boolean(t.demo),
      net,
      currency: t.currency,
    });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

// resumo do topo da página
export function notifSummary(rows: NotifRow[]) {
  const tr = rows.filter((r) => r.cat === "trades");
  const wins = tr.filter((r) => (r.net ?? 0) >= 0).length;
  const byCur = new Map<string, number>();
  for (const r of tr) byCur.set(r.currency || "USD", (byCur.get(r.currency || "USD") ?? 0) + (r.net ?? 0));
  const count = (c: NotifCat) => rows.filter((r) => r.cat === c).length;
  return {
    total: rows.length,
    trades: tr.length,
    wins,
    losses: tr.length - wins,
    rate: tr.length ? Math.round((wins / tr.length) * 100) : null,
    net: [...byCur.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])),
    best: tr.reduce<NotifRow | null>((m, r) => (!m || (r.net ?? 0) > (m.net ?? 0) ? r : m), null),
    worst: tr.reduce<NotifRow | null>((m, r) => (!m || (r.net ?? 0) < (m.net ?? 0) ? r : m), null),
    signals: count("signals"),
    notices: count("notices"),
    affiliates: count("affiliates"),
    sales: count("sales"),
    clients: count("clients"),
    system: count("system"),
  };
}
