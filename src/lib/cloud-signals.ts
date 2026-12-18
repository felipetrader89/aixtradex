import "server-only";
import { and, eq, gte, inArray, isNotNull, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { RUNNING, allowedSignalIds, getSignalDefaults, targetsOf } from "@/lib/signals";
import { TIER_RANK, tierOf, type TierKey } from "@/lib/plans";
import { licenseState } from "@/lib/licensing";
import { MOVE_HALF_TARGET_METHODS, isTestSignal, type SignalValues } from "@/lib/signal-options";
import { newsHit } from "@/lib/market-news";
import { clientOf, logCloud, type CloudRow } from "@/lib/cloud";
import { fitVolume, fmtPrice, waitOperation, type Conditions, type Order, type Position, type Snapshot } from "@/lib/exness-api";

// 17/12: Ai X Cloud - o servidor executa os sinais do Ai X Signals nas contas da plataforma Exness (sem MT4).
// Mesmas regras do Ai X Connector: só sinal publicado DEPOIS de ligar, atraso máximo, filtro de notícia, sem entrada na virada
// (21-23h UTC) nem no fim de semana (menos cripto), máximo de sinais abertos, risco % do saldo com lote arredondado PRA BAIXO,
// uma posição por alvo (o alvo fica gravado na corretora), escada do stop quando a sala marca TP, fecha quando a sala cancela/encerra,
// e cada conta segue o PRÓPRIO stop (sl/be da sala não fecham a mercado - Connector 3.2). Limite de perda do dia fecha e para.
// Roda a cada minuto (cron) e logo depois do motor publicar/atualizar um sinal (kickCloudSignals).

type Sig = typeof schema.signals.$inferSelect;
type Trade = typeof schema.cloudTrades.$inferSelect;
export type CloudSignalSettings = Partial<SignalValues> & { active?: boolean; since?: string; pausedUntil?: string };

const n = (v: unknown) => Number(v ?? 0) || 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// nome do ativo da sala -> nome na plataforma Exness (conferido na demo: XAUUSD, USOIL, USTEC, US30, BTCUSD...)
const ALIASES: Record<string, string[]> = {
  XTIUSD: ["USOIL", "XTIUSD"],
  USOIL: ["USOIL", "XTIUSD"],
  XBRUSD: ["UKOIL", "XBRUSD"],
  UKOIL: ["UKOIL", "XBRUSD"],
  US100: ["USTEC", "US100", "NAS100"],
  NAS100: ["USTEC", "NAS100", "US100"],
  USTEC: ["USTEC", "US100", "NAS100"],
  GER40: ["DE30", "DE40", "GER40"],
  DE40: ["DE30", "DE40", "GER40"],
  US500: ["US500", "SPX500"],
  SPX500: ["US500", "SPX500"],
  BTCUSDT: ["BTCUSD", "BTCUSDT"],
};
export function resolveInstrument(symbol: string, list: string[]) {
  const set = new Set(list);
  for (const c of [symbol, ...(ALIASES[symbol] ?? [])]) if (set.has(c)) return c;
  return null;
}

// escada do stop (mesma do Connector/conta virtual): k = maior alvo batido
export function ladderStop(s: Sig, k: number, cfg: { trail: boolean; trailMode: string; breakEven: boolean }) {
  const tps = targetsOf(s);
  const entry = n(s.entry);
  if (k < 1) return null;
  if (!cfg.trail) return k >= 1 && cfg.breakEven ? entry : null;
  const prev = k >= 2 ? tps[k - 2] : entry;
  if (cfg.trailMode === "half") return (prev + tps[k - 1]) / 2;
  if (cfg.trailMode === "full") return prev;
  // be2: no TP1 fica o stop original (ou entrada se "stop na entrada"), no TP2 entrada, depois um alvo atrás
  if (k === 1) return cfg.breakEven ? entry : null;
  return k === 2 ? entry : tps[k - 2];
}

// partes da posição pelo modo: [alvo (1-5), fração do lote]
function partsOf(mode: string, nTargets: number, partialPct: number): [number, number][] {
  let m = /^tp([1-5])$/.exec(mode);
  if (m) return [[Math.min(Number(m[1]), nTargets), 1]];
  m = /^split([1-5]+)$/.exec(mode);
  if (m) {
    const ts = [...new Set([...m[1]].map(Number).map((t) => Math.min(t, nTargets)))];
    return ts.map((t) => [t, 1 / ts.length]);
  }
  m = /^partial([1-5])$/.exec(mode);
  if (m) {
    const p = Math.min(90, Math.max(10, partialPct)) / 100;
    return [[1, p], [Math.min(Number(m[1]), nTargets), 1 - p]];
  }
  return [[Math.min(3, nTargets), 1]];
}

const levelOf = (s: Sig) => {
  const st = /^tp([1-5])$/.exec(s.status);
  const stamps = [s.tp1At, s.tp2At, s.tp3At, s.tp4At, s.tp5At];
  let k = st ? Number(st[1]) : 0;
  stamps.forEach((t, i) => t && (k = Math.max(k, i + 1)));
  return k;
};

// caches em memória (o site roda num processo só)
const instCache = new Map<number, { at: number; list: string[] }>();
const condCache = new Map<string, { at: number; c: Conditions }>();

async function settingsOf(row: CloudRow) {
  const own = ((row.settings as { signals?: CloudSignalSettings }).signals ?? {}) as CloudSignalSettings;
  return { ...(await getSignalDefaults()), ...own, active: own.active === true } as SignalValues & CloudSignalSettings;
}

export async function setCloudSignals(row: CloudRow, patch: CloudSignalSettings) {
  const cur = ((row.settings as { signals?: CloudSignalSettings }).signals ?? {}) as CloudSignalSettings;
  const next: CloudSignalSettings = { ...cur, ...patch };
  // ligou agora = começa do zero: só sinais publicados daqui pra frente
  if (patch.active === true && cur.active !== true) next.since = new Date().toISOString();
  await db().update(schema.cloudAccounts).set({ settings: { ...(row.settings ?? {}), signals: next } }).where(eq(schema.cloudAccounts.id, row.id));
  return next;
}

// ---------------------------------------------------------------- execução
let running: Promise<void> | null = null;
let again = false;

// chamado pelo motor de sinais (NEW/UPD) e pela rotina de cada minuto; nunca roda dois ao mesmo tempo
export function kickCloudSignals() {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runCloudSignals();
      } while (again);
    } catch (e) {
      console.error("cloud signals", e);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function runCloudSignals() {
  const accounts = await db().select().from(schema.cloudAccounts).where(inArray(schema.cloudAccounts.status, ["ok", "error"]));
  const live = accounts.filter((a) => (a.settings as { signals?: CloudSignalSettings }).signals?.active === true);
  // contas com posição aberta continuam sendo cuidadas mesmo com os sinais desligados
  const withOpen = await db()
    .selectDistinct({ id: schema.cloudTrades.cloudAccountId })
    .from(schema.cloudTrades)
    .where(inArray(schema.cloudTrades.status, ["sending", "open"]));
  const ids = new Set([...live.map((a) => a.id), ...withOpen.map((r) => r.id)]);
  if (!ids.size) return;
  const sigs = await db()
    .select()
    .from(schema.signals)
    .where(or(inArray(schema.signals.status, RUNNING), gte(schema.signals.closedAt, new Date(Date.now() - 6 * 3600_000))))
    .orderBy(schema.signals.id);
  for (const acc of accounts.filter((a) => ids.has(a.id))) {
    try {
      await runAccount(acc, sigs);
    } catch (e) {
      console.error("cloud account", acc.id, e);
      await logCloud(acc.id, "error", false, { error: (e as Error).message });
    }
  }
}

async function runAccount(acc: CloudRow, sigs: Sig[]) {
  const cfg = await settingsOf(acc);
  const cl = clientOf(acc);
  const snap = await cl.snapshot();
  if (!snap.ok) {
    // "aguarde" da Exness (limite de chamadas) não é erro da conta: tenta na próxima volta
    if (snap.status === 429 || snap.code === 1 || snap.code === 3015) return;
    await db().update(schema.cloudAccounts).set({ status: "error", lastError: snap.error, lastCheckAt: new Date() }).where(eq(schema.cloudAccounts.id, acc.id));
    return;
  }
  const s: Snapshot = snap.data;
  const trades = await db()
    .select()
    .from(schema.cloudTrades)
    .where(and(eq(schema.cloudTrades.cloudAccountId, acc.id), inArray(schema.cloudTrades.status, ["sending", "open"])));

  // 1) liga cada parte enviada à posição que apareceu (pelo ativo + alvo gravado na corretora + lote)
  await linkPositions(acc, cl, trades, s);
  // 2) posição que sumiu = fechou (alvo, stop ou manual): busca o lucro no histórico
  await syncClosed(acc, cl, trades, s);

  const byId = new Map(sigs.map((x) => [x.id, x]));
  const open = trades.filter((t) => t.status === "open" && t.positionId);
  const posById = new Map((s.positions ?? []).map((p) => [p.position_id, p]));
  const sltpOf = (pid: string) => (s.orders ?? []).find((o) => o.order_type === "sltp" && o.position_id === pid);
  const now = Date.now();
  const wd = new Date().getUTCDay();
  const hr = new Date().getUTCHours();
  const weekend = wd === 6 || wd === 0 || (wd === 5 && hr >= 20);

  // 3) limite de perda do dia: fechado hoje + flutuante, sobre o saldo do começo do dia
  const balance = n(s.account_state?.balance);
  const floating = n(s.account_state?.equity) - balance;
  const dayStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
  const closedToday = await db()
    .select({ p: schema.cloudTrades.profit })
    .from(schema.cloudTrades)
    .where(and(eq(schema.cloudTrades.cloudAccountId, acc.id), eq(schema.cloudTrades.status, "closed"), gte(schema.cloudTrades.closedAt, dayStart)));
  const realized = closedToday.reduce((a, r) => a + n(r.p), 0);
  const base = balance - realized;
  const paused = cfg.pausedUntil && new Date(cfg.pausedUntil).getTime() > now;
  if (!paused && cfg.dailyLossPct > 0 && base > 0 && ((realized + floating) / base) * 100 <= -cfg.dailyLossPct) {
    for (const t of open) await closeTrade(acc, cl, t, "limite de perda do dia");
    const until = new Date(dayStart.getTime() + 86400_000).toISOString();
    await setCloudSignals(acc, { pausedUntil: until });
    await logCloud(acc.id, "guard", false, { error: `Limite de perda do dia (${cfg.dailyLossPct}%) batido: fechei as ordens dos sinais e parei até amanhã` });
    return;
  }

  // 4) sinais em andamento: escada do stop, fechamento e tempo máximo
  for (const t of open) {
    const sig = byId.get(t.signalId);
    const pos = posById.get(t.positionId!);
    if (!pos) continue;
    const age = (now - new Date(pos.create_time ?? t.openedAt ?? t.createdAt).getTime()) / 3600_000;
    if (sig && (sig.status === "closed" || sig.status === "cancelled")) {
      await closeTrade(acc, cl, t, sig.status === "cancelled" ? "sinal cancelado pela sala" : "sinal encerrado pela sala");
      continue;
    }
    if (cfg.maxHoldHours > 0 && age >= cfg.maxHoldHours) {
      await closeTrade(acc, cl, t, `tempo máximo (${cfg.maxHoldHours} h)`);
      continue;
    }
    if (cfg.weekendClose && weekend && sig?.market !== "crypto") {
      await closeTrade(acc, cl, t, "fim de semana (sexta 20h UTC)");
      continue;
    }
    // STOP MÓVEL EM MEIO ALVO (Connector 3.9, sinais "ht" = ouro máx/mín de ontem): andou metade do caminho até o TP1 = stop na
    // entrada, depois segue o melhor preço a meio alvo de distância, em degraus de 10% do alvo, nunca volta. Melhor preço = velas M1
    // desde a abertura (ask na venda). Vale enquanto a posição existir (cada conta segue o próprio preço).
    if (sig && MOVE_HALF_TARGET_METHODS.includes(sig.method ?? "")) {
      const o = sltpOf(t.positionId!);
      const entry = n(pos.open_price);
      const tgt = Math.abs(n(sig.tp1) - n(sig.entry));
      if (o && tgt > 0 && entry > 0) {
        const openedMs = new Date(pos.create_time ?? t.openedAt ?? t.createdAt).getTime();
        const kc = await cl.candles(t.instrument, "M1", new Date(openedMs - 60_000).toISOString(), Math.min(1000, Math.ceil((now - openedMs) / 60_000) + 3), t.side === 0 ? "bid" : "ask");
        // só as velas DEPOIS da vela da entrada (a vela da entrada tem preço de antes de entrar) - igual ao Connector
        const entryMin = Math.floor(openedMs / 60_000) * 60_000;
        const all = kc.ok ? (kc.data.candles ?? []) : [];
        const cs = all.filter((c) => new Date(c.time).getTime() > entryMin);
        const nowPx = all.at(-1)?.close ?? null;
        if (cs.length && nowPx != null) {
          const best = t.side === 0 ? Math.max(...cs.map((c) => c.high)) : Math.min(...cs.map((c) => c.low));
          const fav = t.side === 0 ? best - entry : entry - best;
          if (fav >= tgt / 2) {
            const stepT = tgt * 0.1;
            const gain = Math.floor((fav - tgt / 2) / stepT + 1e-9) * stepT;
            const want = t.side === 0 ? entry + gain : entry - gain;
            const cur = o.stop_loss_price ? n(o.stop_loss_price) : null;
            const valid = t.side === 0 ? want < nowPx : want > nowPx;
            if (valid && (cur == null || (t.side === 0 ? want > cur + 1e-9 : want < cur - 1e-9))) {
              const digits = (await conditions(acc, cl, t.instrument))?.point_digits ?? sig.digits;
              await moveStop(acc, cl, o, fmtPrice(want, digits), { signal: sig.id, part: t.part, why: "meio alvo -> móvel" });
            }
          }
        }
      }
    }
    if (!sig || sig.status === "sl" || sig.status === "be") continue; // cada conta segue o próprio stop
    const k = levelOf(sig);
    const want = ladderStop(sig, k, cfg);
    const o = sltpOf(t.positionId!);
    if (want == null || !o) continue;
    const digits = (await conditions(acc, cl, t.instrument))?.point_digits ?? sig.digits;
    const cur = o.stop_loss_price ? n(o.stop_loss_price) : null;
    const better = cur == null || (t.side === 0 ? want > cur + 1e-9 : want < cur - 1e-9);
    if (!better) continue;
    await moveStop(acc, cl, o, fmtPrice(want, digits), { signal: sig.id, part: t.part, level: k, why: `escada (TP${k})` });
  }

  // 5) sinais novos
  if (!cfg.active || paused) return finish(acc, cl);
  const since = cfg.since ? new Date(cfg.since).getTime() : now;
  const done = new Set(
    (
      await db()
        .select({ id: schema.cloudTrades.signalId })
        .from(schema.cloudTrades)
        .where(and(eq(schema.cloudTrades.cloudAccountId, acc.id), isNotNull(schema.cloudTrades.signalId)))
    ).map((r) => r.id),
  );
  const openSignals = new Set(open.map((t) => t.signalId));
  const list = await instruments(acc, cl);
  // 17/12: conta de CLIENTE segue o limite de sinais do plano dele, igual ao Connector (Grátis = 1 por dia do método de maior
  // acerto, saída no TP3; Start 2; Pro 5...). Contas da casa (motores, testes) sem limite.
  const tier = acc.role === "client" ? await userTier(acc.userId) : null;
  const allowed = tier ? await allowedSignalIds("", { methods: cfg.methods, symbols: cfg.symbols }, tier) : null;
  if (tier === "free") cfg.mode = "tp3";
  for (const sig of sigs) {
    if (sig.status !== "open" || done.has(sig.id) || sig.createdAt.getTime() < since) continue;
    if ((now - sig.createdAt.getTime()) / 60_000 > cfg.maxDelayMin) continue;
    const skip = async (why: string) => {
      await db().insert(schema.cloudTrades).values({ cloudAccountId: acc.id, signalId: sig.id, part: 0, instrument: sig.symbol, side: sig.side, volume: "0", idem: `aixc${acc.id}s${sig.id}x`, status: "skipped", error: why }).onConflictDoNothing();
      await logCloud(acc.id, "skip", true, { signal: sig.id, symbol: sig.symbol, why });
    };
    // motivos que não mudam: pula de vez (e anota)
    if (isTestSignal(sig)) {
      await skip("sinal em teste (o Connector também não executa)");
      continue;
    }
    if ((cfg.methods?.length && !cfg.methods.includes(sig.method ?? "")) || (cfg.symbols?.length && !cfg.symbols.includes(sig.symbol))) continue;
    if (allowed && !allowed.has(sig.id)) continue; // fora do limite de sinais do plano
    if (cfg.markets?.length && !cfg.markets.includes(sig.market)) continue;
    const inst = resolveInstrument(sig.symbol, list);
    if (!inst) {
      await skip(`ativo ${sig.symbol} não existe nesta conta`);
      continue;
    }
    // motivos que passam: só espera (o sinal pode entrar depois, dentro do atraso máximo)
    if (sig.market !== "crypto" && weekend) continue;
    if (cfg.avoidRollover && hr >= 21 && hr < 23) continue;
    if (openSignals.size >= cfg.maxOpen) continue;
    if (cfg.maxRiskPct > 0 && cfg.riskPct > 0 && (openSignals.size + 1) * cfg.riskPct > cfg.maxRiskPct + 1e-9) continue;
    if (cfg.newsFilter && ((await newsHit(sig.symbol, sig.createdAt.getTime(), cfg.newsBefore, cfg.newsAfter, cfg.newsMedium)) || (await newsHit(sig.symbol, now, cfg.newsBefore, cfg.newsAfter, cfg.newsMedium)))) continue;
    const opened = await openSignal(acc, cl, sig, inst, cfg, balance, list);
    if (opened === "skip") continue;
    if (opened) openSignals.add(sig.id);
  }
  return finish(acc, cl);
}

async function finish(acc: CloudRow, cl: ReturnType<typeof clientOf>) {
  const r = await cl.snapshot();
  if (!r.ok) return;
  const st = r.data.account_state ?? {};
  await db()
    .update(schema.cloudAccounts)
    .set({
      status: "ok",
      lastError: null,
      lastCheckAt: new Date(),
      state: { balance: st.balance, equity: st.equity, usedMargin: st.used_margin, positions: r.data.positions?.length ?? 0, orders: r.data.orders?.length ?? 0, at: new Date().toISOString() },
    })
    .where(eq(schema.cloudAccounts.id, acc.id));
}

async function instruments(acc: CloudRow, cl: ReturnType<typeof clientOf>) {
  const c = instCache.get(acc.id);
  if (c && Date.now() - c.at < 3600_000) return c.list;
  const r = await cl.instruments(true);
  const list = r.ok ? (r.data.instruments ?? []) : (c?.list ?? []);
  if (r.ok) instCache.set(acc.id, { at: Date.now(), list });
  return list;
}

async function conditions(acc: CloudRow, cl: ReturnType<typeof clientOf>, inst: string) {
  const key = `${acc.id}:${inst}`;
  const c = condCache.get(key);
  if (c && Date.now() - c.at < 3600_000) return c.c;
  const r = await cl.conditions(inst);
  if (!r.ok) return c?.c ?? null;
  condCache.set(key, { at: Date.now(), c: r.data });
  return r.data;
}

async function lastPrice(cl: ReturnType<typeof clientOf>, inst: string) {
  const k = await cl.candles(inst, "M1", new Date(Date.now() - 10 * 60_000).toISOString(), 10);
  return k.ok ? (k.data.candles?.at(-1)?.close ?? null) : null;
}

// quanto vale 1 unidade da moeda de cotação na moeda da conta
async function quoteToAccount(cl: ReturnType<typeof clientOf>, quote: string | undefined, accCcy: string, list: string[]) {
  const q = (quote ?? accCcy).toUpperCase();
  const a = accCcy.toUpperCase();
  if (q === a) return 1;
  if (list.includes(`${a}${q}`)) {
    const p = await lastPrice(cl, `${a}${q}`);
    return p ? 1 / p : null;
  }
  if (list.includes(`${q}${a}`)) return await lastPrice(cl, `${q}${a}`);
  return null;
}

async function openSignal(acc: CloudRow, cl: ReturnType<typeof clientOf>, sig: Sig, inst: string, cfg: SignalValues & CloudSignalSettings, balance: number, list: string[]): Promise<boolean | "skip"> {
  const skip = async (why: string) => {
    await db().insert(schema.cloudTrades).values({ cloudAccountId: acc.id, signalId: sig.id, part: 0, instrument: inst, side: sig.side, volume: "0", idem: `aixc${acc.id}s${sig.id}x`, status: "skipped", error: why }).onConflictDoNothing();
    await logCloud(acc.id, "skip", true, { signal: sig.id, symbol: inst, why });
    return "skip" as const;
  };
  const cond = await conditions(acc, cl, inst);
  if (!cond || cond.trade_mode !== "enabled") return skip(`regras do ${inst} indisponíveis ou negociação desligada`);
  const digits = Number(cond.point_digits ?? sig.digits);
  const price = await lastPrice(cl, inst);
  if (!price) return false; // sem preço agora: tenta de novo na próxima volta
  const sl = n(sig.sl);
  const tps = targetsOf(sig);
  const buy = sig.side === 0;
  // preço já passou do stop ou do TP1 = não entra (mesma regra do Connector)
  if (buy ? price <= sl || price >= tps[0] : price >= sl || price <= tps[0]) return skip(`preço ${price} já fora da faixa (stop ${sig.sl} / TP1 ${tps[0]})`);
  // lote pelo risco: perda no stop = distância × contrato × valor da moeda de cotação
  let total: number;
  if (cfg.fixedLot > 0) total = cfg.fixedLot;
  else {
    const conv = await quoteToAccount(cl, (cond as { quote_currency?: string }).quote_currency, acc.currency ?? "USD", list);
    if (!conv) return skip(`não achei a cotação pra converter ${(cond as { quote_currency?: string }).quote_currency} em ${acc.currency}`);
    const lossPerLot = Math.abs(price - sl) * n(cond.contract_size) * conv;
    if (!(lossPerLot > 0)) return skip("distância do stop inválida");
    total = (balance * cfg.riskPct) / 100 / lossPerLot;
  }
  // partes: se a parte não chega no lote mínimo, junta (tira os alvos mais longe)
  let parts = partsOf(cfg.mode, tps.length, cfg.partialPct);
  let vols = parts.map(([, f]) => fitVolume(total * f, cond));
  while (vols.some((v) => !v) && parts.length > 1) {
    parts = parts.slice(0, -1);
    const sum = parts.reduce((a, [, f]) => a + f, 0);
    parts = parts.map(([t, f]) => [t, f / sum]);
    vols = parts.map(([, f]) => fitVolume(total * f, cond));
  }
  if (vols.some((v) => !v)) return skip(`lote do risco (${total.toFixed(3)}) abaixo do mínimo ${cond.volume_min} - aumente o risco ou o saldo`);
  let ok = false;
  for (let i = 0; i < parts.length; i++) {
    const [t] = parts[i];
    const tp = fmtPrice(tps[t - 1], digits);
    const slP = fmtPrice(sl, digits);
    const idem = `aixc${acc.id}s${sig.id}p${i + 1}`;
    // grava ANTES de mandar (idempotência: a mesma chave na Exness nunca abre duas vezes)
    const [row] = await db()
      .insert(schema.cloudTrades)
      .values({ cloudAccountId: acc.id, signalId: sig.id, part: i + 1, instrument: inst, side: sig.side, volume: vols[i]!, sl: slP, tp, idem, status: "sending" })
      .onConflictDoNothing()
      .returning();
    if (!row) continue;
    const r = await cl.openPosition({ instrument: inst, side: buy ? "buy" : "sell", volume: vols[i]!, stop_loss_price: slP, take_profit_price: tp }, idem);
    if (r.ok) {
      ok = true;
      await db().update(schema.cloudTrades).set({ operationId: r.data.operation_id ?? null }).where(eq(schema.cloudTrades.id, row.id));
    } else await db().update(schema.cloudTrades).set({ status: "failed", error: r.error }).where(eq(schema.cloudTrades.id, row.id));
    await logCloud(acc.id, "order", r.ok, { signal: sig.id, part: i + 1, symbol: inst, side: buy ? "compra" : "venda", volume: vols[i], sl: slP, tp, error: r.ok ? undefined : r.error });
  }
  return ok;
}

async function linkPositions(acc: CloudRow, cl: ReturnType<typeof clientOf>, trades: Trade[], s: Snapshot) {
  const pending = trades.filter((t) => t.status === "sending");
  if (!pending.length) return;
  const used = new Set(trades.map((t) => t.positionId).filter(Boolean));
  const free = (s.positions ?? []).filter((p) => !used.has(p.position_id));
  for (const t of pending) {
    const tpOf = (p: Position) => (s.orders ?? []).find((o: Order) => o.order_type === "sltp" && o.position_id === p.position_id)?.take_profit_price;
    const i = free.findIndex((p) => p.instrument === t.instrument && n(p.volume) === n(t.volume) && (p.direction === "buy") === (t.side === 0) && (!t.tp || n(tpOf(p)) === n(t.tp)));
    if (i >= 0) {
      const p = free.splice(i, 1)[0];
      t.positionId = p.position_id;
      t.status = "open";
      await db().update(schema.cloudTrades).set({ positionId: p.position_id, status: "open", openedAt: p.create_time ? new Date(p.create_time) : new Date() }).where(eq(schema.cloudTrades.id, t.id));
      continue;
    }
    // não apareceu: a operação foi recusada? (depois de 2 min sem posição e sem resposta, desiste)
    if (t.operationId) {
      const op = await cl.operation(t.operationId);
      if (op.ok && (op.data.status === "rejected" || op.data.status === "failed")) {
        t.status = "failed";
        await db().update(schema.cloudTrades).set({ status: "failed", error: op.data.error_message ?? op.data.status }).where(eq(schema.cloudTrades.id, t.id));
        await logCloud(acc.id, "order", false, { signal: t.signalId, part: t.part, error: `Exness recusou: ${op.data.error_message ?? op.data.status}` });
        continue;
      }
      // confirmada e já sem posição = abriu e fechou entre uma volta e outra: o histórico resolve no syncClosed
      if (op.ok && op.data.status === "confirmed") {
        t.status = "open";
        t.positionId = `?${t.idem}`;
        continue;
      }
    }
    if (Date.now() - t.createdAt.getTime() > 120_000) {
      t.status = "failed";
      await db().update(schema.cloudTrades).set({ status: "failed", error: "sem confirmação da Exness em 2 min" }).where(eq(schema.cloudTrades.id, t.id));
    }
  }
}

async function syncClosed(acc: CloudRow, cl: ReturnType<typeof clientOf>, trades: Trade[], s: Snapshot) {
  const live = new Set((s.positions ?? []).map((p) => p.position_id));
  const gone = trades.filter((t) => t.status === "open" && t.positionId && !live.has(t.positionId));
  if (!gone.length) return;
  const from = new Date(Math.min(...gone.map((t) => (t.openedAt ?? t.createdAt).getTime())) - 60_000).toISOString();
  const d = await cl.deals(from, 200);
  const items = d.ok ? (d.data.items ?? []) : [];
  for (const t of gone) {
    if (t.positionId!.startsWith("?")) {
      // abriu e fechou sem a gente ver a posição: acha pelo lote/ativo no histórico (melhor esforço)
      const open = items.find((it) => it.deal.type === "open" && it.deal.instrument === t.instrument && n(it.deal.volume) === n(t.volume) && !trades.some((x) => x.positionId === it.deal.position_id));
      if (!open) {
        if (Date.now() - t.createdAt.getTime() > 600_000) await db().update(schema.cloudTrades).set({ status: "failed", error: "confirmada, mas a posição não apareceu nem no histórico" }).where(eq(schema.cloudTrades.id, t.id));
        continue;
      }
      t.positionId = open.deal.position_id;
    }
    const closes = items.filter((it) => it.deal.position_id === t.positionId && it.deal.type === "close");
    if (!closes.length && d.ok) {
      // ainda não está no histórico: tenta na próxima volta (até 10 min)
      if (Date.now() - (t.openedAt ?? t.createdAt).getTime() < 600_000) continue;
    }
    const profit = closes.reduce((a, it) => a + n(it.deal.profit?.amount), 0);
    await db()
      .update(schema.cloudTrades)
      .set({ status: "closed", positionId: t.positionId, profit: profit.toFixed(2), closedAt: closes.at(-1) ? new Date(closes.at(-1)!.event_time) : new Date() })
      .where(eq(schema.cloudTrades.id, t.id));
    t.status = "closed";
    await logCloud(acc.id, "close", true, { signal: t.signalId, part: t.part, symbol: t.instrument, profit: profit.toFixed(2) });
  }
}

// move o stop e espera a CONFIRMAÇÃO da Exness (o 202 é só "recebi"). Recusa não se repete por 10 min (não enche o diário).
const refused = new Map<string, number>();
async function moveStop(acc: CloudRow, cl: ReturnType<typeof clientOf>, o: Order, price: string, detail: Record<string, unknown>) {
  const key = `${acc.id}:${o.order_id}:${price}`;
  if ((refused.get(key) ?? 0) > Date.now()) return false;
  const r = await cl.modifyOrder(o.order_id, { stop_loss_price: price });
  const w = r.ok && r.data.operation_id ? await waitOperation(cl, r.data.operation_id, 4000) : null;
  const ok = Boolean(w?.ok && w.data.status === "confirmed");
  const why = !r.ok ? r.error : w?.ok ? (w.data.status === "confirmed" ? undefined : `Exness: ${w.data.error_message ?? w.data.status}`) : "sem confirmação";
  if (ok) o.stop_loss_price = price;
  else refused.set(key, Date.now() + 600_000);
  await logCloud(acc.id, "stop", ok, { ...detail, to: price, error: why });
  return ok;
}

async function closeTrade(acc: CloudRow, cl: ReturnType<typeof clientOf>, t: Trade, why: string) {
  const r = await cl.closePosition(t.positionId!, undefined, `aixc${acc.id}t${t.id}c`);
  await logCloud(acc.id, "close", r.ok, { signal: t.signalId, part: t.part, symbol: t.instrument, why, error: r.ok ? undefined : r.error });
  await sleep(150);
}

// pra tela: últimas partes de uma conta
export async function cloudTradesOf(id: number, limit = 20) {
  const { desc } = await import("drizzle-orm");
  return db().select().from(schema.cloudTrades).where(eq(schema.cloudTrades.cloudAccountId, id)).orderBy(desc(schema.cloudTrades.id)).limit(limit);
}

export { settingsOf as cloudSignalSettings };

// teste (aix-lab/cloud/_e2e.mts): roda o executor com um sinal que só existe no script, sem publicar na sala
export { openSignal as cloudOpenSignalForTest, runAccount as cloudRunAccountForTest };

// melhor plano ativo do cliente (sem licença ativa = Grátis)
async function userTier(userId: string | null): Promise<TierKey> {
  if (!userId) return "free";
  const lics = await db().select().from(schema.licenses).where(eq(schema.licenses.userId, userId));
  const active = lics.filter((l) => licenseState(l) === "active");
  return active.map((l) => tierOf(l)).sort((x, y) => TIER_RANK[y] - TIER_RANK[x])[0] ?? "free";
}
