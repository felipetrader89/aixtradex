import "server-only";
import { CONNECTOR_TEST_MARKETS, CONNECTOR_TEST_METHODS } from "@/lib/signal-options";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";

// 2026-12-08: o placar do admin conta só o que o Connector opera (sem moedas e varredura "em teste"), igual ao do cliente
const NOT_TEST = sql.raw(
  `not (coalesce(market, '') in (${CONNECTOR_TEST_MARKETS.map((m) => `'${m}'`).join(",") || "''"}) or coalesce(method, '') in (${CONNECTOR_TEST_METHODS.map((m) => `'${m}'`).join(",") || "''"}))`,
);

// CENTRO DE COMANDO v2 (2026-12-03, pedido do Alesson): cartões em linhas de 4 (vendas, pedidos, licenças, clientes, visitas,
// operações, resultados, Ai X Signals, sistema), o filtro Contas reais / demo / tudo pras operações e os dois gráficos com
// 24 h / 48 h / 72 h / semana / mês. Vendas e visitas no dia de Brasília; operações no dia UTC (igual aos robôs).

const TZ = "America/Sao_Paulo";
const P = PRODUCT.slug;
const n = (v: unknown) => Number(v ?? 0) || 0;

export type Scope = "real" | "demo" | "all";
export const SCOPES: Scope[] = ["real", "demo", "all"];
export const parseScope = (v: string | undefined): Scope => (v === "demo" || v === "all" ? v : "real");
export type ChartPeriod = "24h" | "48h" | "72h" | "7d" | "30d";
export const CHART_PERIODS: ChartPeriod[] = ["24h", "48h", "72h", "7d", "30d"];
export const parseChartPeriod = (v: string | undefined): ChartPeriod => ((CHART_PERIODS as string[]).includes(v ?? "") ? (v as ChartPeriod) : "7d");
export const SCOPE_COOKIE = "aix_adm_scope";
export const REV_COOKIE = "aix_adm_rev";
export const RES_COOKIE = "aix_adm_res";

export type Bar = { d: string; v: number; n?: number; w?: number };
type Range = { n: number; v: number; w: number };

const scopeWhere = (scope: Scope): SQL => (scope === "real" ? sql`where not demo` : scope === "demo" ? sql`where demo` : sql``);

// Operações do robô + do Connector, com a marca demo/real pelo servidor da conta
const tradesCte = (days: number) => sql`
  with t as (
    select t.close_at, t.net::float8 net, (coalesce(s.server, '') ~* '(demo|trial|contest)') demo, t.login, t.symbol, 'robot' src
    from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
    where t.product = ${P} and t.close_at > now() - make_interval(days => ${days})
    union all
    select c.close_at, c.profit::float8, (coalesce(s.server, '') ~* '(demo|trial|contest)'), c.login, c.symbol, 'conn'
    from connector_trades c left join account_stats s on s.product = ${P} and s.login = c.login
    where c.close_at > now() - make_interval(days => ${days})
  )`;

function series(period: ChartPeriod, rows: { k: string; v: number; n: number; w?: number }[], tz: "utc" | "br"): Bar[] {
  const map = new Map(rows.map((r) => [r.k, r]));
  const hourly = period === "24h" || period === "48h" || period === "72h";
  const count = hourly ? Number(period.slice(0, 2)) : period === "7d" ? 7 : 30;
  const step = hourly ? 3600_000 : 86_400_000;
  const out: Bar[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const at = new Date(Date.now() - i * step);
    const key = tz === "br"
      ? hourly
        ? `${at.toLocaleDateString("en-CA", { timeZone: TZ })}T${at.toLocaleString("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).slice(0, 2)}`
        : at.toLocaleDateString("en-CA", { timeZone: TZ })
      : hourly
        ? at.toISOString().slice(0, 13)
        : at.toISOString().slice(0, 10);
    const r = map.get(key);
    out.push({ d: key, v: r?.v ?? 0, n: r?.n ?? 0, w: r?.w ?? 0 });
  }
  return out;
}

