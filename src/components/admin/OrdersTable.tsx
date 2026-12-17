import { approveOrderAction, cancelOrderAction } from "@/app/actions/admin";
import { Badge, adminBtn, adminBtnDanger, adminInput, fmtDateTime, usd } from "@/components/admin/ui";
import { partnerBrokers } from "@/lib/site-config";
import type { Order, User } from "@/lib/db/schema";

const STATUS = {
  pending: { tone: "warn", label: "Pendente" },
  paid: { tone: "ok", label: "Pago" },
  cancelled: { tone: "muted", label: "Cancelado" },
} as const;

export function OrdersTable({ rows, back }: { rows: { order: Order; user: User }[]; back: string }) {
  if (rows.length === 0) return <p className="text-sm text-brand-ink-dim">Nenhum pedido aqui.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map(({ order, user }) => {
        const broker = partnerBrokers.find((b) => b.slug === order.broker)?.name;
        const status = STATUS[order.status];
        return (
          <li key={order.id} className="rounded-xl bg-brand-surface-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-brand-ink">{order.code}</span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <span className="text-xs text-brand-ink-dim">{fmtDateTime(order.createdAt)}</span>
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  <a href={`/admin/customers/${user.id}`} className="font-semibold hover:text-brand-accent">
                    {user.name ?? "-"}
                  </a>{" "}
                  · {user.country ?? "-"} ·{" "}
                  <a href={`/admin/customers/${user.id}`} className="text-brand-accent hover:underline">
                    {user.email}
                  </a>
                </p>
                <p className="mt-1 text-xs text-brand-ink-dim">
                  {/* 2026-12-03: o passe de teste aparecia como "Vitalícia" */}
                  {order.addon ? (order.addon === "slot" ? `Adicional: +${order.qty} estratégia(s) · 30 dias` : order.addon === "pro" ? `Ferramentas Pro da Vitalícia · ${order.qty * 30} dias` : `Adicional: +${order.qty} conta(s) MT4`) : order.plan === "monthly" ? "Mensal" : order.plan === "trial" ? `Passe de teste${order.passDays ? ` (${order.passDays} dia${order.passDays > 1 ? "s" : ""})` : ""}` : "Vitalícia"}
                  {order.licenseId && order.mt4Logins.length === 0 ? " (renovação)" : ""} ·{" "}
                  <strong className="text-brand-ink">{usd(order.amountUsd)}</strong>
                  {order.payAmount ? ` (exato: ${Number(order.payAmount).toFixed(2)} USDT/USDC)` : ""}
                  {Number(order.creditUsd) > 0 ? ` · crédito de passe ${usd(order.creditUsd)}` : ""}
                  {order.promo === "founder" ? " · oferta de lançamento" : order.promo === "founder-renew" ? " · renovação a preço de oferta" : ""}
                  {order.coupon ? ` · cupom ${order.coupon}` : ""}
                  {broker ? ` · desconto IB ${broker}` : ""}
                  {/* 16/12: conferência na API de parceiro da Exness */}
                  {order.brokerCheck === "ok" ? ` ✓ no seu IB${order.brokerEmail && order.brokerEmail !== user.email ? ` (${order.brokerEmail})` : ""}` : order.brokerCheck === "no" ? " ✗ FORA do seu IB na Exness" : order.brokerCheck === "error" ? " (Exness não conferiu)" : ""}
                  {order.mt4Logins.length ? ` · MT4: ${order.mt4Logins.join(", ")}` : ""}
                </p>
                {order.status === "paid" && (
                  <p className="mt-1 text-xs text-brand-ink-dim">
                    Pago em {fmtDateTime(order.paidAt)} via {order.paymentMethod ?? "-"}
                    {order.paymentRef ? ` · ref ${order.paymentRef}` : ""}
                    {order.paymentMethod?.includes("registro manual") && (
                      <a href={`/api/admin/orders/receipt/${order.id}`} target="_blank" rel="noopener" className="ml-2 text-brand-accent hover:underline">
                        📎 comprovante
                      </a>
                    )}
                  </p>
                )}
              </div>
              {order.status === "pending" && (
                <div className="flex flex-wrap items-center gap-2">
                  <form action={approveOrderAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="back" value={back} />
                    <select name="method" className={adminInput} defaultValue="usdt">
                      <option value="usdt">USDT</option>
                      <option value="binance-pay">Binance Pay</option>
                      <option value="btc">BTC</option>
                      <option value="usdc">USDC</option>
                      <option value="eth">ETH</option>
                      <option value="ltc">LTC</option>
                      <option value="manual">Outro</option>
                    </select>
                    <input name="ref" placeholder="TxID / ref (opcional)" className={`${adminInput} w-44`} />
                    <button type="submit" className={adminBtn}>
                      ✓ Aprovar
                    </button>
                  </form>
                  <form action={cancelOrderAction}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="back" value={back} />
                    <button type="submit" className={adminBtnDanger}>
                      Cancelar
                    </button>
                  </form>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
