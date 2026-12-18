import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Visitas ao vivo v2 (2026-12-03): números do período escolhido (24h / 7 dias / 30 dias) - funil de vendas, aparelhos,
// idiomas, novos x que voltaram, páginas, países e origens. Sem IP: o país vem do IP na hora e o IP não é guardado.

export const VISITS_PERIOD_COOKIE = "aix_adm_vp";
// 18/12 (Alesson): calendário de Brasília - Hoje (desde 00h), Semana (desde segunda), Mês (desde o dia 1). Antes 24 h / 7 / 30 dias corridos.
export const VISITS_PERIODS = { today: "Hoje", week: "Semana", month: "Mês" } as const;
export type VisitsPeriod = keyof typeof VISITS_PERIODS;
export const parseVisitsPeriod = (v: string | undefined): VisitsPeriod => (v === "week" || v === "month" ? v : "today");
const TZB = "America/Sao_Paulo";
const START: Record<VisitsPeriod, string> = { today: "day", week: "week", month: "month" };

const n = (v: unknown) => Number(v ?? 0) || 0;

export async function visitsInsights(period: VisitsPeriod) {
  const start = sql`(date_trunc(${START[period]}, now() at time zone ${TZB}) at time zone ${TZB})`;
  const since = start;
  const h = 168; // o mapa de calor (dia da semana x hora) usa sempre pelo menos 7 dias
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db().execute<T>(s);
  const [[tot], devices, langs, [funnel], pages, countries, refs, [money], extra] = await Promise.all([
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
    visitsExtra(since, h),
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
    ...extra,
  };
}

// 2026-12-05 (Alesson: "Visitas ao vivo dá pra melhorar, mais dados"): navegador, sistema, entrada/saída, quem sai na 1ª página,
// visitante que virou cadastro, campanhas (?utm_source=), links de indicação (?ref=) e o mapa de calor dia da semana × hora.
async function visitsExtra(since: ReturnType<typeof sql>, hours: number) {
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db().execute<T>(s);
  const ids = sql`(select distinct visitor_id from site_pageviews where created_at > ${since})`;
  const heatSince = sql`now() - make_interval(hours => ${Math.max(hours, 168)})`;
  const [browsers, oses, entries, exits, [b], campaigns, codes, heat] = await Promise.all([
    q<{ k: string | null; v: number }>(sql`select browser k, count(*)::int v from site_visitors where id in ${ids} group by 1 order by 2 desc limit 8`),
    q<{ k: string | null; v: number }>(sql`select os k, count(*)::int v from site_visitors where id in ${ids} group by 1 order by 2 desc limit 8`),
    q<{ k: string | null; v: number }>(sql`
      select path k, count(*)::int v from (
        select distinct on (visitor_id) visitor_id, path from site_pageviews where created_at > ${since} order by visitor_id, created_at) x
      group by 1 order by 2 desc limit 10`),
    q<{ k: string | null; v: number }>(sql`
      select path k, count(*)::int v from (
        select distinct on (visitor_id) visitor_id, path from site_pageviews where created_at > ${since} order by visitor_id, created_at desc) x
      group by 1 order by 2 desc limit 10`),
    q<{ one: number; all_v: number; signed: number }>(sql`
      select count(*) filter (where c = 1)::int one, count(*)::int all_v,
             (select count(*) from site_visitors where id in ${ids} and user_id is not null)::int signed
      from (select visitor_id, count(*) c from site_pageviews where created_at > ${since} group by 1) x`),
    q<{ k: string | null; c: string | null; v: number }>(sql`
      select utm_source k, utm_campaign c, count(*)::int v from site_visitors where id in ${ids} and utm_source is not null group by 1, 2 order by 3 desc limit 10`),
    q<{ k: string; v: number; signed: number }>(sql`
      select ref_code k, count(*)::int v, count(user_id)::int signed from site_visitors where id in ${ids} and ref_code is not null group by 1 order by 2 desc limit 10`),
    q<{ dow: number; h: number; v: number }>(sql`
      select extract(dow from created_at at time zone 'America/Sao_Paulo')::int dow, extract(hour from created_at at time zone 'America/Sao_Paulo')::int h,
             count(distinct visitor_id)::int v
      from site_pageviews where created_at > ${heatSince} group by 1, 2`),
  ]);
  const kv = (r: { k: string | null; v: number }[]) => r.map((x) => ({ k: x.k, v: n(x.v) }));
  return {
    browsers: kv(browsers),
    oses: kv(oses),
    entries: kv(entries),
    exits: kv(exits),
    bounce: n(b?.all_v) ? n(b?.one) / n(b?.all_v) : 0,
    signedUp: n(b?.signed),
    campaigns: campaigns.map((c) => ({ k: c.k, c: c.c, v: n(c.v) })),
    refCodes: codes.map((c) => ({ k: c.k, v: n(c.v), signed: n(c.signed) })),
    heat: heat.map((x) => ({ dow: n(x.dow), h: n(x.h), v: n(x.v) })),
  };
}
