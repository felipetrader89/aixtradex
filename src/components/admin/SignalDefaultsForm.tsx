"use client";

import { useState, useTransition } from "react";
import { applySignalDefaultsToAllAction, saveSignalDefaultsAction } from "@/app/actions/signals";
import { SIGNAL_FACTORY, SIGNAL_LISTS, SIGNAL_MARKETS, SIGNAL_MODE_LIST, type SignalValues } from "@/lib/signal-options";
import { adminBtn, adminBtnDanger, adminBtnGhost, adminInput } from "@/components/admin/ui";

// Configurações → Ai X Signals (2026-12-03): padrões do Connector de quem ainda não configurou + aplicar em todas as contas.
const MODE: Record<string, string> = {
  tp1: "Só TP1",
  tp2: "Só TP2",
  tp3: "Só TP3",
  tp4: "Só TP4",
  tp5: "Só TP5",
  split12: "Parciais TP1 + TP2 (1 ordem)",
  split123: "Parciais TP1 + TP2 + TP3 (1 ordem)",
  split1234: "Parciais em 4 (TP1 a TP4, 1 ordem)",
  split12345: "Parciais em 5 (TP1 a TP5, 1 ordem)",
  partial3: "Parcial no TP1 + escada até o TP3",
  partial5: "Parcial no TP1 + escada até o TP5",
};
const MARKET: Record<string, string> = { forex: "Forex", metals: "Metais (ouro, prata)", indices: "Índices", crypto: "Cripto", stocks: "Ações", energy: "Energia (petróleo)" };
const off = (v: number, f: (n: number) => string) => (v === 0 ? "Desligado" : f(v));
const pct = (v: number) => off(v, (n) => `${String(n).replace(".", ",")}%`);
const mins = (v: number) => (v >= 1440 ? "24 h" : v >= 60 ? `${v / 60} h` : `${v} min`);

type Field =
  | { k: keyof SignalValues; label: string; hint?: string; kind: "bool" }
  | { k: keyof SignalValues; label: string; hint?: string; kind: "list"; options: readonly (number | string)[]; fmt?: (v: never) => string };

