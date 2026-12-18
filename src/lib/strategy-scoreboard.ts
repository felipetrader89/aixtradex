import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getRobotConfig } from "@/lib/robot-settings";
import { SLOT_KEYS, slotKeyOfOffset, slotOffsetOfKey } from "@/lib/robot-options";
import { slotBankMatch } from "@/lib/strategy-bank";
import { PRODUCT } from "@/lib/plans";
import { riskResolver } from "@/lib/trade-r";

// 17/12 (Alesson): placar de TODAS as estratégias que rodam nas 3 demos, pro "Motor das estratégias aprovadas" do Ai X Cloud.
// Conta só desde que a estratégia entrou no lugar dela (slotSince) e INCLUI as ordens ABERTAS: grade e estratégias que seguram
// perda aberta parecem 100% só pelas fechadas (Grade a favor da tendência em 17/12: 18 de 18 fechadas no lucro, +US$173,
// e 5 vendas abertas em -US$236). Aprovada = acerto real >= 70%, 10+ operações e resultado real positivo (18/12: em R quando
// o risco da entrada é conhecido - lib/trade-r.ts).

export const DEMO_LOGINS = ["74033338", "74034980", "4962145"];
export const APPROVE_WR = 70;
export const APPROVE_MIN_OPS = 10;

export type StrategyScore = {
  login: string;
  slot: number;
  name: string;
  symbols: string[];
  since: string | null;
  closed: number;
  wins: number;
  openN: number;
  openLosing: number;
  closedNet: number;
  floating: number;
  realNet: number;
  wrClosed: number;
  wrReal: number;
  pf: number;
  // 18/12: régua interna em R (resultado ÷ risco da entrada) - compara estratégias sem o peso do ativo/lote
  rN: number; // fechadas com o risco conhecido
  rClosed: number;
  rFloat: number;
  rReal: number;
  rAvg: number; // R médio por operação fechada
  last: string | null;
  status: "approved" | "watch" | "no";
};

