import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isTestSignal } from "@/lib/signal-options";
import { targetsOf } from "@/lib/signals";
import { currenciesOf } from "@/lib/market-news";

// CONTA VIRTUAL DO Ai X SIGNALS (2026-12-05, pedido do Alesson: "sala de sinais sem precisar de PC/notebook").
// Roda inteira no servidor: cada sinal publicado DEPOIS que a conta virtual nasceu é "executado" com o gerenciamento que o
// cliente escolheu (risco % do saldo, alvos/parciais, mercados, máximo aberto). O desfecho sai do próprio placar da sala:
// os alvos que o sinal bateu (tp1_at..tp5_at) e o preço em que encerrou (stop da escada, tempo ou fim de semana) - a mesma escada
// da sala (motor 1.4+: zero a zero no TP2, depois um alvo atrás). Resultado em R (múltiplos do risco) × risco em US$.
// Sem spread/comissão/deslizamento: é uma simulação honesta do placar, não a corretora (dito na tela).
// Roda a cada minuto (rotina /api/cron/binance) e quando a página abre.

export const VIRTUAL_MODES = ["tp1", "tp2", "tp3", "tp4", "tp5", "split12", "split123", "split1234", "split12345", "partial3", "partial5"] as const;
export const VIRTUAL_BALANCES = [500, 1000, 5000, 10000, 50000] as const;
export const VIRTUAL_RISKS = [0.25, 0.5, 1, 1.5, 2, 3] as const;
export const VIRTUAL_MAX_ACCOUNTS = 3;

type Sig = typeof schema.signals.$inferSelect;
type VAcc = typeof schema.virtualAccounts.$inferSelect;

const n = (v: unknown) => Number(v ?? 0) || 0;

// R de um preço: quanto o preço andou a favor, em múltiplos da distância entrada→stop
function rAt(s: Sig, price: number) {
  const entry = n(s.entry), sl = n(s.sl);
  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return 0;
  return (s.side === 0 ? price - entry : entry - price) / risk;
}

// maior alvo atingido (pelos carimbos de hora, que valem mesmo se depois o sinal voltou no stop)
function levelOf(s: Sig) {
  const stamps = [s.tp1At, s.tp2At, s.tp3At, s.tp4At, s.tp5At];
  let k = 0;
  stamps.forEach((t, i) => t && (k = i + 1));
  const st = /^tp([1-5])$/.exec(s.status);
  return Math.max(k, st ? Number(st[1]) : 0);
}

// preço em que o resto da posição saiu. 2026-12-08: com escada própria (trail) - quando o sinal bateu k alvos e voltou no stop,
// o stop da CONTA estava onde a escada dela manda (a sala usa meio canal):
//   half = meio entre o alvo anterior (ou a entrada) e o último alvo · full = o alvo anterior (ou a entrada)
//   be2  = no TP1 fica o stop original, no TP2 vai pra entrada, depois um alvo atrás
function exitPrice(s: Sig, tps: number[], k: number, trail?: string) {
  if (k >= tps.length) return tps[tps.length - 1];
  const stopped = s.status === "sl" || s.status === "be";
  if (trail && stopped && k >= 1) {
    const entry = n(s.entry);
    const prev = k >= 2 ? tps[k - 2] : entry;
    if (trail === "half") return (prev + tps[k - 1]) / 2;
    if (trail === "full") return prev;
    if (trail === "be2") return k === 1 ? n(s.sl) : k === 2 ? entry : tps[k - 2];
  }
  if (s.closePrice != null) return n(s.closePrice);
  return n(s.sl);
}

// Resultado em R de um sinal ENCERRADO pro gerenciamento escolhido (mesmas formas do Ai X Connector)
export function outcomeR(s: Sig, mode: string, partialPct = 50, trail?: string) {
  const tps = targetsOf(s);
  if (!tps.length) return 0;
  const k = levelOf(s);
  const out = exitPrice(s, tps, k, trail);
  const part = (t: number) => {
    const i = Math.min(t, tps.length);
    return k >= i ? rAt(s, tps[i - 1]) : rAt(s, out);
  };
  let m = /^tp([1-5])$/.exec(mode);
  if (m) return part(Number(m[1]));
  m = /^split([1-5]+)$/.exec(mode);
  if (m) {
    const parts = [...m[1]].map(Number);
    return parts.reduce((a, t) => a + part(t), 0) / parts.length;
  }
  m = /^partial([1-5])$/.exec(mode);
  if (m) {
    const p = Math.min(90, Math.max(10, partialPct)) / 100;
    return p * part(1) + (1 - p) * part(Number(m[1]));
  }
  return part(3);
}

