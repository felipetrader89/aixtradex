import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getBinanceCreds, getBinanceSettings, getSetting, getWallets, isAutoPayActive } from "@/lib/config";

export const dynamic = "force-dynamic";
import { SELF_CUSTODY_KEYS, getChainState } from "@/lib/chain-watch";
import { METHOD_LABELS } from "@/lib/payment-methods";
import { saveTronKeyAction, saveWalletsAction, verifyWalletsAction } from "@/app/actions/settings";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, adminInput, fmtDateTime } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

export default async function WalletsSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [wallets, saved, creds, auto, chainState, chainCfg, byMethod] = await Promise.all([
    getWallets(),
    getBinanceSettings(),
    getBinanceCreds(),
    isAutoPayActive(),
    getChainState(),
    getSetting("chain"),
    // 2026-12-03: quanto entrou por forma de pagamento (pedidos pagos nos últimos 30 dias)
    db().execute<{ method: string | null; n: number; usd: number }>(sql`
      select payment_method method, count(*)::int n, coalesce(sum(amount_usd), 0)::float8 usd
      from orders where status = 'paid' and paid_at > now() - interval '30 days' group by 1 order by 3 desc`),
  ]);
  const methodTotal = Math.max(1, byMethod.reduce((t, m) => t + Number(m.usd), 0));
  const selfWallets = wallets.filter((w) => w.self && w.enabled && w.value);
  const check = saved.walletCheck;

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      <Panel title="Quanto entrou por forma de pagamento · 30 dias">
        {byMethod.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhum pedido pago nos últimos 30 dias.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {byMethod.map((m) => (
              <li key={m.method ?? "?"}>
                <div className="flex justify-between gap-2 text-sm">
                  <span className="text-brand-ink">{(m.method && METHOD_LABELS[m.method as keyof typeof METHOD_LABELS]) || m.method || "Sem forma registrada (aprovado à mão)"}</span>
                  <span className="font-mono text-brand-ink-dim">
                    {m.n} pedido(s) · ${Number(m.usd).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
                  <div className="h-full rounded-full bg-brand-accent" style={{ width: `${(Number(m.usd) / methodTotal) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Formas de pagamento do checkout">
        <p className="mb-5 text-sm text-brand-ink-dim">
          O que estiver ligado aparece pro cliente na página de pagamento e na Minha Conta. As marcadas como{" "}
          <Badge tone="ok">automática</Badge> são confirmadas sozinhas pela Binance (quando a conexão está ligada) - por isso os
          endereços precisam ser <strong className="text-brand-ink">da mesma conta Binance conectada</strong>.
        </p>

        <form action={saveWalletsAction} className="flex flex-col gap-3">
          {wallets.map((w) => {
            const binanceAddress = check?.binanceAddresses?.[w.key];
            // Compara com o endereço salvo AGORA (se você editou depois da conferência, o selo acompanha).
            const result = binanceAddress
              ? binanceAddress.toLowerCase() === w.value.toLowerCase()
                ? "ok"
                : "different"
              : check?.results[w.key];
            return (
              <div key={w.key} className="rounded-xl bg-brand-surface-2 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-brand-ink">{METHOD_LABELS[w.key]}</span>
                    {w.auto && <Badge tone={auto ? "ok" : "muted"}>automática</Badge>}
                    {w.self && <Badge tone="ok">carteira própria</Badge>}
                    {!w.self && result === "ok" && <Badge tone="ok">✓ bate com a Binance</Badge>}
                    {!w.self && result === "different" && <Badge tone="warn">diferente da Binance</Badge>}
                    {result === "error" && <Badge tone="muted">não deu pra conferir</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    {SELF_CUSTODY_KEYS.includes(w.key) && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-brand-ink-dim" title="Endereço de uma carteira só sua (autocustódia). O site lê a rede direto, sem o formulário de remetente da Binance.">
                        <input type="checkbox" name={`self_${w.key}`} defaultChecked={w.self} className="h-4 w-4 accent-[#33d6a0]" />
                        Carteira própria (o site lê a rede)
                      </label>
                    )}
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-brand-ink-dim">
                      <input type="checkbox" name={`enabled_${w.key}`} defaultChecked={w.enabled} className="h-4 w-4 accent-[#33d6a0]" />
                      Mostrar no checkout
                    </label>
                  </div>
                </div>
                <input
                  name={`value_${w.key}`}
                  defaultValue={w.value}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={w.key === "binancePay" ? "Seu Pay ID (só números)" : "Endereço da carteira"}
                  className={`${adminInput} w-full font-mono text-xs`}
                />
                {!w.self && result === "different" && binanceAddress && (
                  <p className="mt-2 break-all text-xs text-amber-300">
                    A Binance informa hoje: <span className="font-mono">{binanceAddress}</span>. Se o endereço acima for antigo, ele
                    ainda pode funcionar - mas o mais seguro é usar o atual.
                  </p>
                )}
                {w.key === "binancePay" && (
                  <p className="mt-2 text-xs text-brand-ink-dim">
                    O Pay ID não dá pra conferir automaticamente: veja no app da Binance em Perfil → Pay ID.
                  </p>
                )}
              </div>
            );
          })}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="submit" className={adminBtn}>
              Salvar carteiras
            </button>
          </div>
        </form>
      </Panel>

      <Panel title="Carteira própria (leitura da rede)">
        <p className="mb-4 max-w-3xl text-sm text-brand-ink-dim">
          Marque <strong className="text-brand-ink">Carteira própria</strong> nas formas acima cujo endereço é de uma carteira só sua (Trust
          Wallet, Blockchain.com etc.). O site confere a rede a cada minuto e aprova sozinho pelo valor exato - sem o formulário de
          remetente da Binance. Aqui fica só o endereço público: o site enxerga o que entra, mas não consegue mover nada. Guarde a
          frase de recuperação da carteira longe do computador e nunca mande pra ninguém.
        </p>
        {selfWallets.length > 0 ? (
          <ul className="mb-5 flex flex-col gap-2">
            {selfWallets.map((w) => {
              const st = chainState[w.key];
              return (
                <li key={w.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-surface-2 px-3 py-2 text-xs">
                  <span className="font-semibold text-brand-ink">{METHOD_LABELS[w.key]}</span>
                  <span className={st ? (st.ok ? "text-brand-accent" : "text-amber-300") : "text-brand-ink-dim"}>
                    {!st ? "aguardando a primeira leitura (até 1 min)" : st.ok ? `lendo a rede · última leitura ${fmtDateTime(new Date(st.at))} · ${st.seen ?? 0} recebimento(s)` : `erro na última leitura: ${st.error}`}
                  </span>
                  {/* testado em 30/11: sem chave a TronGrid devolve listas vazias de vez em quando (pagamento só entra numa rodada seguinte) */}
                  {w.key === "usdtTrc20" && !chainCfg?.tronKeyHint && (
                    <span className="w-full text-amber-300">⚠️ Falta a chave do TronGrid (abaixo). Sem ela a rede Tron pode atrasar a confirmação dos pagamentos.</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mb-5 text-xs text-brand-ink-dim">Nenhuma forma marcada como carteira própria ainda.</p>
        )}
        <form action={saveTronKeyAction} className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs text-brand-ink-dim">
            Chave do TronGrid (grátis em trongrid.io, pra rede Tron/TRC-20){chainCfg?.tronKeyHint ? ` · salva: ${chainCfg.tronKeyHint}` : ""}
            <input name="tronKey" type="password" autoComplete="off" placeholder={chainCfg?.tronKeyHint ? "deixe vazio e salve pra remover" : "cole a chave aqui"} className={`${adminInput} font-mono text-xs`} />
          </label>
          <button type="submit" className={adminBtn}>
            Salvar chave
          </button>
        </form>
      </Panel>

      <Panel title="Conferir com a Binance">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-brand-ink-dim">
            Compara cada endereço acima com o endereço de depósito que a Binance informa pra conta conectada (USDT, USDC, BTC, ETH,
            LTC).{" "}
            {check ? `Última conferência: ${fmtDateTime(new Date(check.at))}.` : "Ainda não conferido."}
          </p>
          <form action={verifyWalletsAction}>
            <button type="submit" className={creds ? adminBtn : adminBtnGhost} disabled={!creds}>
              Conferir com a Binance
            </button>
          </form>
        </div>
        {!creds && <p className="mt-3 text-xs text-amber-300">Conecte a chave na aba Binance primeiro.</p>}
      </Panel>
    </div>
  );
}
