import Link from "next/link";
import { desc, eq, isNotNull, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { founderConfig, founderState } from "@/lib/founder";
import { founderQuickAction, saveFounderAction } from "@/app/actions/settings";
import { Badge, Flash, InfoRow, Panel, adminBtn, adminBtnDanger, adminBtnGhost, adminInput, adminLabel } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

// Horário de Brasília (UTC-3, sem horário de verão) no formato do campo de data e hora.
const toBr = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 16);
const showBr = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

// Oferta de lançamento: preço promocional com contagem regressiva, vagas limitadas e cupom (pré-lançamento só pra clientes ativos).
export default async function FounderSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [c, s, used] = await Promise.all([
    founderConfig(),
    founderState(),
    // 2026-12-03: quem usou a oferta (vaga, renovação a $69 e cupom)
    db()
      .select({ order: schema.orders, user: schema.users })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(or(isNotNull(schema.orders.promo), isNotNull(schema.orders.coupon)))
      .orderBy(desc(schema.orders.createdAt))
      .limit(60),
  ]);
  const leftMs = new Date(c.endsAt).getTime() - new Date().getTime();
  const left = leftMs <= 0 ? "acabou" : leftMs < 86_400_000 ? `${Math.floor(leftMs / 3_600_000)} h ${Math.floor((leftMs % 3_600_000) / 60_000)} min` : `${Math.floor(leftMs / 86_400_000)} dia(s) e ${Math.floor((leftMs % 86_400_000) / 3_600_000)} h`;
  const paid = used.filter((u) => u.order.status === "paid");
  const revenue = paid.reduce((t, u) => t + Number(u.order.amountUsd), 0);
  const PROMO: Record<string, string> = { founder: "Vaga da oferta", "founder-renew": "Renovação a preço de oferta" };
  const STATUS: Record<string, { t: string; tone: "ok" | "warn" | "muted" }> = { paid: { t: "Pago", tone: "ok" }, pending: { t: "Pendente", tone: "warn" }, cancelled: { t: "Cancelado", tone: "muted" } };

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      {/* números e atalhos */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Tempo restante", value: left, sub: `até ${showBr(c.endsAt)}` },
          { label: "Vagas livres", value: `${s.seatsLeft}/${s.seats}`, sub: "pedido pendente segura por 2 h" },
          { label: `Cupom ${c.coupon}`, value: `${s.couponLeft}/${c.couponUses}`, sub: `-$${c.couponOff} na Vitalícia` },
          { label: "Vendido na oferta", value: `$${revenue.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`, sub: `${paid.length} pedido(s) pago(s)` },
        ].map((x) => (
          <div key={x.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{x.label}</p>
            <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-chrome">{x.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{x.sub}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">Atalhos</span>
        {[
          { op: "plus1", label: "Prorrogar +1 dia", cls: adminBtnGhost },
          { op: "plus3", label: "Prorrogar +3 dias", cls: adminBtnGhost },
          { op: "end", label: "Encerrar agora", cls: adminBtnDanger },
        ].map((b) => (
          <form key={b.op} action={founderQuickAction}>
            <input type="hidden" name="op" value={b.op} />
            <button type="submit" className={b.cls}>
              {b.label}
            </button>
          </form>
        ))}
        <span className="text-[11px] text-brand-ink-dim">Prorrogar conta a partir do fim atual (ou de agora, se já acabou) e liga a oferta.</span>
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Situação agora" className="lg:col-span-2">
          <InfoRow label="Oferta">
            {s.active ? <Badge tone="ok">Valendo</Badge> : s.upcoming ? <Badge tone="warn">Ainda não começou</Badge> : <Badge tone="bad">Fora do ar</Badge>}
          </InfoRow>
          <InfoRow label="Quem vê">{c.audience === "clients" ? "Só clientes ativos (pré-lançamento)" : "Todo mundo"}</InfoRow>
          <InfoRow label="Começa">{showBr(c.startsAt)}</InfoRow>
          <InfoRow label="Termina">{showBr(c.endsAt)}</InfoRow>
          <InfoRow label="Vagas">
            {s.seatsLeft} de {s.seats} restantes
          </InfoRow>
          <InfoRow label={`Cupom ${c.coupon}`}>
            {s.couponLeft} de {c.couponUses} restantes
          </InfoRow>
          <p className="mt-4 text-xs text-brand-ink-dim">
            Vale só pra compra nova de Mensal (primeiro mês) e Vitalícia. Não soma com o desconto de corretora: vale o maior. Pedido pendente
            segura a vaga por 2 horas; pago, a vaga é dele. A faixa com a contagem regressiva aparece no topo do site sozinha e some quando
            acaba o prazo ou as vagas.
          </p>
        </Panel>

        <Panel title="Valores da oferta" className="lg:col-span-3">
          <form action={saveFounderAction} className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm text-brand-ink sm:col-span-2">
              <input type="checkbox" name="enabled" defaultChecked={c.enabled} className="h-4 w-4 accent-[#33d6a0]" />
              Oferta ligada
            </label>
            <div className="sm:col-span-2">
              <label className={adminLabel} htmlFor="audience">
                Quem vê a oferta
              </label>
              <select id="audience" name="audience" defaultValue={c.audience} className={`${adminInput} w-full`}>
                <option value="clients">Só clientes com licença ativa, logados (pré-lançamento)</option>
                <option value="public">Todo mundo (lançamento)</option>
              </select>
            </div>
            <div>
              <label className={adminLabel} htmlFor="startsAt">
                Começa (horário de Brasília)
              </label>
              <input id="startsAt" name="startsAt" type="datetime-local" required defaultValue={toBr(c.startsAt)} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="endsAt">
                Termina (horário de Brasília)
              </label>
              <input id="endsAt" name="endsAt" type="datetime-local" required defaultValue={toBr(c.endsAt)} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="lifetime">
                Vitalícia no lançamento ($)
              </label>
              <input id="lifetime" name="lifetime" type="number" min={1} max={2000} required defaultValue={c.lifetime} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="monthly">
                Mensal no lançamento, 1º mês ($)
              </label>
              <input id="monthly" name="monthly" type="number" min={1} max={500} required defaultValue={c.monthly} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="seats">
                Vagas
              </label>
              <input id="seats" name="seats" type="number" min={1} max={10000} required defaultValue={c.seats} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="coupon">
                Código do cupom
              </label>
              <input id="coupon" name="coupon" required pattern="[A-Za-z0-9]{3,30}" defaultValue={c.coupon} className={`${adminInput} w-full font-mono uppercase`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="couponOff">
                Cupom tira da Vitalícia ($)
              </label>
              <input id="couponOff" name="couponOff" type="number" min={0} max={1000} required defaultValue={c.couponOff} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="couponUses">
                Usos do cupom
              </label>
              <input id="couponUses" name="couponUses" type="number" min={0} max={10000} required defaultValue={c.couponUses} className={`${adminInput} w-full`} />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className={adminBtn}>
                Salvar oferta
              </button>
            </div>
          </form>
        </Panel>
      </div>

      <Panel title={`Quem usou a oferta · ${used.length}`}>
        {used.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Ninguém ainda.</p>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Quando</th>
                  <th className="px-2 pb-2">Pedido</th>
                  <th className="px-2 pb-2">Cliente</th>
                  <th className="px-2 pb-2">Uso</th>
                  <th className="px-2 pb-2 text-right">Valor</th>
                  <th className="px-2 pb-2 text-right">Situação</th>
                </tr>
              </thead>
              <tbody>
                {used.map(({ order: o, user: u }) => (
                  <tr key={o.id} className="border-t border-brand-hairline/60">
                    <td className="px-2 py-1.5 text-xs text-brand-ink-dim">{showBr(o.createdAt.toISOString())}</td>
                    <td className="px-2 py-1.5 font-mono text-xs">
                      <Link href={`/admin/orders?status=all&q=${encodeURIComponent(o.code)}`} className="hover:text-brand-accent">
                        {o.code}
                      </Link>
                    </td>
                    <td className="px-2 py-1.5 text-xs">{u.name ? `${u.name} · ${u.email}` : u.email}</td>
                    <td className="px-2 py-1.5 text-xs">
                      {o.promo ? PROMO[o.promo] ?? o.promo : ""}
                      {o.coupon ? `${o.promo ? " + " : ""}cupom ${o.coupon}` : ""} · {o.plan === "lifetime" ? "Vitalícia" : o.plan === "monthly" ? "Mensal" : o.plan}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">${Number(o.amountUsd).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</td>
                    <td className="px-2 py-1.5 text-right">
                      <Badge tone={STATUS[o.status]?.tone ?? "muted"}>{STATUS[o.status]?.t ?? o.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
