import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { SIZING_KEYS } from "@/lib/ranking";
import { STRATEGY_BANK, bankParams } from "@/lib/strategy-bank";

// Resultado ao vivo de cada estratégia do banco: operações de TODAS as contas cujo par rodava exatamente essa estratégia
// (mesma impressão digital do ranking = parâmetros sem o tamanho da posição), nos últimos N dias.
export type BankLive = { n: number; winRate: number; pf: number | null; accounts: number };

const keysSql = sql.raw(`array[${SIZING_KEYS.map((k) => `'${k}'`).join(",")}]`);

export async function bankLiveStats(days = 90): Promise<Record<string, BankLive>> {
  // impressão digital de cada estratégia no ouro e nos outros pares (as saídas mudam)
  const variants = STRATEGY_BANK.flatMap((s) => [
    { id: s.id, json: JSON.stringify(bankParams(s, "XAUUSD")) },
    { id: s.id, json: JSON.stringify(bankParams(s, "EURUSD")) },
  ]);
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