export async function adminKpis(scope: Scope, revPeriod: ChartPeriod, resPeriod: ChartPeriod) {
  const q = <T extends Record<string, unknown>>(s: SQL) => db().execute<T>(s);
  const brDay = sql`(date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ})`;
  const brWeek = sql`(date_trunc('week', now() at time zone ${TZ}) at time zone ${TZ})`;
  const brMonth = sql`(date_trunc('month', now() at time zone ${TZ}) at time zone ${TZ})`;
  const uDay = sql`(date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')`;
  const uWeek = sql`(date_trunc('week', now() at time zone 'UTC') at time zone 'UTC')`;
  const uMonth = sql`(date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')`;
  const revHourly = revPeriod.endsWith("h");
  const resHourly = resPeriod.endsWith("h");
  const revSpan = revHourly ? `${Number(revPeriod.slice(0, 2))} hours` : `${revPeriod === "7d" ? 7 : 30} days`;
  const resDays = resHourly ? 4 : resPeriod === "7d" ? 8 : 31;
  const resSpan = resHourly ? `${Number(resPeriod.slice(0, 2))} hours` : `${resPeriod === "7d" ? 7 : 30} days`;

  // 2026-12-05: robô e Connector (sinais executados nas contas) separados - antes só a soma dos dois
  const opsOf = (src: "robot" | "conn" | null) =>
    q<Record<string, number>>(sql`${tradesCte(32)}
      select
        count(*) filter (where close_at >= ${uDay} - interval '1 day' and close_at < ${uDay})::int y_n, coalesce(sum(net) filter (where close_at >= ${uDay} - interval '1 day' and close_at < ${uDay}), 0)::float8 y_v,
        count(*) filter (where close_at >= ${uDay} - interval '1 day' and close_at < ${uDay} and net > 0)::int y_w,
        count(*) filter (where close_at >= ${uDay})::int d_n, coalesce(sum(net) filter (where close_at >= ${uDay}), 0)::float8 d_v, count(*) filter (where close_at >= ${uDay} and net > 0)::int d_w,
        count(*) filter (where close_at >= ${uWeek})::int w_n, coalesce(sum(net) filter (where close_at >= ${uWeek}), 0)::float8 w_v, count(*) filter (where close_at >= ${uWeek} and net > 0)::int w_w,
        count(*) filter (where close_at >= ${uMonth})::int m_n, coalesce(sum(net) filter (where close_at >= ${uMonth}), 0)::float8 m_v, count(*) filter (where close_at >= ${uMonth} and net > 0)::int m_w,
        count(distinct login) filter (where close_at >= ${uDay})::int d_acc
      from t ${scopeWhere(scope)} ${src ? (scope === "all" ? sql`where src = ${src}` : sql`and src = ${src}`) : sql``}`).then((r) => r[0]);
  const [[sales], [orders], [lic], [cli], [vis], ops, opsRobot, opsConn, [sig], revRows, resRows, pairs] = await Promise.all([
    q<Record<string, string | number>>(sql`
      select
        coalesce(sum(amount_usd) filter (where paid_at >= ${brDay} - interval '1 day' and paid_at < ${brDay}), 0)::float8 y_v, count(*) filter (where paid_at >= ${brDay} - interval '1 day' and paid_at < ${brDay})::int y_n,
        coalesce(sum(amount_usd) filter (where paid_at >= ${brDay}), 0)::float8 d_v, count(*) filter (where paid_at >= ${brDay})::int d_n,
        coalesce(sum(amount_usd) filter (where paid_at >= ${brWeek}), 0)::float8 w_v, count(*) filter (where paid_at >= ${brWeek})::int w_n,
        coalesce(sum(amount_usd) filter (where paid_at >= ${brMonth}), 0)::float8 m_v, count(*) filter (where paid_at >= ${brMonth})::int m_n
      from orders where status = 'paid' and paid_at > now() - interval '40 days'`),
    q<Record<string, number>>(sql`
      select count(*)::int total, count(*) filter (where status = 'pending')::int pending, count(*) filter (where status = 'paid')::int paid,
             count(*) filter (where status = 'cancelled')::int cancelled, count(*) filter (where created_at >= ${brDay})::int today
      from orders`),
    q<Record<string, number>>(sql`
      select count(*)::int total,
             count(*) filter (where status = 'active' and (expires_at is null or expires_at > now()))::int active,
             count(*) filter (where status = 'active' and expires_at <= now())::int pending,
             count(*) filter (where status = 'suspended')::int banned,
             count(*) filter (where status = 'active' and (expires_at is null or expires_at > now()) and plan = 'monthly')::int monthly,
             count(*) filter (where status = 'active' and (expires_at is null or expires_at > now()) and plan = 'lifetime')::int lifetime,
             count(*) filter (where status = 'active' and (expires_at is null or expires_at > now()) and plan = 'trial')::int trial
      from licenses where product = ${P}`),
    q<Record<string, number>>(sql`
      with u as (
        select u.id, u.last_seen_at, u.created_at,
               exists (select 1 from licenses l where l.user_id = u.id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())) active,
               exists (select 1 from licenses l where l.user_id = u.id and l.status = 'suspended') banned
        from users u
      )
      select count(*)::int total, count(*) filter (where active)::int active, count(*) filter (where not active and not banned)::int pending,
             count(*) filter (where banned and not active)::int banned, count(*) filter (where last_seen_at > now() - interval '5 minutes')::int online,
             count(*) filter (where created_at > now() - interval '7 days')::int week,
             (select count(*) from users where email like '%@sem-email.invalid')::int imported
      from u`),
    q<Record<string, number>>(sql`
      select count(distinct visitor_id)::int total,
             count(distinct visitor_id) filter (where created_at >= ${brDay} - interval '1 day' and created_at < ${brDay})::int y,
             count(distinct visitor_id) filter (where created_at >= ${brDay})::int d,
             count(distinct visitor_id) filter (where created_at >= ${brWeek})::int w,
             count(distinct visitor_id) filter (where created_at >= ${brMonth})::int m,
             (select count(*)::int from site_visitors where last_seen > now() - interval '2 minutes') online,
             -- cliente que está no site E no painel ao mesmo tempo (não contar 2x no "Total online")
             (select count(distinct v.user_id)::int from site_visitors v join users u on u.id = v.user_id
               where v.last_seen > now() - interval '2 minutes' and u.last_seen_at > now() - interval '5 minutes') both_on
      from site_pageviews`),
    opsOf(null),
    opsOf("robot"),
    opsOf("conn"),
    q<Record<string, number>>(sql`
      select
        coalesce(sum(result_pips) filter (where closed_at >= ${uDay} - interval '1 day' and closed_at < ${uDay}), 0)::float8 y_v, count(*) filter (where closed_at >= ${uDay} - interval '1 day' and closed_at < ${uDay})::int y_n, count(*) filter (where closed_at >= ${uDay} - interval '1 day' and closed_at < ${uDay} and result_pips > 0)::int y_w,
        coalesce(sum(result_pips) filter (where closed_at >= ${uDay}), 0)::float8 d_v, count(*) filter (where closed_at >= ${uDay})::int d_n, count(*) filter (where closed_at >= ${uDay} and result_pips > 0)::int d_w,
        coalesce(sum(result_pips) filter (where closed_at >= ${uWeek}), 0)::float8 w_v, count(*) filter (where closed_at >= ${uWeek})::int w_n, count(*) filter (where closed_at >= ${uWeek} and result_pips > 0)::int w_w,
        coalesce(sum(result_pips) filter (where closed_at >= ${uMonth}), 0)::float8 m_v, count(*) filter (where closed_at >= ${uMonth})::int m_n, count(*) filter (where closed_at >= ${uMonth} and result_pips > 0)::int m_w,
        (select count(*)::int from signals where closed_at is null and status <> 'cancelled') running
      from signals where result_pips is not null and status <> 'cancelled' and closed_at > now() - interval '40 days' and ${NOT_TEST}`),
    q<{ k: string; v: number; n: number }>(sql`
      select ${revHourly ? sql`to_char(date_trunc('hour', paid_at at time zone ${TZ}), 'YYYY-MM-DD"T"HH24')` : sql`to_char(paid_at at time zone ${TZ}, 'YYYY-MM-DD')`} k,
             sum(amount_usd)::float8 v, count(*)::int n
      from orders where status = 'paid' and paid_at > now() - ${sql.raw(`interval '${revSpan}'`)} group by 1`),
    q<{ k: string; v: number; n: number; w: number }>(sql`${tradesCte(resDays)}
      select ${resHourly ? sql`to_char(date_trunc('hour', close_at at time zone 'UTC'), 'YYYY-MM-DD"T"HH24')` : sql`to_char(close_at at time zone 'UTC', 'YYYY-MM-DD')`} k,
             sum(net)::float8 v, count(*)::int n, count(*) filter (where net > 0)::int w
      from t where close_at > now() - ${sql.raw(`interval '${resSpan}'`)} ${scope === "real" ? sql`and not demo` : scope === "demo" ? sql`and demo` : sql``}
      group by 1`),
    // pares nas últimas 24 h (robô + sinais), no filtro escolhido
    q<{ symbol: string; n: number; w: number; net: number }>(sql`${tradesCte(2)}
      select symbol, count(*)::int n, count(*) filter (where net > 0)::int w, sum(net)::float8 net
      from t where close_at > now() - interval '24 hours' ${scope === "real" ? sql`and not demo` : scope === "demo" ? sql`and demo` : sql``}
      group by 1 order by sum(net) desc`),
  ]);

  const r4 = (o: Record<string, string | number> | undefined, p: string): Range => ({ n: n(o?.[`${p}_n`]), v: n(o?.[`${p}_v`]), w: n(o?.[`${p}_w`]) });
  return {
    sales: { y: r4(sales, "y"), d: r4(sales, "d"), w: r4(sales, "w"), m: r4(sales, "m") },
    orders: { total: n(orders?.total), pending: n(orders?.pending), paid: n(orders?.paid), cancelled: n(orders?.cancelled), today: n(orders?.today) },
    licenses: { total: n(lic?.total), active: n(lic?.active), pending: n(lic?.pending), banned: n(lic?.banned), monthly: n(lic?.monthly), lifetime: n(lic?.lifetime), trial: n(lic?.trial) },
    clients: { total: n(cli?.total), active: n(cli?.active), pending: n(cli?.pending), banned: n(cli?.banned), online: n(cli?.online), week: n(cli?.week), imported: n(cli?.imported) },
    visits: { total: n(vis?.total), y: n(vis?.y), d: n(vis?.d), w: n(vis?.w), m: n(vis?.m), online: n(vis?.online), both: n(vis?.both_on) },
    ops: { y: r4(ops, "y"), d: r4(ops, "d"), w: r4(ops, "w"), m: r4(ops, "m"), accountsToday: n(ops?.d_acc) },
    robot: { y: r4(opsRobot, "y"), d: r4(opsRobot, "d"), w: r4(opsRobot, "w"), m: r4(opsRobot, "m"), accountsToday: n(opsRobot?.d_acc) },
    conn: { y: r4(opsConn, "y"), d: r4(opsConn, "d"), w: r4(opsConn, "w"), m: r4(opsConn, "m"), accountsToday: n(opsConn?.d_acc) },
    signals: { y: r4(sig, "y"), d: r4(sig, "d"), w: r4(sig, "w"), m: r4(sig, "m"), running: n(sig?.running) },
    revenue: series(revPeriod, revRows.map((r) => ({ k: r.k, v: n(r.v), n: n(r.n) })), "br"),
    results: series(resPeriod, resRows.map((r) => ({ k: r.k, v: n(r.v), n: n(r.n), w: n(r.w) })), "utc"),
    pairs: pairs.map((p) => ({ symbol: p.symbol, n: n(p.n), w: n(p.w), net: n(p.net) })),
  };
}

