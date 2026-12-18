import Link from "next/link";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getBinanceCreds, getBinanceSettings } from "@/lib/config";
import { getBinanceState } from "@/lib/payments";
import { approveDepositAction, createOrderFromDepositAction, ignoreDepositAction } from "@/app/actions/admin";
import { TxLookupPanel } from "@/components/admin/TxLookup";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, adminInput, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

type Props = { searchParams: Promise<{ msg?: string; filter?: string }> };

const FILTERS = [
  { value: "unmatched", label: "Sem pedido", icon: "❓" },
  { value: "matched", label: "Pagaram pedido", icon: "✅" },
  { value: "ignored", label: "Ignorados", icon: "🙈" },
  { value: "all", label: "Todos", icon: "🌐" },
] as const;

const STATUS = {
  matched: { tone: "ok", label: "Pagou pedido" },
  unmatched: { tone: "warn", label: "Sem pedido" },
  ignored: { tone: "muted", label: "Ignorado" },
} as const;

export default async function AdminBinance({ searchParams }: Props) {
  const { msg, filter = "unmatched" } = await searchParams;
  const [creds, settings, state] = await Promise.all([getBinanceCreds(), getBinanceSettings(), getBinanceState()]);
  const configured = Boolean(creds);
  const autoPay = settings.autoPay !== false;
  const statusFilter =
    filter === "matched" || filter === "unmatched" || filter === "ignored"
      ? eq(schema.cryptoDeposits.status, filter)
      : undefined;

  const deposits = await db()
    .select()
    .from(schema.cryptoDeposits)
    .where(statusFilter)
    .orderBy(desc(schema.cryptoDeposits.receivedAt))
    .limit(200);
  const orderIds = deposits.map((d) => d.orderId).filter((id): id is string => Boolean(id));
  const orders = orderIds.length
    ? await db()
        .select({ id: schema.orders.id, code: schema.orders.code })
        .from(schema.orders)
        .where(inArray(schema.orders.id, orderIds))
    : [];
  // 2026-12-03: contagem em cada filtro, totais de 30 dias e pedido pendente com valor parecido (sugestão pra vincular)
  const [counts, [tot], pendingOrders] = await Promise.all([
    db().execute<{ status: string; n: number }>(sql`select status, count(*)::int n from crypto_deposits group by 1`),
    db().execute<{ n: number; usd: number; unmatched: number }>(sql`
      select count(*)::int n, coalesce(sum(amount) filter (where status = 'matched' and coin in ('USDT', 'USDC')), 0)::float8 usd,
             count(*) filter (where status = 'unmatched')::int unmatched
      from crypto_deposits where received_at > now() - interval '30 days'`),
    db()
      .select({ code: schema.orders.code, payAmount: schema.orders.payAmount, amountUsd: schema.orders.amountUsd, plan: schema.orders.plan, email: schema.users.email })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(eq(schema.orders.status, "pending")),
  ]);
  const countOf = (s: string) => (s === "all" ? counts.reduce((t, c) => t + c.n, 0) : (counts.find((c) => c.status === s)?.n ?? 0));
  const suggest = (amount: number, coin: string) =>
    ["USDT", "USDC"].includes(coin.toUpperCase())
      ? pendingOrders
          .map((o) => ({ ...o, target: Number(o.payAmount ?? o.amountUsd) }))
          .filter((o) => Math.abs(o.target - amount) <= Math.max(2, o.target * 0.03))
          .sort((a, b) => Math.abs(a.target - amount) - Math.abs(b.target - amount))
          .slice(0, 3)
      : [];
  const back = `/admin/binance?filter=${filter}`;
  const lastRun = state ? new Date(state.lastRunAt) : null;
  const now = new Date();
  const stale = lastRun ? now.getTime() - lastRun.getTime() > 5 * 60_000 : true;

  return (
    <div className="flex flex-col gap-6">
      <AdminTop icon="receipts" eyebrow="Vendas"
        title="Recebimentos"
        description="Tudo que entrou na sua Binance (depósitos e Binance Pay). O que bateu com um pedido foi pago sozinho; o resto você vincula ou ignora."
      >
        <Link href="/admin/settings/binance" className={adminBtnGhost}>
          Configurar Binance
        </Link>
      </AdminTop>
      <Flash msg={msg} tight />

      {/* 18/12 (Alesson): consultar qualquer pagamento - hash da rede ou ID de transferência interna da Binance */}
      <Panel title="Consultar pagamento (hash ou ID da Binance)">
        <TxLookupPanel />
      </Panel>

      <Panel title="Leitura automática da Binance">
        <div className="flex flex-wrap items-center gap-3 text-sm text-brand-ink">
          {!configured ? (
            <Badge tone="bad">Chave não configurada</Badge>
          ) : state?.ok && !stale ? (
            <Badge tone="ok">{autoPay ? "Funcionando" : "Lendo (confirmação automática desligada)"}</Badge>
          ) : (
            <Badge tone="bad">{stale ? "Parada" : "Com erro"}</Badge>
          )}
          <span className="text-brand-ink-dim">
            Última leitura: {fmtDateTime(lastRun)}
            {state?.ok ? ` · ${state.newDeposits ?? 0} novos · ${state.matched ?? 0} pedidos pagos` : ""}
          </span>
        </div>
        {state?.error && <p className="mt-3 break-all text-xs text-red-300">Erro: {state.error}</p>}
        {state?.payError && (
          <p className="mt-2 break-all text-xs text-amber-300">Binance Pay sem leitura (os depósitos na rede seguem): {state.payError}</p>
        )}
        <p className="mt-4 text-xs text-brand-ink-dim">
          A cada minuto o servidor lê os depósitos (USDT, USDC, BTC...) e os recebimentos do Binance Pay. Quando um
          depósito em USDT ou USDC tem exatamente o valor de um pedido pendente (ex.: 99.37), o pedido é pago sozinho, a
          licença é liberada e o cliente recebe o email. O resto aparece abaixo como &quot;Sem pedido&quot; pra você
          vincular ou ignorar.
        </p>
      </Panel>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Recebimentos · 30 dias", value: String(tot?.n ?? 0) },
          { label: "Confirmado (USDT/USDC) · 30 dias", value: `$${(tot?.usd ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}` },
          { label: "Sem pedido · 30 dias", value: String(tot?.unmatched ?? 0), tone: tot?.unmatched ? "text-amber-200" : undefined },
        ].map((c) => (
          <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums ${c.tone ?? "text-chrome"}`}>{c.value}</p>
          </div>
        ))}
      </div>

      <div className={tileGrid(4, 4)}>
        {FILTERS.map((f) => (
          <a key={f.value} href={`/admin/binance?filter=${f.value}`} className={tileClass(filter === f.value, "accent", true)}>
            <TileBody icon={f.icon} label={f.label} sub={countOf(f.value)} />
          </a>
        ))}
      </div>

      <Panel title={`Recebimentos (${deposits.length})`}>
        {deposits.length === 0 && <p className="text-sm text-brand-ink-dim">Nada por aqui.</p>}
        <ul className="flex flex-col gap-3">
          {deposits.map((d) => {
            const status = STATUS[d.status];
            const code = orders.find((o) => o.id === d.orderId)?.code;
            return (
              <li key={d.id} className="rounded-xl bg-brand-surface-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-brand-ink">
                        {Number(d.amount)} {d.coin}
                      </span>
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {code && (
                        <a href={`/admin/orders?status=all&q=${code}`} className="font-mono text-xs text-brand-accent hover:underline">
                          {code}
                        </a>
                      )}
                    </p>
                    <p className="mt-1 break-all text-xs text-brand-ink-dim">
                      {fmtDateTime(d.receivedAt)} · {d.source === "pay" ? "Binance Pay" : d.source === "chain" ? `Carteira própria · ${d.network ?? ""}` : d.source === "manual" ? `Registro manual (pagamento antigo) · ${d.coin} ${d.network ?? ""}` : `Depósito ${d.network ?? ""}`}
                      {d.sender ? ` · de ${d.sender}` : ""}
                      {d.txId ? ` · ${d.txId}` : ""}
                    </p>
                  </div>
                  {d.status !== "matched" && (
                    <div className="flex flex-wrap items-center gap-2">
                      {d.status === "unmatched" && (
                        <form action={approveDepositAction} className="flex gap-2">
                          <input type="hidden" name="depositId" value={d.id} />
                          <input type="hidden" name="back" value={back} />
                          <input name="orderCode" required placeholder="AX-XXXXXX" className={`${adminInput} w-32 font-mono`} />
                          <button type="submit" className={adminBtn}>
                            Pagar pedido
                          </button>
                        </form>
                      )}
                      <form action={ignoreDepositAction}>
                        <input type="hidden" name="depositId" value={d.id} />
                        <input type="hidden" name="back" value={back} />
                        <input type="hidden" name="status" value={d.status === "ignored" ? "unmatched" : "ignored"} />
                        <button type="submit" className={adminBtnGhost}>
                          {d.status === "ignored" ? "Voltar pra lista" : "Não é de cliente"}
                        </button>
                      </form>
                    </div>
                  )}
                </div>
                {d.status === "unmatched" &&
                  suggest(Number(d.amount), d.coin).map((o) => (
                    <form key={o.code} action={approveDepositAction} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-brand-accent/30 bg-brand-accent/5 p-3 text-xs">
                      <input type="hidden" name="depositId" value={d.id} />
                      <input type="hidden" name="back" value={back} />
                      <input type="hidden" name="orderCode" value={o.code} />
                      <span className="text-brand-ink">
                        Pedido parecido: <strong className="font-mono">{o.code}</strong> · {o.plan === "lifetime" ? "Vitalícia" : o.plan === "trial" ? "Passe" : "Mensal"} · esperado{" "}
                        <strong className="font-mono">{o.target.toFixed(2)}</strong> · {o.email}
                      </span>
                      <button type="submit" className={adminBtn}>
                        Pagar este pedido
                      </button>
                    </form>
                  ))}
                {d.status === "unmatched" && (
                  <details className="mt-3 rounded-lg border border-brand-hairline bg-brand-bg/40 p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-brand-accent">Cliente pagou sem pedido? Criar pedido e aprovar</summary>
                    <form action={createOrderFromDepositAction} className="mt-3 grid gap-2 sm:grid-cols-2">
                      <input type="hidden" name="depositId" value={d.id} />
                      <input type="hidden" name="back" value={back} />
                      <input name="email" type="email" required placeholder="Email do cliente" className={adminInput} />
                      <input name="name" placeholder="Nome e sobrenome" className={adminInput} />
                      <input name="country" placeholder="País" className={adminInput} />
                      <input name="logins" required placeholder="Contas MT4 (separadas por vírgula)" className={`${adminInput} font-mono`} />
                      <select name="plan" defaultValue="monthly" className={adminInput}>
                        <option value="monthly">Mensal</option>
                        <option value="lifetime">Vitalícia</option>
                        <option value="trial:1">Passe 1 dia</option>
                        <option value="trial:3">Passe 3 dias</option>
                        <option value="trial:7">Passe 7 dias</option>
                      </select>
                      <select name="locale" defaultValue="en" className={adminInput}>
                        <option value="en">Email em inglês</option>
                        <option value="pt">Email em português</option>
                        <option value="es">Email em espanhol</option>
                      </select>
                      <label className="flex items-center gap-2 text-xs text-brand-ink-dim sm:col-span-2">
                        <input type="checkbox" name="founder" defaultChecked /> Oferta de fundador (conta uma vaga)
                      </label>
                      <button type="submit" className={`${adminBtn} sm:col-span-2`}>
                        Criar pedido de {Number(d.amount)} {d.coin} e aprovar
                      </button>
                    </form>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
