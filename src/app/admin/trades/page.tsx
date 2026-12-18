import Link from "next/link";
import { cookies } from "next/headers";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { Panel } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { CookieChoice } from "@/components/admin/CookieChoice";
import { DayBars } from "@/components/admin/DayBars";
import { SCOPE_COOKIE, parseScope } from "@/lib/admin-kpis";
import { BROKER_REF_OFFSET_H, CAL_LABEL, CAL_LOOKBACK_DAYS, brokerDate, brokerNowDate, brokerTs, calHourly, calKeys, inCal, parseCal, type CalPeriod } from "@/lib/admin-period";
import { slotKeyOfOffset } from "@/lib/robot-options";

// OPERAÇÕES AO VIVO (admin) - v2 de 2026-12-03 (Alesson: "está completamente desatualizada").
// Junta o robô (robot_trades / open_positions, com a estratégia E1/E2/E3/Notícias da conta) e o Ai X Signals
// (connector_trades / connector_open, com o nº do sinal). Filtros: contas reais/demo/tudo (o mesmo do admin inteiro),
// origem e período - todos salvos; par e conta pelo endereço (toque num par/conta pra filtrar). Atualiza a cada 30 s.

type Props = { searchParams: Promise<{ s?: string; l?: string }> };
export const dynamic = "force-dynamic";

const PERIOD_COOKIE = "aix_adm_trp";
const SRC_COOKIE = "aix_adm_trs";
// 18/12 (Alesson): calendário DA CORRETORA de cada conta (Hoje / Ontem / Semana desde segunda / Mês desde o dia 1), igual ao painel do
// cliente - antes era janela móvel (24h/48h/72h/7/30 dias) e o número não batia com o da conta.
const PERIODS = CAL_LABEL;
type Period = CalPeriod;
const SOURCES = { all: "Robô + sinais", robot: "Só robô", sig: "Só Ai X Signals" } as const;
type Source = keyof typeof SOURCES;

const usd = (v: number, signed = true) =>
  `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}$${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
const n = (v: unknown) => Number(v ?? 0) || 0;
const hm = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const dur = (a: string, b: string) => {
  const m = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${Math.round(m / 1440)} d`;
};
const stratNo = (slot: number | null) => Number(slotKeyOfOffset(slot ?? 0) ?? (slot ?? 0) + 1);   // v8: estratégias 11-50 = base+12..51
const stratName = (src: string, slot: number | null, sig: number | null) =>
  src === "sig" ? (sig ? `Sinal #${sig}` : "Ai X Signals") : slot === 9 ? "Notícias" : slot === 11 ? "Price Action" : `Estratégia ${stratNo(slot)}`;
const stratBadge = (src: string, slot: number | null) =>
  src === "sig" ? { t: "SINAIS", c: "bg-sky-400/15 text-sky-300" } : slot === 9 ? { t: "NOTÍCIAS", c: "bg-violet-400/15 text-violet-300" } : slot === 11 ? { t: "PA", c: "bg-amber-300/15 text-amber-200" } : { t: `E${stratNo(slot)}`, c: "bg-brand-accent/15 text-brand-accent" };

