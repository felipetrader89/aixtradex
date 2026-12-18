import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// 2026-12-05 (Alesson: "não sabemos quais links foram acessados, quantos cliques, quem está divulgando"):
// cliques nos links de indicação (affiliate_clicks, gravados pelo rastreador do site quando a página abre com ?ref=CODIGO)
// + o que veio depois: cadastro (users.referred_by) e venda (comissão de nível 1).
const n = (v: unknown) => Number(v ?? 0) || 0;

// 18/12 (Alesson): Hoje / Semana / Mês = calendário de Brasília (desde 00h de hoje, de segunda, do dia 1); 90 e 365 = dias corridos
export type TrafficPeriod = "today" | "week" | "month" | "90" | "365";
export async function affiliateTraffic(period: TrafficPeriod) {
  const TZ = "America/Sao_Paulo";
  const since =
    period === "today" ? sql`(date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ})`
    : period === "week" ? sql`(date_trunc('week', now() at time zone ${TZ}) at time zone ${TZ})`
    : period === "month" ? sql`(date_trunc('month', now() at time zone ${TZ}) at time zone ${TZ})`
    : sql`now() - make_interval(days => ${Number(period)})`;
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db().execute<T>(s);
  const [byCode, sources, countries, pages, daily, recent, signups, sales, [tot]] = await Promise.all([
    q<{ code: string; clicks: number; uniq: number; last: string; user_id: string | null; name: string | null; email: string | null; avatar: string | null }>(sql`
      select c.code, count(*)::int clicks, count(distinct c.visitor_id)::int uniq, max(c.created_at)::text last,
             a.user_id::text, u.name, u.email, u.avatar
      from affiliate_clicks c left join affiliates a on a.code = c.code left join users u on u.id = a.user_id
      where c.created_at > ${since} group by c.code, a.user_id, u.name, u.email, u.avatar order by 2 desc`),
    q<{ k: string; v: number }>(sql`
      select coalesce(nullif(utm_source, ''), referrer, 'Direto / app (sem origem)') k, count(*)::int v
      from affiliate_clicks where created_at > ${since} group by 1 order by 2 desc limit 10`),
    q<{ k: string | null; v: number }>(sql`select country k, count(distinct visitor_id)::int v from affiliate_clicks where created_at > ${since} group by 1 order by 2 desc limit 10`),
    q<{ k: string; v: number }>(sql`select path k, count(*)::int v from affiliate_clicks where created_at > ${since} group by 1 order by 2 desc limit 8`),
    q<{ d: string; v: number }>(sql`
      select to_char(created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') d, count(*)::int v
      from affiliate_clicks where created_at > ${since} group by 1 order by 1`),
    q<{ id: number; code: string; country: string | null; referrer: string | null; utm_source: string | null; path: string | null; device: string | null; at: string; name: string | null }>(sql`
      select c.id, c.code, c.country, c.referrer, c.utm_source, c.path, c.device, c.created_at::text at, u.name
      from affiliate_clicks c left join affiliates a on a.code = c.code left join users u on u.id = a.user_id
      order by c.id desc limit 25`),
    q<{ by: string; v: number }>(sql`select referred_by::text "by", count(*)::int v from users where referred_by is not null and referred_at > ${since} group by 1`),
    q<{ by: string; v: number; usd: number }>(sql`
      select beneficiary_id::text "by", count(*)::int v, coalesce(sum(base_usd), 0)::float8 usd
      from commissions where level = 1 and status <> 'void' and created_at > ${since} group by 1`),
    q<{ clicks: number; uniq: number; codes: number }>(sql`
      select count(*)::int clicks, count(distinct visitor_id)::int uniq, count(distinct code)::int codes from affiliate_clicks where created_at > ${since}`),
  ]);
  const signBy = new Map(signups.map((s) => [s.by, n(s.v)]));
  const saleBy = new Map(sales.map((s) => [s.by, { v: n(s.v), usd: n(s.usd) }]));
  const signTotal = signups.reduce((a, s) => a + n(s.v), 0);
  const saleTotal = sales.reduce((a, s) => a + n(s.v), 0);
  return {
    totals: { clicks: n(tot?.clicks), uniq: n(tot?.uniq), codes: n(tot?.codes), signups: signTotal, sales: saleTotal, salesUsd: sales.reduce((a, s) => a + n(s.usd), 0) },
    codes: byCode.map((c) => ({
      code: c.code,
      clicks: n(c.clicks),
      uniq: n(c.uniq),
      last: c.last,
      userId: c.user_id,
      name: c.name ?? c.email ?? "?",
      avatar: c.avatar,
      signups: c.user_id ? signBy.get(c.user_id) ?? 0 : 0,
      sales: c.user_id ? saleBy.get(c.user_id)?.v ?? 0 : 0,
      salesUsd: c.user_id ? saleBy.get(c.user_id)?.usd ?? 0 : 0,
    })),
    sources: sources.map((x) => ({ k: x.k, v: n(x.v) })),
    countries: countries.map((x) => ({ k: x.k, v: n(x.v) })),
    pages: pages.map((x) => ({ k: x.k, v: n(x.v) })),
    daily: daily.map((x) => ({ d: x.d, v: n(x.v) })),
    recent,
  };
}
