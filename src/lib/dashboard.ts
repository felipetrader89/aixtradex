import "server-only";
import { SLOT_KEYS, slotKeyOfOffset, slotOffsetOfKey } from "@/lib/robot-options";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { brokerToday, dailyResultsFor } from "@/lib/consistency";
import { dropStalePlan, getPlan } from "@/lib/plan";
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
  const [plan, cfg] = await Promise.all([getPlan(product, login), getRobotConfig(product, login)]);
  // plano do Assistente só manda na meta enquanto a Estratégia 1 usa os pares dele (2026-12-03)
  if (plan?.status === "active" && !(await dropStalePlan(product, login, cfg.symbols)))
    return { pct, goal: Number(plan.goalPct), loss: Number(plan.lossPct), base, fromPlan: true };
  // 2026-12-08: a meta da barra é a META DO DIA DA CONTA (a mesma do quadro "Situação da conta"); o limite de perda segue o do robô
  const ag = await (await import("@/lib/signal-audit")).accountGoal(login);
  return { pct, goal: ag.pct || Number(cfg.dailyGoalPct) || 0, loss: Number(cfg.dailyLossPct) || 0, base, fromPlan: false };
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
export type PeriodKey = "24h" | "48h" | "72h" | "7d" | "30d" | "90d" | "365d";
export const PERIOD_KEYS: PeriodKey[] = ["24h", "48h", "72h", "7d", "30d", "90d", "365d"];
const HOURS: [PeriodKey, number][] = [["24h", 24], ["48h", 48], ["72h", 72]];
const emptyCurves = (): Record<PeriodKey, BalancePoint[]> => ({ "24h": [], "48h": [], "72h": [], "7d": [], "30d": [], "90d": [], "365d": [] });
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
  since?: number; // 2026-12-09: quando a estratégia começou nesse lugar (ms) - a tela mostra "desde DD/MM"
};

export const SIGNALS_SLOT = 100; // "estratégia" Ai X Signals (operações do Connector)
export type CurveMap = Record<string, Record<PeriodKey, BalancePoint[]>>; // "all" = saldo da conta; "s0".."s9", "s100" = resultado acumulado

