import "server-only";
import { and, desc, eq, gte, inArray, isNull, or, sql, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT, TIERS, tierOf, type TierKey } from "@/lib/plans";
import { licenseState } from "@/lib/licensing";
import { isDemoServer } from "@/lib/panel";
import { newsHit } from "@/lib/market-news";
import { recordActivity } from "@/lib/activity";
import { getSetting } from "@/lib/config";
import { fromPips, SCORE_UNITS, type ScoreUnit } from "@/lib/score-unit";
import { mergeSignalDefaults, type SignalValues, isTestSignal, isTestMarket, CONNECTOR_TEST_METHODS, MOVE_HALF_TARGET_METHODS } from "@/lib/signal-options";

// 2026-12-03: padrões do Ai X Signals definidos pelo admin (Configurações → Ai X Signals) por cima do padrão de fábrica.
export async function getSignalDefaults(): Promise<SignalValues> {
  return mergeSignalDefaults(await getSetting("signalDefaults"));
}

// Ai X SIGNALS (2026-12-01, definido pelo Alesson): sala de sinais. Cada sinal = ativo, compra/venda, entrada, stop, TP1/TP2/TP3
// e a análise. Vêm do Ai X Signal Engine (MT4 da Ai X, ea/make_signal_engine.py) ou do admin. O motor acompanha o preço e avisa
// quando bate TP1/TP2/TP3/stop. Depois do TP1 o stop do sinal vai pra entrada (padrão das salas). Resultado em pips = maior alvo
// atingido (ou -stop). O Ai X Connector (MT4 do cliente) executa com o gerenciamento escolhido no painel (signal_settings).

export const SIGNAL_ENGINE_LOGINS = ["4962145", "74033338", "74034980"]; // contas da Ai X que podem publicar sinais
export const MARKETS = ["forex", "metals", "indices", "crypto", "stocks", "energy"] as const;
export type Market = (typeof MARKETS)[number];
export const SIGNAL_MODES = ["tp1", "tp2", "tp3", "tp4", "tp5", "split12", "split123", "split1234", "split12345", "partial3", "partial5"] as const;
export const TRAIL_MODES = ["be2", "full", "half"] as const;
// 2026-12-02: até 5 alvos (TP4/TP5 opcionais). O sinal só termina no ÚLTIMO alvo que ele tem; tp1..tp4 = bateu e segue.
export const FINAL = ["tp5", "sl", "be", "closed", "cancelled"];
export const RUNNING = ["open", "tp1", "tp2", "tp3", "tp4"];
type Signal = typeof schema.signals.$inferSelect;
export const targetsOf = (s: Pick<Signal, "tp1" | "tp2" | "tp3" | "tp4" | "tp5">) =>
  [s.tp1, s.tp2, s.tp3, s.tp4, s.tp5].map((v) => (v == null ? 0 : Number(v))).filter((v) => v > 0);
export const isFinalStatus = (sig: Signal) => FINAL.includes(sig.status) || sig.status === `tp${targetsOf(sig).length}`;

const CCY = /^(EUR|USD|GBP|JPY|AUD|NZD|CAD|CHF|SEK|NOK|DKK|SGD|HKD|MXN|ZAR|TRY|PLN|CZK|HUF|CNH)/;
export function marketOf(symbol: string): Market {
  const s = symbol.toUpperCase();
  if (/^(XAU|XAG|XPT|XPD|GOLD|SILVER)/.test(s)) return "metals";
  if (/^(BTC|ETH|LTC|XRP|SOL|ADA|DOGE|BNB|DOT|AVAX|LINK|BCH|TRX|MATIC|SHIB)/.test(s)) return "crypto";
  if (/^(US30|US500|US100|USTEC|NAS|SPX|SP500|DJ30|DJI|DE30|DE40|GER|DAX|UK100|FTSE|JP225|JPN|NIKKEI|AUS200|FRA40|HK50|STOXX|EU50|ESP35|IT40|US2000|VIX|USDX|DXY)/.test(s)) return "indices";
  if (/^(XTI|XBR|WTI|BRENT|USOIL|UKOIL|NGAS|XNG|OIL)/.test(s)) return "energy";
  if (s.length === 6 && CCY.test(s) && CCY.test(s.slice(3))) return "forex";
  return "stocks";
}

const n = (v: unknown) => Number(v ?? 0);
export const pipsOf = (sig: Signal, price: number) => ((sig.side === 0 ? price - n(sig.entry) : n(sig.entry) - price) / n(sig.pip));

// RESULTADO REAL (2026-12-04, aprovado pelo Alesson): o placar da sala conta o MAIOR alvo atingido; quem segue com o Connector
// fecha uma parte igual em cada alvo (uma ordem só, parciais) e o resto sai no stop da escada (meio canal, a mesma da sala).
// Ex.: tocou o TP1 e voltou = 1/5 no TP1 + 4/5 no meio entre a entrada e o TP1. Encerrado por tempo/à mão = o resto no preço
// de fechamento. null = sinal ainda em andamento ou cancelado. Antes de spread/comissão, igual ao placar.
export function realPips(sig: Signal): number | null {
  if (!isFinalStatus(sig) || sig.status === "cancelled") return null;
  const tps = targetsOf(sig);
  const N = tps.length;
  if (!N) return sig.resultPips == null ? null : Number(sig.resultPips);
  const at = [sig.tp1At, sig.tp2At, sig.tp3At, sig.tp4At, sig.tp5At];
  let k = 0;
  while (k < N && at[k]) k++;
  if (k === 0) return sig.status === "closed" && sig.closePrice != null ? pipsOf(sig, n(sig.closePrice)) : pipsOf(sig, n(sig.sl));
  let sum = 0;
  for (let i = 0; i < k; i++) sum += pipsOf(sig, tps[i]);
  if (k < N) {
    // o resto sai onde o sinal fechou de verdade (o motor manda o preço quando bate o stop da escada) - vale pra escada antiga
    // (meio canal, até 04/12) e pra nova (zero a zero no TP2); sem preço, usa o nível da escada nova
    const lad = k <= 1 ? n(sig.sl) : k === 2 ? n(sig.entry) : tps[k - 3];
    const rest = sig.closePrice != null ? n(sig.closePrice) : lad;
    sum += (N - k) * pipsOf(sig, rest);
  }
  return sum / N;
}