const SECTIONS: { title: string; hint: string; fields: Field[] }[] = [
  {
    title: "Gerenciamento",
    hint: "Como o Connector divide a posição pelos alvos e mexe no stop.",
    fields: [
      { k: "mode", label: "Alvos", kind: "list", options: SIGNAL_MODE_LIST, fmt: ((v: string) => MODE[v] ?? v) as (v: never) => string },
      { k: "partialPct", label: "Parcial no TP1 (modos parciais)", kind: "list", options: SIGNAL_LISTS.partialPct, fmt: ((v: number) => `${v}% do lote`) as (v: never) => string },
      { k: "breakEven", label: "Stop na entrada depois do TP1", kind: "bool" },
      { k: "trail", label: "Escada do stop pelos alvos", hint: "O stop sobe a cada alvo atingido e nunca volta. Padrão: zero a zero no TP2 e depois um alvo atrás.", kind: "bool" },
      { k: "trailMode", label: "Escada: até onde o stop sobe", kind: "list", options: ["be2", "full", "half"], fmt: ((v: string) => (v === "be2" ? "Zero a zero no TP2, depois um alvo atrás" : v === "half" ? "Meio canal" : "Um alvo atrás (zero a zero no TP1)")) as (v: never) => string },
    ],
  },
  {
    title: "Tamanho da posição",
    hint: "Risco % do saldo por sinal OU lote fixo (um dos dois).",
    fields: [
      { k: "riskPct", label: "Risco por sinal", kind: "list", options: SIGNAL_LISTS.riskPct, fmt: ((v: number) => (v === 0 ? "Usar lote fixo" : `${String(v).replace(".", ",")}% do saldo`)) as (v: never) => string },
      { k: "fixedLot", label: "Lote fixo", kind: "list", options: SIGNAL_LISTS.fixedLot, fmt: ((v: number) => (v === 0 ? "Usar o risco %" : String(v).replace(".", ","))) as (v: never) => string },
      { k: "maxOpen", label: "Máximo de sinais abertos ao mesmo tempo", kind: "list", options: Array.from({ length: 20 }, (_, i) => i + 1) },
      { k: "maxDelayMin", label: "Não entra em sinal publicado há mais de", kind: "list", options: SIGNAL_LISTS.maxDelayMin, fmt: ((v: number) => `${v} min`) as (v: never) => string },
    ],
  },
  {
    title: "Proteções",
    hint: "0 / Desligado = sem a proteção.",
    fields: [
      { k: "maxRiskPct", label: "Risco máximo aberto (somando os sinais)", kind: "list", options: SIGNAL_LISTS.maxRiskPct, fmt: pct as (v: never) => string },
      { k: "currencyGuard", label: "Mesma moeda no mesmo sentido só uma vez", kind: "bool" },
      { k: "dailyLossPct", label: "Limite de perda do dia (fecha e para até amanhã)", kind: "list", options: SIGNAL_LISTS.dailyLossPct, fmt: pct as (v: never) => string },
      { k: "dailyGoalPct", label: "Meta do dia (bateu: não abre mais hoje)", kind: "list", options: SIGNAL_LISTS.dailyGoalPct, fmt: pct as (v: never) => string },
      { k: "cbLosses", label: "Disjuntor: sinais seguidos no prejuízo", kind: "list", options: SIGNAL_LISTS.cbLosses, fmt: ((v: number) => off(v, (n) => `${n} seguidos`)) as (v: never) => string },
      { k: "cbMinutes", label: "Disjuntor: pausa de", kind: "list", options: SIGNAL_LISTS.cbMinutes, fmt: mins as (v: never) => string },
      { k: "maxSpreadPct", label: "Spread máximo (% da distância do stop)", kind: "list", options: SIGNAL_LISTS.maxSpreadPct, fmt: pct as (v: never) => string },
      { k: "maxHoldHours", label: "Tempo máximo aberta", kind: "list", options: SIGNAL_LISTS.maxHoldHours, fmt: ((v: number) => off(v, (n) => `${n} h`)) as (v: never) => string },
      { k: "weekendClose", label: "Fechar antes do fim de semana (sexta 20h UTC, menos cripto)", kind: "bool" },
      { k: "avoidRollover", label: "Sem entrada na virada do dia (21h-23h UTC)", kind: "bool" },
    ],
  },
  {
    title: "Notícias",
    hint: "Não abre sinal publicado perto de notícia forte.",
    fields: [
      { k: "newsFilter", label: "Filtro de notícia", kind: "bool" },
      { k: "newsMedium", label: "Também notícias de médio impacto", kind: "bool" },
      { k: "newsBefore", label: "Janela antes da notícia", kind: "list", options: SIGNAL_LISTS.newsBefore, fmt: ((v: number) => `${v} min`) as (v: never) => string },
      { k: "newsAfter", label: "Janela depois da notícia", kind: "list", options: SIGNAL_LISTS.newsAfter, fmt: ((v: number) => `${v} min`) as (v: never) => string },
    ],
  },
];