// R "agora" de um sinal em andamento (pro flutuante): partes já realizadas nos alvos + o resto no preço atual
export function floatingR(s: Sig, mode: string, price: number | null, partialPct = 50) {
  if (price == null) return null;
  const fake = { ...s, closePrice: String(price) } as Sig;
  return outcomeR(fake, mode, partialPct);
}

const FINAL = new Set(["sl", "be", "closed", "cancelled", "tp5"]);
const isFinal = (s: Sig) => FINAL.has(s.status) || s.status === `tp${targetsOf(s).length}`;

// ---------------------------------------------------------------- sincronia (a cada minuto)
export async function syncVirtualAccounts() {
  const accounts = await db().select().from(schema.virtualAccounts).where(eq(schema.virtualAccounts.active, true));
  if (!accounts.length) return 0;
  const oldest = new Date(Math.min(...accounts.map((a) => a.startedAt.getTime())));
  const sigs = await db().select().from(schema.signals).where(gte(schema.signals.createdAt, oldest)).orderBy(asc(schema.signals.id));
  const highNews = accounts.some((a) => a.newsFilter)
    ? await db()
        .select({ at: schema.calendarEvents.at, country: schema.calendarEvents.country })
        .from(schema.calendarEvents)
        .where(and(gte(schema.calendarEvents.at, new Date(oldest.getTime() - 3_600_000)), eq(schema.calendarEvents.impact, "High")))
    : [];
  if (!sigs.length) return 0;
  const byId = new Map(sigs.map((s) => [s.id, s]));
  const trades = await db()
    .select()
    .from(schema.virtualTrades)
    .where(inArray(schema.virtualTrades.accountId, accounts.map((a) => a.id)));
  let changes = 0;
  for (const acc of accounts) {
    const mine = trades.filter((t) => t.accountId === acc.id);
    const have = new Set(mine.map((t) => t.signalId));
    let balance = n(acc.startBalance) + mine.filter((t) => t.status === "closed").reduce((a, t) => a + n(t.pnl), 0);
    // 1) fecha o que encerrou
    let open = 0;
    for (const t of mine.filter((x) => x.status === "open")) {
      const s = byId.get(t.signalId);
      if (!s || !isFinal(s)) {
        open++;
        continue;
      }
      if (s.status === "cancelled") {
        await db().delete(schema.virtualTrades).where(eq(schema.virtualTrades.id, t.id));
        changes++;
        continue;
      }
      const r = outcomeR(s, acc.mode, acc.partialPct, acc.trailMode);
      const pnl = r * n(t.riskUsd);
      balance += pnl;
      await db()
        .update(schema.virtualTrades)
        .set({ status: "closed", r: r.toFixed(4), pnl: pnl.toFixed(2), closedAt: s.closedAt ?? new Date(), level: levelOf(s), exit: s.status })
        .where(eq(schema.virtualTrades.id, t.id));
      changes++;
    }
    // 2026-12-08: filtro de notícia da conta (impacto alto da moeda do ativo, 30 min antes até 30 min depois do sinal)
    const nearNews = (sg: Sig) => {
      if (!acc.newsFilter) return false;
      const cur = currenciesOf(sg.symbol);
      if (!cur.size) cur.add("USD");
      const t = sg.createdAt.getTime();
      return highNews.some((e) => cur.has(e.country) && t >= e.at.getTime() - 30 * 60_000 && t <= e.at.getTime() + 30 * 60_000);
    };
    // 2) abre os sinais novos (na ordem em que saíram), respeitando mercados e o máximo aberto
    for (const s of sigs) {
      if (have.has(s.id) || s.createdAt < acc.startedAt || s.status === "cancelled") continue;
      if (isTestSignal(s) || !acc.markets.includes(s.market)) continue;
      // 2026-12-08: ativos e métodos escolhidos (lista vazia = todos)
      if (acc.symbols?.length && !acc.symbols.includes(s.symbol)) continue;
      if (acc.methods?.length && !acc.methods.includes(s.method ?? "")) continue;
      if (nearNews(s)) continue;
      if (open >= acc.maxOpen) continue;
      const riskUsd = Math.max(0, balance) * (n(acc.riskPct) / 100);
      if (!(riskUsd > 0)) continue;
      await db()
        .insert(schema.virtualTrades)
        .values({ accountId: acc.id, signalId: s.id, symbol: s.symbol, side: s.side, market: s.market, riskUsd: riskUsd.toFixed(2), openedAt: s.createdAt })
        .onConflictDoNothing();
      have.add(s.id);
      open++;
      changes++;
      // sinal que já encerrou (ex.: rodou antes da rotina) fecha na próxima volta
    }
  }
  return changes;
}