// ---------------------------------------------------------------- motor de sinais (POST assinado do MT4 da Ai X)
//   LIST                                   → "S|id|ativo|lado|entrada|stop|tp1|tp2|tp3|status|segundos|tp4|tp5"
//   NEW|ativo|lado|entrada|stop|tp1|tp2|tp3|dígitos|pip|método|tempo|análise pt|en|es[|tp4|tp5] → "OK|id" (ou "SKIP|motivo")
//      SKIP|news = notícia de impacto alto das moedas do ativo, ou dos EUA, de 30 min antes até 2 h depois (desde 05/12)
//   UPD|id|tp1|preço  (tp1..tp5, sl, be, closed, cancelled)   → "OK"
export async function engineCommand(login: string, body: string): Promise<string> {
  if (!SIGNAL_ENGINE_LOGINS.includes(login)) return "ERR|not_engine";
  // 2026-12-05 (motor 1.7): resumo de mercado dos ativos que o motor lê (lotes de 6) - Análise do dia pública + trader sênior
  if (body.startsWith("SNAP\n")) {
    const { handleSnapshot } = await import("@/lib/market-bias");
    return `OK|${await handleSnapshot(login, body.slice(5))}`;
  }
  const out: string[] = [];
  for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 200)) {
    const p = raw.split("|");
    if (p[0] === "LIST") {
      const open = await db().select().from(schema.signals).where(inArray(schema.signals.status, RUNNING)).orderBy(schema.signals.id);
      for (const s of open)
        out.push(["S", s.id, s.symbol, s.side, s.entry, s.sl, s.tp1, s.tp2, s.tp3, s.status, Math.round((Date.now() - s.createdAt.getTime()) / 1000), s.tp4 ?? 0, s.tp5 ?? 0].join("|"));
      out.push("END");
    } else if (p[0] === "NEW" && p.length >= 15) {
      const [, symbol, side, entry, sl, tp1, tp2, tp3, digits, pip, method, tf, pt, en, es, tp4, tp5] = p;
      const okTp = (v: string | undefined) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? v : null);
      if (!/^[A-Z0-9._#-]{2,20}$/i.test(symbol) || !["0", "1"].includes(side) || ![entry, sl, tp1, tp2, tp3, pip].every((x) => Number.isFinite(Number(x)) && Number(x) > 0)) {
        out.push("SKIP|bad");
        continue;
      }
      const [busy] = await db()
        .select({ id: schema.signals.id })
        .from(schema.signals)
        .where(and(eq(schema.signals.symbol, symbol.toUpperCase()), inArray(schema.signals.status, RUNNING)));
      if (busy) {
        out.push("SKIP|busy");
        continue;
      }
      // 2026-12-05 (sexta 04/12: 4 stops seguidos até 2 h depois do Payroll): de 30 min antes até 2 h depois, e notícia forte
      // dos EUA vale pra TODOS os ativos (índices europeus, cripto e ações também mexem com o dólar). "XAUUSD" = só o USD.
      if ((await newsHit(symbol, Date.now(), 30, 120, false)) || (await newsHit("XAUUSD", Date.now(), 30, 120, false))) {
        out.push("SKIP|news");
        continue;
      }
      const [row] = await db()
        .insert(schema.signals)
        .values({
          symbol: symbol.toUpperCase(),
          market: marketOf(symbol),
          side: Number(side),
          entry,
          sl,
          tp1,
          tp2,
          tp3,
          tp4: okTp(tp4),
          tp5: okTp(tp4) ? okTp(tp5) : null,
          digits: Math.min(8, Math.max(0, Number.parseInt(digits, 10) || 5)),
          pip,
          method: method.slice(0, 20),
          timeframe: tf.slice(0, 10),
          analysis: { pt: pt.slice(0, 600), en: (en || pt).slice(0, 600), es: (es || pt).slice(0, 600) },
          source: "engine",
        })
        .returning({ id: schema.signals.id });
      out.push(`OK|${row.id}`);
      await recordActivity("signalNew", null, `#${row.id} ${symbol.toUpperCase()} ${Number(side) ? "venda" : "compra"} · ${method.slice(0, 20)} · entrada ${entry}`);
    } else if (p[0] === "HB" && p.length >= 5) {
      // sinal de vida do motor (2026-12-01): ativos lidos, sem dados e os que a corretora não tem
      const value = {
        login,
        at: new Date().toISOString(),
        read: Number(p[1]) || 0,
        noData: Number(p[2]) || 0,
        missing: (p[3] || "").slice(0, 300),
        session: p[4] === "1",
        version: (p[5] || "").slice(0, 10),
        stale: (p[6] || "").slice(0, 300),
        scope: Number(p[7]) || 0,
      };
      // 2026-12-05 (motor 1.6): o motor que só cuida de cripto (Exness, 24 h todo dia) tem o sinal de vida dele - a FP não recebe
      // preço de cripto no fim de semana (o BTC ficou parado em 48 mil enquanto o mercado estava em 43 mil)
      await db()
        .insert(schema.settings)
        .values({ key: value.scope === 1 ? "signal_engine_hb_crypto" : "signal_engine_hb", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
      out.push("OK|hb");
    } else if (p[0] === "PLAN" && p.length >= 13) {
      // motor 1.8 (2026-12-09): PLAN|ativo|lado|nível|tipo|expira_unix|tp1|tp2|tp3|dígitos|texto pt|en|es → "OK|id"
      const [, symbol, side, level, kind, exp, t1, t2, t3, digits, pt, en, es] = p;
      if (!/^[A-Z0-9._#-]{2,20}$/i.test(symbol) || !["0", "1"].includes(side) || !(Number(level) > 0) || !(Number(exp) > 0)) {
        out.push("SKIP|bad");
        continue;
      }
      const num = (v: string) => (Number.isFinite(Number(v)) && Number(v) > 0 ? v : null);
      // um plano armado por ativo e lado (o motor reenviando não duplica)
      await db()
        .update(schema.signalPlans)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(and(eq(schema.signalPlans.symbol, symbol.toUpperCase()), eq(schema.signalPlans.status, "armed")));
      const [row] = await db()
        .insert(schema.signalPlans)
        .values({
          symbol: symbol.toUpperCase(),
          side: Number(side),
          level,
          kind: kind.slice(0, 8),
          digits: Math.min(8, Math.max(0, Number.parseInt(digits, 10) || 2)),
          tp1: num(t1),
          tp2: num(t2),
          tp3: num(t3),
          text: { pt: pt.slice(0, 700), en: (en || pt).slice(0, 700), es: (es || pt).slice(0, 700) },
          expiresAt: new Date(Number(exp) * 1000),
        })
        .returning({ id: schema.signalPlans.id });
      out.push(`OK|${row.id}`);
    } else if (p[0] === "PLANX" && p.length >= 3) {
      // PLANX|id|triggered|id_do_sinal  ou  PLANX|id|cancelled / expired
      const st = ["triggered", "cancelled", "expired"].includes(p[2]) ? p[2] : null;
      if (st)
        await db()
          .update(schema.signalPlans)
          .set({ status: st, signalId: st === "triggered" && Number(p[3]) > 0 ? Number(p[3]) : null, updatedAt: new Date() })
          .where(and(eq(schema.signalPlans.id, Number(p[1])), eq(schema.signalPlans.status, "armed")));
      out.push("OK");
    } else if (p[0] === "UPD" && p.length >= 4) {
      await updateSignal(Number(p[1]), p[2], Number(p[3]));
      out.push("OK");
    }
  }
  // 2026-12-17: Ai X Cloud - sinal novo ou mudança de estado = o servidor executa já nas contas da nuvem (sem esperar o minuto)
  if (body.includes("NEW|") || body.includes("UPD|")) void import("@/lib/cloud-signals").then((m) => m.kickCloudSignals()).catch(() => {});
  return out.join("\n");
}

// Muda o estado de um sinal e calcula o resultado (usado pelo motor e pelo admin).
// tpN = bateu o alvo N (os anteriores contam junto). O último alvo que o sinal tem encerra no lucro daquele alvo.
// Stop da sala (motor 1.3, 2026-12-02): "meio canal" - no TP1 vai pro meio entre a entrada e o TP1, no TPn pro meio entre TPn-1 e TPn
// (stop depois de alvo = "be", conta o maior alvo atingido).
export async function updateSignal(id: number, status: string, price: number) {
  const [s] = await db().select().from(schema.signals).where(eq(schema.signals.id, id));
  if (!s || isFinalStatus(s) || !Number.isFinite(price)) return;
  let now = new Date();
  // 2026-12-05: sinal que não é cripto encerrado no fim de semana (regra da sexta 20h UTC) conta na SEXTA 20h - o preço é o de sexta
  // e o mercado está fechado; assim o "Hoje" de sábado/domingo não ganha resultado de sexta.
  if (status === "closed" && s.market !== "crypto") {
    const wd = now.getUTCDay();
    const fri20 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((wd + 2) % 7), 20));
    if ((wd === 6 || wd === 0 || (wd === 5 && now.getUTCHours() >= 20)) && fri20 < now && fri20 > s.createdAt) now = fri20;
  }
  const tps = targetsOf(s);
  const level = s.status.startsWith("tp") ? Number(s.status.slice(2)) : 0;
  const best = level > 0 ? tps[level - 1] : null;
  const set: Partial<Signal> = {};
  const hit = /^tp([1-5])$/.exec(status);
  if (hit) {
    const k = Math.min(Number(hit[1]), tps.length);
    if (k > level) {
      const stamps: Partial<Signal> = {};
      const keys = ["tp1At", "tp2At", "tp3At", "tp4At", "tp5At"] as const;
      for (let i = 0; i < k; i++) if (!s[keys[i]]) Object.assign(stamps, { [keys[i]]: now });
      Object.assign(set, stamps, { status: `tp${k}` });
      if (k === tps.length) Object.assign(set, { closedAt: now, closePrice: String(price), resultPips: pipsOf(s, tps[k - 1]).toFixed(1) });
    }
  } else if (status === "sl" && level >= 1) {
    // motor 1.4 (escada zero a zero no TP2): voltou no stop ORIGINAL depois do TP1 = stop de verdade (o placar não conta o TP1)
    Object.assign(set, { status: "sl", closedAt: now, closePrice: String(price), resultPips: pipsOf(s, n(s.sl)).toFixed(1) });
  } else if (status === "sl" || status === "be") {
    if (best !== null) Object.assign(set, { status: "be", closedAt: now, closePrice: String(price), resultPips: pipsOf(s, best).toFixed(1) });
    else Object.assign(set, { status: "sl", closedAt: now, closePrice: String(price), resultPips: pipsOf(s, n(s.sl)).toFixed(1) });
  } else if (status === "closed") Object.assign(set, { status: "closed", closedAt: now, closePrice: String(price), resultPips: (best !== null ? Math.max(pipsOf(s, best), pipsOf(s, price)) : pipsOf(s, price)).toFixed(1) });
  else if (status === "cancelled") Object.assign(set, { status: "cancelled", closedAt: now });
  if (Object.keys(set).length) await db().update(schema.signals).set(set).where(eq(schema.signals.id, id));
  // 2026-12-03: sinal encerrado vira aviso no sininho do admin (vitória ou perda da sala)
  if (set.closedAt && set.status !== "cancelled") {
    const r = Number(set.resultPips ?? 0);
    const st = String(set.status ?? "").toUpperCase();
    await recordActivity("signal", null, `#${id} ${s.symbol} ${s.side ? "venda" : "compra"} · ${st} · ${r > 0 ? "+" : ""}${Math.round(r)} pips`);
  }
}

