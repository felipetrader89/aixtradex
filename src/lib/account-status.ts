import "server-only";
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { isDemoServer } from "@/lib/panel";
import { getRobotConfig } from "@/lib/robot-settings";
import { DEFAULT_PAIR, SLOT_KEYS, symbolLabel } from "@/lib/robot-options";
import { robotAtLeast } from "@/lib/robot-version";
import { currentRobotVersion } from "@/lib/robot-update";
import { calendarEvents } from "@/lib/market-news";
import { accountGoal } from "@/lib/signal-audit";
import { lastNewsEvent } from "@/lib/news-events";
import type { loadAccountsWithStats } from "@/lib/portal";
import { RISK_HIGH_PCT, RISK_OK_PCT, accountPairRisk, type PairCfg, type PairRisk } from "@/lib/trade-r";

type Row = Awaited<ReturnType<typeof loadAccountsWithStats>>["rows"][number];

// SITUAÇÃO DA CONTA (2026-12-08, Alesson: "o cliente precisa saber o que está ativado na conta dele"). Um quadro no topo do
// Dashboard, por conta: plano (teste grátis / mensal / vitalícia), robô baixado e conectado, estratégias ativas, sala de sinais,
// estratégia de notícias e a META DO DIA DA CONTA - cada linha com a bolinha verde pulsando quando está funcionando e, no que
// falta, o passo a passo certo (assistente de estratégias, ativar a sala de sinais...).
export type AccountStatus = {
  login: string;
  company: string | null;
  demo: boolean;
  plan: { kind: string; trial: boolean; trialWaiting: boolean; endsAt: string | null; active: boolean };
  setup: { downloaded: boolean; connected: boolean; online: boolean; ea: string | null };
  strategies: { n: number; pairs: string[] };
  signals: { active: boolean; online: boolean; version: string | null };
  news: { on: boolean; currencies: string[]; robotOk: boolean; next: { title: string; country: string; at: string } | null; last: { kind: string; symbol: string | null; detail: string | null; at: string } | null };
  goal: { pct: number; custom: boolean; today: number | null; robotOk: boolean; connOk: boolean };
  loss: { pct: number; custom: boolean; robotOk: boolean; strategyPct: number }; // strategyPct = limite de CADA estratégia (Configurar robô)
  // 18/12 (Alesson, banca pequena): quanto UMA operação pode tirar da conta, em dinheiro e % do saldo, com o lote que o robô usa
  risk: { balance: number; sim: boolean; currency: string; pairs: PairRisk[]; level: "ok" | "warn" | "high" } | null;
  // 18/12: PROTEÇÃO DE BANCA PEQUENA, opcional (o cliente liga). pct 0 = desligada; robotOk = robô desta conta >= v7.9.24;
  // available = a conta já tem o robô novo ou a versão publicada já é a v7.9.24+ (antes disso o quadro não oferece a opção)
  guard: { pct: number; robotOk: boolean; available: boolean };
};

