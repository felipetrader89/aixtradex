import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { SIZING_KEYS } from "@/lib/ranking";
import { STRATEGY_BANK, bankParams } from "@/lib/strategy-bank";

// Resultado ao vivo de cada estratégia do banco: operações de TODAS as contas cujo par rodava exatamente essa estratégia
// (mesma impressão digital do ranking = parâmetros sem o tamanho da posição), nos últimos N dias.
export type BankLive = { n: number; winRate: number; pf: number | null; accounts: number };

// impressão digital de cada estratégia: nas antigas, ouro e outros pares (as saídas mudam); nas v8, CADA ativo aprovado (receita própria)
const bankVariants = () =>
  STRATEGY_BANK.flatMap((s) =>
    (s.perSymbol ? Object.keys(s.perSymbol) : ["XAUUSD", "EURUSD"]).map((sym) => ({ id: s.id, json: JSON.stringify(bankParams(s, sym)) }))
  );
const keysSql = sql.raw(`array[${SIZING_KEYS.map((k) => `'${k}'`).join(",")}]`);

export async function bankLiveStats(days = 90): Promise<Record<string, BankLive>> {
  // impressão digital de cada estratégia no ouro e nos outros pares (as saídas mudam)
  const variants = bankVariants();
  const fps = await db().execute<{ i: number; fp: string }>(sql`
    select (ord - 1)::int i, md5((x::jsonb - ${keysSql})::text) fp
    from unnest(${sql.raw(`array[${variants.map((v) => `'${v.json.replace(/'/g, "''")}'`).join(",")}]`)}::text[]) with ordinality as t(x, ord)`);
  const idOf = new Map(fps.map((r) => [r.fp, variants[r.i].id]));
  if (!idOf.size) return {};
  const rows = await db().execute<{ fp: string; n: number; wins: number; gw: string | null; gl: string | null; accounts: number }>(sql`
    select md5((params - ${keysSql})::text) fp, count(*)::int n, count(*) filter (where net > 0)::int wins,
           sum(net) filter (where net > 0)::text gw, sum(net) filter (where net < 0)::text gl, count(distinct login)::int accounts
    from robot_trades
    where product = ${PRODUCT.slug} and params is not null and close_at > now() - make_interval(days => ${days})
      and md5((params - ${keysSql})::text) in ${sql.raw(`(${[...idOf.keys()].map((f) => `'${f}'`).join(",")})`)}
    group by 1`);
  const out: Record<string, { n: number; wins: number; gw: number; gl: number; accounts: number }> = {};
  for (const r of rows) {
    const id = idOf.get(r.fp);
    if (!id) continue;
    const o = (out[id] ??= { n: 0, wins: 0, gw: 0, gl: 0, accounts: 0 });
    o.n += r.n;
    o.wins += r.wins;
    o.gw += Number(r.gw ?? 0);
    o.gl += Math.abs(Number(r.gl ?? 0));
    o.accounts += r.accounts;
  }
  return Object.fromEntries(
    Object.entries(out).map(([id, o]) => [id, { n: o.n, winRate: o.n ? (o.wins / o.n) * 100 : 0, pf: o.gl > 0 ? o.gw / o.gl : o.gw > 0 ? null : 0, accounts: o.accounts }])
  );
}

// 2026-12-08 (Alesson: "mostrar os resultados de ontem, hoje, semana e mês nas estratégias, pra ativar só as que têm acerto
// maior"): por estratégia do banco, todas as contas - hoje e ontem (dia UTC), 7 e 30 dias. Valor = a cada 0,01 lote (régua
// do Ranking: compara contas de tamanhos diferentes).
export type BankPeriod = { n: number; wins: number; per001: number };
export type BankPeriods = { today: BankPeriod; yesterday: BankPeriod; week: BankPeriod; month: BankPeriod };
export async function bankPeriodStats(): Promise<Record<string, BankPeriods>> {
  const variants = bankVariants();
  const fps = await db().execute<{ i: number; fp: string }>(sql`
    select (ord - 1)::int i, md5((x::jsonb - ${keysSql})::text) fp
    from unnest(${sql.raw(`array[${variants.map((v) => `'${v.json.replace(/'/g, "''")}'`).join(",")}]`)}::text[]) with ordinality as t(x, ord)`);
  const idOf = new Map(fps.map((r) => [r.fp, variants[r.i].id]));
  if (!idOf.size) return {};
  const rows = await db().execute<{ fp: string; b: string; n: number; wins: number; net: string | null; lots: string | null }>(sql`
    with t as (
      select md5((params - ${keysSql})::text) fp, net, lots, close_at from robot_trades
      where product = ${PRODUCT.slug} and params is not null and close_at > now() - interval '30 days'
        and md5((params - ${keysSql})::text) in ${sql.raw(`(${[...idOf.keys()].map((f) => `'${f}'`).join(",")})`)}
    ), d as (select date_trunc('day', now() at time zone 'utc') at time zone 'utc' d0)
    select fp, b, count(*)::int n, count(*) filter (where net > 0)::int wins, sum(net)::text net, sum(lots)::text lots from (
      select fp, net, lots, 'today' b from t, d where close_at >= d0
      union all select fp, net, lots, 'yesterday' from t, d where close_at >= d0 - interval '1 day' and close_at < d0
      union all select fp, net, lots, 'week' from t where close_at > now() - interval '7 days'
      union all select fp, net, lots, 'month' from t
    ) x group by fp, b`);
  const acc: Record<string, Record<string, { n: number; wins: number; net: number; lots: number }>> = {};
  for (const r of rows) {
    const id = idOf.get(r.fp);
    if (!id) continue;
    const o = ((acc[id] ??= {})[r.b] ??= { n: 0, wins: 0, net: 0, lots: 0 });
    o.n += r.n;
    o.wins += r.wins;
    o.net += Number(r.net ?? 0);
    o.lots += Number(r.lots ?? 0);
  }
  const per = (o?: { n: number; wins: number; net: number; lots: number }): BankPeriod => ({ n: o?.n ?? 0, wins: o?.wins ?? 0, per001: o && o.lots > 0 ? (o.net / o.lots) * 0.01 : 0 });
  return Object.fromEntries(Object.entries(acc).map(([id, b]) => [id, { today: per(b.today), yesterday: per(b.yesterday), week: per(b.week), month: per(b.month) }]));
}
