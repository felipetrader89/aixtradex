import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import type { PairParams } from "@/lib/robot-options";
import { canonSymbol } from "@/lib/market-assets";

// Ranking do painel do cliente (2026-11-30, pedido do Alesson): os pares que mais estão entregando e as configurações que mais estão dando
// resultado, somando as operações de TODAS as contas que rodam o robô. Cada operação guarda a configuração do par na hora em que abriu
// (robot_trades.params), então dá pra agrupar por configuração.
//  • Configuração = os parâmetros da estratégia, SEM o tamanho da posição (perfil, risco, lote fixo, meta e limite do par): duas contas
//    com a mesma estratégia e lotes diferentes contam juntas.
//  • Comparação justa entre contas de tamanhos diferentes: resultado a cada 0,01 lote e fator de lucro (quanto voltou pra cada 1 perdido).
//  • Filtro mínimo (decidido pelo Alesson): só entra no ranking de configurações quem tem 30+ operações e fator de lucro 1,2+.

export const RANK_MIN_TRADES = 30;
export const RANK_MIN_PF = 1.2;
export const SIZING_KEYS = ["riskProfile", "riskPct", "goalPct", "lossPct", "fixedLot", "lotPer"] as const;

export type RankStats = { n: number; winRate: number; pf: number | null; per001: number; net: number; accounts: number };
export type PairRank = RankStats & { symbol: string; ok: boolean };
export type ConfigRank = RankStats & { symbol: string; fp: string; params: PairParams };

const keysSql = sql.raw(`array[${SIZING_KEYS.map((k) => `'${k}'`).join(",")}]`);

function stats(r: { n: number; wins: number; gw: string | null; gl: string | null; lots: string | null; net: string | null; accounts: number }): RankStats {
  const gw = Number(r.gw ?? 0);
  const gl = Math.abs(Number(r.gl ?? 0));
  const lots = Number(r.lots ?? 0);
  return {
    n: r.n,
    winRate: r.n ? (r.wins / r.n) * 100 : 0,
    pf: gl > 0 ? gw / gl : gw > 0 ? null : 0, // null = nenhuma perda ainda
    per001: lots > 0 ? (Number(r.net ?? 0) / lots) * 0.01 : 0,
    net: Number(r.net ?? 0),
    accounts: r.accounts,
  };
}

const qualifies = (s: RankStats) => s.n >= RANK_MIN_TRADES && (s.pf === null || s.pf >= RANK_MIN_PF);
const pfSort = (a: RankStats, b: RankStats) => (b.pf ?? 99) - (a.pf ?? 99) || b.per001 - a.per001;

type Row = { symbol: string; n: number; wins: number; gw: string | null; gl: string | null; lots: string | null; net: string | null; accounts: number };

export async function rankPairs(days: number): Promise<PairRank[]> {
  // 2026-12-07: o mesmo ativo com nome de corretora diferente (US30c, BTCUSDT, XAUUSD.r) soma numa linha só (canonSymbol)
  const rows = await db().execute<Omit<Row, "accounts"> & { logins: string[] }>(sql`
    select symbol, count(*)::int n, count(*) filter (where net > 0)::int wins,
           sum(net) filter (where net > 0)::text gw, sum(net) filter (where net < 0)::text gl,
           sum(lots)::text lots, sum(net)::text net, array_agg(distinct login) logins
    from robot_trades
    where product = ${PRODUCT.slug} and close_at > now() - make_interval(days => ${days})
    group by symbol`);
  const merged = new Map<string, { n: number; wins: number; gw: number; gl: number; lots: number; net: number; logins: Set<string> }>();
  for (const r of rows) {
    const k = canonSymbol(r.symbol);
    const m = merged.get(k) ?? { n: 0, wins: 0, gw: 0, gl: 0, lots: 0, net: 0, logins: new Set<string>() };
    m.n += r.n;
    m.wins += r.wins;
    m.gw += Number(r.gw ?? 0);
    m.gl += Number(r.gl ?? 0);
    m.lots += Number(r.lots ?? 0);
    m.net += Number(r.net ?? 0);
    for (const l of r.logins ?? []) m.logins.add(l);
    merged.set(k, m);
  }
  return [...merged.entries()]
    .filter(([, m]) => m.n >= 10)
    .map(([symbol, m]) => {
      const s = stats({ n: m.n, wins: m.wins, gw: String(m.gw), gl: String(m.gl), lots: String(m.lots), net: String(m.net), accounts: m.logins.size });
      return { symbol, ...s, ok: qualifies(s) };
    })
    .sort((a, b) => Number(b.ok) - Number(a.ok) || pfSort(a, b));
}

export async function rankConfigs(days: number): Promise<ConfigRank[]> {
  const rows = await db().execute<Row & { fp: string; params: PairParams }>(sql`
    select symbol, md5((params - ${keysSql})::text) fp, (array_agg(params order by close_at desc))[1] params,
           count(*)::int n, count(*) filter (where net > 0)::int wins,
           sum(net) filter (where net > 0)::text gw, sum(net) filter (where net < 0)::text gl,
           sum(lots)::text lots, sum(net)::text net, count(distinct login)::int accounts
    from robot_trades
    where product = ${PRODUCT.slug} and params is not null and close_at > now() - make_interval(days => ${days})
    group by symbol, md5((params - ${keysSql})::text)
    having count(*) >= ${RANK_MIN_TRADES}`);
  return rows
    .map((r) => ({ symbol: r.symbol, fp: r.fp, params: r.params, ...stats(r) }))
    .filter(qualifies)
    .sort(pfSort)
    .slice(0, 20);
}

