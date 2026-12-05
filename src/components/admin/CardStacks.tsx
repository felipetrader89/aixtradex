"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ToBody } from "@/components/ui/ToBody";

// CENTRO DE COMANDO EM PILHAS (2026-12-05, ideia do Alesson): cada grupo (Vendas, Robôs, Sinais...) aparece como UM cartão -
// o principal - com os outros empilhados por trás. Tocou, a pilha se abre da esquerda pra direita e mostra todos os cartões do
// grupo; tocou de novo (ou no ✕), fecha. As pilhas abertas ficam lembradas neste aparelho.

export type StackCard = { label: string; value: string; sub: string; href: string; tone?: string; accent?: boolean };
// spark = 7 números (um por dia, do mais velho pro de hoje); sparkKind "net" pinta de verde/vermelho pelo sinal
export type Stack = { key: string; title: string; icon: string; color: string; main: StackCard; cards: StackCard[]; alert?: boolean; spark?: number[]; sparkKind?: "count" | "net"; sparkLabel?: string };
const HEX: Record<string, string> = { green: "#34d399", amber: "#fbbf24", violet: "#a78bfa", sky: "#38bdf8", teal: "#2dd4bf", cyan: "#67e8f9", indigo: "#818cf8", pink: "#f472b6", orange: "#fb923c", slate: "#cbd5e1", red: "#f87171" };
const DAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