// ---------------------------------------------------------------- relatórios (pips) e lista
// 2026-12-09: net/won/lost/real/test.net já vêm na UNIDADE DO PLACAR escolhida no admin (unit: R padrão, pips, pontos ou USD)
export type Report = {
  unit: ScoreUnit;
  signals: number; closed: number; won: number; lost: number; net: number; wins: number; losses: number; tp1: number; tp2: number; tp3: number; tp4: number; tp5: number; real: number;
  // 2026-12-08 (pente fino): sinais EM TESTE (moedas e varredura) ficam FORA do placar - o Connector não executa, e o placar da sala
  // somando eles não batia com nenhuma conta (sala +139 pips, contas no zero/negativo). Aparecem só nesta linha à parte.
  test: { signals: number; closed: number; net: number };
};
// until (2026-12-05): fim do período, sem incluir (usado no "Ontem")
// 2026-12-05 (Alesson): o RESULTADO conta no dia em que o sinal ENCERROU (antes contava no dia em que foi publicado - sinal de
// sexta fechado no sábado dava 0 na sala e +pips no admin). "signals" = publicados no período; TP1..TP5 = alvos batidos no período.
// unidade do placar (Admin → Configurações → Ai X Signals), memória de 60 s
let unitMemo: { at: number; unit: ScoreUnit } | null = null;
export async function getScoreUnit(): Promise<ScoreUnit> {
  if (unitMemo && Date.now() - unitMemo.at < 60_000) return unitMemo.unit;
  const v = (await getSetting("signals_unit").catch(() => null)) as { unit?: string } | null;
  const unit = (SCORE_UNITS as string[]).includes(String(v?.unit)) ? (v!.unit as ScoreUnit) : "r";
  unitMemo = { at: Date.now(), unit };
  return unit;
}
export async function setScoreUnit(unit: ScoreUnit) {
  const { setSetting } = await import("@/lib/config");
  await setSetting("signals_unit", { unit });
  unitMemo = { at: Date.now(), unit };
}

