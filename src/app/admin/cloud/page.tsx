import { cloudAdminList, cloudEventsOf } from "@/lib/cloud";
import { connectCloudAction, refreshCloudAction, removeCloudAction, saveCloudSignalsAction, testOrderCloudAction } from "@/app/actions/cloud";
import { cloudSignalSettings, cloudTradesOf } from "@/lib/cloud-signals";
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
  const sigCfg = await Promise.all(rows.map((r) => cloudSignalSettings(r)));
  const trades = await Promise.all(rows.map((r) => cloudTradesOf(r.id, 20)));

  return (
    <div className="flex flex-col gap-5">
      <AdminTop
        icon="cloud"
        eyebrow="Ai X Cloud"
        title="Ai X Cloud"
        description="Contas da plataforma Exness operadas pelo nosso servidor, pela API de negociação: sem MT4, sem VPS e sem computador ligado. Fase atual: sinais reais rodando na demo antes de abrir pros clientes."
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

        <Panel title="O que já foi provado na demo (17/12)" className="lg:col-span-2">
          <ul className="space-y-2 text-sm text-brand-ink-dim">
            <li>✓ Assinatura das chamadas igual ao exemplo oficial da Exness.</li>
            <li>✓ Conta, saldo, capital, margem e posições abertas.</li>
            <li>✓ Entrada pelo risco, uma posição por alvo, com stop e alvo gravados na Exness.</li>
            <li>✓ Escada do stop quando a sala marca o alvo (confirmada pela Exness).</li>
            <li>✓ Stop móvel em meio alvo dos sinais do ouro, igual ao Connector 3.9.</li>
            <li>✓ Fecha quando a sala cancela ou encerra e traz o resultado do histórico.</li>
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-brand-ink-dim">
            Próximo: acompanhar os sinais reais nesta demo e abrir pro cliente com o passo a passo no painel. Só conta da plataforma Exness (a API não opera contas MT4/MT5).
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
                          ) : (
                            <>
                              {summary(e.detail) && <p className="mt-1 break-words text-brand-ink-dim">{summary(e.detail)}</p>}
                              {typeof e.detail.error === "string" && <p className="mt-1 break-words text-red-300">{e.detail.error}</p>}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
            <SignalsBox id={r.id} cfg={sigCfg[i]} trades={trades[i]} currency={r.currency} />
          </Panel>
        ))
      )}
    </div>
  );
}

const KIND: Record<string, string> = { connect: "Conta ligada", check: "Leitura", test: "Ordem de teste", order: "Ordem de sinal", close: "Fechamento", stop: "Stop movido", skip: "Sinal pulado", guard: "Proteção", error: "Erro" };

const MODES: [string, string][] = [
  ["split123", "Dividir em 3 alvos (TP1, TP2, TP3)"],
  ["split12", "Dividir em 2 alvos (TP1, TP2)"],
  ["split1234", "Dividir em 4 alvos"],
  ["split12345", "Dividir em 5 alvos"],
  ["partial3", "Parcial no TP1 + resto até o TP3"],
  ["tp1", "Tudo no TP1"],
  ["tp2", "Tudo no TP2"],
  ["tp3", "Tudo no TP3"],
];
const TRAILS: [string, string][] = [
  ["off", "Desligada"],
  ["be2", "Zero a zero no TP2, depois um alvo atrás"],
  ["full", "Um alvo atrás (entrada no TP1)"],
  ["half", "Meio canal"],
];
const ST: Record<string, [string, "ok" | "warn" | "bad" | "muted"]> = {
  sending: ["enviando", "warn"],
  open: ["aberta", "ok"],
  closed: ["fechada", "muted"],
  failed: ["recusada", "bad"],
  skipped: ["pulado", "muted"],
};

type Cfg = Awaited<ReturnType<typeof cloudSignalSettings>>;
type TradeRow = Awaited<ReturnType<typeof cloudTradesOf>>[number];