// ---------------------------------------------------------------- telas
export async function virtualAccountsOf(userId: string) {
  return db().select().from(schema.virtualAccounts).where(eq(schema.virtualAccounts.userId, userId)).orderBy(asc(schema.virtualAccounts.id));
}

export async function virtualDetail(acc: VAcc) {
  const trades = await db()
    .select({ t: schema.virtualTrades, s: schema.signals })
    .from(schema.virtualTrades)
    .innerJoin(schema.signals, eq(schema.signals.id, schema.virtualTrades.signalId))
    .where(eq(schema.virtualTrades.accountId, acc.id))
    .orderBy(desc(schema.virtualTrades.openedAt));
  const closed = trades.filter((x) => x.t.status === "closed").sort((a, b) => (a.t.closedAt?.getTime() ?? 0) - (b.t.closedAt?.getTime() ?? 0));
  const open = trades.filter((x) => x.t.status === "open");
  // preço atual dos abertos: resumo de mercado mais novo (robôs/motor, a cada 15 min) - só se tiver menos de 30 min
  const syms = [...new Set(open.map((x) => x.s.symbol))];
  const snaps = syms.length
    ? await db()
        .select({ symbol: schema.marketSnapshots.symbol, text: schema.marketSnapshots.text, at: schema.marketSnapshots.updatedAt })
        .from(schema.marketSnapshots)
        .where(and(inArray(schema.marketSnapshots.symbol, syms), gte(schema.marketSnapshots.updatedAt, new Date(Date.now() - 30 * 60_000))))
    : [];
  const priceOf = new Map(snaps.map((x) => [x.symbol, Number(/bid=([0-9.]+)/.exec(x.text)?.[1] ?? NaN)]));
  const start = n(acc.startBalance);
  let bal = start;
  // 2026-12-08: a conta começa 30 dias pra trás (pra repetir os sinais antigos), mas a curva e o "desde" começam na 1ª operação
  const firstAt = trades.length ? Math.min(...trades.map((x) => x.t.openedAt.getTime())) : acc.startedAt.getTime();
  const curve: { t: number; v: number }[] = [{ t: firstAt, v: start }];
  let peak = start, maxDd = 0, wins = 0, grossWin = 0, grossLoss = 0, bestR = -Infinity, worstR = Infinity;
  for (const { t } of closed) {
    const p = n(t.pnl);
    bal += p;
    curve.push({ t: (t.closedAt ?? t.openedAt).getTime(), v: bal });
    peak = Math.max(peak, bal);
    maxDd = Math.max(maxDd, peak > 0 ? (peak - bal) / peak : 0);
    if (p > 0) {
      wins++;
      grossWin += p;
    } else grossLoss += -p;
    bestR = Math.max(bestR, n(t.r));
    worstR = Math.min(worstR, n(t.r));
  }
  const floating = open.map(({ t, s }) => {
    const px = priceOf.get(s.symbol);
    const r = floatingR(s, acc.mode, Number.isFinite(px) ? (px as number) : null, acc.partialPct);
    return { trade: t, signal: s, price: Number.isFinite(px) ? (px as number) : null, r, pnl: r == null ? null : r * n(t.riskUsd) };
  });
  const flo = floating.reduce((a, x) => a + (x.pnl ?? 0), 0);
  return {
    since: new Date(firstAt),
    balance: bal,
    equity: bal + flo,
    floating: flo,
    profit: bal - start,
    profitPct: start ? ((bal - start) / start) * 100 : 0,
    trades: closed.length,
    wins,
    winRate: closed.length ? wins / closed.length : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    maxDd,
    bestR: Number.isFinite(bestR) ? bestR : 0,
    worstR: Number.isFinite(worstR) ? worstR : 0,
    curve,
    open: floating,
    history: closed
      .slice()
      .reverse()
      .slice(0, 100)
      .map(({ t, s }) => ({ trade: t, signal: s })),
  };
}

// conta virtual "da casa" mostrada no site (Ai X Book dos sinais): a primeira marcada como pública
export async function publicVirtual() {
  const [acc] = await db().select().from(schema.virtualAccounts).where(and(eq(schema.virtualAccounts.isPublic, true), eq(schema.virtualAccounts.active, true))).orderBy(asc(schema.virtualAccounts.id)).limit(1);
  return acc ?? null;
}

export async function virtualCount(userId: string) {
  const [r] = await db().select({ c: sql<number>`count(*)::int` }).from(schema.virtualAccounts).where(eq(schema.virtualAccounts.userId, userId));
  return r?.c ?? 0;
}