export async function signalReport(since: Date, until?: Date): Promise<Report> {
  const inP = (d: Date | null | undefined) => !!d && d.getTime() >= since.getTime() && (!until || d.getTime() < until.getTime());
  const full = await db()
    .select()
    .from(schema.signals)
    .where(
      and(
        sql`${schema.signals.status} <> 'cancelled'`,
        or(
          and(gte(schema.signals.createdAt, since), until ? lt(schema.signals.createdAt, until) : undefined),
          and(gte(schema.signals.closedAt, since), until ? lt(schema.signals.closedAt, until) : undefined),
          and(gte(schema.signals.tp1At, since), until ? lt(schema.signals.tp1At, until) : undefined),
          inArray(schema.signals.status, RUNNING)
        )
      )
    );
  const unit = await getScoreUnit();
  const rep: Report = { unit, signals: 0, closed: 0, won: 0, lost: 0, net: 0, wins: 0, losses: 0, tp1: 0, tp2: 0, tp3: 0, tp4: 0, tp5: 0, real: 0, test: { signals: 0, closed: 0, net: 0 } };
  for (const s of full) {
    if (isTestSignal(s)) {
      if (inP(s.createdAt)) rep.test.signals++;
      if (s.resultPips != null && inP(s.closedAt)) {
        rep.test.closed++;
        rep.test.net += fromPips(Number(s.resultPips), s, unit);
      }
      continue;
    }
    if (inP(s.createdAt)) rep.signals++;
    if (inP(s.tp1At)) rep.tp1++;
    if (inP(s.tp2At)) rep.tp2++;
    if (inP(s.tp3At)) rep.tp3++;
    if (inP(s.tp4At)) rep.tp4++;
    if (inP(s.tp5At)) rep.tp5++;
    if (s.resultPips == null || !inP(s.closedAt)) continue;
    const real = realPips(s); // real = como o Connector executa (uma ordem, parciais iguais, resto na escada)
    if (real != null) rep.real += fromPips(real, s, unit);
    const r = fromPips(Number(s.resultPips), s, unit);
    rep.closed++;
    if (r > 0) {
      rep.won += r;
      rep.wins++;
    } else if (r < 0) {
      rep.lost += -r;
      rep.losses++;
    }
    rep.net += r;
  }
  return rep;
}