export async function dashboardExtra(product: string, login: string, stats: AccountStats | undefined) {
  const now = Date.now();
  const gmt = Number(stats?.brokerGmt ?? 0);
  const dayOf = (ms: number) => Math.floor((ms / 1000 + gmt) / 86400);
  const [daily, last24, bySlot, trades30, open, cfg, conn, sigCfg] = await Promise.all([
    dailyResultsFor(product, [login]),
    db()
      .select({ net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt, slot: schema.robotTrades.slot })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, new Date(now - 72 * 3600_000))))
      .orderBy(asc(schema.robotTrades.closeAt)),
    db().execute<{ slot: number; d: number; net: number }>(sql`
      select coalesce(slot, 0)::int slot, floor((extract(epoch from close_at) + ${gmt}) / 86400)::int d, sum(net)::float8 net
      from robot_trades where product = ${product} and login = ${login} and close_at > now() - interval '366 days'
      group by 1, 2`),
    db()
      .select({ net: schema.robotTrades.net, closeAt: schema.robotTrades.closeAt, slot: schema.robotTrades.slot })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, new Date(now - 30 * 86_400_000)))),
    db()
      .select({ slot: schema.openPositions.slot })
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, product), eq(schema.openPositions.login, login), gte(schema.openPositions.updatedAt, new Date(now - 3 * 60_000)))),
    getRobotConfig(product, login),
    db()
      .select({ profit: schema.connectorTrades.profit, closeAt: schema.connectorTrades.closeAt })
      .from(schema.connectorTrades)
      .where(and(eq(schema.connectorTrades.login, login), gte(schema.connectorTrades.closeAt, new Date(now - 366 * 86_400_000))))
      .orderBy(asc(schema.connectorTrades.closeAt)),
    db().select({ active: schema.signalSettings.active }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login)),
  ]);
  const periods: [PeriodKey, number][] = [["7d", 7], ["30d", 30], ["90d", 90], ["365d", 365]];
  const today = stats ? brokerToday(stats.brokerGmt) : dayOf(now);
  const curves: CurveMap = {};
  // conta toda: saldo
  const all = emptyCurves();
  if (stats) {
    const bal = Number(stats.balance);
    // 24/48/72 h: do saldo de agora pra trás, operação por operação
    for (const [key, h] of HOURS) {
      const from = now - h * 3600_000;
      const win = last24.filter((x) => x.closeAt.getTime() >= from);
      let b = bal - win.reduce((a, x) => a + Number(x.net), 0);
      all[key].push({ t: from, balance: b });
      for (const x of win) {
        b += Number(x.net);
        all[key].push({ t: x.closeAt.getTime(), balance: b });
      }
      all[key].push({ t: now, balance: bal });
    }
    const byDay = new Map((daily.get(login) ?? []).map((d) => [d.d, d.net]));
    for (const [key, n] of periods) {
      let v = bal;
      const pts: BalancePoint[] = [];
      for (let d = today; d > today - n; d--) {
        pts.unshift({ t: d * 86_400_000, balance: v });
        v -= byDay.get(d) ?? 0;
      }
      pts.unshift({ t: (today - n) * 86_400_000, balance: v });
      all[key] = pts;
    }
  }
  curves.all = all;
  // estratégia: resultado acumulado a partir de 0 no começo do período
  const cumulative = (dayNet: Map<number, number>, trades24: { t: number; net: number }[]) => {
    const out = emptyCurves();
    for (const [key, h] of HOURS) {
      const from = now - h * 3600_000;
      let c = 0;
      out[key].push({ t: from, balance: 0 });
      for (const x of trades24.filter((y) => y.t >= from)) {
        c += x.net;
        out[key].push({ t: x.t, balance: c });
      }
      out[key].push({ t: now, balance: c });
    }
    for (const [key, n] of periods) {
      let v = 0;
      const pts: BalancePoint[] = [{ t: (today - n) * 86_400_000, balance: 0 }];
      for (let d = today - n + 1; d <= today; d++) {
        v += dayNet.get(d) ?? 0;
        pts.push({ t: d * 86_400_000, balance: v });
      }
      out[key] = pts;
    }
    return out;
  };
  // 2026-12-05 (Alesson): "Hoje" = dia de HOJE no relógio da corretora (antes eram as últimas 24 h - no sábado aparecia o
  // resultado de sexta e a FP, que não opera no fim de semana, parecia ter ganho "hoje").
  const dayStart = today * 86_400_000 - gmt * 1000;
  const weekStart = now - 7 * 86_400_000;
  // 2026-12-03 (Alesson): só as estratégias ATIVAS na conta (lugar sem pares = removida, some do painel) e, em cada uma, só as
  // operações fechadas depois que ela começou (slotSince) - removeu e pôs outra no mesmo lugar = começa do zero.
  const sinceOf = (slot: number) => {
    const key = slotKeyOfOffset(slot);
    const iso = key ? cfg.slotSince?.[key] : undefined;
    return iso ? Date.parse(iso) : 0;
  };
  // 2026-12-08 (Alesson: "a Estratégia 1 não grava o nome"): sem nome salvo, usa a estratégia pronta reconhecida nos pares dela
  const { slotBankMatch } = await import("@/lib/strategy-bank");
  const name1 = cfg.name1 || (cfg.symbols?.length ? (slotBankMatch(cfg.symbols, cfg.pairs)?.name.pt ?? "") : "");
  const slotDefs: { slot: number; name: string; symbols: string[] }[] = cfg.symbols?.length ? [{ slot: 0, name: name1, symbols: cfg.symbols }] : [];
  for (const k of SLOT_KEYS) {
    const sl = cfg.slots?.[k];
    if (sl?.symbols?.length) slotDefs.push({ slot: slotOffsetOfKey(k), name: sl.name ?? "", symbols: sl.symbols });
  }
  if (trades30.some((x) => x.slot === 9) || bySlot.some((r) => r.slot === 9)) slotDefs.push({ slot: 9, name: "", symbols: [] });
  // Price Action (v7.9.13): aparece quando houve operação dele
  if (trades30.some((x) => x.slot === 11) || bySlot.some((r) => r.slot === 11) || open.some((o) => o.slot === 11)) slotDefs.push({ slot: 11, name: "Price Action", symbols: [] });
  const slots: SlotSummary[] = slotDefs.map((d) => {
    const from = sinceOf(d.slot);
    const mine = trades30.filter((x) => (x.slot ?? 0) === d.slot && x.closeAt.getTime() >= from);
    const sum = (since: number) => mine.filter((x) => x.closeAt.getTime() >= since).reduce((a, x) => a + Number(x.net), 0);
    curves[`s${d.slot}`] = cumulative(
      new Map(bySlot.filter((r) => r.slot === d.slot && r.d >= (from ? dayOf(from) : -Infinity)).map((r) => [r.d, Number(r.net)])),
      last24.filter((x) => (x.slot ?? 0) === d.slot && x.closeAt.getTime() >= from).map((x) => ({ t: x.closeAt.getTime(), net: Number(x.net) }))
    );
    return {
      ...d,
      since: from > now - 30 * 86_400_000 ? from : undefined,
      today: sum(dayStart),
      week: sum(weekStart),
      month: sum(0),
      trades: mine.length,
      winRate: mine.length ? mine.filter((x) => Number(x.net) > 0).length / mine.length : 0,
      open: open.filter((o) => (o.slot ?? 0) === d.slot).length,
    };
  });
  // Ai X Signals (Connector) como estratégia da conta - 2026-12-03 (Alesson): só aparece quando está LIGADO nesta conta
  if (sigCfg[0]?.active) {
    const [openSig] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.connectorOpen)
      .where(and(eq(schema.connectorOpen.login, login), gte(schema.connectorOpen.updatedAt, new Date(now - 3 * 60_000))));
    const dn = new Map<number, number>();
    for (const x of conn) dn.set(dayOf(x.closeAt.getTime()), (dn.get(dayOf(x.closeAt.getTime())) ?? 0) + Number(x.profit));
    curves[`s${SIGNALS_SLOT}`] = cumulative(dn, conn.filter((x) => x.closeAt.getTime() >= now - 72 * 3600_000).map((x) => ({ t: x.closeAt.getTime(), net: Number(x.profit) })));
    const m30 = conn.filter((x) => x.closeAt.getTime() >= now - 30 * 86_400_000);
    const sum = (since: number) => m30.filter((x) => x.closeAt.getTime() >= since).reduce((a, x) => a + Number(x.profit), 0);
    slots.push({
      slot: SIGNALS_SLOT,
      name: "Ai X Signals",
      symbols: [],
      today: sum(dayStart),
      week: sum(weekStart),
      month: sum(0),
      trades: m30.length,
      winRate: m30.length ? m30.filter((x) => Number(x.profit) > 0).length / m30.length : 0,
      open: openSig?.n ?? 0, // Connector 3.4 manda as abertas a cada 30 s
    });
  }
  // "Conta toda" = soma só do que está ativo (as estratégias acima + sinais, se ligados)
  const active = slots.reduce(
    (a, s) => {
      const wins = Math.round(s.winRate * s.trades);
      const trades = a.trades + s.trades;
      return { ...a, today: a.today + s.today, week: a.week + s.week, month: a.month + s.month, trades, wins: a.wins + wins, open: a.open + Math.max(0, s.open) };
    },
    { today: 0, week: 0, month: 0, trades: 0, wins: 0, open: 0 }
  );
  // 2026-12-09 (Alesson: "Conta toda não está calculando bem"): o RESULTADO REAL da conta - tudo que o robô fechou (todas as
  // estratégias, inclusive as que já saíram) + o Connector. "active" (acima) continua sendo só o que está ligado agora.
  const robotSum = (since: number) => trades30.filter((x) => x.closeAt.getTime() >= since).reduce((a, x) => a + Number(x.net), 0);
  const conn30 = conn.filter((x) => x.closeAt.getTime() >= now - 30 * 86_400_000);
  const connSum = (since: number) => conn30.filter((x) => x.closeAt.getTime() >= since).reduce((a, x) => a + Number(x.profit), 0);
  const allN = trades30.length + conn30.length;
  const whole = {
    today: robotSum(dayStart) + connSum(dayStart),
    week: robotSum(weekStart) + connSum(weekStart),
    month: robotSum(0) + connSum(0),
    trades: allN,
    wins: trades30.filter((x) => Number(x.net) > 0).length + conn30.filter((x) => Number(x.profit) > 0).length,
  };
  return { curves, slots, active, whole };
}
export type ActiveSummary = { today: number; week: number; month: number; trades: number; wins: number; open: number };
export type WholeSummary = { today: number; week: number; month: number; trades: number; wins: number };
