import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PLACEHOLDER_EMAIL_DOMAIN, isPlaceholderEmail } from "@/lib/auth";
import { licenseState } from "@/lib/licensing";
import { displayPhone } from "@/lib/phone";
import { Badge, Panel, adminBtn, adminInput, fmtDate, usd } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";

type Props = { searchParams: Promise<{ q?: string; filter?: string }> };

const FILTERS = [
  { value: "all", label: "Todos" },
  { value: "active", label: "Com licença ativa" },
  { value: "pending", label: "Sem licença ativa" },
  { value: "expiring", label: "Vence em 7 dias" },
  { value: "noemail", label: "Sem email" },
] as const;
export const dynamic = "force-dynamic";
const ago = (d: Date | null) => {
  if (!d) return "nunca";
  const s = Math.round((new Date().getTime() - d.getTime()) / 1000);
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
};

export default async function AdminCustomers({ searchParams }: Props) {
  const { q = "", filter = "all" } = await searchParams;
  const term = q.trim();
  const search = term
    ? or(ilike(schema.users.email, `%${term}%`), ilike(schema.users.name, `%${term}%`), ilike(schema.users.country, `%${term}%`), ilike(schema.users.phone, `%${term.replace(/\D/g, "") || term}%`))
    : undefined;
  const noEmail = filter === "noemail" ? ilike(schema.users.email, `%@${PLACEHOLDER_EMAIL_DOMAIN}`) : undefined;

  const users = await db()
    .select()
    .from(schema.users)
    .where(and(search, noEmail))
    .orderBy(desc(schema.users.createdAt))
    .limit(300);
  const ids = users.map((u) => u.id);
  const [licenses, orders, lastSeen, accts] = ids.length
    ? await Promise.all([
        db().select().from(schema.licenses).where(inArray(schema.licenses.userId, ids)),
        db()
          .select({ userId: schema.orders.userId, status: schema.orders.status, amountUsd: schema.orders.amountUsd })
          .from(schema.orders)
          .where(and(inArray(schema.orders.userId, ids), eq(schema.orders.status, "paid"))),
        // 2026-12-03: último acesso ao painel (última sessão aberta) e contas MT4 (quantas mandaram dados nos últimos 15 min)
        db().execute<{ user_id: string; last: string | null }>(sql`
          select user_id, max(created_at)::text last from sessions where user_id in (${sql.join(ids.map((x) => sql`${x}`), sql`, `)}) group by 1`),
        db().execute<{ user_id: string; n: number; live: number }>(sql`
          select l.user_id, count(*)::int n, count(*) filter (where s.reported_at > now() - interval '15 minutes')::int live
          from license_accounts la join licenses l on l.id = la.license_id left join account_stats s on s.product = la.product and s.login = la.login
          where l.user_id in (${sql.join(ids.map((x) => sql`${x}`), sql`, `)}) group by 1`),
      ])
    : [[], [], [], []];
  const seenOf = new Map(lastSeen.map((r) => [r.user_id, r.last ? new Date(r.last) : null]));
  const acctOf = new Map(accts.map((r) => [r.user_id, r]));

  const now = new Date();
  const week = now.getTime() + 7 * 86_400_000;
  const all = users.map((user) => {
    const own = licenses.filter((l) => l.userId === user.id);
    const active = own.filter((l) => licenseState(l, now) === "active");
    const nextExpiry = active
      .map((l) => l.expiresAt)
      .filter((d): d is Date => Boolean(d))
      .sort((a, b) => a.getTime() - b.getTime())[0];
    const paid = orders.filter((o) => o.userId === user.id).reduce((sum, o) => sum + Number(o.amountUsd), 0);
    const lifetime = active.some((l) => !l.expiresAt);
    return { user, total: own.length, active: active.length, lifetime, nextExpiry, paid, expiring: !lifetime && Boolean(nextExpiry && nextExpiry.getTime() <= week) };
  });
  const countFor = (f: string) =>
    f === "active" ? all.filter((r) => r.active > 0).length : f === "pending" ? all.filter((r) => r.active === 0).length : f === "expiring" ? all.filter((r) => r.expiring).length : all.length;
  const rows = all.filter((r) => (filter === "active" ? r.active > 0 : filter === "pending" ? r.active === 0 : filter === "expiring" ? r.expiring : true));
  const revenue = all.reduce((t, r) => t + r.paid, 0);

  return (
    <div>
      <AdminTop icon="customers" eyebrow="Clientes" title="Clientes" description="Todo mundo que já comprou ou tem licença. Toque no nome pra abrir a ficha completa (cadastro, licenças, contas, resultado, pedidos e atividade)." />

      {!term && filter !== "noemail" && (
        <div className="stagger mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Clientes", value: String(all.length), sub: "cadastrados" },
            { label: "Com licença ativa", value: String(countFor("active")), sub: `${all.filter((r) => r.lifetime).length} com Vitalícia`, tone: "text-brand-accent" },
            { label: "Vence em 7 dias", value: String(countFor("expiring")), sub: "lembrar de renovar", tone: countFor("expiring") ? "text-amber-200" : undefined },
            { label: "Pago pelo site", value: usd(revenue), sub: "soma de todos os pedidos pagos" },
          ].map((c) => (
            <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
              <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums ${c.tone ?? "text-chrome"}`}>{c.value}</p>
              <p className="mt-1 text-[11px] text-brand-ink-dim">{c.sub}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <a
              key={f.value}
              href={`/admin/customers?filter=${f.value}`}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                filter === f.value ? "bg-brand-accent text-brand-bg" : "border border-brand-hairline text-brand-ink-dim hover:text-brand-accent"
              }`}
            >
              {f.label}
              {f.value !== "noemail" && <span className="ml-1 opacity-70">{countFor(f.value)}</span>}
            </a>
          ))}
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="filter" value={filter} />
          <input name="q" defaultValue={term} placeholder="Nome, email ou país" className={adminInput} />
          <button type="submit" className={adminBtn}>
            Buscar
          </button>
        </form>
      </div>

      <Panel title={`Clientes (${rows.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-brand-ink-dim">
              <tr>
                <th className="py-2 pr-4 font-medium">Cliente</th>
                <th className="py-2 pr-4 font-medium">Licenças</th>
                <th className="py-2 pr-4 font-medium">Vence</th>
                <th className="py-2 pr-4 font-medium">Contas MT4</th>
                <th className="py-2 pr-4 font-medium">Pago pelo site</th>
                <th className="py-2 pr-4 font-medium">Último acesso</th>
                <th className="py-2 font-medium">Desde</th>
              </tr>
            </thead>
            <tbody className="text-brand-ink">
              {rows.map(({ user, total, active, lifetime, nextExpiry, paid }) => (
                <tr key={user.id} className="border-t border-brand-hairline">
                  <td className="py-2.5 pr-4">
                    <a href={`/admin/customers/${user.id}`} className="font-medium text-brand-ink hover:text-brand-accent hover:underline">
                      {user.name ?? "-"} <span className="text-xs text-brand-accent">ver ficha →</span>
                    </a>
                    {isPlaceholderEmail(user.email) ? (
                      <a href={`/admin/licenses?q=${encodeURIComponent(user.name ?? "")}`}>
                        <Badge tone="warn">sem email</Badge>
                      </a>
                    ) : (
                      <a href={`/admin/licenses?q=${encodeURIComponent(user.email)}`} className="text-xs text-brand-accent hover:underline">
                        {user.email}
                      </a>
                    )}
                    {user.country && <span className="ml-2 text-xs text-brand-ink-dim">{user.country}</span>}
                    {(() => {
                      // 2026-12-01: telefone do cadastro, com atalho pro WhatsApp
                      const ph = displayPhone(user.phone);
                      return ph ? (
                        <a href={`https://wa.me/${ph.digits}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 block font-mono text-xs text-brand-ink-dim hover:text-brand-accent" title="Abrir no WhatsApp">
                          📱 {ph.text}
                        </a>
                      ) : null;
                    })()}
                  </td>
                  <td className="py-2.5 pr-4">
                    {active > 0 ? <Badge tone="ok">{active} ativa(s)</Badge> : total > 0 ? <Badge tone="warn">vencida</Badge> : <Badge tone="muted">nenhuma</Badge>}
                  </td>
                  <td className="py-2.5 pr-4 text-xs">{lifetime ? "Vitalícia" : nextExpiry ? fmtDate(nextExpiry) : "-"}</td>
                  <td className="py-2.5 pr-4 text-xs">
                    {acctOf.get(user.id) ? (
                      <>
                        {acctOf.get(user.id)!.n}
                        {acctOf.get(user.id)!.live > 0 && <span className="ml-1 text-brand-accent">· {acctOf.get(user.id)!.live} operando</span>}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-xs">{paid ? usd(paid) : "-"}</td>
                  <td className="py-2.5 pr-4 text-xs text-brand-ink-dim">{ago(seenOf.get(user.id) ?? null)}</td>
                  <td className="py-2.5 text-xs text-brand-ink-dim">{fmtDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
