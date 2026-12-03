"use client";

import { useState, useTransition } from "react";
import { applyDefaultStrategyToAllAction, saveDefaultStrategyAction } from "@/app/actions/robot";
import { adminBtn, adminBtnDanger, adminBtnGhost, adminInput } from "@/components/admin/ui";

// Configurações → Robô → Estratégia padrão (2026-12-03): a estratégia do banco que já vem ligada na Estratégia 1 de quem nunca
// configurou o robô, mais o botão de aplicar em todas as contas (mexe em conta de cliente: confirma digitando APLICAR).
export type BankItem = { id: string; name: string; how: string; status: string; risk: string; symbols: string[]; engine: boolean };
const STATUS: Record<string, { t: string; c: string }> = {
  research: { t: "aprovada na pesquisa", c: "bg-brand-accent/15 text-brand-accent" },
  demo: { t: "rodando nas demos", c: "bg-sky-400/15 text-sky-300" },
  new: { t: "nova (sem histórico próprio)", c: "bg-amber-400/15 text-amber-200" },
};
const RISK: Record<string, string> = { low: "risco baixo", medium: "risco médio", high: "risco alto" };
const STANDARD = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "US30", "BTCUSD"];

export function DefaultStrategyForm({ bank, initial, counts }: { bank: BankItem[]; initial: { bankId: string; symbols: string[] } | null; counts: { real: number; demo: number } }) {
  const [bankId, setBankId] = useState<string>(initial?.bankId ?? "");
  const [symbols, setSymbols] = useState<string[]>(initial?.symbols ?? []);
  const [saved, setSaved] = useState(JSON.stringify(initial ?? null));
  const [extra, setExtra] = useState("");
  const [confirm, setConfirm] = useState("");
  const [onlyReal, setOnlyReal] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const cur = bank.find((b) => b.id === bankId);
  const state = bankId ? { bankId, symbols } : null;
  const dirty = JSON.stringify(state) !== saved;
  const options = [...new Set([...(cur?.symbols ?? []), ...STANDARD, ...symbols])];

  const pick = (id: string) => {
    setBankId(id);
    const b = bank.find((x) => x.id === id);
    setSymbols(b ? [...b.symbols] : []);
    setMsg(null);
  };
  const toggle = (s: string) => {
    setSymbols((o) => (o.includes(s) ? o.filter((x) => x !== s) : [...o, s]));
    setMsg(null);
  };
  const save = () =>
    start(async () => {
      const r = await saveDefaultStrategyAction(bankId || null, symbols);
      if (r.ok) {
        setSaved(JSON.stringify(state));
        setMsg({ ok: true, text: bankId ? "Estratégia padrão salva. Conta nova já começa com ela." : "Estratégia padrão desligada: conta nova usa os padrões de cada ajuste." });
      } else setMsg({ ok: false, text: r.error ?? "Não deu pra salvar." });
    });
  const applyAll = () =>
    start(async () => {
      const r = await applyDefaultStrategyToAllAction(confirm, onlyReal);
      if (r.ok) {
        setConfirm("");
        setMsg({
          ok: true,
          text: `Aplicada em ${r.applied} conta(s). O robô de cada uma recebe em até 30 segundos.${r.skipped?.length ? ` Ficaram de fora: ${r.skipped.join(", ")}.` : ""}`,
        });
      } else setMsg({ ok: false, text: r.error ?? "Não deu pra aplicar." });
    });

  return (
    <section className="panel-card flex flex-col gap-4 rounded-2xl border border-brand-accent/40 bg-gradient-to-br from-brand-accent/10 to-brand-surface/90 p-5">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Estratégia padrão do robô</h2>
        <p className="mt-1 text-sm text-brand-ink-dim">
          A estratégia do <strong className="text-brand-ink">Ai X Estratégias</strong> que já vem ligada na Estratégia 1 de quem ainda não configurou o robô. O
          tamanho da posição segue o padrão de risco abaixo; meta e limite de cada par = 1% e 2% (a filosofia do banco). Sem estratégia padrão = a conta nova usa
          os padrões de cada ajuste.
        </p>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">Estratégia</span>
        <select value={bankId} onChange={(e) => pick(e.target.value)} className={`${adminInput} py-2`}>
          <option value="">Nenhuma (usar os padrões de cada ajuste)</option>
          {bank.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} · {STATUS[b.status]?.t ?? b.status} · {RISK[b.risk] ?? b.risk}
              {b.engine ? " · robô v7.9.9+" : ""}
            </option>
          ))}
        </select>
      </label>

      {cur && (
        <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-brand-ink">{cur.name}</span>
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${STATUS[cur.status]?.c ?? ""}`}>{STATUS[cur.status]?.t ?? cur.status}</span>
            {cur.engine && <span className="rounded bg-violet-400/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">motor de entrada · robô v7.9.9+</span>}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-brand-ink-dim">{cur.how}</p>
        </div>
      )}

      {bankId && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">Pares em que ela já vem ligada</span>
          <div className="flex flex-wrap gap-1.5">
            {options.map((s) => {
              const on = symbols.includes(s);
              const suggested = cur?.symbols.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(s)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold ${
                    on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim"
                  }`}
                  title={suggested ? "Indicado pela estratégia" : undefined}
                >
                  {s}
                  {suggested && <span className="ml-1 text-[9px]">★</span>}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={extra}
              onChange={(e) => setExtra(e.target.value.toUpperCase().replace(/[^A-Z0-9._]/g, ""))}
              placeholder="Outro ativo (ex.: US500)"
              className={`${adminInput} w-48 py-1.5`}
            />
            <button
              type="button"
              className={adminBtnGhost}
              onClick={() => {
                if (extra.length >= 2 && !symbols.includes(extra)) setSymbols((o) => [...o, extra]);
                setExtra("");
              }}
            >
              Adicionar
            </button>
            <span className="text-[11px] text-brand-ink-dim">★ = indicado pela estratégia. Par que não existir na corretora da conta fica de fora sozinho.</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={pending || !dirty || (Boolean(bankId) && !symbols.length)} className={`${adminBtn} disabled:opacity-50`}>
          {pending ? "Salvando..." : "Salvar estratégia padrão"}
        </button>
        {msg ? (
          <p role="status" className={`text-sm font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>
            {msg.text}
          </p>
        ) : (
          dirty && <p className="text-sm text-amber-300">Alterações não salvas</p>
        )}
      </div>

      {initial && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-red-300">Aplicar a todas as contas</p>
          <p className="mt-1 text-sm text-brand-ink-dim">
            Coloca a estratégia padrão SALVA na Estratégia 1 das contas licenciadas ({counts.real} real(is) · {counts.demo} demo). Os pares dela saem da
            Estratégia 2/3 da conta; o tamanho da posição de cada par continua o da conta. Conta com robô antigo demais pra estratégia de motor fica de fora.
            Mexe em conta de cliente: digite APLICAR pra confirmar.
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm text-brand-ink">
            <input type="checkbox" checked={onlyReal} onChange={(e) => setOnlyReal(e.target.checked)} className="h-4 w-4 accent-[#33D6A0]" />
            Só contas reais (as contas demo de teste ficam como estão)
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="APLICAR" className={`${adminInput} w-40`} aria-label="Digite APLICAR pra confirmar" />
            <button type="button" onClick={applyAll} disabled={pending || dirty || confirm.trim().toUpperCase() !== "APLICAR"} className={`${adminBtnDanger} disabled:opacity-40`}>
              Aplicar a todas as contas
            </button>
            {dirty && <span className="text-xs text-amber-300">Salve a estratégia padrão primeiro.</span>}
          </div>
        </div>
      )}
    </section>
  );
}
