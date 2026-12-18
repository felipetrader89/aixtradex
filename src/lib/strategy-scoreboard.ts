import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getRobotConfig } from "@/lib/robot-settings";
import { SLOT_KEYS, slotKeyOfOffset, slotOffsetOfKey } from "@/lib/robot-options";
import { slotBankMatch } from "@/lib/strategy-bank";
import { PRODUCT } from "@/lib/plans";

// 17/12 (Alesson): placar de TODAS as estratégias que rodam nas 3 demos, pro "Motor das estratégias aprovadas" do Ai X Cloud.
// Conta só desde que a estratégia entrou no lugar dela (slotSince) e INCLUI as ordens ABERTAS: grade e estratégias que seguram
// perda aberta parecem 100% só pelas fechadas (Grade a favor da tendência em 17/12: 18 de 18 fechadas no lucro, +US$173,
// e 5 vendas abertas em -US$236). Aprovada = acerto real >= 70%, 10+ operações e resultado real positivo.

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
  last: string | null;
  status: "approved" | "watch" | "no";
};

// days: só as operações dos últimos N dias (email semanal); sem days = desde que a estratégia entrou no lugar dela
export async function strategyScoreboard(opts: { days?: number } = {}): Promise<StrategyScore[]> {
  const out: StrategyScore[] = [];
  const from60 = new Date(Date.now() - 60 * 86400_000);
  const [trades, open] = await Promise.all([
    db()
      .select({ login: schema.robotTrades.login, slot: schema.robotTrades.slot, net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt, symbol: schema.robotTrades.symbol })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, DEMO_LOGINS), gte(schema.robotTrades.closeAt, from60))),
    db()
      .select({ login: schema.openPositions.login, slot: schema.openPositions.slot, profit: schema.openPositions.profit, symbol: schema.openPositions.symbol })
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, PRODUCT.slug), inArray(schema.openPositions.login, DEMO_LOGINS))),
  ]);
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
        last: mine.length ? new Date(Math.max(...mine.map((t) => t.closeAt.getTime()))).toISOString() : null,
        status: wrReal >= APPROVE_WR && realNet > 0 ? (n >= APPROVE_MIN_OPS ? "approved" : "watch") : realNet > 0 && n >= 5 ? "watch" : "no",
      });
    }
  }
  return out.sort((a, b) => (a.status === b.status ? b.realNet - a.realNet : a.status === "approved" ? -1 : b.status === "approved" ? 1 : a.status === "watch" ? -1 : 1));
}