// minigráfico de 7 dias: barrinhas (a de hoje mais forte); em "net", verde acima de zero e vermelho abaixo
function Spark({ data, kind = "count", color, label, tall = false }: { data: number[]; kind?: "count" | "net"; color: string; label?: string; tall?: boolean }) {
  const max = Math.max(1e-9, ...data.map((v) => Math.abs(v)));
  const neg = kind === "net" && data.some((v) => v < 0);
  const H = tall ? 64 : 30;
  const today = new Date().getDay();
  const title = data.map((v, i) => `${DAYS[(today - (data.length - 1 - i) + 70) % 7]}: ${Number.isInteger(v) ? v : v.toFixed(2)}`).join(" · ");
  return (
    <span className="block" title={`${label ? `${label} - ` : ""}7 dias: ${title}`}>
      <svg viewBox={`0 0 70 ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height: H }} aria-hidden>
        {neg && <line x1="0" x2="70" y1={H / 2} y2={H / 2} stroke="rgba(255,255,255,0.15)" strokeWidth="0.6" />}
        {data.map((v, i) => {
          const h = Math.max(1.5, (Math.abs(v) / max) * (neg ? H / 2 - 1 : H - 2));
          const y = neg ? (v >= 0 ? H / 2 - h : H / 2) : H - h;
          const fill = kind === "net" ? (v > 0 ? "#33d6a0" : v < 0 ? "#f87171" : "rgba(255,255,255,0.15)") : v ? color : "rgba(255,255,255,0.12)";
          return <rect key={i} x={i * 10 + 1.5} y={y} width="7" height={h} rx="1.5" fill={fill} opacity={i === data.length - 1 ? 1 : 0.55} />;
        })}
      </svg>
      {tall && <span className="mt-1 block text-[10px] text-brand-ink-dim">{label ?? "últimos 7 dias"} · a barra mais forte é hoje</span>}
    </span>
  );
}

// MODO TV: tela cheia mostrando uma pilha por vez, troca sozinha a cada 10 s, atualiza os números a cada 60 s e mantém a tela acesa.
function TvMode({ stacks, onClose }: { stacks: Stack[]; onClose: () => void }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => !paused && setI((x) => (x + 1) % stacks.length), 10_000);
    return () => clearInterval(t);
  }, [paused, stacks.length]);
  useEffect(() => {
    const r = setInterval(() => router.refresh(), 60_000);
    const c = setInterval(() => setClock(new Date()), 1000);
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    document.documentElement.requestFullscreen?.().catch(() => {});
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => (x + 1) % stacks.length);
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + stacks.length) % stacks.length);
      if (e.key === " ") setPaused((p) => !p);
    };
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(r);
      clearInterval(c);
      window.removeEventListener("keydown", key);
      lock?.release().catch(() => {});
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [router, onClose, stacks.length]);
  const s = stacks[Math.min(i, stacks.length - 1)];
  const color = HEX[s.alert ? "red" : s.color] ?? "#33d6a0";
  return (
    <ToBody>
      <div className="fixed inset-0 z-[300] flex flex-col overflow-hidden bg-[#010812] text-brand-ink">
        <div aria-hidden className="tv-glow pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 30%, ${color}22 0%, transparent 60%)` }} />
        <div className="relative flex items-center gap-3 px-4 py-3 sm:px-8">
          <span className="font-display text-lg font-extrabold text-chrome">
            Ai X <span className="text-[#f0c454]">Admin</span> <span className="ml-1 text-xs font-semibold tracking-[0.3em] text-brand-ink-dim">MODO TV</span>
          </span>
          <span className="ml-auto font-mono text-lg tabular-nums text-brand-ink">{clock.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
          <button type="button" onClick={() => setPaused((p) => !p)} className="rounded-lg border border-brand-hairline px-3 py-1.5 text-xs font-semibold text-brand-ink-dim hover:text-brand-ink">
            {paused ? "▶ Continuar" : "⏸ Pausar"}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border border-brand-hairline px-3 py-1.5 text-xs font-semibold text-brand-ink-dim hover:text-red-300">
            ✕ Sair
          </button>
        </div>
        {/* um pontinho por pilha (toque pra pular) */}
        <div className="relative flex flex-wrap justify-center gap-1.5 px-4">
          {stacks.map((x, k) => (
            <button key={x.key} type="button" onClick={() => setI(k)} title={x.title} className={`h-2 rounded-full transition-all ${k === i ? "w-8" : "w-2 opacity-50"}`} style={{ background: HEX[x.alert ? "red" : x.color] ?? "#fff" }} />
          ))}
        </div>
        <div key={s.key} className="tv-enter relative mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-5 px-4 py-6 sm:px-8">
          <p className="flex items-center gap-3 font-display text-2xl font-extrabold text-chrome sm:text-4xl">
            <span className="text-4xl sm:text-5xl">{s.icon}</span> {s.title}
            {s.alert && <span className="h-3 w-3 animate-pulse rounded-full bg-red-400" />}
          </p>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="rounded-3xl border p-5 sm:p-7" style={{ borderColor: `${color}66`, background: `linear-gradient(135deg, ${color}1f, rgba(10,20,36,0.9))` }}>
              <p className="text-sm font-semibold uppercase tracking-wide text-brand-ink-dim">{s.main.label}</p>
              <p className={`mt-2 font-display text-5xl font-extrabold tabular-nums sm:text-7xl ${s.main.tone ?? "text-chrome"}`}>{s.main.value}</p>
              <p className="mt-2 text-base text-brand-ink-dim">{s.main.sub}</p>
            </div>
            {s.spark && (
              <div className="rounded-3xl border border-brand-hairline bg-brand-surface/60 p-5">
                <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-brand-ink-dim">Últimos 7 dias</p>
                <Spark data={s.spark} kind={s.sparkKind} color={color} label={s.sparkLabel} tall />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {s.cards.map((c, k) => (
              <div key={c.label} style={{ animationDelay: `${150 + k * 90}ms` }} className="stack-fan rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
                <p className={`mt-1 font-display text-2xl font-extrabold tabular-nums sm:text-3xl ${c.tone ?? "text-chrome"}`}>{c.value}</p>
                <p className="mt-1 text-xs text-brand-ink-dim">{c.sub}</p>
              </div>
            ))}
          </div>
        </div>
        {/* barra do tempo até a próxima pilha */}
        <div className="relative h-1 w-full bg-white/5">
          {!paused && <div key={`${s.key}-${i}`} className="tv-progress h-full" style={{ background: color }} />}
        </div>
      </div>
    </ToBody>
  );
}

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
  const [tv, setTv] = useState(false);

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">Toque numa pilha pra abrir os cartões</p>
        <span className="flex gap-1.5">
          <button type="button" onClick={() => setTv(true)} className="rounded-lg border border-[#f0c454]/50 bg-[#f0c454]/10 px-2.5 py-1 text-[11px] font-semibold text-[#f6d77e] hover:bg-[#f0c454]/20">
            📺 Modo TV
          </button>
          <button type="button" onClick={() => save(all ? [] : stacks.map((s) => s.key))} className="rounded-lg border border-brand-hairline px-2.5 py-1 text-[11px] font-semibold text-brand-ink-dim hover:border-brand-accent/50 hover:text-brand-ink">
            {all ? "Fechar todas" : "Abrir todas"}
          </button>
        </span>
      </div>
      {tv && <TvMode stacks={stacks} onClose={() => setTv(false)} />}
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
                    {s.spark && (
                      <span className="hidden w-40 sm:block">
                        <Spark data={s.spark} kind={s.sparkKind} color={HEX[s.color] ?? "#33d6a0"} label={s.sparkLabel} />
                      </span>
                    )}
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
                  {s.spark && (
                    <span className="mt-2 block">
                      <Spark data={s.spark} kind={s.sparkKind} color={HEX[s.alert ? "red" : s.color] ?? "#33d6a0"} label={s.sparkLabel} />
                    </span>
                  )}
                  <span className="mt-2 flex flex-wrap gap-1">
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
