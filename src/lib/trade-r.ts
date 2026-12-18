import "server-only";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// RÉGUA INTERNA EM R (18/12, Alesson: "um sistema que converta internamente, sem o cliente ou eu ver tudo em R").
// R = resultado da operação ÷ quanto ela arriscava na entrada (distância até o stop × valor do preço × lote). Perder US$ 40 no
// ouro com stop de US$ 40 = -1R; perder US$ 2 no euro com stop de US$ 2 = -1R. Assim a comparação entre estratégias não
// depende do lote, do saldo nem do ativo (com 0,01 fixo nas demos o ouro e a prata dominavam o placar em dólar).
// O cliente continua vendo dinheiro; o R só aparece no admin, ao lado do US$.
//
// Stop da entrada: 1º stop que a ordem mostrou nas ordens abertas (tabela trade_risk, desde 18/12); sem ele, o stop que veio
// com a operação fechada quando ainda está do lado da perda (não foi pro zero a zero / não subiu além da entrada).
// Valor do preço: tirado das próprias operações da conta (lucro ÷ movimento ÷ lote, mediana) - vale pra qualquer moeda de conta.

type Key = string;
const k = (a: string, b: string | number) => `${a}|${b}`;

export type RiskInput = { login: string; ticket: number; symbol: string; side: number; lots: number; openPrice: number; sl: number | null };

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// valor de 1 lote por 1,0 de preço, por conta+ativo (e por ativo, de todas as contas, como reserva)
export async function priceValues(product: string, logins?: string[]) {
  const where = logins?.length ? sql`and login in (${sql.join(logins.map((l) => sql`${l}`), sql`, `)})` : sql``;
  const rows = (await db().execute(sql`
    select login, symbol,
      percentile_cont(0.5) within group (order by profit::float / ((close_price::float - open_price::float) * (case when side = 0 then 1 else -1 end)) / lots::float) vpp
    from robot_trades
    where product = ${product} and close_at > now() - interval '120 days' and lots > 0 and abs(close_price - open_price) > 0 ${where}
    group by login, symbol`)) as unknown as { login: string; symbol: string; vpp: number }[];
  const byAcc = new Map<Key, number>();
  const bySym = new Map<string, number[]>();
  for (const r of rows) {
    const v = Number(r.vpp);
    if (!(v > 0)) continue;
    byAcc.set(k(r.login, r.symbol), v);
    bySym.set(r.symbol, [...(bySym.get(r.symbol) ?? []), v]);
  }
  const sym = new Map([...bySym].map(([s, vs]) => [s, median(vs)]));
  return (login: string, symbol: string) => byAcc.get(k(login, symbol)) ?? sym.get(symbol) ?? 0;
}

export async function entryStops(product: string, logins: string[]) {
  if (!logins.length) return new Map<Key, number>();
  const rows = await db()
    .select({ login: schema.tradeRisk.login, ticket: schema.tradeRisk.ticket, sl0: schema.tradeRisk.sl0 })
    .from(schema.tradeRisk)
    .where(and(eq(schema.tradeRisk.product, product), inArray(schema.tradeRisk.login, logins), gte(schema.tradeRisk.createdAt, new Date(Date.now() - 400 * 86_400_000))));
  return new Map(rows.map((r) => [k(r.login, r.ticket), Number(r.sl0)]));
}

// risco da entrada em dinheiro da conta (null = não dá pra saber: sem stop, ou o stop já passou da entrada)
export function riskMoney(t: RiskInput, vpp: number, sl0?: number) {
  const adverse = (s: number | null | undefined) => s != null && s > 0 && (t.side === 0 ? s < t.openPrice : s > t.openPrice);
  const stop = adverse(sl0) ? sl0! : adverse(t.sl) ? t.sl! : null;
  if (stop == null || !(vpp > 0) || !(t.lots > 0)) return null;
  const risk = Math.abs(t.openPrice - stop) * vpp * t.lots;
  return risk > 0.005 ? risk : null;
}

// Ferramenta pronta: devolve o risco (dinheiro) de cada operação; R = resultado / risco
export async function riskResolver(product: string, logins: string[]) {
  const [vpp, stops] = await Promise.all([priceValues(product, logins), entryStops(product, logins)]);
  return (t: RiskInput) => riskMoney(t, vpp(t.login, t.symbol), stops.get(k(t.login, t.ticket)));
}

