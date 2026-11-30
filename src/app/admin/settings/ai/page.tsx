import { AI_CLIENT_DAILY_DEFAULT, BIAS_EVERY_DEFAULT, BIAS_EVERY_OPTIONS, REVIEW_DAILY_DEFAULT, REVIEW_DAILY_OPTIONS, REVIEW_EVERY_DEFAULT, REVIEW_EVERY_OPTIONS, SCAN_DAILY_DEFAULT, SCAN_DAILY_OPTIONS, getAiKey, getAiSettings } from "@/lib/config";
import { biasUsage30d, currentBias } from "@/lib/market-bias";
import { symbolLabel } from "@/lib/robot-options";
import { AI_MODEL, aiUsage30d } from "@/lib/ai-analysis";
import { removeAiKeyAction, saveAiKeyAction, saveAiLimitAction, saveBiasEveryAction, saveBiasNewsAction, saveReviewDailyAction, saveReviewEveryAction, saveScanLimitAction, testAiAction } from "@/app/actions/settings";
import { reviewUsage30d } from "@/lib/trade-review";
import { FEATURE_LABEL, MODEL_FOR, aiBudget, aiSpendReport, spentToday, type AiFeature } from "@/lib/ai-usage";
import { saveAiBudgetAction } from "@/app/actions/settings";
import { DayBars } from "@/components/admin/DayBars";
import { Badge, Flash, InfoRow, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDateTime } from "@/components/admin/ui";

const serverNow = () => Date.now();

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

// Preço do Claude Opus 5.5 ($por milhão de tokens) - pra estimar o gasto.
const PRICE_IN = 4;
const PRICE_OUT = 20;