// 2026-12-05: minigráfico de 7 dias de cada pilha do Centro de Comando (um número por dia, do mais velho pro de hoje).
// Vendas/pedidos/licenças/clientes/visitas/cliques/IA no dia de Brasília; robô, Connector e sala no dia UTC (igual aos robôs).
export async function adminSparks(scope: Scope): Promise<Record<string, number[]>> {
  const br = sql`(select generate_series((now() at time zone ${TZ})::date - 6, (now() at time zone ${TZ})::date, interval '1 day')::date d) gs`;
  const ut = sql`(select generate_series((now() at time zone 'UTC')::date - 6, (now() at time zone 'UTC')::date, interval '1 day')::date d) gs`;
  const daily = async (days: SQL, valueSql: SQL) => {
    const rows = await db().execute<{ v: number }>(sql`select coalesce((${valueSql}), 0)::float8 v from ${days} order by d`);
    return rows.map((r) => n(r.v));
  };
  const brDayOf = (col: SQL) => sql`(${col} at time zone ${TZ})::date = d`;
  const scopeAnd = scope === "real" ? sql`and not demo` : scope === "demo" ? sql`and demo` : sql``;
  const tradesDay = (src: "robot" | "conn") =>
    daily(ut, sql`select sum(net) from (${tradesCte(8)} select * from t) x where src = ${src} and (close_at at time zone 'UTC')::date = d ${scopeAnd}`);
  const [sales, orders, licenses, clients, visits, robot, conn, room, clicks, ai] = await Promise.all([
    daily(br, sql`select sum(amount_usd) from orders where status = 'paid' and ${brDayOf(sql`paid_at`)}`),
    daily(br, sql`select count(*) from orders where ${brDayOf(sql`created_at`)}`),
    daily(br, sql`select count(*) from licenses where product = ${P} and ${brDayOf(sql`created_at`)}`),
    daily(br, sql`select count(*) from users where ${brDayOf(sql`created_at`)}`),
    daily(br, sql`select count(distinct visitor_id) from site_pageviews where ${brDayOf(sql`created_at`)}`),
    tradesDay("robot"),
    tradesDay("conn"),
    daily(ut, sql`select sum(result_pips) from signals where status <> 'cancelled' and result_pips is not null and ${NOT_TEST} and (closed_at at time zone 'UTC')::date = d`),
    daily(br, sql`select count(*) from affiliate_clicks where ${brDayOf(sql`created_at`)}`),
    daily(br, sql`select sum(cost_usd) from ai_usage where ${brDayOf(sql`created_at`)}`),
  ]);
  return { sales, orders, licenses, clients, visits, robot, conn, room, referral: clicks, system: ai };
}
