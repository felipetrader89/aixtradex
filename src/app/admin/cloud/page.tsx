import { cloudAdminList, cloudEventsOf } from "@/lib/cloud";
import { connectCloudAction, refreshCloudAction, removeCloudAction, testOrderCloudAction } from "@/app/actions/cloud";
import { maskTail } from "@/lib/secret-box";
import { Badge, Flash, InfoRow, Panel, adminBtn, adminBtnDanger, adminBtnGhost, adminInput, adminLabel, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };
export const dynamic = "force-dynamic";

const money = (v: string | undefined, cur: string | null) => (v == null ? "-" : `${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur ?? ""}`.trim());

// 17/12: Ai X Cloud - fase 1 (laboratório): ligar uma conta DEMO da plataforma Exness pela API de negociação, ler saldo/posições
// e rodar a ordem de teste (abre, mexe no stop, fecha). Clientes entram depois que a demo provar tudo.
export default async function AdminCloud({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const rows = await cloudAdminList();
  const events = await Promise.all(rows.map((r) => cloudEventsOf(r.id, 8)));

  return (
    <div className="flex flex-col gap-5">
      <AdminTop
        icon="cloud"
        eyebrow="Ai X Cloud"
        title="Ai X Cloud"
        description="Contas da plataforma Exness operadas pelo nosso servidor, pela API de negociação: sem MT4, sem VPS e sem computador ligado. Fase 1: provar tudo numa conta demo."
      />
      <Flash msg={msg} err={err} tight />

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel title="Ligar uma conta demo" className="lg:col-span-3">
          <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm text-brand-ink-dim">
            <li>
              Na área da Exness, abra <b className="text-brand-ink">Perfil → Gerenciamento da API</b> e crie uma chave com o escopo <b className="text-brand-ink">Negociação · Acesso total</b> numa conta{" "}
              <b className="text-brand-ink">DEMO</b> da plataforma Exness.
            </li>
            <li>
              Se pedir IPs liberados, coloque <code className="rounded bg-white/5 px-1 font-mono text-brand-ink">2.25.215.59</code> (o nosso servidor).
            </li>
            <li>Copie o endereço de descoberta (DNS), o identificador da chave (exnsk-...), a chave privada (128 letras e números) e o número da conta.</li>
            <li>Cole aqui. Nada vai pelo chat. O portal confere com a Exness antes de guardar, e a chave privada fica criptografada.</li>
          </ol>
          <form action={connectCloudAction} className="grid gap-3 sm:grid-cols-2" autoComplete="off">
            <div className="sm:col-span-2">
              <label className={adminLabel} htmlFor="gateway">
                Endereço de descoberta (DNS / Gateway)
              </label>
              <input id="gateway" name="gateway" required placeholder="https://..." className={`${adminInput} w-full font-mono`} translate="no" />
            </div>
            <div>
              <label className={adminLabel} htmlFor="apiKey">
                Identificador da chave
              </label>
              <input id="apiKey" name="apiKey" required placeholder="exnsk-..." className={`${adminInput} w-full font-mono`} translate="no" />
            </div>
            <div>
              <label className={adminLabel} htmlFor="accountId">
                Número da conta de negociação
              </label>
              <input id="accountId" name="accountId" required inputMode="numeric" className={`${adminInput} w-full font-mono`} translate="no" />
            </div>
            <div className="sm:col-span-2">
              <label className={adminLabel} htmlFor="privateKey">
                Chave privada
              </label>
              <textarea id="privateKey" name="privateKey" required rows={3} spellCheck={false} className={`${adminInput} w-full font-mono text-xs`} translate="no" />
            </div>
            <div>
              <label className={adminLabel} htmlFor="label">
                Apelido (opcional)
              </label>
              <input id="label" name="label" placeholder="Demo Exness do Alesson" className={`${adminInput} w-full`} />
            </div>
            <div className="flex items-end">
              <button type="submit" className={adminBtn}>
                Conferir e ligar
              </button>
            </div>
          </form>
        </Panel>

        <Panel title="O que esta fase prova" className="lg:col-span-2">
          <ul className="space-y-2 text-sm text-brand-ink-dim">
            <li>✓ Assinatura das chamadas conferida com o exemplo oficial da Exness.</li>
            <li>• A chave entra e a conta responde (demo ou real, moeda, alavancagem).</li>
            <li>• Saldo, capital, margem e posições abertas.</li>
            <li>• Ordem de teste (só demo): abre o lote mínimo com stop e alvo, move o stop e fecha.</li>
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-brand-ink-dim">
            Depois disso: o servidor executa os sinais do Ai X Signals e as estratégias nessa conta, e abre pro cliente com o passo a passo no painel. Só conta da plataforma Exness (a API não opera
            contas MT4/MT5).
          </p>
        </Panel>
      </div>

      {rows.length === 0 ? (
        <Panel title="Contas ligadas">
          <p className="text-sm text-brand-ink-dim">Nenhuma conta ainda. Ligue a demo acima pra começar.</p>
        </Panel>
      ) : (
        rows.map((r, i) => (
          <Panel key={r.id} title={`${r.label || "Conta"} · ${r.accountId}`}>
            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <InfoRow label="Situação">
                  {r.status === "ok" ? <Badge tone="ok">Conectada</Badge> : r.status === "paused" ? <Badge tone="muted">Pausada</Badge> : <Badge tone="bad">Com erro</Badge>}{" "}
                  {r.isDemo === true ? <Badge tone="warn">DEMO</Badge> : r.isDemo === false ? <Badge tone="bad">REAL</Badge> : null}
                </InfoRow>
                <InfoRow label="Dono">{r.userId ? "Cliente" : "Teste do admin"}</InfoRow>
                <InfoRow label="Saldo">{money(r.state.balance, r.currency)}</InfoRow>
                <InfoRow label="Capital">{money(r.state.equity, r.currency)}</InfoRow>
                <InfoRow label="Margem usada">{money(r.state.usedMargin, r.currency)}</InfoRow>
                <InfoRow label="Abertas / pendentes">{`${r.state.positions ?? 0} / ${r.state.orders ?? 0}`}</InfoRow>
                <InfoRow label="Alavancagem">{r.leverage ? `1:${r.leverage}` : "-"}</InfoRow>
                <InfoRow label="Chave">{maskTail(r.apiKey, 6)}</InfoRow>
                <InfoRow label="Última leitura">{r.lastCheckAt ? fmtDateTime(r.lastCheckAt) : "-"}</InfoRow>
                {r.lastError && <p className="mt-2 text-xs text-red-300">{r.lastError}</p>}
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <form action={refreshCloudAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className={adminBtnGhost}>
                      Atualizar
                    </button>
                  </form>
                  {r.isDemo === true && (
                    <form action={testOrderCloudAction} className="flex items-end gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input name="instrument" defaultValue="XAUUSD" aria-label="Ativo" className={`${adminInput} w-28 font-mono`} translate="no" />
                      <button type="submit" className={adminBtn}>
                        Ordem de teste
                      </button>
                    </form>
                  )}
                  <form action={removeCloudAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className={adminBtnDanger}>
                      Remover
                    </button>
                  </form>
                </div>
              </div>
              <div className="min-w-0">
                <p className={adminLabel}>Diário</p>
                {events[i].length === 0 ? (
                  <p className="text-sm text-brand-ink-dim">Sem registros.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {events[i].map((e) => {
                      const steps = Array.isArray(e.detail.steps) ? (e.detail.steps as string[]) : null;
                      return (
                        <li key={e.id} className="rounded-lg border border-brand-hairline px-3 py-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={e.ok ? "ok" : "bad"}>{e.ok ? "OK" : "Falha"}</Badge>
                            <span className="font-semibold text-brand-ink">{KIND[e.kind] ?? e.kind}</span>
                            <span className="text-brand-ink-dim">{fmtDateTime(e.createdAt)}</span>
                          </div>
                          {steps ? (
                            <ul className="mt-1.5 space-y-0.5 text-brand-ink-dim">
                              {steps.map((s, k) => (
                                <li key={k} className="break-words">
                                  {s}
                                </li>
                              ))}
                            </ul>
                          ) : typeof e.detail.error === "string" ? (
                            <p className="mt-1 break-words text-red-300">{e.detail.error}</p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </Panel>
        ))
      )}
    </div>
  );
}

const KIND: Record<string, string> = { connect: "Conta ligada", check: "Leitura", test: "Ordem de teste", order: "Ordem", close: "Fechamento" };
