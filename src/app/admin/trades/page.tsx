import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { PageHeader, Panel } from "@/components/admin/ui";
import { AutoRefresh } from "@/components/admin/AutoRefresh";

// OPERAÇÕES AO VIVO (admin, 2026-11-30): todas as operações de todas as contas que rodam o robô, com filtros,
// ordens abertas agora, resultado por par e por conta. Atualiza sozinho a cada 30 s.

type Props = { searchParams: Promise<{ p?: string; k?: string; s?: string; l?: string }> };
export const dynamic = "force-dynamic";

const PERIODS = { today: "Hoje (UTC)", "24h": "24 horas", "7d": "7 dias", "30d": "30 dias" } as const;
type Period = keyof typeof PERIODS;
const KINDS = { all: "Todas", real: "Só reais", demo: "Só demo" } as const;
type Kind = keyof typeof KINDS;

const usd = (v: number, signed = true) =>
  `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}$${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
const n = (v: unknown) => Number(v ?? 0) || 0;
const hm = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const dur = (a: string, b: string) => {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${Math.round(m / 1440)} d`;
};

export default async function AdminTrades({ searchParams }: Props) {
  const sp = await searchParams;
  const period: Period = sp.p && sp.p in PERIODS ? (sp.p as Period) : "24h";
  const kind: Kind = sp.k && sp.k in KINDS ? (sp.k as Kind) : "all";
  const sym = sp.s && /^[A-Z0-9.]{3,12}$/.test(sp.s) ? sp.s : null;
  const login = sp.l && /^\d{3,12}$/.test(sp.l) ? sp.l : null;
  const P = PRODUCT.slug;
  const DEMO = sql`(coalesce(s.server, '') ~* '(demo|trial|contest)')`;
  const since =
    period === "today" ? sql`date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'` : period === "24h" ? sql`now() - interval '24 hours'` : period === "7d" ? sql`now() - interval '7 days'` : sql`now() - interval '30 days'`;
  const where = sql`t.product = ${P} and t.close_at >= ${since}
    ${kind === "real" ? sql`and not ${DEMO}` : kind === "demo" ? sql`and ${DEMO}` : sql``}
    ${sym ? sql`and t.symbol = ${sym}` : sql``}
    ${login ? sql`and t.login = ${login}` : sql``}`;
  const base = sql`from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login where ${where}`;

  const [[sum], bySym, byAcc, last, open] = await Promise.all([
    db().execute<{ n: number; w: number; net: string; gw: string; gl: string; best: string; worst: string; acc: number; lots: string }>(sql`
      select count(*)::int n, count(*) filter (where t.net > 0)::int w, coalesce(sum(t.net),0)::text net,
             coalesce(sum(t.net) filter (where t.net > 0),0)::text gw, coalesce(-sum(t.net) filter (where t.net < 0),0)::text gl,
             coalesce(max(t.net),0)::text best, coalesce(min(t.net),0)::text worst, count(distinct t.login)::int acc, coalesce(sum(t.lots),0)::text lots ${base}`),
    db().execute<{ symbol: string; n: number; w: number; net: string; gw: string; gl: string }>(sql`
      select t.symbol, count(*)::int n, count(*) filter (where t.net > 0)::int w, sum(t.net)::text net,
             coalesce(sum(t.net) filter (where t.net > 0),0)::text gw, coalesce(-sum(t.net) filter (where t.net < 0),0)::text gl
      ${base} group by 1 order by sum(t.net) desc`),
    db().execute<{ login: string; demo: boolean; company: string | null; n: number; w: number; net: string; balance: string | null; currency: string | null }>(sql`
      select t.login, bool_or(${DEMO}) demo, max(s.company) company, count(*)::int n, count(*) filter (where t.net > 0)::int w, sum(t.net)::text net,
             max(s.balance)::text balance, max(s.currency) currency
      ${base} group by 1 order by sum(t.net) desc limit 50`),
    db().execute<{ id: number; login: string; symbol: string; side: number; lots: string; net: string; open_at: string; close_at: string; demo: boolean; mfe: string | null; mae: string | null; slot: number }>(sql`
      select t.slot, t.id, t.login, t.symbol, t.side, t.lots::text, t.net::text, t.open_at::text, t.close_at::text, ${DEMO} demo, t.mfe::text, t.mae::text
      ${base} order by t.close_at desc limit 150`),
    db().execute<{ login: string; symbol: string; side: number; lots: string; profit: string; open_at: string; open_price: string; demo: boolean }>(sql`
      select o.login, o.symbol, o.side, o.lots::text, o.profit::text, o.open_at::text, o.open_price::text, ${DEMO} demo
      from open_positions o left join account_stats s on s.product = o.product and s.login = o.login
      where o.product = ${P} and o.updated_at > now() - interval '10 minutes'
      ${kind === "real" ? sql`and not ${DEMO}` : kind === "demo" ? sql`and ${DEMO}` : sql``}
      ${sym ? sql`and o.symbol like ${sym + "%"}` : sql``} ${login ? sql`and o.login = ${login}` : sql``}
      order by o.open_at desc limit 100`),
  ]);

  const pf = n(sum?.gl) > 0 ? n(sum?.gw) / n(sum?.gl) : null;
  const openFloat = open.reduce((s, o) => s + n(o.profit), 0);
  const href = (patch: Partial<Record<"p" | "k" | "s" | "l", string | null>>) => {
    const q = new URLSearchParams();
    const v = { p: period, k: kind, s: sym, l: login, ...patch };
    if (v.p && v.p !== "24h") q.set("p", v.p);
    if (v.k && v.k !== "all") q.set("k", v.k);
    if (v.s) q.set("s", v.s);
    if (v.l) q.set("l", v.l);
    const qs = q.toString();
    return `/admin/trades${qs ? `?${qs}` : ""}`;
  };
  const chip = (on: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`;

  const cards = [
    { label: "Operações", value: String(n(sum?.n)), sub: `${n(sum?.acc)} conta(s) · ${n(sum?.lots).toFixed(2)} lotes` },
    { label: "No lucro", value: n(sum?.n) ? `${Math.round((n(sum?.w) / n(sum?.n)) * 100)}%` : "-", sub: `${n(sum?.w)} de ${n(sum?.n)}` },
    { label: "Fator de lucro", value: pf == null ? (n(sum?.gw) > 0 ? "∞" : "-") : pf.toFixed(2), sub: `ganhos ${usd(n(sum?.gw), false)} · perdas ${usd(n(sum?.gl), false)}` },
    { label: "Resultado", value: usd(n(sum?.net)), tone: tone(n(sum?.net)), sub: `melhor ${usd(n(sum?.best))} · pior ${usd(n(sum?.worst))}` },
    { label: "Abertas agora", value: String(open.length), sub: `flutuante ${usd(openFloat)}`, tone: open.length ? tone(openFloat) : undefined },
  ];

  return (
    <div>
      <AutoRefresh seconds={30} />
      <PageHeader title="Operações ao vivo" description="Todas as operações dos robôs dos clientes, de todas as contas. Atualiza sozinho a cada 30 segundos." />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(Object.keys(PERIODS) as Period[]).map((p) => (
          <Link key={p} href={href({ p })} className={chip(p === period)}>
            {PERIODS[p]}
          </Link>
        ))}
        <span className="mx-1 h-6 w-px bg-brand-hairline" />
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <Link key={k} href={href({ k })} className={chip(k === kind)}>
            {KINDS[k]}
          </Link>
        ))}
        {(sym || login) && (
          <Link href={href({ s: null, l: null })} className="rounded-full bg-amber-400/15 px-3.5 py-1.5 text-sm font-semibold text-amber-200">
            {sym && `Par ${sym}`} {login && `Conta ${login}`} ✕
          </Link>
        )}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums ${c.tone ?? "text-chrome"}`}>{c.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>

      {open.length > 0 && (
        <Panel title={`Abertas agora · ${open.length}`} className="mb-6">
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Conta</th>
                  <th className="px-2 pb-2">Par</th>
                  <th className="px-2 pb-2">Lado</th>
                  <th className="px-2 pb-2 text-right">Lote</th>
                  <th className="px-2 pb-2 text-right">Aberta</th>
                  <th className="px-2 pb-2 text-right">Flutuante</th>
                </tr>
              </thead>
              <tbody>
                {open.map((o, i) => (
                  <tr key={i} className="border-t border-brand-hairline/60">
                    <td className="px-2 py-1.5 font-mono">
                      <Link href={href({ l: o.login })} className="hover:text-brand-accent">{o.login}</Link>
                      <span className={`ml-1 text-[9px] font-bold uppercase ${o.demo ? "text-amber-300" : "text-brand-accent"}`}>{o.demo ? "demo" : "real"}</span>
                    </td>
                    <td className="px-2 py-1.5 font-mono font-semibold">{o.symbol}</td>
                    <td className={`px-2 py-1.5 font-semibold ${o.side === 0 ? "text-brand-accent" : "text-red-300"}`}>{o.side === 0 ? "Compra" : "Venda"}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{n(o.lots).toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right text-xs text-brand-ink-dim">{dur(o.open_at, new Date().toISOString())}</td>
                    <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(o.profit))}`}>{usd(n(o.profit))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <div className="mb-6 grid gap-4 xl:grid-cols-2">
        <Panel title="Por par">
          <div className="-mx-2 max-h-[24rem] overflow-auto">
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
                      <Link href={href({ s: r.symbol })} className="font-mono font-semibold hover:text-brand-accent">{r.symbol}</Link>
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
        <Panel title="Por conta">
          <div className="-mx-2 max-h-[24rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-brand-surface text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Conta</th>
                  <th className="px-2 pb-2 text-right">Op.</th>
                  <th className="px-2 pb-2 text-right">Lucro</th>
                  <th className="px-2 pb-2 text-right">Resultado</th>
                  <th className="px-2 pb-2 text-right">% saldo</th>
                </tr>
              </thead>
              <tbody>
                {byAcc.map((r) => (
                  <tr key={r.login} className="border-t border-brand-hairline/60">
                    <td className="px-2 py-1.5">
                      <Link href={href({ l: r.login })} className="font-mono font-semibold hover:text-brand-accent">{r.login}</Link>
                      <span className={`ml-1 text-[9px] font-bold uppercase ${r.demo ? "text-amber-300" : "text-brand-accent"}`}>{r.demo ? "demo" : "real"}</span>
                      <Link href={`/admin/accounts/${r.login}`} className="ml-2 text-[11px] text-brand-ink-dim hover:text-brand-accent">abrir ↗</Link>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">{r.n}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{Math.round((r.w / r.n) * 100)}%</td>
                    <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(r.net))}`}>{usd(n(r.net))}</td>
                    <td className={`px-2 py-1.5 text-right font-mono text-xs ${tone(n(r.net))}`}>
                      {n(r.balance) > 0 ? `${((n(r.net) / (n(r.balance) - n(r.net))) * 100).toFixed(2)}%` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel title={`Últimas operações fechadas · ${last.length}`}>
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
              <tr>
                <th className="px-2 pb-2">Fechou</th>
                <th className="px-2 pb-2">Conta</th>
                <th className="px-2 pb-2">Par</th>
                <th className="px-2 pb-2">Lado</th>
                <th className="px-2 pb-2 text-right">Lote</th>
                <th className="px-2 pb-2 text-right">Duração</th>
                <th className="px-2 pb-2 text-right">Melhor/pior</th>
                <th className="px-2 pb-2 text-right">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {last.map((t) => (
                <tr key={t.id} className="border-t border-brand-hairline/60">
                  <td className="px-2 py-1.5 text-xs text-brand-ink-dim">{hm(t.close_at)}</td>
                  <td className="px-2 py-1.5 font-mono">
                    <Link href={href({ l: t.login })} className="hover:text-brand-accent">{t.login}</Link>
                    <span className={`ml-1 text-[9px] font-bold uppercase ${t.demo ? "text-amber-300" : "text-brand-accent"}`}>{t.demo ? "demo" : "real"}</span>
                  </td>
                  <td className="px-2 py-1.5">
                    <Link href={href({ s: t.symbol })} className="font-mono font-semibold hover:text-brand-accent">{t.symbol}</Link>
                    {t.slot > 0 && (
                      <span className="ml-1 rounded bg-sky-400/15 px-1 text-[9px] font-bold text-sky-300" title="Estratégia da conta (v7.9.6)">
                        {t.slot === 9 ? "NOTÍCIAS" : `E${t.slot + 1}`}
                      </span>
                    )}
                  </td>
                  <td className={`px-2 py-1.5 font-semibold ${t.side === 0 ? "text-brand-accent" : "text-red-300"}`}>{t.side === 0 ? "Compra" : "Venda"}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{n(t.lots).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-right text-xs text-brand-ink-dim">{dur(t.open_at, t.close_at)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-[11px] text-brand-ink-dim">
                    {t.mfe != null ? `${usd(n(t.mfe))} / ${usd(n(t.mae))}` : "-"}
                  </td>
                  <td className={`px-2 py-1.5 text-right font-mono font-semibold ${tone(n(t.net))}`}>{usd(n(t.net))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
