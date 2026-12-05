"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

// CENTRO DE COMANDO EM PILHAS (2026-12-05, ideia do Alesson): cada grupo (Vendas, Robôs, Sinais...) aparece como UM cartão -
// o principal - com os outros empilhados por trás. Tocou, a pilha se abre da esquerda pra direita e mostra todos os cartões do
// grupo; tocou de novo (ou no ✕), fecha. As pilhas abertas ficam lembradas neste aparelho.

export type StackCard = { label: string; value: string; sub: string; href: string; tone?: string; accent?: boolean };
export type Stack = { key: string; title: string; icon: string; color: string; main: StackCard; cards: StackCard[]; alert?: boolean };

const KEY = "aix_adm_stacks";
const COLORS: Record<string, { ring: string; glow: string; chip: string }> = {
  green: { ring: "from-emerald-400/50 to-brand-accent/10", glow: "shadow-[0_18px_40px_-22px_rgba(51,214,160,0.7)]", chip: "bg-emerald-400/15 text-emerald-200" },
  amber: { ring: "from-amber-300/50 to-amber-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(251,191,36,0.6)]", chip: "bg-amber-400/15 text-amber-200" },
  violet: { ring: "from-violet-400/50 to-violet-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(167,139,250,0.6)]", chip: "bg-violet-400/15 text-violet-200" },
  sky: { ring: "from-sky-400/50 to-sky-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(56,189,248,0.6)]", chip: "bg-sky-400/15 text-sky-200" },
  teal: { ring: "from-teal-300/50 to-teal-300/5", glow: "shadow-[0_18px_40px_-22px_rgba(45,212,191,0.6)]", chip: "bg-teal-300/15 text-teal-100" },
  cyan: { ring: "from-cyan-300/50 to-cyan-300/5", glow: "shadow-[0_18px_40px_-22px_rgba(103,232,249,0.6)]", chip: "bg-cyan-300/15 text-cyan-100" },
  indigo: { ring: "from-indigo-400/50 to-indigo-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(129,140,248,0.6)]", chip: "bg-indigo-400/15 text-indigo-200" },
  pink: { ring: "from-pink-400/50 to-pink-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(244,114,182,0.6)]", chip: "bg-pink-400/15 text-pink-200" },
  orange: { ring: "from-orange-400/50 to-orange-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(251,146,60,0.6)]", chip: "bg-orange-400/15 text-orange-200" },
  slate: { ring: "from-slate-300/40 to-slate-300/5", glow: "shadow-[0_18px_40px_-22px_rgba(148,163,184,0.5)]", chip: "bg-slate-300/15 text-slate-200" },
  red: { ring: "from-red-400/60 to-red-400/5", glow: "shadow-[0_18px_40px_-22px_rgba(248,113,113,0.7)]", chip: "bg-red-400/15 text-red-200" },
};

// pilhas abertas guardadas neste aparelho (lidas sem piscar na montagem)
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const snapshot = () => {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
};
const parse = (v: string): string[] => {
  try {
    const a = JSON.parse(v);
    return Array.isArray(a) ? a.map(String) : [];
  } catch {
    return [];
  }
};

export function CardStacks({ stacks }: { stacks: Stack[] }) {
  const open = parse(useSyncExternalStore(subscribe, snapshot, () => "[]"));
  const save = (next: string[]) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    listeners.forEach((l) => l());
  };
  const toggle = (k: string) => save(open.includes(k) ? open.filter((x) => x !== k) : [...open, k]);
  const all = open.length === stacks.length;

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">Toque numa pilha pra abrir os cartões</p>
        <button type="button" onClick={() => save(all ? [] : stacks.map((s) => s.key))} className="rounded-lg border border-brand-hairline px-2.5 py-1 text-[11px] font-semibold text-brand-ink-dim hover:border-brand-accent/50 hover:text-brand-ink">
          {all ? "Fechar todas" : "Abrir todas"}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 xl:grid-cols-5">
        {stacks.map((s) => {
          const c = COLORS[s.color] ?? COLORS.slate;
          const isOpen = open.includes(s.key);
          if (isOpen)
            return (
              <div key={s.key} className={`col-span-full rounded-3xl bg-gradient-to-r p-[1px] ${c.ring}`}>
                <div className="rounded-3xl bg-brand-bg/95 p-3 sm:p-4">
                  <button type="button" onClick={() => toggle(s.key)} className="mb-3 flex w-full items-center gap-2 text-left">
                    <span className="text-xl" aria-hidden>
                      {s.icon}
                    </span>
                    <span className="flex-1 font-display text-base font-extrabold text-chrome">{s.title}</span>
                    <span className="rounded-full border border-brand-hairline px-2.5 py-0.5 text-xs text-brand-ink-dim hover:text-brand-ink">✕ fechar</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                    {[s.main, ...s.cards].map((card, i) => (
                      <Link
                        key={card.label}
                        href={card.href}
                        style={{ animationDelay: `${i * 70}ms` }}
                        className={`stack-fan panel-card group rounded-2xl border p-3.5 transition-colors hover:border-brand-accent/50 ${
                          card.accent ? "border-brand-accent/40 bg-gradient-to-br from-brand-accent/15 to-brand-surface/90" : "border-brand-hairline bg-brand-surface/90"
                        }`}
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-ink-dim">{card.label}</p>
                        <p className={`mt-1 font-display text-xl font-extrabold tabular-nums sm:text-2xl ${card.tone ?? "text-chrome"}`}>{card.value}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-brand-ink-dim">{card.sub}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            );
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggle(s.key)}
              aria-expanded={false}
              className="group relative block w-full self-start pb-2 pr-2 text-left"
              title={`Abrir ${s.title}`}
            >
              {/* cartões de trás (a pilha) */}
              <span aria-hidden className="absolute inset-x-3 bottom-0 top-3 rotate-[2.5deg] rounded-2xl border border-brand-hairline bg-brand-surface-2/50 transition-transform duration-300 group-hover:translate-x-2 group-hover:rotate-[5deg]" />
              <span aria-hidden className="absolute inset-x-1.5 bottom-1 top-1.5 rotate-[1.2deg] rounded-2xl border border-brand-hairline bg-brand-surface-2/80 transition-transform duration-300 group-hover:translate-x-1 group-hover:rotate-[2.5deg]" />
              <span className={`relative block rounded-2xl bg-gradient-to-br p-[1px] ${s.alert ? COLORS.red.ring : c.ring} ${c.glow}`}>
                <span className="block rounded-2xl bg-brand-surface p-3.5">
                  <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">
                    <span className="text-base" aria-hidden>
                      {s.icon}
                    </span>
                    <span className="truncate">{s.title}</span>
                    {s.alert && <span className="ml-auto h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-400" />}
                  </span>
                  <span className="mt-2 block text-[11px] text-brand-ink-dim">{s.main.label}</span>
                  <span className={`block font-display text-2xl font-extrabold tabular-nums leading-tight sm:text-[1.7rem] ${s.main.tone ?? "text-chrome"}`}>{s.main.value}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-brand-ink-dim">{s.main.sub}</span>
                  <span className="mt-2.5 flex flex-wrap gap-1">
                    {s.cards.slice(0, 2).map((x) => (
                      <span key={x.label} className={`max-w-full truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${c.chip}`}>
                        {x.value}
                      </span>
                    ))}
                    <span className="rounded-md bg-brand-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink-dim">+{s.cards.length} ▸</span>
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
