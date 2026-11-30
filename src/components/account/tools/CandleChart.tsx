"use client";

import { useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { priceFmt, type Bar } from "@/lib/market-assets";
import { emaSeries } from "@/lib/market-tech";

// Gráfico de velas da Mesa Pro (SVG, sem biblioteca): velas que o robô mandou, média 20 e os níveis do trader sênior IA
// (resistências, suportes, ponto de invalidação) + máxima e mínima de ontem. Nível muito longe do preço fica de fora
// (senão as velas viram um risco). Passar o dedo/mouse mostra abertura, máxima, mínima e fechamento da vela.

export type LevelKind = "res" | "sup" | "inv" | "pdh" | "pdl";
export type Level = { v: number; kind: LevelKind; label: string };

const W = 820;
const H = 360;
const PAD_R = 74; // coluna dos preços
const PAD_T = 12;
const PAD_B = 14;
const UP = "var(--color-brand-accent)";
const DOWN = "#f87171";
const LEVEL_COLOR: Record<LevelKind, string> = { res: "#f87171", sup: "var(--color-brand-accent)", inv: "#fbbf24", pdh: "#94a3b8", pdl: "#94a3b8" };

export function CandleChart({ bars, digits, price, levels, emaLabel, ohlcLabels }: {
  bars: Bar[];
  digits: number;
  price: number;
  levels: Level[];
  emaLabel: string;
  ohlcLabels: [string, string, string, string];
}) {
  const locale = useLocale();
  const fmt = priceFmt(locale, digits);
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const g = useMemo(() => {
    const list = bars.length ? bars.map((b, i) => (i === bars.length - 1 ? { ...b, c: price, h: Math.max(b.h, price), l: Math.min(b.l, price) } : b)) : [];
    if (!list.length) return null;
    const lo0 = Math.min(...list.map((b) => b.l));
    const hi0 = Math.max(...list.map((b) => b.h));
    const span0 = hi0 - lo0 || price * 0.001;
    // nível só entra se estiver a até 35% da altura do gráfico além das velas
    const shown = levels.filter((l) => l.v > lo0 - span0 * 0.35 && l.v < hi0 + span0 * 0.35);
    const lo = Math.min(lo0, ...shown.map((l) => l.v)) - span0 * 0.04;
    const hi = Math.max(hi0, ...shown.map((l) => l.v)) + span0 * 0.04;
    const plotW = W - PAD_R;
    const slot = plotW / list.length;
    const y = (v: number) => PAD_T + ((hi - v) / (hi - lo)) * (H - PAD_T - PAD_B);
    const ema = emaSeries(list, 20);
    const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 5);
    // rótulos dos níveis sem encavalar: ordena de cima pra baixo e empurra 13 px
    let last = -Infinity;
    const tags = [...shown]
      .sort((a, b) => b.v - a.v)
      .map((l) => {
        const yy = Math.max(y(l.v), last + 13);
        last = yy;
        return { ...l, y: y(l.v), ty: yy };
      });
    return { list, slot, y, ema, ticks, tags, plotW };
  }, [bars, levels, price]);

  if (!g) return <div className="flex h-60 items-center justify-center text-sm text-brand-ink-dim">—</div>;

  const bw = Math.max(1.5, Math.min(10, g.slot * 0.62));
  const emaPts = g.ema.flatMap((v, i) => (v == null ? [] : [`${(i * g.slot + g.slot / 2).toFixed(1)},${g.y(v).toFixed(1)}`])).join(" ");
  const hb = hover != null ? g.list[hover] : null;
  const priceY = g.y(price);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.floor(x / g.slot);
    setHover(x < g.plotW && i >= 0 && i < g.list.length ? i : null);
  };

  return (
    <div className="relative">
      <div className="pointer-events-none absolute left-2 top-1 z-10 flex flex-wrap gap-x-3 font-mono text-[11px] tabular-nums text-brand-ink-dim">
        {hb ? (
          ohlcLabels.map((lab, i) => (
            <span key={lab}>
              {lab} <span className="text-brand-ink">{fmt.format([hb.o, hb.h, hb.l, hb.c][i])}</span>
            </span>
          ))
        ) : (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-sky-400" aria-hidden /> {emaLabel}
          </span>
        )}
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y select-none"
        role="img"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {/* grade e preços */}
        {g.ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={g.plotW} y1={g.y(v)} y2={g.y(v)} stroke="currentColor" className="text-brand-hairline" strokeWidth={1} />
            <text x={W - 4} y={g.y(v) + 4} textAnchor="end" className="fill-brand-ink-dim font-mono" fontSize={11}>
              {fmt.format(v)}
            </text>
          </g>
        ))}
        {/* níveis */}
        {g.tags.map((l) => (
          <line
            key={`${l.kind}-${l.v}`}
            x1={0}
            x2={g.plotW}
            y1={l.y}
            y2={l.y}
            stroke={LEVEL_COLOR[l.kind]}
            strokeWidth={1.2}
            strokeDasharray={l.kind === "inv" ? "2 4" : l.kind === "pdh" || l.kind === "pdl" ? "6 5" : "8 4"}
            opacity={0.85}
          />
        ))}
        {/* velas */}
        {g.list.map((b, i) => {
          const x = i * g.slot + g.slot / 2;
          const up = b.c >= b.o;
          const top = g.y(Math.max(b.o, b.c));
          const h = Math.max(1, g.y(Math.min(b.o, b.c)) - top);
          return (
            <g key={i} opacity={hover == null || hover === i ? 1 : 0.55}>
              <line x1={x} x2={x} y1={g.y(b.h)} y2={g.y(b.l)} stroke={up ? UP : DOWN} strokeWidth={1.2} />
              <rect x={x - bw / 2} y={top} width={bw} height={h} rx={1} fill={up ? UP : DOWN} />
            </g>
          );
        })}
        {emaPts && <polyline points={emaPts} fill="none" stroke="#38bdf8" strokeWidth={1.6} strokeLinejoin="round" opacity={0.9} />}
        {/* preço atual */}
        <line x1={0} x2={g.plotW} y1={priceY} y2={priceY} stroke="currentColor" className="text-brand-ink" strokeWidth={0.8} strokeDasharray="1 3" />
        <rect x={g.plotW + 2} y={priceY - 9} width={PAD_R - 4} height={18} rx={4} className="fill-brand-ink" />
        <text x={W - 6} y={priceY + 4} textAnchor="end" className="fill-brand-bg font-mono font-bold" fontSize={11}>
          {fmt.format(price)}
        </text>
        {/* nomes dos níveis (dentro do gráfico, à direita) */}
        {g.tags.map((l) => (
          <text
            key={`t-${l.kind}-${l.v}`}
            x={g.plotW - 6}
            y={l.ty - 3}
            textAnchor="end"
            fontSize={10.5}
            fontWeight={600}
            fill={LEVEL_COLOR[l.kind]}
            className="font-mono"
            paintOrder="stroke"
            stroke="var(--color-brand-bg)"
            strokeWidth={3}
          >
            {l.label} {fmt.format(l.v)}
          </text>
        ))}
        {/* mira */}
        {hb && hover != null && (
          <line x1={hover * g.slot + g.slot / 2} x2={hover * g.slot + g.slot / 2} y1={PAD_T} y2={H - PAD_B} stroke="currentColor" className="text-brand-ink-dim" strokeWidth={0.8} />
        )}
      </svg>
    </div>
  );
}