// Configuração de uma linha do ranking + a conta de onde veio (pra ajustar valores em dinheiro ao tamanho da conta de destino).
export async function rankedParams(symbol: string, fp: string) {
  const rows = await db().execute<{ params: PairParams; login: string; balance: string | null }>(sql`
    select t.params, t.login, s.balance::text balance
    from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
    where t.product = ${PRODUCT.slug} and t.symbol = ${symbol} and t.params is not null and md5((t.params - ${keysSql})::text) = ${fp}
    order by t.close_at desc limit 1`);
  const r = rows[0];
  return r ? { params: r.params, sourceBalance: Number(r.balance ?? 0) } : null;
}

// 2026-12-02 (Ranking PRO): configurações promissoras que ainda não somam 30 operações (ou fator entre 1 e 1,2) - "em observação".
export async function rankWatch(days: number): Promise<ConfigRank[]> {
  const rows = await db().execute<Row & { fp: string; params: PairParams }>(sql`
    select symbol, md5((params - ${keysSql})::text) fp, (array_agg(params order by close_at desc))[1] params,
           count(*)::int n, count(*) filter (where net > 0)::int wins,
           sum(net) filter (where net > 0)::text gw, sum(net) filter (where net < 0)::text gl,
           sum(lots)::text lots, sum(net)::text net, count(distinct login)::int accounts
    from robot_trades
    where product = ${PRODUCT.slug} and params is not null and close_at > now() - make_interval(days => ${days})
    group by symbol, md5((params - ${keysSql})::text)
    having count(*) >= 8`);
  return rows
    .map((r) => ({ symbol: r.symbol, fp: r.fp, params: r.params, ...stats(r) }))
    .filter((s) => !qualifies(s) && (s.pf === null || s.pf >= 1))
    .sort(pfSort)
    .slice(0, 12);
}

// Ai X Signals por método (sinais encerrados no período): quantos, acerto e saldo em pips.
export type MethodRank = { method: string; n: number; wins: number; pips: number };
export async function rankSignalMethods(days: number): Promise<MethodRank[]> {
  const rows = await db().execute<{ method: string | null; n: number; wins: number; pips: string | null }>(sql`
    select coalesce(method, 'manual') method, count(*)::int n, count(*) filter (where result_pips > 0)::int wins, sum(result_pips)::text pips
    from signals
    where status <> 'cancelled' and result_pips is not null and created_at > now() - make_interval(days => ${days})
    group by 1`);
  return rows.map((r) => ({ method: r.method ?? "manual", n: r.n, wins: r.wins, pips: Number(r.pips ?? 0) })).sort((a, b) => b.pips - a.pips);
}

// 2026-12-08 (Alesson: "nos cards não mostra o placar de hoje, ontem, semana, mês"): resultado de cada configuração por período,
// a cada 0,01 lote (mesma régua do ranking). Dia = dia UTC.
export type PeriodStat = { n: number; per001: number };
export type ConfigPeriods = { today: PeriodStat; yesterday: PeriodStat; week: PeriodStat; month: PeriodStat };
export async function configPeriods(keys: { symbol: string; fp: string }[]): Promise<Map<string, ConfigPeriods>> {
  const out = new Map<string, ConfigPeriods>();
  if (!keys.length) return out;
  const syms = [...new Set(keys.map((k) => k.symbol))];
  const rows = await db().execute<{ symbol: string; fp: string; b: string; n: number; net: string | null; lots: string | null }>(sql`
    with t as (
      select symbol, md5((params - ${keysSql})::text) fp, net, lots, close_at
      from robot_trades
      where product = ${PRODUCT.slug} and params is not null and close_at > now() - interval '30 days'
        and symbol in (${sql.join(syms.map((s) => sql`${s}`), sql`, `)})
    )
    select symbol, fp, b, count(*)::int n, sum(net)::text net, sum(lots)::text lots from (
      select symbol, fp, net, lots, 'today' b from t where close_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
      union all select symbol, fp, net, lots, 'yesterday' from t where close_at >= (date_trunc('day', now() at time zone 'utc') - interval '1 day') at time zone 'utc'
        and close_at < date_trunc('day', now() at time zone 'utc') at time zone 'utc'
      union all select symbol, fp, net, lots, 'week' from t where close_at > now() - interval '7 days'
      union all select symbol, fp, net, lots, 'month' from t
    ) x group by symbol, fp, b`);
  const want = new Set(keys.map((k) => `${k.symbol}|${k.fp}`));
  const empty = (): ConfigPeriods => ({ today: { n: 0, per001: 0 }, yesterday: { n: 0, per001: 0 }, week: { n: 0, per001: 0 }, month: { n: 0, per001: 0 } });
  for (const r of rows) {
    const k = `${r.symbol}|${r.fp}`;
    if (!want.has(k)) continue;
    const cur = out.get(k) ?? empty();
    const lots = Number(r.lots ?? 0);
    cur[r.b as keyof ConfigPeriods] = { n: r.n, per001: lots > 0 ? (Number(r.net ?? 0) / lots) * 0.01 : 0 };
    out.set(k, cur);
  }
  return out;
}
