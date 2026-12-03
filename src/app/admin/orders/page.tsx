import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Flash, Panel, adminBtn, adminInput } from "@/components/admin/ui";
import { OrdersTable } from "@/components/admin/OrdersTable";
import { AdminTop } from "@/components/admin/AdminTop";

type Props = { searchParams: Promise<{ status?: string; plan?: string; q?: string; msg?: string }> };
export const dynamic = "force-dynamic";

const FILTERS = [
  { value: "pending", label: "Pendentes" },
  { value: "paid", label: "Pagos" },
  { value: "cancelled", label: "Cancelados" },
  { value: "all", label: "Todos" },
] as const;
const PLANS = [
  { value: "all", label: "Todos os planos" },
  { value: "monthly", label: "Mensal" },
  { value: "lifetime", label: "Vitalícia" },
  { value: "trial", label: "Passe" },
] as const;
const money = (v: number) => `$${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`;

// PEDIDOS (2026-12-03 v2): números do mês, contagem em cada filtro, filtro por plano e busca.
export default async function AdminOrders({ searchParams }: Props) {
  const { status = "pending", plan = "all", q = "", msg } = await searchParams;
  const term = q.trim();
  const statusFilter = status === "pending" || status === "paid" || status === "cancelled" ? eq(schema.orders.status, status) : undefined;
  const planFilter = plan === "monthly" || plan === "lifetime" || plan === "trial" ? eq(schema.orders.plan, plan) : undefined;
  const search = term
    ? or(ilike(schema.orders.code, `%${term}%`), ilike(schema.users.email, `%${term}%`), ilike(schema.users.name, `%${term}%`))
    : undefined;

  const [rows, [k], counts] = await Promise.all([
    db()
      .select({ order: schema.orders, user: schema.users })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(and(statusFilter, planFilter, search))
      .orderBy(desc(schema.orders.createdAt))
      .limit(200),
    db().execute<{ m_n: number; m_v: number; d_n: number; d_v: number; created30: number; paid30: number; pending: number }>(sql`
      select count(*) filter (where status = 'paid' and paid_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')::int m_n,
             coalesce(sum(amount_usd) filter (where status = 'paid' and paid_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0)::float8 m_v,
             count(*) filter (where status = 'paid' and paid_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')::int d_n,
             coalesce(sum(amount_usd) filter (where status = 'paid' and paid_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0)::float8 d_v,
             count(*) filter (where created_at > now() - interval '30 days')::int created30,
             count(*) filter (where created_at > now() - interval '30 days' and status = 'paid')::int paid30,
             count(*) filter (where status = 'pending')::int pending
      from orders`),
    db().execute<{ status: string; n: number }>(sql`select status, count(*)::int n from orders group by 1`),
  ]);
  const countOf = (s: string) => (s === "all" ? counts.reduce((t, c) => t + c.n, 0) : (counts.find((c) => c.status === s)?.n ?? 0));
  const href = (patch: { status?: string; plan?: string }) => {
    const p = new URLSearchParams();
    p.set("status", patch.status ?? status);
    const pl = patch.plan ?? plan;
    if (pl !== "all") p.set("plan", pl);
    if (term) p.set("q", term);
    return `/admin/orders?${p.toString()}`;
  };
  const back = href({});
  const conv = k?.created30 ? Math.round((k.paid30 / k.created30) * 100) : null;

  return (
    <div>
      <AdminTop icon="orders" eyebrow="Vendas" title="Pedidos" description="Tudo que foi comprado no site. Pedidos pagos pela Binance ou pela carteira própria são aprovados sozinhos; os outros você aprova aqui." />
      <Flash msg={msg} />

      <div className="stagger mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Aguardando pagamento", value: String(k?.pending ?? 0), sub: "pendentes agora", tone: k?.pending ? "text-amber-200" : undefined },
          { label: "Vendas hoje", value: money(k?.d_v ?? 0), sub: `${k?.d_n ?? 0} pedido(s) pago(s)` },
          { label: "Vendas este mês", value: money(k?.m_v ?? 0), sub: `${k?.m_n ?? 0} pedido(s) · ticket médio ${k?.m_n ? money((k.m_v ?? 0) / k.m_n) : "-"}` },
          { label: "Pedidos que viram venda", value: conv == null ? "-" : `${conv}%`, sub: `${k?.paid30 ?? 0} de ${k?.created30 ?? 0} criados em 30 dias` },
        ].map((c) => (
          <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums ${c.tone ?? "text-chrome"}`}>{c.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <a
                key={f.value}
                href={href({ status: f.value })}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                  status === f.value ? "bg-brand-accent text-brand-bg" : "border border-brand-hairline text-brand-ink-dim hover:text-brand-accent"
                }`}
              >
                {f.label} <span className="ml-1 opacity-70">{countOf(f.value)}</span>
              </a>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PLANS.map((p) => (
              <a
                key={p.value}
                href={href({ plan: p.value })}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  plan === p.value ? "bg-brand-accent/15 text-brand-accent" : "text-brand-ink-dim hover:text-brand-ink"
                }`}
              >
                {p.label}
              </a>
            ))}
          </div>
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="status" value={status} />
          {plan !== "all" && <input type="hidden" name="plan" value={plan} />}
          <input name="q" defaultValue={term} placeholder="Pedido, email ou nome" className={adminInput} />
          <button type="submit" className={adminBtn}>
            Buscar
          </button>
        </form>
      </div>
      <Panel title={`Pedidos (${rows.length})`}>
        <OrdersTable rows={rows} back={back} />
      </Panel>
    </div>
  );
}
