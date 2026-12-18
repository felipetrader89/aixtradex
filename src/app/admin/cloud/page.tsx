import { CLOUD_ROLES, cloudAdminList, cloudEventsOf } from "@/lib/cloud";
import { APPROVE_MIN_OPS, APPROVE_WR, strategyScoreboard, type StrategyScore } from "@/lib/strategy-scoreboard";
import { engineComparison } from "@/lib/cloud-engine";
import { connectCloudAction, refreshCloudAction, removeCloudAction, saveCloudSignalsAction, setCloudRoleAction, testOrderCloudAction } from "@/app/actions/cloud";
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
  const board = await strategyScoreboard().catch(() => [] as StrategyScore[]);
  const cmp = await engineComparison(7).catch(() => null);

  const accountPanel = (r: (typeof rows)[number], i: number) => (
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
            <form action={setCloudRoleAction} className="flex items-end gap-2">
              <input type="hidden" name="id" value={r.id} />
              <select name="role" defaultValue={r.role} aria-label="Função da conta" className={`${adminInput} py-1.5 text-xs`}>
                {CLOUD_ROLES.map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.icon} {x.title}
                  </option>
                ))}
              </select>
              <button type="submit" className={adminBtnGhost}>
                Mudar função
              </button>
            </form>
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
      {r.role === "signals" || r.role === "test" || r.role === "client" ? (
        <SignalsBox id={r.id} cfg={sigCfg[i]} trades={trades[i]} currency={r.currency} />
      ) : (
        <p className="mt-5 rounded-xl border border-amber-300/30 bg-amber-300/5 px-4 py-3 text-xs text-amber-100">
          ⏳ O motor desta conta ainda não está ligado: as estratégias estão sendo levadas pro servidor, uma por vez. A conta já fica conectada e acompanhada.
        </p>
      )}
    </Panel>
  );

  return (
    <div className="flex flex-col gap-5">
      <AdminTop
        icon="cloud"
        eyebrow="Ai X Cloud"
        title="Ai X Cloud"
        description="Contas da plataforma Exness operadas pelo nosso servidor, pela API de negociação: sem MT4, sem VPS e sem computador ligado. Cada motor roda numa conta demo própria, 24 horas, sem depender do notebook."
      />
      <Flash msg={msg} err={err} tight />

      {/* os 4 motores numa grade de quadrados: conta ligada, saldo e o que cada um faz */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {CLOUD_ROLES.map((role) => {
          const list = rows.filter((r) => r.role === role.key);
          return (
            <a
              key={role.key}
              href={`#motor-${role.key}`}
              className={`flex flex-col gap-1.5 rounded-2xl border p-4 transition hover:border-brand-accent/60 ${list.length ? "border-brand-accent/40 bg-brand-accent/5" : "border-amber-300/40 bg-amber-300/5"}`}
            >
              <span className="text-2xl">{role.icon}</span>
              <span className="font-display text-sm font-extrabold text-brand-ink">{role.title}</span>
              {list.length ? (
                list.map((a) => (
                  <span key={a.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-mono text-brand-ink">#{a.accountId}</span>
                    <Badge tone={a.status === "ok" ? "ok" : "bad"}>{a.status === "ok" ? "conectada" : "erro"}</Badge>
                    <span className="font-mono text-brand-ink-dim">{money(a.state.balance, a.currency)}</span>
                  </span>
                ))
              ) : (
                <span className="text-xs font-semibold text-amber-200">Falta conectar a conta</span>
              )}
              <span className="text-[11px] leading-snug text-brand-ink-dim">{role.text}</span>
            </a>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel title="Ligar uma conta (motor ou testes)" className="lg:col-span-3">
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
              <label className={adminLabel} htmlFor="role">
                Função desta conta
              </label>
              <select id="role" name="role" defaultValue="signals" className={`${adminInput} w-full`}>
                {CLOUD_ROLES.map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.icon} {x.title}
                  </option>
                ))}
              </select>
            </div>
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

      {/* 17/12 (Alesson): tudo separado por motor - cada função com a conta dela */}
      {CLOUD_ROLES.map((role) => {
        const list = rows.map((r, i) => ({ r, i })).filter((x) => x.r.role === role.key);
        return (
          <section key={role.key} id={`motor-${role.key}`} className="flex scroll-mt-24 flex-col gap-4">
            <h2 className="flex flex-wrap items-center gap-2 border-b border-brand-hairline pb-2 font-display text-lg font-extrabold text-brand-ink">
              <span>{role.icon}</span> {role.title}
              <span className="text-xs font-normal text-brand-ink-dim">· {role.text}</span>
            </h2>
            {list.length === 0 ? (
              <p className="rounded-xl border border-dashed border-brand-hairline px-4 py-3 text-sm text-brand-ink-dim">
                Nenhuma conta nesta função ainda. Ligue a conta demo dela no formulário acima, escolhendo <b className="text-brand-ink">{role.title}</b>.
              </p>
            ) : (
              list.map(({ r, i }) => accountPanel(r, i))
            )}
            {role.key === "approved" && <Scoreboard rows={board} />}
            {role.key === "signals" && cmp && <EnginePanel cmp={cmp} />}
          </section>
        );
      })}
      {rows.some((r) => r.role === "client") && (
        <section className="flex flex-col gap-4">
          <h2 className="border-b border-brand-hairline pb-2 font-display text-lg font-extrabold text-brand-ink">👤 Contas de clientes</h2>
          {rows.map((r, i) => (r.role === "client" ? accountPanel(r, i) : null))}
        </section>
      )}
    </div>
  );
}

const KIND: Record<string, string> = { connect: "Conta ligada", check: "Leitura", test: "Ordem de teste", order: "Ordem de sinal", close: "Fechamento", stop: "Stop movido", skip: "Sinal pulado", guard: "Proteção", error: "Erro", engine: "Motor na nuvem", "engine-skip": "Motor na nuvem: não entrou" };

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

const DEMO_NAME: Record<string, string> = { "74033338": "Exness 1", "74034980": "Exness 2", "4962145": "FP" };
const ST_LOOK: Record<StrategyScore["status"], [string, "ok" | "warn" | "muted"]> = { approved: ["aprovada", "ok"], watch: ["em observação", "warn"], no: ["não", "muted"] };

// placar das estratégias das 3 demos: quem entra no motor das aprovadas (acerto real conta as ordens abertas no prejuízo)
function Scoreboard({ rows }: { rows: StrategyScore[] }) {
  const sign = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
  return (
    <Panel title={`Placar das estratégias nas 3 demos · aprovada = acerto real ${APPROVE_WR}%+, ${APPROVE_MIN_OPS}+ operações e resultado positivo`}>
      <p className="mb-3 text-xs leading-relaxed text-brand-ink-dim">
        Conta só desde que cada estratégia entrou no lugar dela. <b className="text-brand-ink">Acerto real</b> e <b className="text-brand-ink">resultado real</b> incluem as ordens ABERTAS: ordem aberta no
        prejuízo conta como perda até fechar (uma grade parece 100% olhando só as fechadas). <b className="text-brand-ink">R</b> = resultado ÷ o que cada operação arriscava na entrada
        (régua interna: tira o peso do ouro/prata com 0,01 fixo; -1R = perdeu o stop inteiro). Com o risco conhecido, &quot;resultado positivo&quot; é em R. Só você vê o R; o cliente vê dinheiro.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="text-brand-ink-dim">
            <tr>
              <th className="py-2 pr-2 font-medium">Estratégia</th>
              <th className="py-2 pr-2 font-medium">Conta</th>
              <th className="py-2 pr-2 font-medium">Fechadas</th>
              <th className="py-2 pr-2 font-medium">Acerto (fechadas)</th>
              <th className="py-2 pr-2 font-medium">Abertas</th>
              <th className="py-2 pr-2 font-medium">Acerto real</th>
              <th className="py-2 pr-2 font-medium">Fator</th>
              <th className="py-2 pr-2 text-right font-medium">Fechado</th>
              <th className="py-2 pr-2 text-right font-medium">Aberto</th>
              <th className="py-2 pr-2 text-right font-medium">Resultado real</th>
              <th className="py-2 pr-2 text-right font-medium" title="R real (fechadas + abertas) e R médio por operação">R real · por op.</th>
              <th className="py-2 font-medium">Situação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.login}-${r.slot}`} className="border-t border-brand-hairline">
                <td className="py-1.5 pr-2">
                  <span className="font-semibold text-brand-ink">{r.name}</span>
                  <span className="block max-w-[16rem] truncate text-[10px] text-brand-ink-dim">{r.symbols.join(" · ")}</span>
                </td>
                <td className="py-1.5 pr-2 text-brand-ink-dim">{DEMO_NAME[r.login] ?? r.login}</td>
                <td className="py-1.5 pr-2 font-mono">{r.closed}</td>
                <td className="py-1.5 pr-2 font-mono">{r.closed ? `${r.wrClosed}%` : "-"}</td>
                <td className="py-1.5 pr-2 font-mono">{r.openN ? `${r.openN}${r.openLosing ? ` (${r.openLosing} no prejuízo)` : ""}` : "-"}</td>
                <td className={`py-1.5 pr-2 font-mono font-bold ${r.wrReal >= APPROVE_WR ? "text-brand-accent" : "text-brand-ink"}`}>{r.closed + r.openLosing ? `${r.wrReal}%` : "-"}</td>
                <td className="py-1.5 pr-2 font-mono">{r.pf === 99 ? "∞" : r.pf || "-"}</td>
                <td className={`py-1.5 pr-2 text-right font-mono ${r.closedNet > 0 ? "text-brand-accent" : r.closedNet < 0 ? "text-red-300" : ""}`}>{sign(r.closedNet)}</td>
                <td className={`py-1.5 pr-2 text-right font-mono ${r.floating > 0 ? "text-brand-accent" : r.floating < 0 ? "text-red-300" : ""}`}>{r.openN ? sign(r.floating) : "-"}</td>
                <td className={`py-1.5 pr-2 text-right font-mono font-bold ${r.realNet > 0 ? "text-brand-accent" : r.realNet < 0 ? "text-red-300" : ""}`}>{sign(r.realNet)}</td>
                <td className={`py-1.5 pr-2 text-right font-mono font-bold ${r.rReal > 0 ? "text-brand-accent" : r.rReal < 0 ? "text-red-300" : ""}`} title={`${r.rN} de ${r.closed} fechadas com o risco da entrada conhecido`}>
                  {r.rN ? `${sign(r.rReal)}R` : "-"}
                  {r.rN > 0 && <span className="block text-[10px] font-normal text-brand-ink-dim">{`${sign(r.rAvg)}R/op · ${r.rN}/${r.closed}`}</span>}
                </td>
                <td className="py-1.5">
                  <Badge tone={ST_LOOK[r.status][1]}>{ST_LOOK[r.status][0]}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

type Cmp = Awaited<ReturnType<typeof engineComparison>>;
const METHOD: Record<string, string> = { turtle: "Tartaruga", pdhl: "Ouro máx/mín de ontem" };
const hm = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// 17/12: motor de sinais na nuvem EM SOMBRA x motor do MT4 (notebook): o que a nuvem publicaria e se o MT4 publicou o mesmo
function EnginePanel({ cmp }: { cmp: NonNullable<Cmp> }) {
  const realById = new Map(cmp.real.map((r) => [r.id, r]));
  const hits = cmp.cloud.filter((c) => c.matchedSignalId).length;
  return (
    <Panel title={`Motor de sinais na nuvem · em sombra (7 dias): ${cmp.cloud.length} da nuvem · ${cmp.real.length} do MT4 · ${hits} iguais`}>
      <p className="mb-3 text-xs leading-relaxed text-brand-ink-dim">
        A nuvem roda as mesmas regras do motor do MT4 (tartaruga nas moedas e ouro na máxima/mínima de ontem) lendo os preços desta conta, mas <b className="text-brand-ink">ainda não publica</b>:
        só anota. Quando os dois baterem por 1 semana, a nuvem passa a publicar e o MT4 do notebook pode ser desligado.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <p className={adminLabel}>O que a nuvem publicaria</p>
          {cmp.cloud.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhum ainda. A tartaruga olha as moedas a cada 15 min (7-20 h UTC) e o ouro é checado a cada minuto (7-17 h UTC).</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-xs">
              {cmp.cloud.map((c) => {
                const r = c.matchedSignalId ? realById.get(c.matchedSignalId) : null;
                return (
                  <li key={c.id} className="rounded-lg border border-brand-hairline px-3 py-2">
                    <span className="font-semibold text-brand-ink">{`${c.symbol} ${c.side ? "venda" : "compra"}`}</span>
                    <span className="text-brand-ink-dim">{` · ${METHOD[c.method] ?? c.method} · ${hm(c.createdAt)} · entrada ${Number(c.entry)}`}</span>{" "}
                    {r ? <Badge tone="ok">{`igual ao MT4 #${r.id} (${Number(r.entry)})`}</Badge> : <Badge tone="warn">MT4 não publicou</Badge>}
                    {c.note && <p className="mt-0.5 text-[11px] text-brand-ink-dim">{c.note}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="min-w-0">
          <p className={adminLabel}>O que o MT4 publicou e a nuvem não viu</p>
          {cmp.missed.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nada: tudo o que o MT4 publicou a nuvem também viu.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-xs">
              {cmp.missed.map((r) => (
                <li key={r.id} className="rounded-lg border border-brand-hairline px-3 py-2">
                  <span className="font-semibold text-brand-ink">{`#${r.id} ${r.symbol} ${r.side ? "venda" : "compra"}`}</span>
                  <span className="text-brand-ink-dim">{` · ${METHOD[r.method ?? ""] ?? r.method} · ${hm(r.createdAt)} · entrada ${Number(r.entry)} · ${r.status}`}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}
