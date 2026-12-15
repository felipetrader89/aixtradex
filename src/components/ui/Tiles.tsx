import type { ReactNode } from "react";

// 2026-12-05 (regra do Alesson): todo menu de escolha no painel é GRADE DE QUADRADOS com ícone + nome.
// Nada de fileira que rola de lado nem barra flutuando - no celular escondia opções.
// Serve pra links (server ou client) e pra botões: tileGrid() no contêiner, tileClass() em cada item e <TileBody/> dentro.

export const ICON_MARKET: Record<string, string> = {
  all: "🌐",
  forex: "💱",
  fx: "💱",
  metals: "🥇",
  metal: "🥇",
  indices: "📈",
  index: "📈",
  crypto: "₿",
  stocks: "🏢",
  energy: "🛢️",
  other: "🧩",
};

/** Colunas: 3 no celular, 4 no tablet, até `max` no computador. */
export function tileGrid(max: 3 | 4 | 5 | 6 | 7 | 8 = 6, mobile: 2 | 3 | 4 = 3) {
  const m = { 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" }[mobile];
  const sm = max <= 3 ? "sm:grid-cols-3" : "sm:grid-cols-4";
  const lg = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6", 7: "lg:grid-cols-7", 8: "lg:grid-cols-8" }[max];
  return `grid ${m} ${sm} ${lg} gap-1.5`;
}

export function tileClass(on: boolean, tone: "accent" | "sky" | "violet" = "accent", compact = false) {
  const size = compact ? "min-h-[3.1rem] py-1.5" : "min-h-[4.25rem] py-2";
  const state = on
    ? tone === "sky"
      ? "border-sky-400 bg-sky-400/15 text-brand-ink shadow-[0_0_16px_rgba(56,189,248,0.25)]"
      : tone === "violet"
        ? "border-violet-300 bg-violet-300/15 text-brand-ink shadow-[0_0_16px_rgba(196,181,253,0.25)]"
        : "border-brand-accent bg-brand-accent/15 text-brand-ink shadow-[0_0_16px_rgba(51,214,160,0.25)]"
    : "border-brand-hairline bg-brand-surface/70 text-brand-ink-dim hover:border-brand-accent/40 hover:text-brand-ink";
  return `relative flex ${size} min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1.5 text-center transition ${state}`;
}

export function TileBody({ icon, label, sub }: { icon?: ReactNode; label: ReactNode; sub?: ReactNode }) {
  return (
    <>
      {icon != null && (
        <span className="text-lg leading-none" aria-hidden>
          {icon}
        </span>
      )}
      <span className="line-clamp-2 max-w-full break-words text-[11px] font-semibold leading-tight">{label}</span>
      {sub != null && <span className="text-[10px] leading-none text-brand-ink-dim">{sub}</span>}
    </>
  );
}
