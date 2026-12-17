import "server-only";
import { and, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { clientOf, logCloud, type CloudRow } from "@/lib/cloud";
import { newsHit } from "@/lib/market-news";
import type { Candle } from "@/lib/exness-api";

// 17/12 (Alesson: "nossos motores passam a rodar na nuvem, sem o notebook"): MOTOR DE SINAIS NA NUVEM.
// Mesmas regras do Ai X Signal Engine 1.10 (ea/make_signal_engine.py), lendo as velas da conta "Motor da Sala de Sinais" do Ai X Cloud:
//   turtle - o H1 fechou fora das 20 velas (rompeu agora), a favor da tendência do H4 (EMA 50/200 + fechamento), SÓ MOEDAS;
//            filtros: sexta 20h até domingo não, 7-20 h UTC, ATR(14) do M15 entre 0,6 e 2,5 x ATR(96), ADX(14) M15 >= 20;
//            stop atrás das 6 velas do M15 ± 0,2 ATR (entre 0,8 e 2,5 ATR), spread até 15% do stop, alvos 0,8/1,6/2,6/3,6/5 R;
//            90 min de espera no ativo, 1 sinal por ativo, até 8 abertos.
//   pdhl   - OURO no primeiro toque do dia na máxima (venda) / mínima (compra) de ontem, a favor do fechamento de ontem x EMA 50 do D1;
//            7-17 h UTC seg-sex; stop 0,15 ATR(14) D1, TP1 metade, TP2 1x, TP3 1,5x; 1 por dia.
// FASE SOMBRA: NÃO publica - anota em cloud_engine_signals e liga ao sinal real do MT4 equivalente (mesmo ativo, método e lado,
// até 30 min de diferença), pra comparar 1 semana antes de desligar o MT4. Cálculos iguais aos do MT4: EMA (2/(n+1)), ATR = média
// simples do true range, ADX do MT4 (DI por EMA dos +DM/TR e ADX = EMA do DX).

const FX = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP", "AUDJPY"];
const PDHL = ["XAUUSD"];
const MAX_ACTIVE = 8;
const COOLDOWN_MIN = 90;
const TF_MIN: Record<string, number> = { M1: 1, M5: 5, M15: 15, H1: 60, H4: 240, D1: 1440 };

// ---------------------------------------------------------------- indicadores (iguais aos do MT4)
function ema(values: number[], n: number) {
  const k = 2 / (n + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
  return out;
}
const trOf = (c: Candle[], i: number) => (i === 0 ? c[0].high - c[0].low : Math.max(c[i].high, c[i - 1].close) - Math.min(c[i].low, c[i - 1].close));
// ATR do MT4 = média SIMPLES do true range das n velas terminando em i
function atr(c: Candle[], n: number, i = c.length - 1) {
  if (i - n + 1 < 1) return 0;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += trOf(c, k);
  return s / n;
}
// ADX do MT4 (indicador ADX.mq4): +DI/-DI = EMA(n) de 100*DM/TR; DX = 100*|+DI - -DI|/(+DI + -DI); ADX = EMA(n) do DX
function adx(c: Candle[], n: number) {
  const pdi: number[] = [];
  const mdi: number[] = [];
  for (let i = 0; i < c.length; i++) {
    if (i === 0) {
      pdi.push(0);
      mdi.push(0);
      continue;
    }
    let pdm = c[i].high - c[i - 1].high;
    let mdm = c[i - 1].low - c[i].low;
    if (pdm < 0) pdm = 0;
    if (mdm < 0) mdm = 0;
    if (pdm === mdm) pdm = mdm = 0;
    else if (pdm < mdm) pdm = 0;
    else mdm = 0;
    const tr = trOf(c, i);
    pdi.push(tr === 0 ? 0 : (100 * pdm) / tr);
    mdi.push(tr === 0 ? 0 : (100 * mdm) / tr);
  }
  const p = ema(pdi, n);
  const m = ema(mdi, n);
  const dx = p.map((v, i) => (v + m[i] === 0 ? 0 : (100 * Math.abs(v - m[i])) / (v + m[i])));
  return ema(dx, n);
}
const hi = (c: Candle[], from: number, to: number) => Math.max(...c.slice(from, to + 1).map((x) => x.high));
const lo = (c: Candle[], from: number, to: number) => Math.min(...c.slice(from, to + 1).map((x) => x.low));
// tendência pelas médias 50/200: 1 alta, -1 baixa, 0 sem (iguala Trend() do motor: EMA50 x EMA200 e fechamento x EMA50)
function trend(c: Candle[]) {
  if (c.length < 210) return 0;
  const cl = c.map((x) => x.close);
  const f = ema(cl, 50).at(-1)!;
  const s = ema(cl, 200).at(-1)!;
  const last = cl.at(-1)!;
  if (f > s && last > f) return 1;
  if (f < s && last < f) return -1;
  return 0;
}

// ---------------------------------------------------------------- leitura das velas (só FECHADAS)
type Cl = ReturnType<typeof clientOf>;
async function closed(cl: Cl, inst: string, tf: string, days: number, priceType?: "bid" | "ask") {
  const now = Date.now();
  const r = await cl.candlesRange(inst, tf, new Date(now - days * 86400_000).toISOString(), new Date(now).toISOString(), priceType);
  if (!r.ok) throw new Error(`${inst} ${tf}: ${r.error}`);
  const c = r.data.candles ?? [];
  return c.filter((x) => new Date(x.time).getTime() + TF_MIN[tf] * 60_000 <= now);
}
async function lastPx(cl: Cl, inst: string, priceType: "bid" | "ask") {
  const r = await cl.candles(inst, "M1", new Date(Date.now() - 5 * 60_000).toISOString(), 5, priceType);
  return r.ok ? (r.data.candles?.at(-1)?.close ?? null) : null;
}

// ---------------------------------------------------------------- estado em memória (o site roda num processo só)
const lastM15 = new Map<string, number>();
let running = false;

async function engineAccount(): Promise<CloudRow | null> {
  const [row] = await db()
    .select()
    .from(schema.cloudAccounts)
    .where(and(eq(schema.cloudAccounts.role, "signals"), eq(schema.cloudAccounts.status, "ok")))
    .limit(1);
  return row ?? null;
}

type Shadow = { method: "turtle" | "pdhl"; symbol: string; side: 0 | 1; entry: number; sl: number; tps: number[]; barKey: string; note: string };

async function record(acc: CloudRow, s: Shadow, digits: number) {
  const f = (v: number) => v.toFixed(digits);
  const [row] = await db()
    .insert(schema.cloudEngineSignals)
    .values({ method: s.method, symbol: s.symbol, side: s.side, entry: f(s.entry), sl: f(s.sl), tp1: f(s.tps[0]), tp2: f(s.tps[1]), tp3: f(s.tps[2]), tp4: s.tps[3] != null ? f(s.tps[3]) : null, tp5: s.tps[4] != null ? f(s.tps[4]) : null, barKey: s.barKey, note: s.note })
    .onConflictDoNothing()
    .returning();
  if (row) await logCloud(acc.id, "engine", true, { method: s.method, symbol: s.symbol, side: s.side ? "venda" : "compra", entry: f(s.entry), sl: f(s.sl), tp: f(s.tps[0]), why: `motor na nuvem (sombra): ${s.note}` });
  return row ?? null;
}

// sinais da SOMBRA ainda "abertos" (pra cooldown/1 por ativo/limite) - na sombra a nuvem segue as próprias regras, não as do MT4
async function shadowState() {
  const since = new Date(Date.now() - 24 * 3600_000);
  return db().select().from(schema.cloudEngineSignals).where(gte(schema.cloudEngineSignals.createdAt, since));
}

// ---------------------------------------------------------------- tartaruga (moedas)
async function scanTurtle(acc: CloudRow, cl: Cl) {
  const now = new Date();
  const hr = now.getUTCHours();
  const dow = now.getUTCDay();
  if (dow === 0 || dow === 6 || hr < 7 || hr >= 20) return;
  const recent = await shadowState();
  for (const sym of FX) {
    // uma vez por vela de M15 fechada (igual ao motor)
    const m15Key = Math.floor(Date.now() / 900_000);
    if (lastM15.get(sym) === m15Key) continue;
    lastM15.set(sym, m15Key);
    const mine = recent.filter((r) => r.symbol === sym);
    if (mine.some((r) => Date.now() - r.createdAt.getTime() < COOLDOWN_MIN * 60_000)) continue;
    if (recent.filter((r) => Date.now() - r.createdAt.getTime() < 12 * 3600_000).length >= MAX_ACTIVE) continue;
    try {
      const h1 = await closed(cl, sym, "H1", 7);
      if (h1.length < 25) continue;
      const n = h1.length;
      const c1 = h1[n - 1].close;
      const c2 = h1[n - 2].close;
      // Hi(H1, 20, from 2) = máxima das 20 velas antes da última fechada; from 3 = antes da penúltima
      const hiA = hi(h1, n - 21, n - 2);
      const hiB = hi(h1, n - 22, n - 3);
      const loA = lo(h1, n - 21, n - 2);
      const loB = lo(h1, n - 22, n - 3);
      const dir = c1 > hiA && c2 <= hiB ? 1 : c1 < loA && c2 >= loB ? -1 : 0;
      if (!dir) continue;
      const h4 = await brokerH4(cl, sym); // H4 no horário da corretora, igual ao MT4
      const tH4 = trend(h4);
      if (tH4 !== dir) {
        await logCloud(acc.id, "engine-skip", true, { symbol: sym, why: `tartaruga ${dir > 0 ? "compra" : "venda"}: contra a tendência do H4` });
        continue;
      }
      const m15 = await closed(cl, sym, "M15", 6);
      const a = atr(m15, 14);
      const aBase = atr(m15, 96);
      if (!(a > 0 && aBase > 0) || a < 0.6 * aBase || a > 2.5 * aBase) {
        await logCloud(acc.id, "engine-skip", true, { symbol: sym, why: `tartaruga: volatilidade fora do normal (ATR ${a.toFixed(5)} x base ${aBase.toFixed(5)})` });
        continue;
      }
      const ad = adx(m15, 14).at(-1) ?? 0;
      if (ad < 20) {
        await logCloud(acc.id, "engine-skip", true, { symbol: sym, why: `tartaruga: ADX ${ad.toFixed(1)} < 20` });
        continue;
      }
      if ((await newsHit(sym, Date.now(), 30, 120, false)) || (await newsHit("XAUUSD", Date.now(), 30, 120, false))) {
        await logCloud(acc.id, "engine-skip", true, { symbol: sym, why: "tartaruga: notícia forte perto (o portal recusaria)" });
        continue;
      }
      const [ask, bid] = [await lastPx(cl, sym, "ask"), await lastPx(cl, sym, "bid")];
      if (ask == null || bid == null) continue;
      const entry = dir === 1 ? ask : bid;
      const m = m15.length;
      let sl = dir === 1 ? lo(m15, m - 6, m - 1) - 0.2 * a : hi(m15, m - 6, m - 1) + 0.2 * a;
      let r = Math.abs(entry - sl);
      r = Math.min(2.5 * a, Math.max(0.8 * a, r));
      if (ask - bid > 0.15 * r) {
        await logCloud(acc.id, "engine-skip", true, { symbol: sym, why: "tartaruga: spread caro pro stop" });
        continue;
      }
      sl = entry - dir * r;
      const digits = sym.includes("JPY") ? 3 : 5;
      await record(acc, {
        method: "turtle",
        symbol: sym,
        side: dir === 1 ? 0 : 1,
        entry,
        sl,
        tps: [0.8, 1.6, 2.6, 3.6, 5].map((k) => entry + dir * k * r),
        barKey: `turtle|${sym}|${h1[n - 1].time}`,
        note: `H1 fechou ${dir === 1 ? "acima" : "abaixo"} das 20 velas, H4 a favor, ADX ${ad.toFixed(0)}`,
      }, digits);
    } catch (e) {
      await logCloud(acc.id, "engine", false, { symbol: sym, error: (e as Error).message });
    }
  }
}


// ---------------------------------------------------------------- dia da corretora (igual ao MT4 da FP)
// A API da Exness fecha a vela diária à meia-noite UTC (e cria uma vela pequena de domingo); o MT4 da FP fecha o dia às 17h de
// Nova York (22h UTC no inverno, 21h no verão), sem domingo. A média de 50 e o ATR do diário saíam diferentes (ouro em 17/12:
// EMA50 3829 x 3863, ATR 95,6 x 107,7). Aqui o diário é montado com as velas de 1 hora, no dia que fecha às 17h de Nova York.
function nyParts(t: number) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t));
  const g = (k: string) => Number(parts.find((x) => x.type === k)?.value ?? 0);
  return { y: g("year"), mo: g("month"), d: g("day"), h: g("hour") % 24, mi: g("minute"), s: g("second") };
}
// chave do dia da corretora: a data de Nova York 7 h à frente (17h NY vira 00h do dia seguinte)
const brokerDayKey = (t: number) => {
  const p = nyParts(t + 7 * 3600_000);
  return `${p.y}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
};
function brokerDayStart(t: number) {
  const p = nyParts(t);
  const since = ((p.h - 17 + 24) % 24) * 3600_000 + p.mi * 60_000 + p.s * 1000;
  return t - since - (t % 1000);
}
// H1 de 200 dias guardado em memória (5 pedidos na 1ª vez; depois só os últimos 3 dias) - base do diário e do H4 da corretora
const h1Cache = new Map<string, { bars: Candle[]; at: number }>();
async function brokerH1(cl: Cl, inst: string) {
  const now = Date.now();
  const hit = h1Cache.get(inst);
  if (hit && now - hit.at < 5 * 60_000) return hit.bars;
  const fresh: Candle[] = [];
  const chunks = hit ? [[3 * 86400_000, 0]] : [5, 4, 3, 2, 1].map((k) => [k * 40 * 86400_000, (k - 1) * 40 * 86400_000]);
  for (const [fromAgo, toAgo] of chunks) {
    const r = await cl.candlesRange(inst, "H1", new Date(now - fromAgo).toISOString(), new Date(now - toAgo).toISOString());
    if (!r.ok) throw new Error(`${inst} H1: ${r.error}`);
    fresh.push(...(r.data.candles ?? []));
  }
  const byTime = new Map((hit?.bars ?? []).map((c) => [c.time, c]));
  for (const c of fresh) byTime.set(c.time, c);
  const cut = now - 210 * 86400_000;
  const bars = [...byTime.values()].filter((c) => new Date(c.time).getTime() >= cut).sort((x, y) => (x.time < y.time ? -1 : 1));
  h1Cache.set(inst, { bars, at: now });
  return bars;
}
const merge = (cs: Candle[]): Candle => ({ time: cs[0].time, open: cs[0].open, high: Math.max(...cs.map((x) => x.high)), low: Math.min(...cs.map((x) => x.low)), close: cs.at(-1)!.close });
// diário da corretora (só dias fechados)
async function brokerDaily(cl: Cl, inst: string) {
  const key = brokerDayKey(Date.now());
  const byDay = new Map<string, Candle[]>();
  for (const c of await brokerH1(cl, inst)) {
    const dk = brokerDayKey(new Date(c.time).getTime());
    if (dk === key) continue; // o dia de hoje ainda não fechou
    const list = byDay.get(dk) ?? [];
    list.push(c);
    byDay.set(dk, list);
  }
  return [...byDay.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([, cs]) => merge(cs));
}
// H4 da corretora (17/12): a vela de 4 h do MT4 começa no horário da corretora (0h, 4h, 8h... em GMT+2 = 22h, 2h, 6h... UTC);
// a da API começa em 0h, 4h, 8h UTC e o RSI/ADX do H4 saíam diferentes. Monta com as velas de 1 hora; só velas fechadas.
function brokerOffsetSec(t: number) {
  const p = nyParts(t);
  return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - (t - (t % 1000))) / 3600_000) * 3600 + 7 * 3600;
}
async function brokerH4(cl: Cl, inst: string) {
  const slot = (t: number) => Math.floor((t + brokerOffsetSec(t) * 1000) / (4 * 3600_000));
  const nowSlot = slot(Date.now());
  const bySlot = new Map<number, Candle[]>();
  for (const c of await brokerH1(cl, inst)) {
    const k = slot(new Date(c.time).getTime());
    if (k === nowSlot) continue;
    const list = bySlot.get(k) ?? [];
    list.push(c);
    bySlot.set(k, list);
  }
  return [...bySlot.entries()].sort(([x], [y]) => x - y).map(([, cs]) => merge(cs));
}

// ---------------------------------------------------------------- ouro na máxima/mínima de ontem
const pdDone = new Map<string, string>(); // ativo -> dia (já deu sinal ou desistiu hoje)
async function scanPdhl(acc: CloudRow, cl: Cl) {
  const now = new Date();
  const hr = now.getUTCHours();
  const dow = now.getUTCDay();
  if (dow === 0 || dow === 6 || hr < 7 || hr >= 17) return;
  const day = brokerDayKey(Date.now());
  for (const sym of PDHL) {
    if (pdDone.get(sym) === day) continue;
    try {
      const d1 = await brokerDaily(cl, sym);
      if (d1.length < 70) continue;
      const y = d1.at(-1)!; // ontem (última vela diária fechada)
      const e50 = ema(d1.map((x) => x.close), 50).at(-1)!;
      const aD = atr(d1, 14);
      const dir = y.close < e50 ? -1 : y.close > e50 ? 1 : 0;
      if (!dir || !(aD > 0)) continue;
      const lvl = dir === -1 ? y.high : y.low;
      const r = 0.15 * aD;
      const tol = 0.15 * r;
      // velas de 1 minuto de hoje: a PRIMEIRA que tocou o nível
      const dayStart = brokerDayStart(Date.now()); // começo do dia da corretora (17h de Nova York)
      const minsToday = Math.floor((Date.now() - dayStart) / 60_000);
      const m5 = await closed(cl, sym, "M5", Math.max(1, minsToday / 1440 + 0.01));
      const today = m5.filter((x) => new Date(x.time).getTime() >= dayStart);
      const m1 = await closed(cl, sym, "M1", 15 / 1440);
      const touchedBefore = today.some((x) => new Date(x.time).getTime() < Date.now() - 12 * 60_000 && (dir === -1 ? x.high >= lvl : x.low <= lvl));
      if (touchedBefore) {
        pdDone.set(sym, day);
        continue;
      }
      const first = m1.find((x) => (dir === -1 ? x.high >= lvl : x.low <= lvl));
      if (!first) continue;
      pdDone.set(sym, day);
      const gap = dir === -1 ? first.high > lvl + tol && first.open > lvl + tol : first.low < lvl - tol && first.open < lvl - tol;
      if (gap) {
        await logCloud(acc.id, "engine-skip", true, { symbol: sym, why: "ouro máx/mín de ontem: passou do nível sem pegar a entrada" });
        continue;
      }
      const entry = lvl;
      await record(acc, {
        method: "pdhl",
        symbol: sym,
        side: dir === 1 ? 0 : 1,
        entry,
        sl: entry - dir * r,
        tps: [0.5, 1, 1.5].map((k) => entry + dir * k * r),
        barKey: `pdhl|${sym}|${day}`,
        note: `1º toque na ${dir === -1 ? "máxima" : "mínima"} de ontem (${lvl.toFixed(2)}), ontem fechou ${dir === -1 ? "abaixo" : "acima"} da EMA 50 do D1 (${e50.toFixed(2)})`,
      }, 3);
    } catch (e) {
      await logCloud(acc.id, "engine", false, { symbol: sym, error: (e as Error).message });
    }
  }
}


// ---------------------------------------------------------------- resumo de mercado de RESERVA (17/12)
// O trader sênior, a Análise do dia e os alertas de preço leem o resumo (SNAP) que o motor do MT4 manda a cada 15 min. Ativo com o
// resumo PARADO há mais de 30 min (notebook desligado, MT4 travado) e mercado aberto = a nuvem manda o resumo dele, no MESMO formato,
// pela mesma porta (handleSnapshot). Com o MT4 vivo, a nuvem não faz nada.
const SNAP_SYMBOLS = ["XAUUSD", "XAGUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP", "AUDJPY", "US30", "US500", "GER40", "UK100", "JP225", "BTCUSD", "ETHUSD", "SOLUSD", "LTCUSD", "XTIUSD", "XBRUSD"];
let lastSnapRun = 0;
function rsi(values: number[], n: number) {
  if (values.length <= n) return 50;
  let up = 0;
  let dn = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) up += d;
    else dn -= d;
  }
  up /= n;
  dn /= n;
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    up = (up * (n - 1) + Math.max(d, 0)) / n;
    dn = (dn * (n - 1) + Math.max(-d, 0)) / n;
  }
  return dn === 0 ? 100 : 100 - 100 / (1 + up / dn);
}
async function snapshotOf(cl: Cl, base: string, inst: string) {
  const d1 = await brokerDaily(cl, inst);
  const h4 = await brokerH4(cl, inst);
  const h1 = (await brokerH1(cl, inst)).filter((c) => new Date(c.time).getTime() + 3600_000 <= Date.now());
  const m15 = await closed(cl, inst, "M15", 3);
  if (d1.length < 40 || h4.length < 220 || h1.length < 210) return "";
  const px = await lastPx(cl, inst, "bid");
  if (px == null) return "";
  const dg = Math.max(0, Math.min(6, (String(h1.at(-1)!.close).split(".")[1] ?? "").length || (px > 100 ? 2 : 5)));
  const f = (v: number) => v.toFixed(dg);
  const cl0 = (c: Candle[]) => c.map((x) => x.close);
  const nyOff = (() => {
    const p = nyParts(Date.now());
    return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Date.now()) / 3600_000) * 3600;
  })();
  const gmt = nyOff + 7 * 3600; // horário da corretora = Nova York + 7 h (GMT+2 inverno / +3 verão), igual à FP
  // semana anterior (segunda a sexta, pelo dia da corretora)
  const weekKey = (c: Candle) => {
    const t = new Date(c.time).getTime() + 7 * 3600_000;
    const d = new Date(t);
    const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * 86400_000;
    return monday;
  };
  const weeks = [...new Set(d1.map(weekKey))];
  const prevWeek = d1.filter((c) => weekKey(c) === weeks.at(-1) && weekKey(c) !== weekKey({ time: new Date().toISOString() } as Candle));
  const pw = prevWeek.length ? prevWeek : d1.filter((c) => weekKey(c) === weeks.at(-2));
  const head = [
    `#${base}`,
    `broker=${inst}`,
    `digits=${dg}`,
    `gmt=${gmt}`,
    `time=${Math.floor(Date.now() / 1000) + gmt}`,
    `bid=${f(px)}`,
    `ema50d1=${f(ema(cl0(d1), 50).at(-1)!)}`,
    `ema200d1=${f(ema(cl0(d1), 200).at(-1)!)}`,
    `ema50h4=${f(ema(cl0(h4), 50).at(-1)!)}`,
    `ema200h4=${f(ema(cl0(h4), 200).at(-1)!)}`,
    `ema50h1=${f(ema(cl0(h1), 50).at(-1)!)}`,
    `ema200h1=${f(ema(cl0(h1), 200).at(-1)!)}`,
    `rsid1=${rsi(cl0(d1), 14).toFixed(1)}`,
    `rsih4=${rsi(cl0(h4), 14).toFixed(1)}`,
    `rsih1=${rsi(cl0(h1), 14).toFixed(1)}`,
    `adxh4=${(adx(h4, 14).at(-1) ?? 0).toFixed(1)}`,
    `atrd1=${f(atr(d1, 14))}`,
    `atrh1=${f(atr(h1, 14))}`,
    `pdh=${f(d1.at(-1)!.high)}`,
    `pdl=${f(d1.at(-1)!.low)}`,
    `pwh=${f(Math.max(...pw.map((c) => c.high)))}`,
    `pwl=${f(Math.min(...pw.map((c) => c.low)))}`,
  ].join(";");
  const line = (c: Candle[]) => c.map((x) => `${f(x.open)},${f(x.high)},${f(x.low)},${f(x.close)}`).join(" ");
  return `${head}
D1 ${line(d1.slice(-40))}
H4 ${line(h4.slice(-60))}
H1 ${line(h1.slice(-48))}
M15 ${line(m15.slice(-32))}
`;
}
async function fallbackSnapshots(acc: CloudRow, cl: Cl) {
  if (Date.now() - lastSnapRun < 14 * 60_000) return;
  lastSnapRun = Date.now();
  const { symbolTrading } = await import("@/lib/market-hours");
  const rows = await db().select({ symbol: schema.marketSnapshots.symbol, updatedAt: schema.marketSnapshots.updatedAt }).from(schema.marketSnapshots).where(inArray(schema.marketSnapshots.symbol, SNAP_SYMBOLS));
  const fresh = new Map(rows.map((r) => [r.symbol, r.updatedAt.getTime()]));
  const stale = SNAP_SYMBOLS.filter((sym) => symbolTrading(sym) && Date.now() - (fresh.get(sym) ?? 0) > 30 * 60_000);
  if (!stale.length) return;
  const { resolveInstrument } = await import("@/lib/cloud-signals");
  const ins = await cl.instruments(true);
  const list = ins.ok ? (ins.data.instruments ?? []) : [];
  let body = "";
  const done: string[] = [];
  for (const base of stale) {
    const inst = resolveInstrument(base === "GER40" ? "DE30" : base, list);
    if (!inst) continue;
    try {
      const snap = await snapshotOf(cl, base, inst);
      if (snap) {
        body += snap;
        done.push(base);
      }
    } catch (e) {
      await logCloud(acc.id, "engine", false, { symbol: base, error: `resumo: ${(e as Error).message}` });
    }
  }
  if (!body) return;
  const { handleSnapshot } = await import("@/lib/market-bias");
  await handleSnapshot(`cloud:${acc.accountId}`, body);
  await logCloud(acc.id, "engine", true, { why: `resumo de mercado de reserva (MT4 parado): ${done.join(", ")}` });
}