// QUAL MÉTODO E QUAL PAR RENDEM MAIS (2026-12-05, pedido do Alesson): sinais encerrados nos últimos N dias, agrupados por
// método, por ativo e por ativo x método. R = resultado em "stops" (pips do resultado ÷ pips do stop) - compara ouro com
// moeda e BTC de forma justa; os pips também aparecem porque o cliente gosta de ver pips.
export type BreakRow = { key: string; method: string | null; symbol: string | null; signals: number; wins: number; pips: number; r: number; test: boolean };
export async function signalBreakdown(days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  const rows = await db()
    .select()
    .from(schema.signals)
    .where(and(gte(schema.signals.createdAt, since), sql`${schema.signals.resultPips} is not null`, sql`${schema.signals.status} <> 'cancelled'`));
  const group = (keyOf: (x: Signal) => string, meta: (x: Signal) => { method: string | null; symbol: string | null }, testOf: (x: Signal) => boolean) => {
    const m = new Map<string, BreakRow>();
    for (const x of rows) {
      const k = keyOf(x);
      const risk = Math.abs(n(x.entry) - n(x.sl)) / n(x.pip);
      const pips = Number(x.resultPips);
      const row = m.get(k) ?? { key: k, ...meta(x), signals: 0, wins: 0, pips: 0, r: 0, test: testOf(x) };
      row.signals++;
      if (pips > 0) row.wins++;
      row.pips += pips;
      row.r += risk > 0 ? pips / risk : 0;
      m.set(k, row);
    }
    return [...m.values()].sort((a, b) => b.r - a.r);
  };
  return {
    days,
    byMethod: group((x) => x.method ?? "-", (x) => ({ method: x.method, symbol: null }), (x) => CONNECTOR_TEST_METHODS.includes(x.method ?? "")),
    bySymbol: group((x) => x.symbol, (x) => ({ method: null, symbol: x.symbol }), (x) => isTestMarket(x.market)),
    byPair: group((x) => `${x.symbol}|${x.method ?? "-"}`, (x) => ({ method: x.method, symbol: x.symbol }), isTestSignal).filter((r) => r.signals >= 2),
  };
}

export function periodStarts(now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const week = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86400_000);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return { day, week, month };
}

export async function listSignals(limit = 60) {
  return db().select().from(schema.signals).orderBy(desc(schema.signals.id)).limit(limit);
}

// ---------------------------------------------------------------- Ai X Connector (GET assinado: &feed=1)
export async function accountActive(login: string, server?: string | null) {
  const lic = await accountLicense(login);
  if (!lic || licenseState(lic) !== "active") return false;
  // 2026-12-06 teste grátis: o Connector só roda com a conta vista numa demo (servidor que o robô mandou).
  // 2026-12-08 Connector 3.8 manda o servidor (&server=): numa demo vale mesmo antes do robô e começa o relógio do teste.
  if (lic.freeTrial) {
    const trial = await import("@/lib/trial");
    if (server && isDemoServer(server)) return !(await trial.trialGate(lic, server)).suspend;
    return trial.trialConnectorOk([lic.id], login);
  }
  return true;
}
// 2026-12-03: licença da conta (o Connector 3.4 mostra o plano e o vencimento no painel dele)
// 2026-12-10: plano Start não tem Ai X Signals (o Connector recebe "desligado" e as telas de sinais mostram o convite pra Mensal)
// 2026-12-14 (planos novos): todo plano tem sinais - o que muda é QUANTOS por dia (TIERS.signalsDay, limitado no feed do Connector)
export async function signalsAllowed(login: string) {
  return Boolean(login);
}
/** plano da conta MT4 pros limites (conta do admin = sem limite) */
export async function loginTier(login: string): Promise<TierKey> {
  const { loginIsAdmin } = await import("@/lib/addons");
  if (await loginIsAdmin(login).catch(() => false)) return "lifetime";
  const l = await accountLicense(login);
  return l ? tierOf(l) : "free";
}
// método de MAIOR ACERTO da sala nos últimos 30 dias (o plano grátis recebe só o sinal dele) - guardado por 1 h
let bestCache: { at: number; method: string | null } | null = null;
export async function bestSignalMethod(): Promise<string | null> {
  if (bestCache && Date.now() - bestCache.at < 3_600_000) return bestCache.method;
  const rows = await db()
    .select({ method: schema.signals.method, market: schema.signals.market, pips: schema.signals.resultPips, status: schema.signals.status })
    .from(schema.signals)
    .where(and(gte(schema.signals.createdAt, new Date(Date.now() - 30 * 86_400_000)), inArray(schema.signals.status, ["tp1", "tp2", "tp3", "be", "sl", "closed"])));
  const by = new Map<string, { n: number; w: number }>();
  for (const r of rows) {
    if (!r.method || isTestSignal(r)) continue;
    const x = by.get(r.method) ?? { n: 0, w: 0 };
    x.n++;
    if (Number(r.pips ?? 0) > 0) x.w++;
    by.set(r.method, x);
  }
  const list = [...by].filter(([, x]) => x.n >= 5).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n || b[1].n - a[1].n);
  const method = list[0]?.[0] ?? [...by].sort((a, b) => b[1].n - a[1].n)[0]?.[0] ?? null;
  bestCache = { at: Date.now(), method };
  return method;
}
/** ids dos sinais de HOJE (UTC) que esta conta recebe pelo plano (null = sem limite) */
export async function allowedSignalIds(login: string, prefs?: { methods?: string[] | null; symbols?: string[] | null } | null, tierIn?: TierKey): Promise<Set<number> | null> {
  const tier = tierIn ?? (await loginTier(login));
  const cap = TIERS[tier].signalsDay;
  if (cap < 0) return null;
  const best = tier === "free" ? await bestSignalMethod() : null;
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  const today = await db()
    .select({ id: schema.signals.id, method: schema.signals.method, market: schema.signals.market, symbol: schema.signals.symbol })
    .from(schema.signals)
    .where(and(gte(schema.signals.createdAt, day), sql`${schema.signals.status} <> 'cancelled'`))
    .orderBy(schema.signals.id);
  const ok = today.filter(
    (s) =>
      !isTestSignal(s) &&
      (!best || s.method === best) &&
      (!prefs?.methods?.length || prefs.methods.includes(s.method ?? "")) &&
      (!prefs?.symbols?.length || prefs.symbols.includes(s.symbol))
  );
  return new Set(ok.slice(0, cap).map((s) => s.id));
}
export async function accountLicense(login: string) {
  const [row] = await db()
    .select({ license: schema.licenses })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login)))
    .limit(1);
  return row?.license ?? null;
}

