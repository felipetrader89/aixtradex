"use client";

import { useState } from "react";

// Barras por dia do Centro de Comando: receita (só positivo, verde) ou resultado das operações (verde acima de zero,
// vermelho abaixo, com a linha do zero). Passar o mouse/dedo mostra o dia e os números.
type Bar = { d: string; v: number; n?: number; w?: number };

const money = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// "2026-12-03" = dia; "2026-12-03T14" = hora (gráficos de 24/48/72 h, 2026-12-03)
const day = (d: string) => (d.length > 10 ? `${d.slice(11, 13)}h ${d.slice(8, 10)}/${d.slice(5, 7)}` : `${d.slice(8, 10)}/${d.slice(5, 7)}`);

export function DayBars({ bars, mode, height = 150 }: { bars: Bar[]; mode: "revenue" | "net" | "count"; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => Math.abs(b.v)));
  const neg = mode === "net" && bars.some((b) => b.v < 0);
  const pos = !neg || bars.some((b) => b.v > 0);
  // zero no meio quando tem positivo e negativo; no pé quando só positivo
  const zeroAt = neg && pos ? 0.5 : neg ? 0 : 1;
  const h = (v: number) => (Math.abs(v) / max) * (neg && pos ? 0.5 : 1) * 100;
  const hb = hover != null ? bars[hover] : null;

  return (
    <div className="relative">
      <div className="mb-2 h-9 text-xs">
        {hb ? (
          <p className="text-brand-ink">
            <span className="font-semibold">{day(hb.d)}</span> ·{" "}
            <span className={`font-mono font-bold ${hb.v > 0 ? "text-brand-accent" : hb.v < 0 ? "text-red-300" : "text-brand-ink-dim"}`}>{mode === "count" ? `${hb.v} visitante(s)` : money(hb.v)}</span>
            {mode === "count" ? (
              <span className="text-brand-ink-dim"> · {hb.n ?? 0} página(s) vista(s)</span>
            ) : mode === "revenue" ? (
              <span className="text-brand-ink-dim"> · {hb.n ?? 0} venda(s)</span>
            ) : (
              <span className="text-brand-ink-dim">
                {" "}
                · {hb.n ?? 0} operações{hb.n ? ` · ${Math.round(((hb.w ?? 0) / hb.n) * 100)}% no lucro` : ""}
              </span>
            )}
          </p>
        ) : (
          <p className="text-brand-ink-dim">Passe o mouse nas barras pra ver o dia.</p>
        )}
      </div>
      <div className="relative flex items-stretch gap-[3px]" style={{ height }} onPointerLeave={() => setHover(null)}>
        {neg && pos && <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-brand-hairline" />}
        {bars.map((b, i) => (
          <div key={b.d} className="relative flex-1 cursor-default" onPointerEnter={() => setHover(i)}>
            {b.v !== 0 && (
              <div
                className={`absolute inset-x-0 rounded-[3px] transition-opacity ${b.v > 0 ? "bg-brand-accent" : "bg-red-400"} ${hover == null || hover === i ? "opacity-100" : "opacity-45"}`}
                style={
                  b.v > 0
                    ? { bottom: `${(1 - zeroAt) * 100}%`, height: `${Math.max(1.5, h(b.v))}%` }
                    : { top: `${zeroAt * 100}%`, height: `${Math.max(1.5, h(b.v))}%` }
                }
              />
            )}
            {b.v === 0 && <div className="absolute inset-x-0 h-[2px] rounded bg-brand-hairline" style={{ top: `${zeroAt * 100}%` }} />}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-brand-ink-dim">
        <span>{day(bars[0]?.d ?? "")}</span>
        <span>{day(bars[Math.floor(bars.length / 2)]?.d ?? "")}</span>
        <span>{day(bars[bars.length - 1]?.d ?? "")}</span>
      </div>
    </div>
  );
}
