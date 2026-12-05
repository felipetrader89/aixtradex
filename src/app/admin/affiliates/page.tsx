import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { blockAffiliateAction, payPayoutAction, rejectPayoutAction, setReferrerAction } from "@/app/actions/affiliate";
import { Badge, Panel, adminBtn, adminBtnDanger, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";

export const dynamic = "force-dynamic";

const usd = (v: number | string) => `$${Number(v).toFixed(2)}`;

// PROGRAMA DE INDICAÇÃO no admin (2026-12-05): saques pra pagar (USDT, colar o txid), afiliados com rede e comissões, e ligar
// à mão um cliente a quem indicou (clientes antigos que vieram por indicação, ex.: Silent Wolf, Abdalle).
export default async function AdminAffiliates() {
  const [requested, recent, affs, comms] = await Promise.all([
    db()
      .select({ p: schema.payouts, email: schema.users.email, name: schema.users.name })
      .from(schema.payouts)
      .innerJoin(schema.users, eq(schema.users.id, schema.payouts.userId))
      .where(eq(schema.payouts.status, "requested"))
      .orderBy(schema.payouts.createdAt),
    db()
      .select({ p: schema.payouts, email: schema.users.email })
      .from(schema.payouts)
      .innerJoin(schema.users, eq(schema.users.id, schema.payouts.userId))
      .where(sql`${schema.payouts.status} <> 'requested'`)
      .orderBy(desc(schema.payouts.createdAt))
      .limit(20),
    db()
      .select({ a: schema.affiliates, email: schema.users.email, name: schema.users.name })
      .from(schema.affiliates)
      .innerJoin(schema.users, eq(schema.users.id, schema.affiliates.userId)),
    db().select().from(schema.commissions).orderBy(desc(schema.commissions.createdAt)).limit(500),
  ]);
  const ids = affs.map((x) => x.a.userId);
  const directs = ids.length
    ? await db()
        .select({ by: schema.users.referredBy, n: sql<number>`count(*)::int` })
        .from(schema.users)
        .where(inArray(schema.users.referredBy, ids))
        .groupBy(schema.users.referredBy)
    : [];
  const nOf = new Map(directs.map((d) => [d.by, Number(d.n)]));
  const commOf = (id: string, st?: string) => comms.filter((c) => c.beneficiaryId === id && (!st || c.status === st)).reduce((a, c) => a + Number(c.amountUsd), 0);
  const rows = affs
    .map((x) => ({ ...x, directs: nOf.get(x.a.userId) ?? 0, total: commOf(x.a.userId), paid: commOf(x.a.userId, "paid") }))
    .filter((x) => x.directs > 0 || x.total > 0)
    .sort((a, b) => b.total - a.total || b.directs - a.directs);
  const totals = {
    pending: comms.filter((c) => c.status === "pending").reduce((a, c) => a + Number(c.amountUsd), 0),
    requested: comms.filter((c) => c.status === "requested").reduce((a, c) => a + Number(c.amountUsd), 0),
    paid: comms.filter((c) => c.status === "paid").reduce((a, c) => a + Number(c.amountUsd), 0),
  };

  return (
    <div className="flex flex-col gap-6">
      <AdminTop
        icon="gift"
        eyebrow="Vendas"
        title="Programa de indicação"
        description="Nível 1 = 20% (+5% com 10 indicados ativos, +10% com 25), nível 2 = 5%, nível 3 = 2%. Vitalícia uma vez, Mensal todo mês que o indicado pagar. Passe não entra. Comissão liberada 7 dias depois do pagamento; saque a partir de $50 em USDT."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {([
          ["A liberar / liberado", totals.pending],
          ["Saques pedidos", totals.requested],
          ["Já pago", totals.paid],
        ] as const).map(([l, v]) => (
          <Panel key={l}>
            <p className="text-xs uppercase text-brand-ink-dim">{l}</p>
            <p className="font-display text-2xl font-bold text-brand-ink">{usd(v)}</p>
          </Panel>
        ))}
      </div>

      <Panel title={`Saques pra pagar (${requested.length})`}>
        {requested.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhum saque pedido.</p>}
        <ul className="flex flex-col gap-3">
          {requested.map(({ p, email, name }) => (
            <li key={p.id} className="rounded-xl border border-brand-hairline p-3">
              <p className="text-sm text-brand-ink">
                <b>{usd(p.amountUsd)}</b> · {name ?? email} · {email} · pedido {fmtDateTime(p.createdAt)}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-brand-accent">
                USDT {p.network}: {p.address}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <form action={payPayoutAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <input name="txid" required placeholder="txid / hash da transferência" className="min-w-0 flex-1 rounded-lg border border-brand-hairline bg-brand-bg px-2 py-1.5 font-mono text-xs" />
                  <button className={adminBtn}>Marcar pago</button>
                </form>
                <form action={rejectPayoutAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className={adminBtnDanger}>Recusar (volta pro saldo)</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Ligar um cliente a quem indicou">
        <p className="mb-2 text-xs text-brand-ink-dim">Pros clientes antigos que vieram por indicação. O código do afiliado aparece na tabela abaixo (o afiliado ganha código quando abre a página Indique e ganhe).</p>
        <form action={setReferrerAction} className="flex flex-col gap-2 sm:flex-row">
          <input name="email" required placeholder="email do cliente indicado" className="min-w-0 flex-1 rounded-lg border border-brand-hairline bg-brand-bg px-3 py-2 text-sm" />
          <input name="code" required placeholder="código de quem indicou" className="rounded-lg border border-brand-hairline bg-brand-bg px-3 py-2 font-mono text-sm uppercase" />
          <button className={adminBtn}>Ligar</button>
        </form>
      </Panel>

      <Panel title={`Afiliados com indicação (${rows.length})`}>
        {rows.length === 0 && <p className="text-sm text-brand-ink-dim">Ninguém indicou ainda.</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase text-brand-ink-dim">
              <tr>
                <th className="py-2">Afiliado</th>
                <th>Código</th>
                <th>Indicados</th>
                <th>Comissões</th>
                <th>Pago</th>
                <th>Carteira</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.a.userId} className="border-t border-brand-hairline">
                  <td className="py-2">
                    {r.name ?? "-"}
                    <span className="block text-xs text-brand-ink-dim">{r.email}</span>
                  </td>
                  <td className="font-mono">{r.a.code}</td>
                  <td>{r.directs}</td>
                  <td>{usd(r.total)}</td>
                  <td>{usd(r.paid)}</td>
                  <td className="max-w-[160px] truncate font-mono text-xs">{r.a.payoutAddress ? `${r.a.payoutNetwork} ${r.a.payoutAddress}` : "-"}</td>
                  <td>
                    <form action={blockAffiliateAction}>
                      <input type="hidden" name="userId" value={r.a.userId} />
                      <input type="hidden" name="status" value={r.a.status === "blocked" ? "active" : "blocked"} />
                      {r.a.status === "blocked" ? <Badge tone="bad">bloqueado</Badge> : null}
                      <button className="ml-2 text-xs text-brand-ink-dim hover:text-brand-accent">{r.a.status === "blocked" ? "desbloquear" : "bloquear"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Saques recentes">
        {recent.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhum ainda.</p>}
        <ul className="grid gap-1.5 text-sm">
          {recent.map(({ p, email }) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2">
              <span>
                {usd(p.amountUsd)} · {email}
              </span>
              <span className="text-xs text-brand-ink-dim">
                {p.status === "paid" ? `pago ${p.paidAt ? fmtDateTime(p.paidAt) : ""} · ${p.txid ?? ""}` : "recusado"}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
