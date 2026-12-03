import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Visitas ao vivo v2 (2026-12-03): números do período escolhido (24h / 7 dias / 30 dias) - funil de vendas, aparelhos,
// idiomas, novos x que voltaram, páginas, países e origens. Sem IP: o país vem do IP na hora e o IP não é guardado.

export const VISITS_PERIOD_COOKIE = "aix_adm_vp";
export const VISITS_PERIODS = { "24h": "24 horas", "7d": "7 dias", "30d": "30 dias" } as const;
export type VisitsPeriod = keyof typeof VISITS_PERIODS;
export const parseVisitsPeriod = (v: string | undefined): VisitsPeriod => (v === "7d" || v === "30d" ? v : "24h");
const HOURS: Record<VisitsPeriod, number> = { "24h": 24, "7d": 168, "30d": 720 };

const n = (v: unknown) => Number(v ?? 0) || 0;

export async function visitsInsights(period: VisitsPeriod) {
  const h = HOURS[period];
  const since = sql`now() - make_interval(hours => ${h})`;
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db().execute<T>(s);
  const [[tot], devices, langs, [funnel], pages, countries, refs, [money]] = await Promise.all([
    q<{ visitors: number; fresh: number; views: number; countries: number; avg_pages: number; avg_min: number }>(sql`
      with v as (select distinct visitor_id from site_pageviews where created_at > ${since})
      select (select count(*) from v)::int visitors,
             (select count(*) from site_visitors s where s.first_seen > ${since})::int fresh,
             (select count(*) from site_pageviews where created_at > ${since})::int views,
             (select count(distinct country) from site_pageviews where created_at > ${since} and country is not null)::int countries,
             coalesce((select avg(c)::float8 from (select count(*) c from site_pageviews where created_at > ${since} group by visitor_id) x), 0) avg_pages,
             -- tempo médio por VISITA (30 min sem abrir página = visita nova), só das visitas com 2+ páginas
             coalesce((select avg(extract(epoch from (mx - mn)) / 60)::float8 from (
               select visitor_id, sid, min(created_at) mn, max(created_at) mx from (
                 select visitor_id, created_at, sum(nb) over (partition by visitor_id order by created_at) sid from (
                   select visitor_id, created_at,
                          case when lag(created_at) over (partition by visitor_id order by created_at) is null
                                 or created_at - lag(created_at) over (partition by visitor_id order by created_at) > interval '30 minutes' then 1 else 0 end nb
                   from site_pageviews where created_at > ${since}) a) b
               group by visitor_id, sid having count(*) > 1) y), 0) avg_min`),
    q<{ device: string | null; v: number }>(sql`
      select s.device, count(*)::int v from site_visitors s
      where s.id in (select distinct visitor_id from site_pageviews where created_at > ${since}) group by 1 order by 2 desc`),
    q<{ lang: string; v: number }>(sql`
      select coalesce(substring(path from '^/(pt|en|es)(/|$)'), 'outro') lang, count(distinct visitor_id)::int v
      from site_pageviews where created_at > ${since} group by 1 order by 2 desc`),
    q<{ all_v: number; products: number; payment: number; panel: number }>(sql`
      select count(distinct visitor_id)::int all_v,
             count(distinct visitor_id) filter (where path ~ '^/(pt|en|es)/products')::int products,
             count(distinct visitor_id) filter (where path ~ '^/(pt|en|es)/payment')::int payment,
             count(distinct visitor_id) filter (where path ~ '^/(pt|en|es)/account')::int panel
      from site_pageviews where created_at > ${since}`),
    q<{ path: string; n: number; v: number }>(sql`
      select path, count(*)::int n, count(distinct visitor_id)::int v from site_pageviews where created_at > ${since} group by 1 order by 2 desc limit 15`),
    q<{ country: string | null; v: number }>(sql`
      select country, count(distinct visitor_id)::int v from site_pageviews where created_at > ${since} group by 1 order by 2 desc limit 12`),
    q<{ referrer: string | null; v: number }>(sql`
      select s.referrer, count(*)::int v from site_visitors s
      where s.id in (select distinct visitor_id from site_pageviews where created_at > ${since}) group by 1 order by 2 desc limit 10`),
    q<{ orders: number; paid: number; revenue: number }>(sql`
      select (select count(*) from orders where created_at > ${since})::int orders,
             (select count(*) from orders where status = 'paid' and paid_at > ${since})::int paid,
             coalesce((select sum(amount_usd) from orders where status = 'paid' and paid_at > ${since}), 0)::float8 revenue`),
  ]);
  return {
    visitors: n(tot?.visitors),
    fresh: n(tot?.fresh),
    returning: Math.max(0, n(tot?.visitors) - n(tot?.fresh)),
    views: n(tot?.views),
    countryCount: n(tot?.countries),
    avgPages: n(tot?.avg_pages),
    avgMin: n(tot?.avg_min),
    devices: devices.map((d) => ({ device: d.device, v: n(d.v) })),
    langs: langs.map((l) => ({ lang: l.lang, v: n(l.v) })),
    funnel: [
      { label: "Visitaram o site", v: n(funnel?.all_v) },
      { label: "Viram os Planos", v: n(funnel?.products) },
      { label: "Abriram o pagamento", v: n(funnel?.payment) },
      { label: "Criaram pedido", v: n(money?.orders) },
      { label: "Pagaram", v: n(money?.paid) },
    ],
    panelVisitors: n(funnel?.panel),
    revenue: n(money?.revenue),
    pages: pages.map((p) => ({ path: p.path, n: n(p.n), v: n(p.v) })),
    countries: countries.map((c) => ({ country: c.country, v: n(c.v) })),
    refs: refs.map((r) => ({ referrer: r.referrer, v: n(r.v) })),
  };
}