// days: só as operações dos últimos N dias (email semanal); sem days = desde que a estratégia entrou no lugar dela
export async function strategyScoreboard(opts: { days?: number } = {}): Promise<StrategyScore[]> {
  const out: StrategyScore[] = [];
  const from60 = new Date(Date.now() - 60 * 86400_000);
  const [trades, open] = await Promise.all([
    db()
      .select({ login: schema.robotTrades.login, slot: schema.robotTrades.slot, net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt, symbol: schema.robotTrades.symbol, ticket: schema.robotTrades.ticket, side: schema.robotTrades.side, lots: schema.robotTrades.lots, openPrice: schema.robotTrades.openPrice, sl: schema.robotTrades.sl })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, DEMO_LOGINS), gte(schema.robotTrades.closeAt, from60))),
    db()
      .select({ login: schema.openPositions.login, slot: schema.openPositions.slot, profit: schema.openPositions.profit, symbol: schema.openPositions.symbol, ticket: schema.openPositions.ticket, side: schema.openPositions.side, lots: schema.openPositions.lots, openPrice: schema.openPositions.openPrice, sl: schema.openPositions.sl })
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, PRODUCT.slug), inArray(schema.openPositions.login, DEMO_LOGINS))),
  ]);
  const riskOf = await riskResolver(PRODUCT.slug, DEMO_LOGINS);
  const rOf = (t: { login: string; ticket: number; symbol: string; side: number; lots: string; openPrice: string; sl: string | null }, res: number) => {
    const risk = riskOf({ login: t.login, ticket: t.ticket, symbol: t.symbol, side: t.side, lots: Number(t.lots), openPrice: Number(t.openPrice), sl: t.sl == null ? null : Number(t.sl) });
    return risk ? res / risk : null;
  };
  for (const login of DEMO_LOGINS) {
    const cfg = await getRobotConfig(PRODUCT.slug, login);
    const defs: { slot: number; name: string; symbols: string[] }[] = cfg.symbols?.length
      ? [{ slot: 0, name: cfg.name1 || slotBankMatch(cfg.symbols, cfg.pairs)?.name.pt || "Estratégia 1", symbols: cfg.symbols }]
      : [];
    for (const k of SLOT_KEYS) {
      const sl = cfg.slots?.[k];
      if (sl?.symbols?.length) defs.push({ slot: slotOffsetOfKey(k), name: sl.name || slotBankMatch(sl.symbols, sl.pairs ?? {})?.name.pt || `Estratégia ${k}`, symbols: sl.symbols });
    }
    defs.push({ slot: 9, name: "Notícias", symbols: [] }, { slot: 11, name: "Price Action", symbols: [] });
    for (const d of defs) {
      const key = slotKeyOfOffset(d.slot);
      const iso = key ? (cfg.slotSince?.[key] ?? null) : null;
      const from = Math.max(iso ? Date.parse(iso) : 0, opts.days ? Date.now() - opts.days * 86400_000 : 0);
      const mine = trades.filter((t) => t.login === login && t.slot === d.slot && t.closeAt.getTime() >= from);
      const op = open.filter((o) => o.login === login && o.slot === d.slot);
      if (!mine.length && !op.length && (d.slot === 9 || d.slot === 11)) continue;
      const wins = mine.filter((t) => Number(t.net) > 0);
      const gw = wins.reduce((a, t) => a + Number(t.net), 0);
      const gl = -mine.filter((t) => Number(t.net) <= 0).reduce((a, t) => a + Number(t.net), 0);
      const floating = op.reduce((a, o) => a + Number(o.profit), 0);
      const openLosing = op.filter((o) => Number(o.profit) < 0).length;
      const closedNet = gw - gl;
      const realNet = closedNet + floating;
      const wrClosed = mine.length ? (wins.length / mine.length) * 100 : 0;
      // acerto REAL: ordem aberta no prejuízo conta como perda até fechar
      const wrReal = mine.length + openLosing ? (wins.length / (mine.length + openLosing)) * 100 : 0;
      const n = mine.length + openLosing;
      const rs = mine.map((t) => rOf(t, Number(t.net))).filter((x): x is number => x != null);
      const rClosed = rs.reduce((a, b) => a + b, 0);
      const rFloat = op.reduce((a, o) => a + (rOf(o, Number(o.profit)) ?? 0), 0);
      // com o risco conhecido em boa parte das fechadas, "resultado positivo" é em R (o dólar puxado pelo ouro/prata engana)
      const useR = rs.length >= 3 && rs.length >= mine.length * 0.6;
      const positive = useR ? rClosed + rFloat > 0 : realNet > 0;
      out.push({
        login,
        slot: d.slot,
        name: d.name,
        symbols: d.symbols.length ? d.symbols : [...new Set([...mine.map((t) => t.symbol), ...op.map((o) => o.symbol)])],
        since: iso,
        closed: mine.length,
        wins: wins.length,
        openN: op.length,
        openLosing,
        closedNet: +closedNet.toFixed(2),
        floating: +floating.toFixed(2),
        realNet: +realNet.toFixed(2),
        wrClosed: Math.round(wrClosed),
        wrReal: Math.round(wrReal),
        pf: gl > 0 ? +(gw / gl).toFixed(2) : gw > 0 ? 99 : 0,
        rN: rs.length,
        rClosed: +rClosed.toFixed(2),
        rFloat: +rFloat.toFixed(2),
        rReal: +(rClosed + rFloat).toFixed(2),
        rAvg: rs.length ? +(rClosed / rs.length).toFixed(2) : 0,
        last: mine.length ? new Date(Math.max(...mine.map((t) => t.closeAt.getTime()))).toISOString() : null,
        status: wrReal >= APPROVE_WR && positive ? (n >= APPROVE_MIN_OPS ? "approved" : "watch") : positive && n >= 5 ? "watch" : "no",
      });
    }
  }
  return out.sort((a, b) => (a.status === b.status ? b.rReal - a.rReal || b.realNet - a.realNet : a.status === "approved" ? -1 : b.status === "approved" ? 1 : a.status === "watch" ? -1 : 1));
}
