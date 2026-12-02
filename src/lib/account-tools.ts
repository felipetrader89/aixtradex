import "server-only";
import { cookies } from "next/headers";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { loadAccountsWithStats } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PRODUCT } from "@/lib/plans";
import { roomPairs } from "@/lib/room";
import { baseSymbol } from "@/lib/market-pro";
import { dailyResultsFor, brokerToday } from "@/lib/consistency";
import type { RobotOnAsset } from "@/components/account/tools/MarketPro";

// Mesa Pro do painel: a conta escolhida no seletor do topo (cookie) e o que o robô dela está fazendo em cada ativo.

export async function chosenAccount(userId: string) {
  const [{ rows }, jar] = await Promise.all([loadAccountsWithStats(userId), cookies()]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const row = rows.find((r) => r.account.login === chosen) ?? rows[0];
  return row ?? null;
}

type PairCfg = { rsiZone?: number; rsiPeriod?: number; rsiTf?: number; breakout?: boolean };
type Stored = {
  pairs?: Record<string, PairCfg>;
  startHour?: number;
  endHour?: number;
  days?: number[];
  newsFilter?: boolean;
  newsMedium?: boolean;
  newsBefore?: number;
  newsAfter?: number;
  newsClose?: number;
};

export const tfName = (m: number) => (m >= 1440 ? `D${m / 1440}` : m >= 60 ? `H${m / 60}` : `M${m || 1}`);

export async function robotConfig(login: string) {
  const [row] = await db()
    .select({ symbols: schema.robotSettings.symbols, params: schema.robotSettings.params, startHour: schema.robotSettings.startHour, endHour: schema.robotSettings.endHour, newsFilter: schema.robotSettings.newsFilter })
    .from(schema.robotSettings)
    .where(and(eq(schema.robotSettings.product, PRODUCT.slug), eq(schema.robotSettings.login, login)));
  if (!row) return null;
  const p = (row.params ?? {}) as Stored;
  return {
    symbols: row.symbols,
    pairs: p.pairs ?? {},
    startHour: p.startHour ?? row.startHour,
    endHour: p.endHour ?? row.endHour,
    days: p.days ?? [1, 2, 3, 4, 5],
    newsFilter: p.newsFilter ?? row.newsFilter,
    newsMedium: p.newsMedium ?? false,
    newsBefore: p.newsBefore ?? 30,
    newsAfter: p.newsAfter ?? 30,
    newsClose: p.newsClose ?? 0,
  };
}

// Por ativo (nome base): ligado ou não, resumo da configuração, resultado de hoje e 7 dias, ordens abertas agora.
export async function robotOnAssets(login: string, gmt: number | null | undefined, periodLabel: (n: number) => string): Promise<Record<string, RobotOnAsset>> {
  const [pairs, cfg, open] = await Promise.all([
    roomPairs(PRODUCT.slug, login, gmt),
    robotConfig(login),
    db()
      .select({ symbol: schema.openPositions.symbol, side: schema.openPositions.side, lots: schema.openPositions.lots, profit: schema.openPositions.profit, openPrice: schema.openPositions.openPrice, sl: schema.openPositions.sl, tp: schema.openPositions.tp })
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, PRODUCT.slug), eq(schema.openPositions.login, login), gte(schema.openPositions.updatedAt, new Date(Date.now() - 10 * 60_000)))),
  ]);
  const out: Record<string, RobotOnAsset> = {};
  const get = (s: string) =>
    (out[baseSymbol(s)] ??= { active: false, setup: null, today: 0, todayOps: 0, todayWins: 0, week: 0, weekOps: 0, positions: [] });
  for (const p of pairs) {
    const x = get(p.symbol);
    x.active ||= p.active;
    x.today += p.today;
    x.todayOps += p.todayOps;
    x.todayWins += p.todayWins;
    x.week += p.week;
    x.weekOps += p.weekOps;
  }
  for (const s of cfg?.symbols ?? []) {
    const x = get(s);
    x.active = true;
    const c = cfg?.pairs[s];
    if (c) {
      const z = Number(c.rsiZone) || 0;
      x.setup = [z ? `RSI ${50 - 5 * z}/${50 + 5 * z}` : "RSI", periodLabel(Number(c.rsiPeriod) || 14), tfName(Number(c.rsiTf) || 1)].join(" · ");
    }
  }
  for (const o of open) get(o.symbol).positions.push({ side: o.side, lots: Number(o.lots), profit: Number(o.profit), openPrice: Number(o.openPrice), sl: Number(o.sl ?? 0), tp: Number(o.tp ?? 0) });
  return out;
}

// Ritmo real da conta nos últimos 30 dias: média do resultado por dia operado, em % do saldo (pra calculadora de crescimento).
export async function realDailyPace(login: string, gmt: number | null | undefined, balance: number) {
  const daily = (await dailyResultsFor(PRODUCT.slug, [login])).get(login) ?? [];
  const today = brokerToday(gmt);
  const last = daily.filter((d) => d.d > today - 30);
  if (last.length < 5 || !(balance > 0)) return null;
  const sum = last.reduce((s, d) => s + d.net, 0);
  const start = balance - sum;
  if (!(start > 0)) return null;
  return { pct: (sum / start / last.length) * 100, days: last.length, positive: last.filter((d) => d.net > 0).length };
}
