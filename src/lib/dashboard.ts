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
