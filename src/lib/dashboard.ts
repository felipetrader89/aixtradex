import "server-only";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { brokerToday, dailyResultsFor } from "@/lib/consistency";
import { getPlan } from "@/lib/plan";
import { getRobotConfig } from "@/lib/robot-settings";
import type { AccountStats } from "@/lib/db/schema";

// Resumo de uma conta pro Dashboard e pra Sala de Operações (dados reais que o robô manda).

export type DayGoal = { pct: number; goal: number; loss: number; base: number; fromPlan: boolean };
export type CurvePoint = { d: number; balance: number; net: number };
export type AccountSummary = {
  goal: DayGoal | null;
  days: number; // dias com operação nos últimos 30
  positiveDays: number;
  trades: number;
  winRate: number;
  profitFactor: number | null; // ganho bruto ÷ perda bruta (null = sem perda)
  net: number;
  bestPair: { symbol: string; net: number } | null;
  curve: CurvePoint[]; // saldo no fim de cada dia (reconstruído do saldo de hoje pra trás com o resultado fechado)
};

const DAYS = 30;

// Meta e limite do dia: os do Assistente (plano ativo) ou os da configuração do robô.
export async function dayGoal(product: string, login: string, stats: AccountStats | undefined): Promise<DayGoal | null> {
  if (!stats) return null;
  const base = Number(stats.balance) - Number(stats.resultToday);
  if (!(base > 0)) return null;
  const pct = (Number(stats.resultToday) / base) * 100;
  const plan = await getPlan(product, login);
  if (plan?.status === "active") return { pct, goal: Number(plan.goalPct), loss: Number(plan.lossPct), base, fromPlan: true };
  const cfg = await getRobotConfig(product, login);
  return { pct, goal: Number(cfg.dailyGoalPct) || 0, loss: Number(cfg.dailyLossPct) || 0, base, fromPlan: false };
}

export async function accountSummary(product: string, login: string, stats: AccountStats | undefined): Promise<AccountSummary> {
  const since = new Date(Date.now() - DAYS * 86_400_000);
  const [goal, trades, daily] = await Promise.all([
    dayGoal(product, login, stats),
    db()
      .select({ symbol: schema.robotTrades.symbol, net: schema.robotTrades.net })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, since))),
    dailyResultsFor(product, [login]),
  ]);
  let wins = 0,
    grossWin = 0,
    grossLoss = 0,
    net = 0;
  const bySym = new Map<string, number>();
  for (const t of trades) {
    const v = Number(t.net);
    net += v;
    if (v > 0) {
      wins++;
      grossWin += v;
    } else grossLoss -= v;
    bySym.set(t.symbol, (bySym.get(t.symbol) ?? 0) + v);
  }
  const best = [...bySym].sort((a, b) => b[1] - a[1])[0];
  const today = brokerToday(stats?.brokerGmt);
  const days = (daily.get(login) ?? []).filter((d) => d.d > today - DAYS);
  // curva: do saldo de agora pra trás, tirando o resultado de cada dia (depósito/saque não entram)
  const curve: CurvePoint[] = [];
  if (stats) {
    let bal = Number(stats.balance);
    const byDay = new Map(days.map((d) => [d.d, d.net]));
    for (let d = today; d > today - DAYS; d--) {
      const n = byDay.get(d) ?? 0;
      curve.unshift({ d, balance: bal, net: n });
      bal -= n;
    }
  }
  return {
    goal,
    days: days.length,
    positiveDays: days.filter((d) => d.net > 0).length,
    trades: trades.length,
    winRate: trades.length ? wins / trades.length : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? null : 0,
    net,
    bestPair: best && best[1] > 0 ? { symbol: best[0], net: best[1] } : null,
    curve,
  };
}

// Ordens abertas agora (robô v7.9.1). Ordens que pararam de ser atualizadas há mais de 3 min não aparecem.
export async function openPositionsFor(product: string, login: string) {
  return db()
    .select()
    .from(schema.openPositions)
    .where(
      and(eq(schema.openPositions.product, product), eq(schema.openPositions.login, login), gte(schema.openPositions.updatedAt, new Date(Date.now() - 3 * 60_000)))
    )
    .orderBy(asc(schema.openPositions.openAt));
}

// Operações fechadas desde um momento (a mais recente primeiro).
export async function closedSince(product: string, login: string, since: Date, limit = 30) {
  return db()
    .select()
    .from(schema.robotTrades)
    .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, since)))
    .orderBy(desc(schema.robotTrades.closeAt))
    .limit(limit);
}

