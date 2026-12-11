import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { NEWS_SLOT, PA_SLOT, slotKeyOfOffset, type SlotSince } from "@/lib/robot-options";

// 2026-12-11 HISTÓRICO DAS OPERAÇÕES (pedido do Alesson: "não achei o histórico das operações em lugar nenhum no painel"):
// todas as operações FECHADAS das contas do cliente, do robô (com a estratégia de cada uma: Estratégia N + nome, Notícias, Price
// Action) e do Ai X Connector (sinal da sala: nº do sinal + método). Resultado em dinheiro da conta (com swap e comissão).

export type HistOrigin = "robot" | "news" | "pa" | "signals";
export type HistRow = {
  key: string;
  login: string;
  origin: HistOrigin;
  slotKey: string | null; // "1".."10" nas estratégias do robô
  strategy: string | null; // nome da estratégia (o atual da vaga; "anterior" quando a operação é de antes da troca)
  former: boolean;
  signalId: number | null;
  method: string | null;
  symbol: string;
  side: number;
  lots: number;
  openPrice: number;
  closePrice: number;
  openAt: Date;
  closeAt: Date;
  net: number;
  currency: string | null;
};

export const HIST_PERIODS = ["today", "7", "30", "90", "365"] as const;
export type HistPeriod = (typeof HIST_PERIODS)[number];
const sinceOf = (p: HistPeriod) => {
  if (p === "today") {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    return d;
  }
  return new Date(Date.now() - Number(p) * 86400_000);
};

export async function tradeHistory(logins: string[], period: HistPeriod, limit = 1000): Promise<HistRow[]> {
  if (!logins.length) return [];
  const since = sinceOf(period);
  const [robot, conn, settings, stats] = await Promise.all([
    db()
      .select()
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, logins), gte(schema.robotTrades.closeAt, since)))
      .orderBy(desc(schema.robotTrades.closeAt))
      .limit(limit),
    db()
      .select()
      .from(schema.connectorTrades)
      .where(and(inArray(schema.connectorTrades.login, logins), gte(schema.connectorTrades.closeAt, since)))
      .orderBy(desc(schema.connectorTrades.closeAt))
      .limit(limit),
    db()
      .select({ login: schema.robotSettings.login, params: schema.robotSettings.params })
      .from(schema.robotSettings)
      .where(and(eq(schema.robotSettings.product, PRODUCT.slug), inArray(schema.robotSettings.login, logins))),
    db()
      .select({ login: schema.accountStats.login, currency: schema.accountStats.currency })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins))),
  ]);
  const cur = new Map(stats.map((s) => [s.login, s.currency ?? null]));
  // nome atual de cada vaga + desde quando (operação mais velha que a troca = "estratégia anterior")
  const names = new Map<string, { name: string; since: number }>();
  for (const s of settings) {
    const p = (s.params ?? {}) as { name1?: string; slots?: Record<string, { name?: string }>; slotSince?: SlotSince };
    const since = p.slotSince ?? {};
    const at = (k: string) => (since[k as keyof SlotSince] ? new Date(since[k as keyof SlotSince]!).getTime() : 0);
    if (p.name1) names.set(`${s.login}|1`, { name: p.name1, since: at("1") });
    for (const [k, v] of Object.entries(p.slots ?? {})) if (v?.name) names.set(`${s.login}|${k}`, { name: v.name, since: at(k) });
  }
  const sigIds = [...new Set(conn.map((c) => c.signalId).filter((x): x is number => x != null))];
  const sigs = sigIds.length
    ? await db().select({ id: schema.signals.id, method: schema.signals.method }).from(schema.signals).where(inArray(schema.signals.id, sigIds))
    : [];
  const methodOf = new Map(sigs.map((s) => [s.id, s.method]));
  const rows: HistRow[] = [];
  for (const t of robot) {
    const origin: HistOrigin = t.slot === NEWS_SLOT ? "news" : t.slot === PA_SLOT ? "pa" : "robot";
    const slotKey = origin === "robot" ? slotKeyOfOffset(t.slot) : null;
    const nm = slotKey ? names.get(`${t.login}|${slotKey}`) : undefined;
    // vaga vazia hoje (estratégia removida) ou trocada depois da operação = "estratégia anterior"
    const former = nm ? Boolean(nm.since && t.openAt.getTime() < nm.since) : Boolean(slotKey && slotKey !== "1");
    rows.push({
      key: `r${t.id}`,
      login: t.login,
      origin,
      slotKey,
      strategy: nm && !former ? nm.name : null,
      former,
      signalId: null,
      method: null,
      symbol: t.symbol,
      side: t.side,
      lots: Number(t.lots),
      openPrice: Number(t.openPrice),
      closePrice: Number(t.closePrice),
      openAt: t.openAt,
      closeAt: t.closeAt,
      net: Number(t.net),
      currency: cur.get(t.login) ?? null,
    });
  }
  for (const c of conn) {
    rows.push({
      key: `c${c.login}-${c.ticket}`,
      login: c.login,
      origin: "signals",
      slotKey: null,
      strategy: null,
      former: false,
      signalId: c.signalId,
      method: c.signalId != null ? (methodOf.get(c.signalId) ?? null) : null,
      symbol: c.symbol,
      side: c.side,
      lots: Number(c.lots),
      openPrice: Number(c.openPrice),
      closePrice: Number(c.closePrice),
      openAt: c.openAt,
      closeAt: c.closeAt,
      net: Number(c.profit),
      currency: c.currency ?? cur.get(c.login) ?? null,
    });
  }
  return rows.sort((a, b) => b.closeAt.getTime() - a.closeAt.getTime()).slice(0, limit);
}