// RISCO POR OPERAÇÃO de 1 lote (dinheiro da conta), pelas operações reais dos últimos 60 dias. O stop muda muito de um motor
// pro outro no mesmo ativo (ouro: de ~US$ 2 a 40+ com 0,01), então a busca vai do mais parecido pro mais geral:
// esta conta + ativo + motor -> ativo + motor (todas as contas) -> esta conta + ativo -> ativo. Cache de 10 min.
type PerLot = { at: number; m: Map<Key, number> };
let perLotCache: PerLot | null = null;
export async function riskPerLot(product: string): Promise<PerLot> {
  if (perLotCache && Date.now() - perLotCache.at < 600_000) return perLotCache;
  const rows = await db()
    .select({
      login: schema.robotTrades.login,
      ticket: schema.robotTrades.ticket,
      symbol: schema.robotTrades.symbol,
      side: schema.robotTrades.side,
      lots: schema.robotTrades.lots,
      openPrice: schema.robotTrades.openPrice,
      sl: schema.robotTrades.sl,
      engine: sql<string | null>`${schema.robotTrades.params}->>'engine'`,
    })
    .from(schema.robotTrades)
    .where(and(eq(schema.robotTrades.product, product), gte(schema.robotTrades.closeAt, new Date(Date.now() - 60 * 86_400_000))));
  const logins = [...new Set(rows.map((r) => r.login))];
  const [vpp, stops] = await Promise.all([priceValues(product), entryStops(product, logins)]);
  const L = new Map<Key, number[]>();
  const push = (key: Key, v: number) => L.set(key, [...(L.get(key) ?? []), v]);
  for (const r of rows) {
    const t: RiskInput = { login: r.login, ticket: r.ticket, symbol: r.symbol, side: r.side, lots: Number(r.lots), openPrice: Number(r.openPrice), sl: r.sl == null ? null : Number(r.sl) };
    const risk = riskMoney(t, vpp(t.login, t.symbol), stops.get(k(t.login, t.ticket)));
    if (risk == null) continue;
    const per = risk / t.lots;
    const eng = Number(r.engine ?? 0) || 0;
    push(`a|${t.login}|${t.symbol}|${eng}`, per);
    push(`e|${t.symbol}|${eng}`, per);
    push(`a|${t.login}|${t.symbol}`, per);
    push(`s|${t.symbol}`, per);
  }
  perLotCache = { at: Date.now(), m: new Map([...L].filter(([, v]) => v.length >= 3).map(([kk, v]) => [kk, median(v)])) };
  return perLotCache;
}
const perLotOf = (per: PerLot, login: string, symbol: string, engine: number) => {
  const own = per.m.get(`a|${login}|${symbol}|${engine}`);
  if (own) return { v: own, own: true };
  const v = per.m.get(`e|${symbol}|${engine}`) ?? per.m.get(`a|${login}|${symbol}`) ?? per.m.get(`s|${symbol}`);
  return v ? { v, own: false } : null;
};

// "Quanto cada operação desta conta arrisca", em dinheiro e % do saldo, com o lote que o robô vai usar. O robô ARREDONDA PRA CIMA
// até o lote mínimo (0,01): com saldo pequeno o risco real fica bem acima do % escolhido (US$ 100 e risco 1% no ouro = 0,01 lote
// e ~US$ 20-40 por operação). É isso que o quadro mostra pra banca pequena.
export type PairRisk = { symbol: string; lots: number; money: number; pct: number; forced: boolean; own: boolean };
export type PairCfg = { symbol: string; engine: number; riskPct: number; fixedLot: number; lotPer: number };
export const RISK_OK_PCT = 3;
export const RISK_HIGH_PCT = 10;

// pairs: um item por ativo de cada estratégia da conta (o mesmo ativo em 2 estratégias = fica o de maior risco)
export async function accountPairRisk(product: string, login: string, balance: number, pairs: PairCfg[]): Promise<PairRisk[]> {
  if (!(balance > 0) || !pairs.length) return [];
  const per = await riskPerLot(product);
  const best = new Map<string, PairRisk>();
  for (const p of pairs) {
    const { symbol } = p;
    const found = perLotOf(per, login, symbol, p.engine);
    if (!found) continue;
    const perLot = found.v;
    let lots: number;
    let forced = false;
    if (p.fixedLot > 0) lots = p.fixedLot;
    else if (p.lotPer > 0) {
      lots = Math.floor(balance / p.lotPer) * 0.01;
      if (lots < 0.01) {
        lots = 0.01;
        forced = true;
      }
    } else {
      lots = Math.floor(((balance * p.riskPct) / 100 / perLot) * 100) / 100;
      if (lots < 0.01) {
        lots = 0.01;
        forced = true;
      }
    }
    const money = lots * perLot;
    const row = { symbol, lots: +lots.toFixed(2), money: +money.toFixed(2), pct: +((money / balance) * 100).toFixed(1), forced, own: found.own };
    if ((best.get(symbol)?.money ?? -1) < row.money) best.set(symbol, row);
  }
  return [...best.values()].sort((a, b) => b.pct - a.pct);
}