// Tudo que o topo do Dashboard e a Sala precisam de uma conta.
export async function liveData(product: string, login: string) {
  const [positions, reviews] = await Promise.all([
    openPositionsFor(product, login),
    db()
      .select()
      .from(schema.tradeReviews)
      .where(and(eq(schema.tradeReviews.product, product), eq(schema.tradeReviews.login, login), gte(schema.tradeReviews.createdAt, new Date(Date.now() - 7 * 86_400_000))))
      .orderBy(desc(schema.tradeReviews.createdAt))
      .limit(60),
  ]);
  // último comentário ao vivo de cada ordem aberta
  const liveComments: Record<number, (typeof reviews)[number]> = {};
  for (const r of reviews) if (r.event !== "close" && positions.some((p) => p.ticket === r.ticket) && !liveComments[r.ticket]) liveComments[r.ticket] = r;
  // último comentário de fechamento: de uma operação ou o resumo de um período (modo "a cada X minutos")
  const lastReview = reviews.find((r) => r.event === "close" || r.event === "window") ?? null;
  let lastResult: number | null = null;
  if (lastReview?.event === "window") lastResult = Number((lastReview.analysis as { window?: { net?: number } }).window?.net ?? 0);
  else if (lastReview) {
    const [t] = await db()
      .select({ net: schema.robotTrades.net })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), eq(schema.robotTrades.ticket, lastReview.ticket)));
    lastResult = t ? Number(t.net) : null;
  }
  return { positions, liveComments, reviews, lastReview, lastResult };
}

// ---------------------------------------------------------------- Dashboard PRO (2026-12-02)
// Curva do saldo em vários períodos (24 h = operação a operação; 7/30/90/365 dias = fim de cada dia) e o resultado de cada
// estratégia da conta (Estratégia 1/2/3 pela coluna slot das operações; 9 = notícias). Depósito e saque não entram.
export type PeriodKey = "24h" | "7d" | "30d" | "90d" | "365d";
export type BalancePoint = { t: number; balance: number };
export type SlotSummary = {
  slot: number; // 0 = Estratégia 1, 1 = 2, 2 = 3, 9 = notícias
  name: string;
  symbols: string[];
  today: number;
  week: number;
  month: number;
  trades: number;
  winRate: number;
  open: number;
};

export async function dashboardExtra(product: string, login: string, stats: AccountStats | undefined) {
  const curves: Record<PeriodKey, BalancePoint[]> = { "24h": [], "7d": [], "30d": [], "90d": [], "365d": [] };
  const now = Date.now();
  const [daily, last24, trades30, open, cfg] = await Promise.all([
    dailyResultsFor(product, [login]),
    db()
      .select({ net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, new Date(now - 86_400_000))))
      .orderBy(asc(schema.robotTrades.closeAt)),
    db()
      .select({ net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt, slot: schema.robotTrades.slot })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, new Date(now - 30 * 86_400_000)))),
    db()
      .select({ slot: schema.openPositions.slot })
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, product), eq(schema.openPositions.login, login), gte(schema.openPositions.updatedAt, new Date(now - 3 * 60_000)))),
    getRobotConfig(product, login),
  ]);
  if (stats) {
    const bal = Number(stats.balance);
    // 24 h: do saldo de agora pra trás, operação por operação
    const sum24 = last24.reduce((a, x) => a + Number(x.net), 0);
    let b = bal - sum24;
    curves["24h"].push({ t: now - 86_400_000, balance: b });
    for (const x of last24) {
      b += Number(x.net);
      curves["24h"].push({ t: x.closeAt.getTime(), balance: b });
    }
    curves["24h"].push({ t: now, balance: bal });
    // dias: fim de cada dia (horário da corretora)
    const today = brokerToday(stats.brokerGmt);
    const byDay = new Map((daily.get(login) ?? []).map((d) => [d.d, d.net]));
    for (const [key, n] of [["7d", 7], ["30d", 30], ["90d", 90], ["365d", 365]] as const) {
      let v = bal;
      const pts: BalancePoint[] = [];
      for (let d = today; d > today - n; d--) {
        pts.unshift({ t: d * 86_400_000, balance: v });
        v -= byDay.get(d) ?? 0;
      }
      pts.unshift({ t: (today - n) * 86_400_000, balance: v });
      curves[key] = pts;
    }
  }
  // estratégias da conta
  const dayStart = now - 86_400_000;
  const weekStart = now - 7 * 86_400_000;
  const slotDefs: { slot: number; name: string; symbols: string[] }[] = [{ slot: 0, name: "", symbols: cfg.symbols ?? [] }];
  for (const [i, k] of (["2", "3"] as const).entries()) {
    const sl = cfg.slots?.[k];
    if (sl?.symbols?.length) slotDefs.push({ slot: i + 1, name: sl.name ?? "", symbols: sl.symbols });
  }
  if (trades30.some((x) => x.slot === 9)) slotDefs.push({ slot: 9, name: "", symbols: [] });
  const slots: SlotSummary[] = slotDefs.map((d) => {
    const mine = trades30.filter((x) => (x.slot ?? 0) === d.slot);
    const sum = (since: number) => mine.filter((x) => x.closeAt.getTime() >= since).reduce((a, x) => a + Number(x.net), 0);
    return {
      ...d,
      today: sum(dayStart),
      week: sum(weekStart),
      month: sum(0),
      trades: mine.length,
      winRate: mine.length ? mine.filter((x) => Number(x.net) > 0).length / mine.length : 0,
      open: open.filter((o) => (o.slot ?? 0) === d.slot).length,
    };
  });
  return { curves, slots };
}