// liga cada sinal da sombra ao sinal real do MT4 equivalente (mesmo ativo, método e lado, até 30 min de diferença)
async function matchReal() {
  const open = await db()
    .select()
    .from(schema.cloudEngineSignals)
    .where(and(isNull(schema.cloudEngineSignals.matchedSignalId), gte(schema.cloudEngineSignals.createdAt, new Date(Date.now() - 3 * 86400_000))));
  for (const s of open) {
    const [real] = await db()
      .select({ id: schema.signals.id })
      .from(schema.signals)
      .where(
        and(
          eq(schema.signals.symbol, s.symbol),
          eq(schema.signals.method, s.method),
          eq(schema.signals.side, s.side),
          gte(schema.signals.createdAt, new Date(s.createdAt.getTime() - 30 * 60_000)),
          lte(schema.signals.createdAt, new Date(s.createdAt.getTime() + 30 * 60_000)),
        ),
      )
      .limit(1);
    if (real) await db().update(schema.cloudEngineSignals).set({ matchedSignalId: real.id }).where(eq(schema.cloudEngineSignals.id, s.id));
  }
}

export async function runCloudEngine() {
  if (running) return;
  running = true;
  try {
    const acc = await engineAccount();
    if (!acc) return;
    const cl = clientOf(acc);
    await scanPdhl(acc, cl);
    await scanTurtle(acc, cl);
    await matchReal();
    await fallbackSnapshots(acc, cl);
  } catch (e) {
    console.error("cloud engine", e);
  } finally {
    running = false;
  }
}

// pra tela: sombra x MT4 dos últimos dias
export async function engineComparison(days = 7) {
  const since = new Date(Date.now() - days * 86400_000);
  const [cloud, real] = await Promise.all([
    db().select().from(schema.cloudEngineSignals).where(gte(schema.cloudEngineSignals.createdAt, since)).orderBy(desc(schema.cloudEngineSignals.createdAt)),
    db()
      .select({ id: schema.signals.id, symbol: schema.signals.symbol, method: schema.signals.method, side: schema.signals.side, entry: schema.signals.entry, createdAt: schema.signals.createdAt, status: schema.signals.status })
      .from(schema.signals)
      .where(and(gte(schema.signals.createdAt, since), inArray(schema.signals.method, ["turtle", "pdhl"]), eq(schema.signals.source, "engine")))
      .orderBy(desc(schema.signals.createdAt)),
  ]);
  const matched = new Set(cloud.map((c) => c.matchedSignalId).filter(Boolean));
  return { cloud, real, missed: real.filter((r) => !matched.has(r.id)) };
}

// conferência (aix-lab/cloud/_engcheck.mts): diário no dia da corretora
export { brokerDaily as cloudBrokerDaily, snapshotOf as cloudSnapshotOf };
