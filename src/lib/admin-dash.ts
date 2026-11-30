import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";

// Centro de Comando do admin (2026-11-30): tudo o que acontece no site e nos robôs dos clientes num lugar só.
// Dias de vendas no fuso de Brasília; operações por dia em UTC (igual ao calendário dos robôs).

const TZ = "America/Sao_Paulo";
const P = PRODUCT.slug;
const n = (v: unknown) => Number(v ?? 0) || 0;
const DEMO = sql`(coalesce(s.server, '') ~* '(demo|trial|contest)')`;

export type DayBar = { d: string; v: number; n?: number; w?: number };
export type LiveRobot = {
  login: string;
  email: string | null;
  company: string | null;
  demo: boolean;
  version: string | null;
  balance: number;
  equity: number;
  today: number;
  dayStart: number;
  open: number;
  currency: string | null;
  tradeAllowed: boolean;
  reportedAt: string;
};

export async function commandCenter() {
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db().execute<T>(s);
  const [
    revDays,
    [rev],
    lic,
    [users],
    tradeDays,
    [today],
    robots,
    pairs,
    versions,
    [sys],
    [counts],
  ] = await Promise.all([
    q<{ d: string; v: string; n: number }>(sql`
      select to_char(paid_at at time zone ${TZ}, 'YYYY-MM-DD') d, sum(amount_usd)::text v, count(*)::int n
      from orders where status = 'paid' and paid_at > now() - interval '31 days' group by 1 order by 1`),
    q<{ rev_today: string; rev_month: string; rev_prev: string; month_n: number }>(sql`
      select
        coalesce(sum(amount_usd) filter (where (paid_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date), 0)::text as rev_today,
        coalesce(sum(amount_usd) filter (where date_trunc('month', paid_at at time zone ${TZ}) = date_trunc('month', now() at time zone ${TZ})), 0)::text as rev_month,
        coalesce(sum(amount_usd) filter (where date_trunc('month', paid_at at time zone ${TZ}) = date_trunc('month', now() at time zone ${TZ}) - interval '1 month'
                                           and extract(day from paid_at at time zone ${TZ}) <= extract(day from now() at time zone ${TZ})), 0)::text as rev_prev,
        count(*) filter (where date_trunc('month', paid_at at time zone ${TZ}) = date_trunc('month', now() at time zone ${TZ}))::int as month_n
      from orders where status = 'paid' and paid_at > now() - interval '70 days'`),
    q<{ plan: string; n: number }>(sql`
      select plan, count(*)::int n from licenses
      where product = ${P} and status = 'active' and (expires_at is null or expires_at > now()) group by plan`),
    q<{ total: number; week: number; online: number }>(sql`
      select count(*)::int total,
             count(*) filter (where created_at > now() - interval '7 days')::int week,
             count(*) filter (where last_seen_at > now() - interval '5 minutes')::int online
      from users where email not like '%@sem-email.invalid'`),
    q<{ d: string; n: number; w: number; net: string; real_net: string }>(sql`
      select to_char(t.close_at at time zone 'UTC', 'YYYY-MM-DD') d, count(*)::int n, count(*) filter (where t.net > 0)::int w,
             sum(t.net)::text net, coalesce(sum(t.net) filter (where not ${DEMO}), 0)::text real_net
      from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
      where t.product = ${P} and t.close_at > now() - interval '14 days' group by 1 order by 1`),
    q<{ n: number; w: number; net: string; gross_win: string; gross_loss: string; real_n: number; real_net: string; accounts: number }>(sql`
      select count(*)::int n, count(*) filter (where t.net > 0)::int w, coalesce(sum(t.net), 0)::text net,
             coalesce(sum(t.net) filter (where t.net > 0), 0)::text gross_win, coalesce(-sum(t.net) filter (where t.net < 0), 0)::text gross_loss,
             count(*) filter (where not ${DEMO})::int real_n, coalesce(sum(t.net) filter (where not ${DEMO}), 0)::text real_net,
             count(distinct t.login)::int accounts
      from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
      where t.product = ${P} and t.close_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'`),
    q<{ login: string; email: string | null; company: string | null; demo: boolean; ea_version: string | null; balance: string; equity: string; result_today: string; balance_day_start: string; open_orders: number; currency: string | null; trade_allowed: boolean; reported_at: string }>(sql`
      select s.login, (select u.email from license_accounts la join licenses l on l.id = la.license_id join users u on u.id = l.user_id
                        where la.product = s.product and la.login = s.login limit 1) email,
             s.company, ${DEMO} demo, s.ea_version, s.balance::text, s.equity::text, s.result_today::text, s.balance_day_start::text,
             s.open_orders, s.currency, s.trade_allowed, s.reported_at::text
      from account_stats s where s.product = ${P} and s.reported_at > now() - interval '15 minutes'
      order by s.result_today desc limit 40`),
    q<{ symbol: string; n: number; w: number; net: string }>(sql`
      select symbol, count(*)::int n, count(*) filter (where net > 0)::int w, sum(net)::text net
      from robot_trades where product = ${P} and close_at > now() - interval '24 hours' group by 1 order by sum(net) desc`),
    q<{ v: string; n: number }>(sql`
      select coalesce(ea_version, '?') v, count(*)::int n from account_stats
      where product = ${P} and reported_at > now() - interval '24 hours' group by 1 order by 2 desc`),
    q<{ snap_at: string | null; bias_24h: number; bias_tokens: string; reviews_24h: number }>(sql`
      select (select max(updated_at)::text from market_snapshots) snap_at,
             (select count(*)::int from market_bias where created_at > now() - interval '24 hours') bias_24h,
             (select coalesce(sum(coalesce(input_tokens,0) + coalesce(output_tokens,0)), 0)::text from market_bias where created_at > now() - interval '30 days') bias_tokens,
             (select count(*)::int from trade_reviews where created_at > now() - interval '24 hours') reviews_24h`),
    q<{ push: number; alerts: number; strategies: number; accounts_total: number; visitors_online: number; visitors_today: number }>(sql`
      select (select count(*)::int from push_subscriptions) push,
             (select count(*)::int from site_visitors where last_seen > now() - interval '2 minutes') visitors_online,
             (select count(distinct visitor_id)::int from site_pageviews where created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') visitors_today,
             (select count(*)::int from price_alerts where triggered_at is null) alerts,
             (select count(*)::int from robot_strategies) strategies,
             (select count(*)::int from license_accounts where product = ${P}) accounts_total`),
  ]);

  // 30 dias de vendas, com os dias sem venda zerados
  const revMap = new Map(revDays.map((r) => [r.d, r]));
  const revenueDays: DayBar[] = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86_400_000).toLocaleDateString("en-CA", { timeZone: TZ });
    const r = revMap.get(d);
    return { d, v: n(r?.v), n: n(r?.n) };
  });
  const tdMap = new Map(tradeDays.map((r) => [r.d, r]));
  const tradeDaysList: DayBar[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10);
    const r = tdMap.get(d);
    return { d, v: n(r?.net), n: n(r?.n), w: n(r?.w) };
  });
  const licByPlan = Object.fromEntries(lic.map((l) => [l.plan, n(l.n)])) as Record<string, number>;

  return {
    revenue: { today: n(rev?.rev_today), month: n(rev?.rev_month), prev: n(rev?.rev_prev), monthOrders: n(rev?.month_n), days: revenueDays },
    licenses: { monthly: licByPlan.monthly ?? 0, lifetime: licByPlan.lifetime ?? 0, trial: licByPlan.trial ?? 0 },
    users: { total: n(users?.total), week: n(users?.week), online: n(users?.online) },
    trades: {
      days: tradeDaysList,
      today: {
        n: n(today?.n),
        w: n(today?.w),
        net: n(today?.net),
        pf: n(today?.gross_loss) > 0 ? n(today?.gross_win) / n(today?.gross_loss) : null,
        realN: n(today?.real_n),
        realNet: n(today?.real_net),
        accounts: n(today?.accounts),
      },
    },
    robots: robots.map(
      (r): LiveRobot => ({
        login: r.login,
        email: r.email,
        company: r.company,
        demo: Boolean(r.demo),
        version: r.ea_version,
        balance: n(r.balance),
        equity: n(r.equity),
        today: n(r.result_today),
        dayStart: n(r.balance_day_start),
        open: n(r.open_orders),
        currency: r.currency,
        tradeAllowed: Boolean(r.trade_allowed),
        reportedAt: r.reported_at,
      })
    ),
    pairs: pairs.map((p) => ({ symbol: p.symbol, n: n(p.n), w: n(p.w), net: n(p.net) })),
    versions: versions.map((v) => ({ v: v.v, n: n(v.n) })),
    system: {
      snapAt: sys?.snap_at ?? null,
      bias24h: n(sys?.bias_24h),
      biasTokens30d: n(sys?.bias_tokens),
      reviews24h: n(sys?.reviews_24h),
      push: n(counts?.push),
      alerts: n(counts?.alerts),
      strategies: n(counts?.strategies),
      accountsTotal: n(counts?.accounts_total),
      visitorsOnline: n(counts?.visitors_online),
      visitorsToday: n(counts?.visitors_today),
    },
  };
}

export type CommandCenter = Awaited<ReturnType<typeof commandCenter>>;
