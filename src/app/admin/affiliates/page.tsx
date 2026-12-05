import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { blockAffiliateAction, payPayoutAction, rejectPayoutAction, setReferrerAction } from "@/app/actions/affiliate";
import { getAffiliateConfig } from "@/lib/affiliates";
import { Panel, adminBtn, adminBtnDanger, adminInput, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { RobotAvatar } from "@/components/brand/RobotAvatar";

export const dynamic = "force-dynamic";

const usd = (v: number | string) => `$${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
type U = { id: string; name: string | null; email: string; avatar: string | null; country: string | null; by: string | null; at: Date | null };

// REDE DE INDICAÇÃO (2026-12-05, pedido do Alesson): ranking de quem mais indica, a árvore de cada rede em 3 níveis com os
// bonequinhos, quanto cada um gerou, saques pra pagar e ligar à mão um cliente a quem indicou. Regras em Configurações.
export default async function AdminAffiliates() {
  const [cfg, users, affs, comms, requested, recent, active] = await Promise.all([
    getAffiliateConfig(),
    db()
      .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, avatar: schema.users.avatar, country: schema.users.country, by: schema.users.referredBy, at: schema.users.referredAt })
      .from(schema.users),
    db().select().from(schema.affiliates),
    db().select().from(schema.commissions).orderBy(desc(schema.commissions.createdAt)).limit(2000),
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
      .limit(15),
    db()
      .selectDistinct({ id: schema.licenses.userId })
      .from(schema.licenses)
      .where(sql`${schema.licenses.status} = 'active' and ${schema.licenses.plan} in ('monthly','lifetime') and (${schema.licenses.expiresAt} is null or ${schema.licenses.expiresAt} > now())`),
  ]);
  const byId = new Map(users.map((u) => [u.id, u as U]));
  const kids = new Map<string, U[]>();
  for (const u of users) if (u.by) kids.set(u.by, [...(kids.get(u.by) ?? []), u as U]);
  const isActive = new Set(active.map((a) => a.id));
  const affOf = new Map(affs.map((a) => [a.userId, a]));
  const sumOf = (id: string, st?: string) => comms.filter((c) => c.beneficiaryId === id && (!st || c.status === st)).reduce((a, c) => a + Number(c.amountUsd), 0);
  const sales = (id: string) => comms.filter((c) => c.beneficiaryId === id && c.level === 1).length;
  const lvl = (id: string) => {
    const l1 = kids.get(id) ?? [];
    const l2 = l1.flatMap((k) => kids.get(k.id) ?? []);
    const l3 = l2.flatMap((k) => kids.get(k.id) ?? []);
    return { l1, l2, l3 };
  };
  const referrers = [...kids.keys()].map((id) => byId.get(id)).filter(Boolean) as U[];
  const board = referrers
    .map((u) => {
      const { l1, l2, l3 } = lvl(u.id);
      return { u, l1, l2, l3, actives: l1.filter((k) => isActive.has(k.id)).length, total: sumOf(u.id), paid: sumOf(u.id, "paid"), sales: sales(u.id) };
    })
    .sort((a, b) => b.l1.length - a.l1.length || b.total - a.total);
  const roots = board.filter((b) => !b.u.by || !kids.has(b.u.by) || !byId.get(b.u.by));
  const maxL1 = Math.max(1, ...board.map((b) => b.l1.length));
  const totals = {
    referred: users.filter((u) => u.by).length,
    activeRef: users.filter((u) => u.by && isActive.has(u.id)).length,
    gen: comms.filter((c) => c.status !== "void").reduce((a, c) => a + Number(c.amountUsd), 0),
    toPay: comms.filter((c) => c.status === "requested").reduce((a, c) => a + Number(c.amountUsd), 0),
    paid: comms.filter((c) => c.status === "paid").reduce((a, c) => a + Number(c.amountUsd), 0),
  };
  const nameOf = (u: U) => (u.name ?? u.email).split(" ").slice(0, 2).join(" ");
  const Person = ({ u, size = 34, tone = "" }: { u: U; size?: number; tone?: string }) => (
    <Link href={`/admin/customers/${u.id}`} className={`group flex w-[74px] flex-col items-center gap-1 text-center ${tone}`} title={`${u.name ?? ""} ${u.email}`}>
      <span className={`rounded-full p-0.5 ${isActive.has(u.id) ? "bg-brand-accent/60" : "bg-brand-hairline"}`}>
        <RobotAvatar id={u.avatar} size={size} />
      </span>
      <span className="w-full truncate text-[10px] text-brand-ink-dim group-hover:text-brand-accent">{nameOf(u)}</span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminTop
        icon="gift"
        eyebrow="Vendas"
        title="Rede de indicação"
        description={`Quem indica, quantos indicou, em que nível e quanto gerou. Regras atuais: ${cfg.levels.join("/")}% · bônus ${cfg.tiers.map((t) => `${t.min} ativos +${t.extra}%`).join(", ")} · libera em ${cfg.holdDays} dias · saque mínimo $${cfg.minPayout}${cfg.enabled ? "" : " · PROGRAMA PAUSADO"}.`}
      />
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/settings/affiliates" className={adminBtn}>⚙️ Regras do programa</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Quem indica", String(referrers.length), `${affs.length} com código`],
          ["Indicados", String(totals.referred), `${totals.activeRef} com licença ativa`],
          ["Comissão gerada", usd(totals.gen), "todos os níveis"],
          ["Saques a pagar", usd(totals.toPay), `${requested.length} pedido(s)`],
          ["Já pago", usd(totals.paid), "em USDT"],
        ].map(([l, v, s]) => (
          <div key={l} className="panel-card rounded-2xl border border-brand-hairline bg-gradient-to-b from-brand-surface-2 to-brand-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{l}</p>
            <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-chrome">{v}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{s}</p>
          </div>
        ))}
      </div>

      {requested.length > 0 && (
        <Panel title={`💸 Saques pra pagar (${requested.length})`}>
          <ul className="flex flex-col gap-3">
            {requested.map(({ p, email, name }) => (
              <li key={p.id} className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-3">
                <p className="text-sm text-brand-ink">
                  <b className="text-lg text-amber-200">{usd(p.amountUsd)}</b> · {name ?? email} · {email} · pedido {fmtDateTime(p.createdAt)}
                </p>
                <p className="mt-1 break-all font-mono text-xs text-brand-accent">
                  USDT {p.network}: {p.address}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <form action={payPayoutAction} className="flex min-w-0 flex-1 flex-wrap gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="txid" required placeholder="txid / hash da transferência" className={`${adminInput} min-w-0 flex-1 font-mono text-xs`} />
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
      )}

      <Panel title="🏆 Ranking de quem mais indica">
        {board.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Ninguém indicou ainda. Os clientes ganham o código quando abrem "Indique e ganhe" no painel - e você liga indicações antigas aqui embaixo.</p>
        ) : (
          <ol className="grid gap-2">
            {board.slice(0, 15).map((b, i) => {
              const aff = affOf.get(b.u.id);
              return (
                <li key={b.u.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
                  <span className="w-7 text-center font-display text-lg font-extrabold text-brand-ink-dim">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</span>
                  <RobotAvatar id={b.u.avatar} size={40} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/customers/${b.u.id}`} className="font-semibold text-brand-ink hover:text-brand-accent">
                      {b.u.name ?? b.u.email}
                    </Link>
                    <p className="text-[11px] text-brand-ink-dim">
                      {aff ? <span className="font-mono text-brand-accent">{aff.code}</span> : "sem código ainda"} · {b.u.country ?? "-"} {aff?.status === "blocked" ? "· BLOQUEADO" : ""}
                    </p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-brand-surface-2">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand-accent to-sky-400" style={{ width: `${(b.l1.length / maxL1) * 100}%` }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-3 text-center text-[11px]">
                    {[
                      ["Nível 1", b.l1.length],
                      ["Ativos", b.actives],
                      ["Nível 2", b.l2.length],
                      ["Nível 3", b.l3.length],
                    ].map(([l, v]) => (
                      <div key={l as string}>
                        <p className="font-display text-base font-bold text-brand-ink">{v}</p>
                        <p className="text-brand-ink-dim">{l}</p>
                      </div>
                    ))}
                  </div>
                  <div className="min-w-[110px] text-right">
                    <p className="font-display text-base font-bold text-brand-accent">{usd(b.total)}</p>
                    <p className="text-[11px] text-brand-ink-dim">
                      {b.sales} venda(s) · pago {usd(b.paid)}
                    </p>
                  </div>
                  {aff && (
                    <form action={blockAffiliateAction}>
                      <input type="hidden" name="userId" value={b.u.id} />
                      <input type="hidden" name="status" value={aff.status === "blocked" ? "active" : "blocked"} />
                      <button className="text-[11px] text-brand-ink-dim hover:text-red-300">{aff.status === "blocked" ? "desbloquear" : "bloquear"}</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      {roots.length > 0 && (
        <Panel title="🌳 Estrutura das redes (3 níveis)">
          <p className="mb-3 text-xs text-brand-ink-dim">Anel verde = indicado com licença Mensal ou Vitalícia ativa. Toque num bonequinho pra abrir a ficha.</p>
          <div className="grid gap-4">
            {roots.map((b) => (
              <details key={b.u.id} className="rounded-2xl border border-brand-hairline bg-brand-bg/40 p-4" open={roots.length <= 3}>
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <RobotAvatar id={b.u.avatar} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-brand-ink">{b.u.name ?? b.u.email}</span>
                    <span className="text-[11px] text-brand-ink-dim">
                      {b.l1.length} no nível 1 · {b.l2.length} no nível 2 · {b.l3.length} no nível 3 · gerou {usd(b.total)}
                    </span>
                  </span>
                  <span className="text-brand-accent">▾</span>
                </summary>
                <div className="mt-4 grid gap-3 border-l-2 border-brand-accent/30 pl-4">
                  {b.l1.map((k1) => {
                    const k2s = kids.get(k1.id) ?? [];
                    return (
                      <div key={k1.id} className="rounded-xl bg-brand-surface/60 p-3">
                        <div className="flex flex-wrap items-start gap-3">
                          <Person u={k1} size={38} />
                          {k2s.length > 0 && (
                            <div className="flex min-w-0 flex-1 flex-wrap gap-2 border-l border-brand-hairline pl-3">
                              <span className="w-full text-[10px] font-bold uppercase tracking-wide text-sky-300">Nível 2 ({k2s.length})</span>
                              {k2s.map((k2) => {
                                const k3s = kids.get(k2.id) ?? [];
                                return (
                                  <div key={k2.id} className="flex items-start gap-1">
                                    <Person u={k2} size={30} />
                                    {k3s.length > 0 && (
                                      <div className="flex flex-wrap gap-1 rounded-lg bg-brand-bg/60 p-1">
                                        <span className="w-full text-[9px] font-bold uppercase text-amber-200">Nível 3</span>
                                        {k3s.map((k3) => (
                                          <Person key={k3.id} u={k3} size={24} />
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="🔗 Ligar um cliente a quem indicou">
        <p className="mb-2 text-xs text-brand-ink-dim">Pros clientes antigos que vieram por indicação (ex.: Silent Wolf, Abdalle). Quem indicou precisa ter aberto "Indique e ganhe" uma vez pra ter código.</p>
        <form action={setReferrerAction} className="flex flex-col gap-2 sm:flex-row">
          <input name="email" required placeholder="email do cliente indicado" className={`${adminInput} min-w-0 flex-1`} />
          <input name="code" required placeholder="código de quem indicou" className={`${adminInput} font-mono uppercase sm:w-48`} />
          <button className={adminBtn}>Ligar</button>
        </form>
        {affs.length > 0 && (
          <p className="mt-3 text-[11px] text-brand-ink-dim">
            Códigos: {affs.map((a) => `${byId.get(a.userId)?.name?.split(" ")[0] ?? "?"} ${a.code}`).join(" · ")}
          </p>
        )}
      </Panel>

      <Panel title="Saques recentes">
        {recent.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhum ainda.</p>}
        <ul className="grid gap-1.5 text-sm">
          {recent.map(({ p, email }) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2">
              <span>
                {usd(p.amountUsd)} · {email}
              </span>
              <span className="text-xs text-brand-ink-dim">{p.status === "paid" ? `pago ${p.paidAt ? fmtDateTime(p.paidAt) : ""} · ${p.txid ?? ""}` : "recusado"}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