export async function accountStatus(userId: string, row: Row, signal: { active: boolean; lastSeenAt: Date | null; connVersion: string | null } | null, opts: { simBalance?: number } = {}): Promise<AccountStatus> {
  const login = row.account.login;
  const server = row.stats?.server ?? row.account.lastServer ?? null;
  const ea = row.stats?.eaVersion ?? row.account.lastEaVersion ?? null;
  const now = Date.now();
  const [cfg, [dl], goal, last, cal, cur] = await Promise.all([
    getRobotConfig(PRODUCT.slug, login),
    db().select({ n: count() }).from(schema.robotDownloads).where(eq(schema.robotDownloads.userId, userId)),
    accountGoal(login),
    lastNewsEvent(login),
    calendarEvents().catch(() => []),
    currentRobotVersion().catch(() => null),
  ]);
  const guardRobot = robotAtLeast(ea, [7, 9, 24]);
  const connected = Boolean(row.account.lastCheckAt) || Boolean(row.stats);
  // estratégias com pares: a 1 + as extras (2..10)
  const slots = [cfg.symbols, ...SLOT_KEYS.map((k) => cfg.slots?.[k]?.symbols ?? [])].filter((s) => s.length > 0);
  const pairs = [...new Set(slots.flat())].map(symbolLabel);
  const ns = cfg.newsStrategy;
  const currencies = ns?.on ? Object.keys(ns.pairs) : [];
  const next = currencies.length
    ? cal
        .filter((e) => currencies.includes(e.country) && (e.impact === "High" || (ns?.medium && e.impact === "Medium")) && new Date(e.date).getTime() > now)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0]
    : undefined;
  const st = row.stats;
  // 2026-12-14: resultado do dia só das OPERAÇÕES (fechado hoje + aberto agora) sobre o saldo antes delas. O "saldo de início do dia" do
  // robô desconta depósitos/saques de hoje, e um depósito aparecia como lucro (demos com +1.164% depois de recarregar o saldo).
  const dayBase = st ? Number(st.balance) - Number(st.resultToday) : 0;
  const today = st && dayBase > 0 ? ((Number(st.resultToday) + Number(st.floating)) / dayBase) * 100 : null;
  const connV = /^(\d+)\.(\d+)/.exec(signal?.connVersion ?? "");
  // risco por operação: o maior lote configurado de cada ativo em todas as estratégias da conta
  const pc: PairCfg[] = [];
  const addPairs = (syms: string[] | undefined, pp: Record<string, Partial<typeof DEFAULT_PAIR>> | undefined) => {
    for (const sym of syms ?? []) {
      const q = { ...DEFAULT_PAIR, ...(pp?.[sym] ?? {}) };
      pc.push({ symbol: sym, engine: Number(q.engine) || 0, riskPct: Number(q.riskPct) || 0, fixedLot: Number(q.fixedLot) || 0, lotPer: Number(q.lotPer) || 0 });
    }
  };
  addPairs(cfg.symbols, cfg.pairs);
  for (const k of SLOT_KEYS) addPairs(cfg.slots?.[k]?.symbols, cfg.slots?.[k]?.pairs);
  const balance = opts.simBalance ?? (st ? Number(st.balance) : 0);
  const riskPairs = balance > 0 ? await accountPairRisk(PRODUCT.slug, login, balance, pc).catch(() => []) : [];
  const worst = riskPairs[0]?.pct ?? 0;
  return {
    login,
    company: row.stats?.company ?? null,
    demo: isDemoServer(server),
    plan: {
      kind: row.license.freeTrial ? "trial" : row.license.plan,
      trial: row.license.freeTrial,
      trialWaiting: row.license.freeTrial && !row.license.trialStartedAt,
      endsAt: row.license.expiresAt?.toISOString() ?? null,
      active: row.licenseState === "active",
    },
    setup: { downloaded: (dl?.n ?? 0) > 0 || connected, connected, online: row.state === "running", ea },
    strategies: { n: slots.length, pairs },
    signals: { active: Boolean(signal?.active), online: Boolean(signal?.active && signal.lastSeenAt && now - signal.lastSeenAt.getTime() < 120_000), version: signal?.connVersion ?? null },
    news: {
      on: Boolean(ns?.on && currencies.length),
      currencies,
      robotOk: robotAtLeast(ea, [7, 9, 11]),
      next: next ? { title: next.title, country: next.country, at: new Date(next.date).toISOString() } : null,
      last: last ? { kind: last.kind, symbol: last.symbol, detail: last.detail, at: last.at.toISOString() } : null,
    },
    goal: {
      pct: goal.pct,
      custom: goal.custom,
      today,
      robotOk: robotAtLeast(ea, [7, 9, 14]),
      connOk: !signal?.active || Boolean(connV && (Number(connV[1]) > 3 || (Number(connV[1]) === 3 && Number(connV[2]) >= 8))),
    },
    loss: { pct: goal.lossPct, custom: goal.lossCustom, robotOk: robotAtLeast(ea, [7, 9, 16]), strategyPct: Number(cfg.dailyLossPct ?? 0) },
    risk: riskPairs.length
      ? { balance, sim: opts.simBalance != null, currency: st?.currency || "USD", pairs: riskPairs, level: worst > RISK_HIGH_PCT ? "high" : worst > RISK_OK_PCT ? "warn" : "ok" }
      : null,
    guard: { pct: goal.maxRisk, robotOk: guardRobot, available: guardRobot || robotAtLeast(cur?.version ? `v${cur.version.replace(/^v/i, "")}` : null, [7, 9, 24]) },
  };
}