export function SignalDefaultsForm({ initial, accounts }: { initial: SignalValues; accounts: number }) {
  const [v, setV] = useState<SignalValues>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState("");
  const [onlyReal, setOnlyReal] = useState(true);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(v) !== saved;
  const set = (patch: Partial<SignalValues>) => {
    setV((o) => ({ ...o, ...patch }));
    setMsg(null);
  };

  const save = () =>
    start(async () => {
      const r = await saveSignalDefaultsAction(v);
      if (r.ok) {
        setSaved(JSON.stringify(v));
        setMsg({ ok: true, text: "Padrões salvos. Valem na hora pra quem ainda não configurou o Ai X Signals." });
      } else setMsg({ ok: false, text: r.error ?? "Não deu pra salvar." });
    });
  const applyAll = () =>
    start(async () => {
      const r = await applySignalDefaultsToAllAction(confirm, onlyReal);
      if (r.ok) {
        setConfirm("");
        setMsg({ ok: true, text: `Aplicado em ${r.n} conta(s). O Connector de cada uma recebe em até 2 segundos.` });
      } else setMsg({ ok: false, text: r.error ?? "Não deu pra aplicar." });
    });

  return (
    <div className="flex flex-col gap-5">
      <section className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5 text-sm text-brand-ink-dim">
        <p>
          Estes são os padrões do <strong className="text-brand-ink">Ai X Connector</strong> (Ai X Signals) de quem ainda não configurou: o formulário do
          cliente já abre com eles e a conta que liga os sinais pela primeira vez começa com eles. Quem já salvou a própria configuração não muda - a não
          ser que você use <strong className="text-brand-ink">Aplicar a todas as contas</strong>, lá embaixo.
        </p>
      </section>

      {SECTIONS.map((s) => (
        <section key={s.title} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-brand-accent">{s.title}</h2>
          <p className="mt-1 text-xs text-brand-ink-dim">{s.hint}</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {s.fields.map((f) => (
              <label key={f.k} className="flex flex-col gap-1.5 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
                <span className="text-sm font-semibold text-brand-ink">{f.label}</span>
                {f.hint && <span className="text-[11px] text-brand-ink-dim">{f.hint}</span>}
                {f.kind === "bool" ? (
                  <span className="flex gap-1.5">
                    {[true, false].map((b) => (
                      <button
                        key={String(b)}
                        type="button"
                        onClick={() => set({ [f.k]: b } as Partial<SignalValues>)}
                        aria-pressed={v[f.k] === b}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${v[f.k] === b ? "bg-brand-accent text-brand-bg" : "border border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`}
                      >
                        {b ? "Ligado" : "Desligado"}
                      </button>
                    ))}
                  </span>
                ) : (
                  <select
                    value={String(v[f.k])}
                    onChange={(e) => {
                      const o = f.options.find((x) => String(x) === e.target.value);
                      if (o !== undefined) set({ [f.k]: o } as Partial<SignalValues>);
                    }}
                    className={`${adminInput} py-1.5`}
                  >
                    {f.options.map((o) => (
                      <option key={String(o)} value={String(o)}>
                        {f.fmt ? (f.fmt as (x: number | string) => string)(o) : String(o)}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            ))}
          </div>
        </section>
      ))}

      <section className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Mercados</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">Quais tipos de sinal o Connector executa (pelo menos um).</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {SIGNAL_MARKETS.map((m) => {
            const on = v.markets.includes(m);
            return (
              <button
                key={m}
                type="button"
                aria-pressed={on}
                onClick={() => set({ markets: on ? v.markets.filter((x) => x !== m) : SIGNAL_MARKETS.filter((x) => x === m || v.markets.includes(x)) })}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim line-through"}`}
              >
                {MARKET[m]}
              </button>
            );
          })}
        </div>
      </section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-hairline bg-brand-bg/85 p-3 backdrop-blur">
        <button type="button" onClick={save} disabled={pending || !dirty} className={`${adminBtn} disabled:opacity-50`}>
          {pending ? "Salvando..." : "Salvar padrões"}
        </button>
        <button type="button" onClick={() => set({ ...SIGNAL_FACTORY })} className={adminBtnGhost}>
          Voltar ao padrão de fábrica
        </button>
        {msg ? (
          <p role="status" className={`text-sm font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>
            {msg.text}
          </p>
        ) : (
          dirty && <p className="text-sm text-amber-300">Alterações não salvas</p>
        )}
      </div>

      <section className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-red-300">Aplicar a todas as contas</h2>
        <p className="mt-1 text-sm text-brand-ink-dim">
          Troca o gerenciamento e as proteções das <strong className="text-brand-ink">{accounts} conta(s)</strong> que já têm o Ai X Signals configurado pelos
          padrões SALVOS acima. Mexe na conta de clientes reais; o ligado/desligado de cada conta não muda. Salve os padrões antes. Pra confirmar, digite
          APLICAR.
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
          {dirty && <span className="text-xs text-amber-300">Salve os padrões primeiro.</span>}
        </div>
      </section>
    </div>
  );
}