export default async function AdminTrades({ searchParams }: Props) {
  const sp = await searchParams;
  const jar = await cookies();
  const scope = parseScope(jar.get(SCOPE_COOKIE)?.value);
  const pRaw = jar.get(PERIOD_COOKIE)?.value ?? "";
  const period: Period = parseCal(pRaw, "today");
  const sRaw = jar.get(SRC_COOKIE)?.value ?? "";
  const source: Source = sRaw in SOURCES ? (sRaw as Source) : "all";
  const sym = sp.s && /^[A-Z0-9.]{2,16}$/.test(sp.s) ? sp.s : null;
  const login = sp.l && /^\d{3,12}$/.test(sp.l) ? sp.l : null;
  const P = PRODUCT.slug;
  const hourly = calHourly(period);
  const DEMO = sql`(coalesce(s.server, '') ~* '(demo|trial|contest)')`;

  // todas as operações fechadas no período (robô + sinais), com a marca demo/real pelo servidor da conta
  const trades = sql`
    with t as (
      select 'robot'::text src, r.login, r.symbol, r.side, r.lots::float8 lots, r.net::float8 net, r.open_at, r.close_at, r.slot, null::int sig,
             r.mfe::float8 mfe, r.mae::float8 mae, ('r' || r.id)::text uid
      from robot_trades r where r.product = ${P} and r.close_at > now() - make_interval(days => ${CAL_LOOKBACK_DAYS})
      union all
      select 'sig', c.login, c.symbol, c.side, c.lots::float8, c.profit::float8, c.open_at, c.close_at, null, c.signal_id, null, null, ('c' || c.login || '-' || c.ticket)
      from connector_trades c where c.close_at > now() - make_interval(days => ${CAL_LOOKBACK_DAYS})
    ),
    x as (
      select t.*, ${DEMO} demo, ${brokerDate(sql`t.close_at`, sql`s.broker_gmt`)} bd, ${brokerNowDate(sql`s.broker_gmt`)} bn,
        to_char(date_trunc('hour', ${brokerTs(sql`t.close_at`, sql`s.broker_gmt`)}), 'YYYY-MM-DD"T"HH24') bh
      from t left join account_stats s on s.product = ${P} and s.login = t.login
    )`;
  const filters: SQL[] = [inCal(period, sql`bd`, sql`bn`)];
  if (scope === "real") filters.push(sql`not demo`);
  if (scope === "demo") filters.push(sql`demo`);
  if (source !== "all") filters.push(sql`src = ${source}`);
  if (sym) filters.push(sql`symbol = ${sym}`);
  if (login) filters.push(sql`login = ${login}`);
  const where = filters.length ? sql`where ${sql.join(filters, sql` and `)}` : sql``;
  const bucket = hourly ? sql`bh` : sql`to_char(bd, 'YYYY-MM-DD')`;

  // abertas agora (robô + sinais)
  const openFilters: SQL[] = [];
  if (scope === "real") openFilters.push(sql`not demo`);
  if (scope === "demo") openFilters.push(sql`demo`);
  if (source !== "all") openFilters.push(sql`src = ${source}`);
  if (sym) openFilters.push(sql`symbol like ${sym + "%"}`);
  if (login) openFilters.push(sql`login = ${login}`);
  const openWhere = openFilters.length ? sql`where ${sql.join(openFilters, sql` and `)}` : sql``;

  const [[sum], byStrat, bySym, byAcc, last, bars, open] = await Promise.all([
    db().execute<{ n: number; w: number; net: number; gw: number; gl: number; best: number; worst: number; acc: number; lots: number }>(sql`${trades}
      select count(*)::int n, count(*) filter (where net > 0)::int w, coalesce(sum(net),0)::float8 net,
             coalesce(sum(net) filter (where net > 0),0)::float8 gw, coalesce(-sum(net) filter (where net < 0),0)::float8 gl,
             coalesce(max(net),0)::float8 best, coalesce(min(net),0)::float8 worst, count(distinct login)::int acc, coalesce(sum(lots),0)::float8 lots
      from x ${where}`),
    db().execute<{ src: string; slot: number | null; n: number; w: number; net: number; gw: number; gl: number; acc: number }>(sql`${trades}
      select src, case when src = 'sig' then null else coalesce(slot, 0) end slot, count(*)::int n, count(*) filter (where net > 0)::int w,
             sum(net)::float8 net, coalesce(sum(net) filter (where net > 0),0)::float8 gw, coalesce(-sum(net) filter (where net < 0),0)::float8 gl,
             count(distinct login)::int acc
      from x ${where} group by 1, 2 order by 1, 2`),
    db().execute<{ symbol: string; n: number; w: number; net: number; gw: number; gl: number }>(sql`${trades}
      select symbol, count(*)::int n, count(*) filter (where net > 0)::int w, sum(net)::float8 net,
             coalesce(sum(net) filter (where net > 0),0)::float8 gw, coalesce(-sum(net) filter (where net < 0),0)::float8 gl
      from x ${where} group by 1 order by sum(net) desc`),
    db().execute<{ login: string; demo: boolean; n: number; w: number; net: number; robot: number; sig: number }>(sql`${trades}
      select login, bool_or(demo) demo, count(*)::int n, count(*) filter (where net > 0)::int w, sum(net)::float8 net,
             count(*) filter (where src = 'robot')::int robot, count(*) filter (where src = 'sig')::int sig
      from x ${where} group by 1 order by sum(net) desc limit 60`),
    db().execute<{ uid: string; src: string; login: string; symbol: string; side: number; lots: number; net: number; open_at: string; close_at: string; demo: boolean; mfe: number | null; mae: number | null; slot: number | null; sig: number | null }>(sql`${trades}
      select uid, src, login, symbol, side, lots, net, open_at::text, close_at::text, demo, mfe, mae, slot, sig
      from x ${where} order by close_at desc limit 150`),
    db().execute<{ d: string; v: number; n: number; w: number }>(sql`${trades}
      select ${bucket} d, sum(net)::float8 v, count(*)::int n, count(*) filter (where net > 0)::int w from x ${where} group by 1 order by 1`),
    db().execute<{ src: string; login: string; symbol: string; side: number; lots: number; profit: number; open_at: string; sl: number | null; tp: number | null; slot: number | null; sig: number | null; demo: boolean }>(sql`
      with o as (
        select 'robot'::text src, p.login, p.symbol, p.side, p.lots::float8 lots, p.profit::float8 profit, p.open_at, p.sl::float8 sl, p.tp::float8 tp, p.slot, null::int sig
        from open_positions p where p.product = ${P} and p.updated_at > now() - interval '10 minutes'
        union all
        select 'sig', c.login, c.symbol, c.side, c.lots::float8, c.profit::float8, c.open_at, c.sl::float8, c.tp::float8, null, c.signal_id
        from connector_open c where c.updated_at > now() - interval '3 minutes'
      ),
      y as (select o.*, ${DEMO} demo from o left join account_stats s on s.product = ${P} and s.login = o.login)
      select src, login, symbol, side, lots, profit, open_at::text, sl, tp, slot, sig, demo from y ${openWhere} order by open_at desc limit 150`),
  ]);

  // email do dono de cada conta (pra saber de quem é)
  const logins = [...new Set([...byAcc.map((r) => r.login), ...open.map((o) => o.login)])];
  const owners = logins.length
    ? await db().execute<{ login: string; email: string }>(sql`
        select distinct on (la.login) la.login, u.email from license_accounts la
        join licenses l on l.id = la.license_id join users u on u.id = l.user_id
        where la.product = ${P} and la.login in (${sql.join(logins.map((x) => sql`${x}`), sql`, `)})`)
    : [];
  const ownerOf = new Map(owners.map((o) => [o.login, o.email]));

  // barras com os buracos preenchidos (hora a hora em Hoje/Ontem, dia a dia em Semana/Mês)
  const filled: { d: string; v: number; n: number; w: number }[] = [];
  {
    const byKey = new Map(bars.map((b) => [b.d, b]));
    for (const key of calKeys(period, BROKER_REF_OFFSET_H)) {
      const b = byKey.get(key);
      filled.push({ d: key, v: b ? n(b.v) : 0, n: b ? n(b.n) : 0, w: b ? n(b.w) : 0 });
    }
  }


  const pf = n(sum?.gl) > 0 ? n(sum?.gw) / n(sum?.gl) : null;
  const openFloat = open.reduce((s, o) => s + n(o.profit), 0);
  const scopeName = scope === "real" ? "contas reais" : scope === "demo" ? "contas demo" : "todas as contas";
  const href = (patch: Partial<Record<"s" | "l", string | null>>) => {
    const q = new URLSearchParams();
    const v = { s: sym, l: login, ...patch };
    if (v.s) q.set("s", v.s);
    if (v.l) q.set("l", v.l);
    const qs = q.toString();
    return `/admin/trades${qs ? `?${qs}` : ""}`;
  };
  const acct = (l: string, demo: boolean) => (
    <span className="whitespace-nowrap">
      <Link href={href({ l })} className="font-mono font-semibold hover:text-brand-accent">
        {l}
      </Link>
      <span className={`ml-1 rounded px-1 text-[9px] font-bold uppercase ${demo ? "bg-amber-400/15 text-amber-300" : "bg-brand-accent/15 text-brand-accent"}`}>{demo ? "demo" : "real"}</span>
      {ownerOf.get(l) && <span className="block max-w-[13rem] truncate text-[11px] text-brand-ink-dim">{ownerOf.get(l)}</span>}
    </span>
  );

  const cards = [
    { label: "Operações", value: String(n(sum?.n)), sub: `${n(sum?.acc)} conta(s) · ${n(sum?.lots).toFixed(2)} lotes` },
    { label: "No lucro", value: n(sum?.n) ? `${Math.round((n(sum?.w) / n(sum?.n)) * 100)}%` : "-", sub: `${n(sum?.w)} de ${n(sum?.n)}` },
    { label: "Fator de lucro", value: pf == null ? (n(sum?.gw) > 0 ? "∞" : "-") : pf.toFixed(2), sub: `ganhos ${usd(n(sum?.gw), false)} · perdas ${usd(n(sum?.gl), false)}` },
    { label: "Resultado", value: usd(n(sum?.net)), tone: tone(n(sum?.net)), sub: `melhor ${usd(n(sum?.best))} · pior ${usd(n(sum?.worst))}` },
    { label: "Abertas agora", value: String(open.length), sub: `flutuante ${usd(openFloat)}`, tone: open.length ? tone(openFloat) : undefined },
  ];

  return (
    <div>
      <AdminTop
        icon="live"
        eyebrow="Ao vivo"
        scope
        title="Operações ao vivo"
        description="Todas as operações das contas dos clientes - robô Ai X PULSE RS (por estratégia) e Ai X Signals (Connector). Atualiza sozinho a cada 30 segundos."
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <CookieChoice name={PERIOD_COOKIE} value={period} options={(Object.keys(PERIODS) as Period[]).map((v) => ({ v, label: PERIODS[v] }))} />
        <CookieChoice name={SRC_COOKIE} value={source} options={(Object.keys(SOURCES) as Source[]).map((v) => ({ v, label: SOURCES[v] }))} />
        {(sym || login) && (
          <Link href={href({ s: null, l: null })} className="rounded-full bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200">
            {sym && `Par ${sym}`} {login && `Conta ${login}`} ✕ limpar
          </Link>
        )}
        <span className="text-xs text-brand-ink-dim">
          {scopeName} · {SOURCES[source].toLowerCase()} · {PERIODS[period].toLowerCase()} (dia da corretora de cada conta)
        </span>
      </div>

      <div className="stagger mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums ${c.tone ?? "text-chrome"}`}>{c.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title={`Resultado ${hourly ? "hora a hora" : "dia a dia"} · ${usd(n(sum?.net))}`}>
          <DayBars bars={filled} mode="net" height={170} />
        </Panel>
        <Panel title="Por estratégia">
          {byStrat.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhuma operação fechada no período.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {byStrat.map((r) => {
                const b = stratBadge(r.src, r.slot);
                const pf2 = n(r.gl) > 0 ? n(r.gw) / n(r.gl) : null;
                return (
                  <li key={`${r.src}-${r.slot}`} className="rounded-xl border border-brand-hairline bg-brand-bg/40 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-brand-ink">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${b.c}`}>{b.t}</span>
                        {stratName(r.src, r.slot, null)}
                      </span>
                      <span className={`font-mono text-sm font-bold ${tone(n(r.net))}`}>{usd(n(r.net))}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-brand-ink-dim">
                      {r.n} op. · {Math.round((r.w / r.n) * 100)}% no lucro · fator {pf2 == null ? "∞" : pf2.toFixed(2)} · {r.acc} conta(s)
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title={`Abertas agora · ${open.length} · flutuante ${usd(openFloat)}`} className="mb-6">
        {open.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhuma ordem aberta agora{scope !== "all" ? ` nas ${scopeName}` : ""}.</p>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Conta</th>
                  <th className="px-2 pb-2">Par</th>
                  <th className="px-2 pb-2">Origem</th>
                  <th className="px-2 pb-2">Lado</th>
                  <th className="px-2 pb-2 text-right">Lote</th>
                  <th className="px-2 pb-2 text-right">Stop / alvo</th>
                  <th className="px-2 pb-2 text-right">Aberta há</th>
                  <th className="px-2 pb-2 text-right">Flutuante</th>
                </tr>
              </thead>
              <tbody>
                {open.map((o, i) => {
                  const b = stratBadge(o.src, o.slot);
                  return (
                    <tr key={i} className="border-t border-brand-hairline/60 align-top">
                      <td className="px-2 py-1.5">{acct(o.login, o.demo)}</td>
                      <td className="px-2 py-1.5">
                        <Link href={href({ s: o.symbol })} className="font-mono font-semibold hover:text-brand-accent">
                          {o.symbol}
                        </Link>
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${b.c}`}>{b.t}</span>
                        {o.sig ? <span className="ml-1 text-[11px] text-brand-ink-dim">#{o.sig}</span> : null}
                      </td>
                      <td className={`px-2 py-1.5 font-semibold ${o.side === 0 ? "text-brand-accent" : "text-red-300"}`}>{o.side === 0 ? "Compra" : "Venda"}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{n(o.lots).toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-right font-mono text-[11px] text-brand-ink-dim">
                        {n(o.sl) > 0 ? n(o.sl) : "-"} / {n(o.tp) > 0 ? n(o.tp) : "-"}
                      </td>
                      <td className="px-2 py-1.5 text-right text-xs text-brand-ink-dim">{dur(o.open_at, new Date().toISOString())}</td>
                      <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(o.profit))}`}>{usd(n(o.profit))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="mb-6 grid gap-4 xl:grid-cols-2">
        <Panel title={`Por par · ${bySym.length}`}>
          <div className="-mx-2 max-h-[26rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-brand-surface text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Par</th>
                  <th className="px-2 pb-2 text-right">Op.</th>
                  <th className="px-2 pb-2 text-right">Lucro</th>
                  <th className="px-2 pb-2 text-right">Fator</th>
                  <th className="px-2 pb-2 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {bySym.map((r) => (
                  <tr key={r.symbol} className="border-t border-brand-hairline/60">
                    <td className="px-2 py-1.5">
                      <Link href={href({ s: r.symbol })} className="font-mono font-semibold hover:text-brand-accent">
                        {r.symbol}
                      </Link>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">{r.n}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{Math.round((r.w / r.n) * 100)}%</td>
                    <td className="px-2 py-1.5 text-right font-mono">{n(r.gl) > 0 ? (n(r.gw) / n(r.gl)).toFixed(2) : "∞"}</td>
                    <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(r.net))}`}>{usd(n(r.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title={`Por conta · ${byAcc.length}`}>
          <div className="-mx-2 max-h-[26rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-brand-surface text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Conta</th>
                  <th className="px-2 pb-2 text-right">Robô / sinais</th>
                  <th className="px-2 pb-2 text-right">Lucro</th>
                  <th className="px-2 pb-2 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {byAcc.map((r) => (
                  <tr key={r.login} className="border-t border-brand-hairline/60 align-top">
                    <td className="px-2 py-1.5">
                      {acct(r.login, r.demo)}
                      <Link href={`/admin/accounts/${r.login}`} className="text-[11px] text-brand-ink-dim hover:text-brand-accent">
                        abrir a conta ↗
                      </Link>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-xs">
                      {r.robot} / {r.sig}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">{Math.round((r.w / r.n) * 100)}%</td>
                    <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(r.net))}`}>{usd(n(r.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel title={`Últimas operações fechadas · ${last.length}`}>
        {last.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhuma operação fechada no período.</p>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Fechou</th>
                  <th className="px-2 pb-2">Conta</th>
                  <th className="px-2 pb-2">Par</th>
                  <th className="px-2 pb-2">Origem</th>
                  <th className="px-2 pb-2">Lado</th>
                  <th className="px-2 pb-2 text-right">Lote</th>
                  <th className="px-2 pb-2 text-right">Duração</th>
                  <th className="px-2 pb-2 text-right">Melhor/pior</th>
                  <th className="px-2 pb-2 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {last.map((t) => {
                  const b = stratBadge(t.src, t.slot);
                  return (
                    <tr key={t.uid} className="border-t border-brand-hairline/60 align-top">
                      <td className="px-2 py-1.5 text-xs text-brand-ink-dim">{hm(t.close_at)}</td>
                      <td className="px-2 py-1.5">{acct(t.login, t.demo)}</td>
                      <td className="px-2 py-1.5">
                        <Link href={href({ s: t.symbol })} className="font-mono font-semibold hover:text-brand-accent">
                          {t.symbol}
                        </Link>
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${b.c}`}>{b.t}</span>
                        {t.sig ? <span className="ml-1 text-[11px] text-brand-ink-dim">#{t.sig}</span> : null}
                      </td>
                      <td className={`px-2 py-1.5 font-semibold ${t.side === 0 ? "text-brand-accent" : "text-red-300"}`}>{t.side === 0 ? "Compra" : "Venda"}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{n(t.lots).toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-right text-xs text-brand-ink-dim">{dur(t.open_at, t.close_at)}</td>
                      <td className="px-2 py-1.5 text-right font-mono text-[11px] text-brand-ink-dim">{t.mfe != null ? `${usd(n(t.mfe))} / ${usd(n(t.mae))}` : "-"}</td>
                      <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(t.net))}`}>{usd(n(t.net))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