export default async function AiSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [saved, creds] = await Promise.all([getAiSettings(), getAiKey()]);
  const [usage, biasUse, bias, reviewUse] = await Promise.all([aiUsage30d(), biasUsage30d(), currentBias(), reviewUsage30d()]);
  const [budget, today, spend] = await Promise.all([aiBudget(), spentToday(true), aiSpendReport()]);
  const now = serverNow();
  const dayMap = new Map(spend.byDay.map((r) => [r.d, r]));
  const spendDays = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(now - (29 - i) * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const r = dayMap.get(d);
    return { d, v: Number(r?.usd ?? 0), n: r?.n ?? 0 };
  });
  const pctToday = budget.daily > 0 ? (today / budget.daily) * 100 : 0;
  const usd = (v: number) => `$${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const reviewCost = (reviewUse.input * PRICE_IN + reviewUse.output * PRICE_OUT) / 1_000_000;
  const reviewDaily = saved.reviewDaily ?? REVIEW_DAILY_DEFAULT;
  const reviewEvery = saved.reviewEvery ?? REVIEW_EVERY_DEFAULT;
  const cost = (usage.input * PRICE_IN + usage.output * PRICE_OUT) / 1_000_000;
  const biasCost = (biasUse.input * PRICE_IN + biasUse.output * PRICE_OUT) / 1_000_000;
  const biasEvery = saved.biasEvery ?? BIAS_EVERY_DEFAULT;
  const biasLabel: Record<string, string> = { buy: "Compra", sell: "Venda", both: "Os dois lados", none: "Não operar" };
  const daily = saved.clientDaily ?? AI_CLIENT_DAILY_DEFAULT;
  const scanDaily = saved.scanDaily ?? SCAN_DAILY_DEFAULT;

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      {/* ===== GASTO DA IA E LIMITE DO DIA (2026-11-30) ===== */}
      <Panel title="Gasto da IA - quanto cada função consome">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">Hoje (horário de Brasília)</p>
            <p className={`mt-1 font-display text-4xl font-extrabold tabular-nums ${pctToday >= 100 ? "text-red-300" : pctToday >= budget.alertPct ? "text-amber-200" : "text-chrome"}`}>{usd(today)}</p>
            {budget.daily > 0 ? (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-surface-2">
                  <div className={`h-full rounded-full ${pctToday >= 100 ? "bg-red-400" : pctToday >= budget.alertPct ? "bg-amber-300" : "bg-brand-accent"}`} style={{ width: `${Math.min(100, pctToday)}%` }} />
                </div>
                <p className="mt-1 text-xs text-brand-ink-dim">
                  {Math.round(pctToday)}% do limite de {usd(budget.daily)} por dia
                  {pctToday >= 100 ? " · funções automáticas pausadas até amanhã" : ""}
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-amber-200">Sem limite diário.</p>
            )}
            <form action={saveAiBudgetAction} className="mt-4 flex flex-wrap items-end gap-2">
              <label className="text-xs">
                <span className={adminLabel}>Limite por dia (US$)</span>
                <input name="daily" defaultValue={budget.daily} inputMode="decimal" className={`${adminInput} w-28`} />
              </label>
              <label className="text-xs">
                <span className={adminLabel}>Avisar no sininho em</span>
                <select name="alertPct" defaultValue={budget.alertPct} className={`${adminInput} w-28`}>
                  {[50, 70, 80, 90].map((p) => (
                    <option key={p} value={p}>
                      {p}%
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={adminBtn}>
                Salvar
              </button>
            </form>
            <p className="mt-3 text-xs leading-relaxed text-brand-ink-dim">
              No limite, o trader sênior, a busca de notícias e o Comentarista param até a virada do dia (Brasília). O Assistente IA pedido pelo cliente continua.
              0 = sem limite. Dica: no console da Anthropic (Settings → Limits) também dá pra pôr um teto mensal e aviso por email.
            </p>
          </div>
          <div>
            <DayBars bars={spendDays} mode="revenue" height={120} />
          </div>
        </div>
        <div className="-mx-2 mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
              <tr>
                <th className="px-2 pb-2">Função</th>
                <th className="px-2 pb-2">Modelo</th>
                <th className="px-2 pb-2 text-right">Hoje</th>
                <th className="px-2 pb-2 text-right">7 dias</th>
                <th className="px-2 pb-2 text-right">30 dias</th>
                <th className="px-2 pb-2 text-right">Chamadas · buscas (30 d)</th>
              </tr>
            </thead>
            <tbody>
              {spend.byFeature.map((f) => (
                <tr key={f.feature} className="border-t border-brand-hairline/60">
                  <td className="px-2 py-1.5 text-brand-ink">{FEATURE_LABEL[f.feature as AiFeature] ?? f.feature}</td>
                  <td className="px-2 py-1.5 font-mono text-[11px] text-brand-ink-dim">{MODEL_FOR[f.feature as AiFeature] ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{usd(Number(f.today))}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{usd(Number(f.d7))}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold">{usd(Number(f.d30))}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-xs text-brand-ink-dim">
                    {f.calls30} · {f.searches30}
                  </td>
                </tr>
              ))}
              {!spend.byFeature.length && (
                <tr>
                  <td colSpan={6} className="px-2 py-3 text-xs text-brand-ink-dim">
                    O registro começou em 30/11/2026. As chamadas aparecem aqui assim que a IA voltar a rodar (com crédito na conta da Anthropic).
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Situação" className="lg:col-span-2">
          <InfoRow label="Análise por IA">{creds ? <Badge tone="ok">Ligada</Badge> : <Badge tone="warn">Sem chave</Badge>}</InfoRow>
          {creds && <InfoRow label="Chave">{creds.source === "admin" ? `…${saved.keyHint ?? ""} (painel)` : "Servidor (.env)"}</InfoRow>}
          <InfoRow label="Modelo">{AI_MODEL}</InfoRow>
          {saved.lastTest && (
            <InfoRow label="Último teste">
              {saved.lastTest.ok ? <Badge tone="ok">OK</Badge> : <Badge tone="bad">Falhou</Badge>} {fmtDateTime(new Date(saved.lastTest.at))}
            </InfoRow>
          )}
          <InfoRow label="Últimos 30 dias">{`${usage.n} análise(s) · ~$${cost.toFixed(2)}`}</InfoRow>
          <p className="mt-4 text-xs text-brand-ink-dim">
            A IA lê as estatísticas da conta (resultados reais, leituras de velas e o que funciona na comunidade) e escreve uma análise curta com os
            próximos passos, no idioma do cliente. Os números e as combinações com botão Aplicar continuam vindo do portal. Cada análise custa em média
            $0,05 a 0,15 na conta da Anthropic.
          </p>
          {creds && (
            <div className="mt-4 flex flex-wrap gap-2">
              <form action={testAiAction}>
                <button type="submit" className={adminBtnGhost}>
                  Testar conexão
                </button>
              </form>
              {creds.source === "admin" && (
                <form action={removeAiKeyAction}>
                  <button type="submit" className={adminBtnGhost}>
                    Remover chave
                  </button>
                </form>
              )}
            </div>
          )}
        </Panel>

        <Panel title={creds ? "Trocar a chave da API" : "Ligar a análise por IA"} className="lg:col-span-3">
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-brand-ink-dim">
            <li>Entre em console.anthropic.com (mesma conta do Claude ou uma nova).</li>
            <li>Em Billing, coloque crédito ($5 ou 10 dão pra centenas de análises).</li>
            <li>Em API Keys, crie uma chave chamada &quot;Ai X TradeX portal&quot; e cole aqui.</li>
          </ol>
          <form action={saveAiKeyAction} className="flex flex-col gap-3">
            <div>
              <label className={adminLabel} htmlFor="apiKey">
                Chave da API (sk-ant-...)
              </label>
              <input id="apiKey" name="apiKey" type="password" autoComplete="off" required className={`${adminInput} w-full font-mono`} />
            </div>
            <div>
              <button type="submit" className={adminBtn}>
                Conferir e salvar
              </button>
              <p className="mt-2 text-xs text-brand-ink-dim">O painel testa a chave com a Anthropic antes de salvar. Ela fica criptografada no banco.</p>
            </div>
          </form>
        </Panel>
      </div>

      <Panel title="Quantas análises os clientes podem gerar">
        <form action={saveAiLimitAction} className="flex flex-wrap items-end gap-3">
          <div>
            <label className={adminLabel} htmlFor="clientDaily">
              Por conta, a cada 24 h
            </label>
            <select id="clientDaily" name="clientDaily" defaultValue={daily} className={adminInput}>
              {[0, 1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Nenhuma (só eu)" : n}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={adminBtnGhost}>
            Salvar
          </button>
        </form>
        <p className="mt-2 text-xs text-brand-ink-dim">Você (admin) pode gerar até 20 por conta por dia, em qualquer conta.</p>
      </Panel>

      <Panel title="Leituras de velas por conta (Assistente IA e Ai X Intelligence)">
        <form action={saveScanLimitAction} className="flex flex-wrap items-end gap-3">
          <div>
            <label className={adminLabel} htmlFor="scanDaily">
              Pares lidos por conta, a cada 24 h
            </label>
            <select id="scanDaily" name="scanDaily" defaultValue={scanDaily} className={adminInput}>
              {SCAN_DAILY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Sem limite" : n}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={adminBtnGhost}>
            Salvar
          </button>
        </form>
        <p className="mt-2 text-xs text-brand-ink-dim">
          Cada par lido conta 1. Uma análise do Assistente IA lê de 8 a 12 pares de uma vez, então 60 dão umas 5 análises por dia. A leitura roda no MT4 do
          cliente e não gasta crédito da IA. Não contam: o que você (admin) pede e a reanálise diária automática do Assistente.
        </p>
      </Panel>

      <Panel title="Trader sênior (viés do dia da Mesa de Análise)">
        <p className="mb-3 text-sm text-brand-ink-dim">
          Os robôs v7.5 mandam o resumo do mercado (velas D1/H4/H1, médias, RSI, ADX, ATR, máximas e mínimas) de cada par que operam. A IA, no papel de
          um trader com décadas de mercado, decide o viés das próximas horas de cada ativo: compra, venda, os dois ou não operar. O viés vale pra todas as
          contas e entra na Mesa de Análise do robô (contra = não entra naquele lado). Além do intervalo abaixo, ele relê NA HORA quando o mercado
          contraria o viés (o preço passa do ponto de invalidação ou anda 1,5× o ATR do H1 contra) - no máximo 1 releitura urgente a cada 30 min e 12
          por dia por ativo. Com as notícias ligadas, antes de decidir ele busca na web as notícias quentes das últimas 24 h e lê o calendário econômico.
          Cada leitura custa em média $0,03 a 0,08 (com notícias, $0,08 a 0,20). Robôs v7.9.2 mandam o resumo a cada 15 min, com velas de 15 min.
        </p>
        <form action={saveBiasEveryAction} className="flex flex-wrap items-end gap-3">
          <div>
            <label className={adminLabel} htmlFor="biasEvery">
              Reler cada ativo a cada
            </label>
            <select id="biasEvery" name="biasEvery" defaultValue={biasEvery} className={adminInput}>
              {BIAS_EVERY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Desligado" : `${n} h`}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={adminBtnGhost}>
            Salvar
          </button>
        </form>
        <form action={saveBiasNewsAction} className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-brand-ink">
            <input type="checkbox" name="biasNews" defaultChecked={saved.biasNews !== false} className="accent-[var(--color-brand-accent)]" />
            Ler notícias quentes (busca na web) e o calendário econômico antes de cada leitura
          </label>
          <button type="submit" className={adminBtnGhost}>
            Salvar
          </button>
        </form>
        <InfoRow label="Últimos 30 dias">{`${biasUse.n} leitura(s) · ~$${biasCost.toFixed(2)}`}</InfoRow>
        {bias.size > 0 ? (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {[...bias.values()].map((b) => (
              <li key={b.symbol} className="rounded-lg border border-brand-hairline px-3 py-2">
                <span className="font-semibold text-brand-ink">{symbolLabel(b.symbol)}</span>{" "}
                <Badge tone={b.bias === "none" ? "bad" : b.bias === "both" ? "warn" : "ok"}>{biasLabel[b.bias] ?? b.bias}</Badge>{" "}
                <span className="text-xs text-brand-ink-dim">
                  {b.confidence}% · {fmtDateTime(b.createdAt)}
                  {["invalid", "move"].includes(String((b.analysis as { trigger?: string }).trigger)) ? " · releitura urgente" : ""}
                </span>
                <p className="mt-1 text-xs text-brand-ink-dim">{(b.analysis as { pt?: string }).pt}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-brand-ink-dim">Nenhuma leitura ainda (chega quando um robô v7.5 manda o resumo do mercado).</p>
        )}
      </Panel>

      <Panel title="Comentarista IA (operações na Sala de Operações)">
        <p className="mb-3 text-sm text-brand-ink-dim">
          O trader sênior comenta as operações do robô pro cliente, com nota de 0 a 10 da decisão. Fica tudo guardado e aparece na Sala de Operações e no
          Dashboard. Cada comentário custa em média $0,02 a 0,04.
        </p>
        <ul className="mb-3 list-disc pl-5 text-sm text-brand-ink-dim">
          <li>
            <b className="text-brand-ink">A cada 15, 30 ou 60 minutos</b> (recomendado): um resumo das operações que fecharam no período. Serve pra qualquer
            conta, até a que fecha 200 operações por dia. No máximo 96, 48 ou 24 comentários por conta por dia (só nos períodos com operação). Sem
            comentário ao vivo.
          </li>
          <li>
            <b className="text-brand-ink">A cada operação</b>: um comentário por operação fechada e, com o robô v7.9.1, os momentos ao vivo (abriu, meio
            caminho do alvo, zero a zero, perto do stop). Para no limite por conta abaixo; conta com muitas operações fica sem comentário no resto do dia.
          </li>
        </ul>
        <form action={saveReviewEveryAction} className="mb-4 flex flex-wrap items-end gap-3">
          <div>
            <label className={adminLabel} htmlFor="reviewEvery">
              Quando comentar
            </label>
            <select id="reviewEvery" name="reviewEvery" defaultValue={reviewEvery} className={adminInput}>
              {REVIEW_EVERY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "A cada operação" : `Resumo a cada ${n} minutos`}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={adminBtnGhost}>
            Salvar
          </button>
        </form>
        <form action={saveReviewDailyAction} className="flex flex-wrap items-end gap-3">
          <div>
            <label className={adminLabel} htmlFor="reviewDaily">
              Limite por conta a cada 24 h (modo &quot;a cada operação&quot;; Desligado desliga o Comentarista)
            </label>
            <select id="reviewDaily" name="reviewDaily" defaultValue={reviewDaily} className={adminInput}>
              {REVIEW_DAILY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Desligado" : String(n)}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={adminBtnGhost}>
            Salvar
          </button>
        </form>
        <InfoRow label="Últimos 30 dias">{`${reviewUse.n} comentário(s) · ~$${reviewCost.toFixed(2)}`}</InfoRow>
      </Panel>
    </div>
  );
}