//   SET|ligado(0/1)|modo|stop na entrada depois do TP1(0/1)|risco %|lote fixo|mercados,...|máx abertos|atraso máx (min)|escada(0/1)|half/full
//       |risco aberto máx %|moeda 1x (0/1)|perda do dia %|meta do dia %|disjuntor N|disjuntor min|spread máx % do stop|fim de semana (0/1)
//       |virada 21-23h (0/1)|tempo máx (h)|parcial % no TP1|meta do dia da conta % (3.8+)     (0 = desligado)
//   S|id|ativo|lado|entrada|stop|tp1|tp2|tp3|status|segundos desde a publicação|mercado|tp4|tp5|bloqueado(0/1)|ht (3.9+: stop móvel em meio alvo)
//   bloqueado = filtro de notícia da conta: sinal publicado perto de notícia (antes/depois) ou notícia chegando agora -> não abre.
// Vão os sinais em andamento e os que fecharam nos últimos 15 min (o Connector fecha as sobras deles).
// Connector 3.6+ entende a escada "be2"; versão antiga (ou desconhecida) recebe "full" (um alvo atrás), o mais parecido
const connectorAtLeast = (v: string | null | undefined, major: number, minor: number) => {
  const m = /^(\d+)\.(\d+)/.exec(v ?? "");
  return !!m && (Number(m[1]) > major || (Number(m[1]) === major && Number(m[2]) >= minor));
};
const newConnector = (v: string | null | undefined) => connectorAtLeast(v, 3, 6);
export async function connectorFeed(login: string, version?: string | null): Promise<string[]> {
  const [st] = await db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  const ver = version ? version.replace(/^Connector/i, "").slice(0, 12) : null;
  if (st && ver && st.connVersion !== ver) await db().update(schema.signalSettings).set({ connVersion: ver }).where(eq(schema.signalSettings.login, login));
  if (st) {
    await db()
      .update(schema.signalSettings)
      .set({ lastSeenAt: new Date() })
      .where(and(eq(schema.signalSettings.login, login), or(isNull(schema.signalSettings.lastSeenAt), sql`${schema.signalSettings.lastSeenAt} < now() - interval '30 seconds'`)));
  }
  // 2026-12-03: conta sem configuração = os padrões do admin (Configurações → Ai X Signals), mas DESLIGADA até o cliente ligar
  const v = st ?? { ...(await getSignalDefaults()), active: false };
  // 2026-12-14 planos: quantos sinais por dia (Grátis 1 do método de maior acerto, Start 2, Pro 5) e o grátis fecha tudo no TP3
  const tier = await loginTier(login);
  const allowedIds = await allowedSignalIds(login, st, tier);
  // 2026-12-10: limite de perda do dia da CONTA batido (fechado hoje + aberto agora, pelo último envio do robô) = não abre sinal novo
  const lossHit = await (async () => {
    const [stt] = await db().select().from(schema.accountStats).where(eq(schema.accountStats.login, login));
    const base = stt ? Number(stt.balance) - Number(stt.resultToday) : 0;   // sem os depósitos/saques de hoje (2026-12-14)
    if (!stt || base <= 0) return false;
    const lim = await (await import("@/lib/signal-audit")).accountGoal(login);
    const pct = ((Number(stt.resultToday) + Number(stt.floating)) / base) * 100;
    return lim.lossPct > 0 && pct <= -lim.lossPct;
  })().catch(() => false);
  const set = [
    // 2026-12-04: Connector antigo (< 3.6) abre UMA ORDEM POR PARTE e arredonda cada uma PRA CIMA até o lote mínimo (conta pequena
    // no ouro chegava a 5-9% de risco). Até o cliente atualizar, parciais vão como uma ordem só no TP3 (a menos ruim no teste).
    "SET", v.active && !lossHit ? 1 : 0, tier === "free" ? "tp3" : newConnector(ver ?? st?.connVersion) || !/^(split|partial)/.test(v.mode) ? v.mode : "tp3", v.breakEven ? 1 : 0, Number(v.riskPct).toFixed(2), Number(v.fixedLot).toFixed(2), v.markets.join(","), v.maxOpen, v.maxDelayMin,
    v.trail ? 1 : 0, v.trailMode === "be2" && !newConnector(ver ?? st?.connVersion) ? "full" : v.trailMode, Number(v.maxRiskPct).toFixed(2), v.currencyGuard ? 1 : 0, Number(v.dailyLossPct).toFixed(2), Number(v.dailyGoalPct).toFixed(2),
    v.cbLosses, v.cbMinutes, v.maxSpreadPct, v.weekendClose ? 1 : 0, v.avoidRollover ? 1 : 0, v.maxHoldHours, v.partialPct,
    // 2026-12-08 Connector 3.8: meta do dia da CONTA inteira (robô + sinais), escolhida no Dashboard (padrão 3% real / 5% demo)
    Number((await (await import("@/lib/signal-audit")).accountGoal(login)).pct).toFixed(2),
  ].join("|");
  const rows = await db()
    .select()
    .from(schema.signals)
    .where(or(inArray(schema.signals.status, RUNNING), gte(schema.signals.closedAt, new Date(Date.now() - 15 * 60_000))))
    .orderBy(schema.signals.id);
  const now = Date.now();
  // 3.4: licença da conta (plano e vencimento, unix; 0 = vitalícia) pro painel do Connector
  const lic = await accountLicense(login);
  const lines: string[] = [set, `LIC|${lic?.plan ?? ""}|${lic?.expiresAt ? Math.floor(lic.expiresAt.getTime() / 1000) : 0}`];
  for (const s of rows) {
    let blocked = 0;
    // só importa pra sinal que ainda não abriu (open): publicado perto de notícia, ou notícia chegando/acabando agora
    if (st?.newsFilter && s.status === "open") {
      const near = await newsHit(s.symbol, s.createdAt.getTime(), st.newsBefore, st.newsAfter, st.newsMedium);
      const nowNear = near || (await newsHit(s.symbol, now, st.newsBefore, st.newsAfter, st.newsMedium));
      blocked = nowNear ? 1 : 0;
    }
    // 2026-12-05: métodos e ativos escolhidos pelo cliente (vazio = todos) - o resto vai como "não abrir" (vale em todo Connector 3.x)
    if (st && s.status === "open" && ((st.methods?.length && !st.methods.includes(s.method ?? "")) || (st.symbols?.length && !st.symbols.includes(s.symbol)))) blocked = 1;
    // 2026-12-14: além do limite de sinais por dia do plano = não abre (as já abertas seguem cuidadas)
    if (allowedIds && s.status === "open" && !allowedIds.has(s.id)) blocked = 1;
    // mercado em teste (moedas): vai como "test" - todo Connector (2.0+) pula mercado que a conta não tem ligado, então não abre
    // ordem nova; as já abertas seguem cuidadas (a escada não depende do mercado)
    // 2026-12-11: método com STOP MÓVEL EM MEIO ALVO (ouro máx/mín de ontem) vai com "ht" no campo 16 - só o Connector 3.9+ sabe
    // fazer; Connector mais velho recebe o sinal como "em teste" (não abre: sem o móvel a estratégia não se paga)
    const ht = MOVE_HALF_TARGET_METHODS.includes(s.method ?? "");
    const mk = isTestSignal(s) || (ht && !connectorAtLeast(ver ?? st?.connVersion, 3, 9)) ? "test" : s.market;
    lines.push(["S", s.id, s.symbol, s.side, s.entry, s.sl, s.tp1, s.tp2, s.tp3, s.status, Math.round((now - s.createdAt.getTime()) / 1000), mk, s.tp4 ?? 0, s.tp5 ?? 0, blocked, ht ? "ht" : ""].join("|"));
  }
  return lines;
}