// Ai X Signals executado pelo servidor nessa conta: liga/desliga, gerenciamento e as últimas partes
function SignalsBox({ id, cfg, trades, currency }: { id: number; cfg: Cfg; trades: TradeRow[]; currency: string | null }) {
  const closed = trades.filter((t) => t.status === "closed");
  const net = closed.reduce((a, t) => a + Number(t.profit ?? 0), 0);
  const pausedTill = cfg.pausedUntil ? new Date(cfg.pausedUntil) : null;
  return (
    <div className="mt-6 border-t border-brand-hairline pt-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold text-brand-ink">📡 Ai X Signals na nuvem</p>
        {cfg.active ? <Badge tone="ok">Ligado</Badge> : <Badge tone="muted">Desligado</Badge>}
        {pausedTill && pausedTill > new Date() && <Badge tone="bad">{`Parado até ${fmtDateTime(pausedTill)}`}</Badge>}
        {cfg.active && cfg.since && <span className="text-xs text-brand-ink-dim">{`desde ${fmtDateTime(new Date(cfg.since))}`}</span>}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <form action={saveCloudSignalsAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <label className="flex items-center gap-2 text-sm text-brand-ink sm:col-span-2">
            <input type="checkbox" name="active" defaultChecked={cfg.active} className="h-4 w-4 accent-[#2ee6a6]" />
            Executar os sinais do Ai X Signals nesta conta
          </label>
          <div>
            <label className={adminLabel} htmlFor={`risk${id}`}>
              Risco por sinal (% do saldo)
            </label>
            <input id={`risk${id}`} name="riskPct" inputMode="decimal" defaultValue={String(cfg.riskPct)} className={`${adminInput} w-full`} />
          </div>
          <div>
            <label className={adminLabel} htmlFor={`max${id}`}>
              Máximo de sinais abertos
            </label>
            <input id={`max${id}`} name="maxOpen" inputMode="numeric" defaultValue={String(cfg.maxOpen)} className={`${adminInput} w-full`} />
          </div>
          <div className="sm:col-span-2">
            <label className={adminLabel} htmlFor={`mode${id}`}>
              Alvos
            </label>
            <select id={`mode${id}`} name="mode" defaultValue={cfg.mode} className={`${adminInput} w-full`}>
              {MODES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={adminLabel} htmlFor={`trail${id}`}>
              Escada do stop
            </label>
            <select id={`trail${id}`} name="trailMode" defaultValue={cfg.trail ? cfg.trailMode : "off"} className={`${adminInput} w-full`}>
              {TRAILS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={adminLabel} htmlFor={`loss${id}`}>
              Limite de perda do dia (%)
            </label>
            <input id={`loss${id}`} name="dailyLossPct" inputMode="decimal" defaultValue={String(cfg.dailyLossPct)} className={`${adminInput} w-full`} />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={adminBtn}>
              Salvar
            </button>
            <p className="mt-2 text-xs text-brand-ink-dim">
              Mesmas regras do Ai X Connector: só sinais publicados depois de ligar, até {cfg.maxDelayMin} min de atraso, filtro de notícia, sem entrada das 21h às 23h UTC nem no fim de
              semana (menos cripto), lote pelo risco arredondado pra baixo e uma posição por alvo, com o alvo gravado na Exness.
            </p>
          </div>
        </form>
        <div className="min-w-0">
          <p className={adminLabel}>{`Últimas ordens dos sinais${closed.length ? ` · fechadas: ${net >= 0 ? "+" : ""}${net.toFixed(2)} ${currency ?? ""}` : ""}`}</p>
          {trades.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhuma ainda. Entra no próximo sinal publicado.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-brand-ink-dim">
                    <th className="py-1 pr-2">Sinal</th>
                    <th className="py-1 pr-2">Ativo</th>
                    <th className="py-1 pr-2">Lote</th>
                    <th className="py-1 pr-2">Alvo</th>
                    <th className="py-1 pr-2">Situação</th>
                    <th className="py-1 pr-2 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {trades.map((t) => (
                    <tr key={t.id} className="border-t border-brand-hairline align-top">
                      <td className="py-1.5 pr-2 font-mono">{`#${t.signalId}${t.part ? `·${t.part}` : ""}`}</td>
                      <td className="py-1.5 pr-2">{`${t.instrument} ${t.side ? "venda" : "compra"}`}</td>
                      <td className="py-1.5 pr-2 font-mono">{t.part ? t.volume : "-"}</td>
                      <td className="py-1.5 pr-2 font-mono">{t.tp ?? "-"}</td>
                      <td className="py-1.5 pr-2">
                        <Badge tone={ST[t.status]?.[1] ?? "muted"}>{ST[t.status]?.[0] ?? t.status}</Badge>
                        {t.error && <p className="mt-1 max-w-[16rem] break-words text-brand-ink-dim">{t.error}</p>}
                      </td>
                      <td className={`py-1.5 pr-2 text-right font-mono ${Number(t.profit ?? 0) > 0 ? "text-brand-accent" : Number(t.profit ?? 0) < 0 ? "text-red-300" : ""}`}>
                        {t.profit != null ? `${Number(t.profit) > 0 ? "+" : ""}${Number(t.profit).toFixed(2)}` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// uma linha legível do que aconteceu (sinal, ativo, lote, stop, motivo, resultado)
function summary(d: Record<string, unknown>) {
  const v = (k: string) => (d[k] == null || d[k] === "" ? null : String(d[k]));
  return [
    v("signal") && `sinal #${v("signal")}${v("part") ? ` parte ${v("part")}` : ""}`,
    v("symbol") && `${v("symbol")}${v("side") ? ` ${v("side")}` : ""}`,
    v("volume") && `lote ${v("volume")}`,
    v("sl") && `stop ${v("sl")}`,
    v("tp") && `alvo ${v("tp")}`,
    v("to") && `stop → ${v("to")}`,
    v("why"),
    v("profit") && `resultado ${Number(v("profit")) > 0 ? "+" : ""}${v("profit")}`,
    v("isDemo") && (d.isDemo ? "demo" : "real"),
    v("balance") && `saldo ${v("balance")} ${v("currency") ?? ""}`.trim(),
  ]
    .filter(Boolean)
    .join(" · ");
}