export type EngineHeartbeat = { login: string; at: string; read: number; noData: number; missing: string; session: boolean; version: string; stale?: string; scope?: number };
export async function engineHeartbeat(crypto = false): Promise<EngineHeartbeat | null> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, crypto ? "signal_engine_hb_crypto" : "signal_engine_hb"));
  return (row?.value as EngineHeartbeat) ?? null;
}

// ---------------------------------------------------------------- resultado real do Connector em cada conta (POST assinado ?connres=1)
//   T|ticket|sinal|ativo|lado|lotes|abertura|fechamento|abriu (unix, hora do servidor da corretora)|fechou|lucro (com swap e comissão)|moeda|fuso (s)
export async function saveConnectorTrades(login: string, body: string): Promise<number> {
  if (!(await accountActive(login))) return 0;
  const rows: (typeof schema.connectorTrades.$inferInsert)[] = [];
  for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 300)) {
    const p = raw.split("|");
    if (p[0] !== "T" || p.length < 13) continue;
    const [, ticket, sid, symbol, side, lots, op, cp, ot, ct, profit, cur, off] = p;
    const tz = Number(off) || 0;
    const t1 = Number(ot) - tz, t2 = Number(ct) - tz;
    if (!/^\d{1,15}$/.test(ticket) || !/^[A-Z0-9._#-]{2,24}$/i.test(symbol) || ![lots, op, cp, profit].every((x) => Number.isFinite(Number(x))) || !(t1 > 0 && t2 >= t1)) continue;
    rows.push({
      login,
      ticket: Number(ticket),
      signalId: Number(sid) || null,
      symbol: symbol.toUpperCase(),
      side: side === "1" ? 1 : 0,
      lots: String(Number(lots)),
      openPrice: String(Number(op)),
      closePrice: String(Number(cp)),
      openAt: new Date(t1 * 1000),
      closeAt: new Date(t2 * 1000),
      profit: Number(profit).toFixed(2),
      currency: (cur || "").slice(0, 6) || null,
    });
  }
  // operação de sinal que não existe mais (teste apagado) não entra no resultado
  const ids = [...new Set(rows.map((r) => r.signalId).filter((x): x is number => !!x))];
  const known = ids.length ? new Set((await db().select({ id: schema.signals.id }).from(schema.signals).where(inArray(schema.signals.id, ids))).map((r) => r.id)) : new Set<number>();
  rows.splice(0, rows.length, ...rows.filter((r) => !r.signalId || known.has(r.signalId)));
  if (!rows.length) return 0;
  const added = await db().insert(schema.connectorTrades).values(rows).onConflictDoNothing().returning({ t: schema.connectorTrades.ticket });
  return added.length;
}

// ---------------------------------------------------------------- ordens de sinal ABERTAS em cada conta (POST assinado ?connlive=1)
//   P|ticket|sinal|ativo|lado|lotes|abertura|stop|alvo|lucro agora|moeda|abriu (unix, hora da corretora)|fuso (s)
// A lista inteira substitui a anterior (corpo vazio = nada aberto).
export async function saveConnectorLive(login: string, body: string): Promise<number> {
  if (!(await accountActive(login))) return 0;
  const rows: (typeof schema.connectorOpen.$inferInsert)[] = [];
  for (const raw of body.split(String.fromCharCode(10)).map((l) => l.trim()).filter(Boolean).slice(0, 100)) {
    const p = raw.split("|");
    if (p[0] !== "P" || p.length < 13) continue;
    const [, ticket, sid, symbol, side, lots, op, sl, tp, profit, cur, ot, off] = p;
    const t1 = Number(ot) - (Number(off) || 0);
    if (!/^\d{1,15}$/.test(ticket) || !/^[A-Z0-9._#-]{2,24}$/i.test(symbol) || ![lots, op, profit].every((x) => Number.isFinite(Number(x))) || !(t1 > 0)) continue;
    rows.push({
      login,
      ticket: Number(ticket),
      signalId: Number(sid) || null,
      symbol: symbol.toUpperCase(),
      side: side === "1" ? 1 : 0,
      lots: String(Number(lots)),
      openPrice: String(Number(op)),
      sl: Number(sl) > 0 ? String(Number(sl)) : null,
      tp: Number(tp) > 0 ? String(Number(tp)) : null,
      profit: Number(profit).toFixed(2),
      currency: (cur || "").slice(0, 6) || null,
      openAt: new Date(t1 * 1000),
      updatedAt: new Date(),
    });
  }
  await db().transaction(async (tx) => {
    await tx.delete(schema.connectorOpen).where(eq(schema.connectorOpen.login, login));
    if (rows.length) await tx.insert(schema.connectorOpen).values(rows).onConflictDoNothing();
  });
  return rows.length;
}
export async function connectorOpenFor(login: string) {
  return db()
    .select()
    .from(schema.connectorOpen)
    .where(and(eq(schema.connectorOpen.login, login), gte(schema.connectorOpen.updatedAt, new Date(Date.now() - 3 * 60_000))))
    .orderBy(schema.connectorOpen.openAt);
}

export type ConnectorResult = { trades: number; wins: number; profit: number; currency: string | null };
export async function connectorResults(login: string): Promise<{ day: ConnectorResult; week: ConnectorResult; month: ConnectorResult }> {
  const per = periodStarts();
  const rows = await db()
    .select({ profit: schema.connectorTrades.profit, closeAt: schema.connectorTrades.closeAt, cur: schema.connectorTrades.currency })
    .from(schema.connectorTrades)
    .where(and(eq(schema.connectorTrades.login, login), gte(schema.connectorTrades.closeAt, per.month < per.week ? per.month : per.week)));
  const sum = (since: Date): ConnectorResult => {
    const r = rows.filter((x) => x.closeAt >= since);
    return { trades: r.length, wins: r.filter((x) => Number(x.profit) > 0).length, profit: r.reduce((a, x) => a + Number(x.profit), 0), currency: r[0]?.cur ?? null };
  };
  return { day: sum(per.day), week: sum(per.week), month: sum(per.month) };
}

// PLANOS ARMADOS (motor 1.8): os vivos + os últimos resolvidos. Plano vencido que o motor não fechou vira "expired" aqui.
export async function signalPlans(limit = 8) {
  await db()
    .update(schema.signalPlans)
    .set({ status: "expired", updatedAt: new Date() })
    .where(and(eq(schema.signalPlans.status, "armed"), sql`${schema.signalPlans.expiresAt} < now()`));
  const live = await db().select().from(schema.signalPlans).where(eq(schema.signalPlans.status, "armed")).orderBy(desc(schema.signalPlans.createdAt));
  const done = await db()
    .select()
    .from(schema.signalPlans)
    .where(sql`${schema.signalPlans.status} <> 'armed'`)
    .orderBy(desc(schema.signalPlans.updatedAt))
    .limit(limit);
  return { live, done };
}
