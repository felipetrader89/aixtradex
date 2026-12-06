"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { priceFmt, type Bar } from "@/lib/market-assets";
import { emaSeries } from "@/lib/market-tech";

// Gráfico de velas da Mesa Pro (SVG, sem biblioteca): velas que o robô mandou, média 20 e os níveis do trader sênior IA
// (resistências, suportes, ponto de invalidação) + máxima e mínima de ontem. Nível muito longe do preço fica de fora
// (senão as velas viram um risco). Passar o dedo/mouse mostra abertura, máxima, mínima e fechamento da vela.

export type LevelKind = "res" | "sup" | "inv" | "pdh" | "pdl" | "entry" | "sl" | "tp"; // entry/sl/tp = ordem aberta da conta (2026-12-02)
export type Level = { v: number; kind: LevelKind; label: string };

// O gráfico mede a largura da tela (1 unidade = 1 px): a letra fica do mesmo tamanho no celular e no computador.
// Nomes dos níveis e preço atual ficam na coluna da direita (fora das velas), empurrados pra não encavalar.
const PAD_T = 12;
const PAD_B = 14;
const UP = "var(--color-brand-accent)";
const DOWN = "#f87171";
const LEVEL_COLOR: Record<LevelKind, string> = { res: "#f87171", sup: "var(--color-brand-accent)", inv: "#fbbf24", pdh: "#94a3b8", pdl: "#94a3b8", entry: "#38bdf8", sl: "#ef4444", tp: "#22c55e" };
const ORDER_KINDS: LevelKind[] = ["entry", "sl", "tp"];

export function CandleChart({ bars, digits, price, levels, emaLabel, ohlcLabels, height }: {
  bars: Bar[];
  digits: number;
  price: number;
  levels: Level[];
  emaLabel: string;
  ohlcLabels: [string, string, string, string];
  height?: number; // tela cheia
}) {
  const locale = useLocale();
  const fmt = priceFmt(locale, digits);
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [W, setW] = useState(820);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const small = W < 560;
  const H = height ?? (small ? 300 : 500); // 2026-12-06: computador 380 -> 500 (mais espaço pro gráfico)
  const PAD_R = small ? 118 : 168; // coluna dos preços e dos níveis
  const FS = small ? 10 : 11;

  const g = useMemo(() => {
    const list = bars.length ? bars.map((b, i) => (i === bars.length - 1 ? { ...b, c: price, h: Math.max(b.h, price), l: Math.min(b.l, price) } : b)) : [];
    if (!list.length) return null;
    const lo0 = Math.min(...list.map((b) => b.l));
    const hi0 = Math.max(...list.map((b) => b.h));
    const span0 = hi0 - lo0 || price * 0.001;
    // nível só entra se estiver a até 35% da altura do gráfico além das velas
    // linhas das ordens abertas (entrada, stop, alvo) sempre aparecem
    const shown = levels.filter((l) => ORDER_KINDS.includes(l.kind) || (l.v > lo0 - span0 * 0.35 && l.v < hi0 + span0 * 0.35));
    const lo = Math.min(lo0, ...shown.map((l) => l.v)) - span0 * 0.04;
    const hi = Math.max(hi0, ...shown.map((l) => l.v)) + span0 * 0.04;
    const plotW = W - PAD_R;
    const slot = plotW / list.length;
    const y = (v: number) => PAD_T + ((hi - v) / (hi - lo)) * (H - PAD_T - PAD_B);
    const ema = emaSeries(list, 20);
    // rótulos (níveis + preço atual) sem encavalar: de cima pra baixo, cada um pelo menos 15 px abaixo do anterior
    const sorted = [...shown.map((l) => ({ ...l, price: false })), { v: price, kind: "pdh" as LevelKind, label: "", price: true }].sort((a, b) => b.v - a.v);
    const tags: ((typeof sorted)[number] & { y: number; ty: number })[] = [];
    for (const l of sorted) {
      const prevTy = tags.length ? tags[tags.length - 1].ty : -Infinity;
      tags.push({ ...l, y: y(l.v), ty: Math.max(y(l.v), prevTy + 15) });
    }
    const last = tags.length ? tags[tags.length - 1].ty : 0;
    // se passou do fundo, sobe tudo o que for preciso
    const over = last - (H - PAD_B - 4);
    if (over > 0) for (const t of tags) t.ty = Math.max(PAD_T + 6, t.ty - over);
    const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 5).filter((v) => tags.every((t) => Math.abs(t.ty - y(v)) > 14));
    return { list, slot, y, ema, ticks, tags, plotW };
  }, [bars, levels, price, W, H, PAD_R]);

  if (!g) return <div ref={boxRef} className="flex h-60 items-center justify-center text-sm text-brand-ink-dim">—</div>;

  const bw = Math.max(1.5, Math.min(10, g.slot * 0.62));
  const emaPts = g.ema.flatMap((v, i) => (v == null ? [] : [`${(i * g.slot + g.slot / 2).toFixed(1)},${g.y(v).toFixed(1)}`])).join(" ");
  const hb = hover != null ? g.list[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.floor(x / g.slot);
    setHover(x < g.plotW && i >= 0 && i < g.list.length ? i : null);
  };

  return (
    <div ref={boxRef} className="relative">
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
        width={W}
        height={H}
        className="block max-w-full touch-pan-y select-none"
        role="img"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {/* grade e preços */}
        {g.ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={g.plotW} y1={g.y(v)} y2={g.y(v)} stroke="currentColor" className="text-brand-hairline" strokeWidth={1} />
            <text x={W - 4} y={g.y(v) + 4} textAnchor="end" className="fill-brand-ink-dim font-mono" fontSize={FS}>
              {fmt.format(v)}
            </text>
          </g>
        ))}
        {/* níveis */}
        {g.tags.filter((l) => !l.price).map((l) => (
          <line
            key={`${l.kind}-${l.v}`}
            x1={0}
            x2={g.plotW}
            y1={l.y}
            y2={l.y}
            stroke={LEVEL_COLOR[l.kind]}
            strokeDasharray={l.kind === "entry" ? undefined : l.kind === "inv" ? "2 4" : l.kind === "pdh" || l.kind === "pdl" ? "6 5" : l.kind === "sl" || l.kind === "tp" ? "3 3" : "8 4"}
            strokeWidth={ORDER_KINDS.includes(l.kind) ? 1.6 : 1.2}
            opacity={0.9}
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
        {/* linha do preço atual */}
        <line x1={0} x2={g.plotW} y1={g.y(price)} y2={g.y(price)} stroke="currentColor" className="text-brand-ink" strokeWidth={0.8} strokeDasharray="1 3" />
        {/* coluna da direita: cada nível com um traço ligando a linha ao nome (quando o nome foi empurrado) */}
        {g.tags.map((l) =>
          l.price ? (
            <g key="price">
              <rect x={g.plotW + 4} y={l.ty - 9} width={PAD_R - 6} height={18} rx={4} className="fill-brand-ink" />
              <text x={g.plotW + 10} y={l.ty + 4} className="fill-brand-bg font-mono font-bold" fontSize={FS}>
                {fmt.format(price)}
              </text>
            </g>
          ) : (
            <g key={`t-${l.kind}-${l.v}`}>
              {Math.abs(l.ty - l.y) > 1 && <line x1={g.plotW} y1={l.y} x2={g.plotW + 4} y2={l.ty} stroke={LEVEL_COLOR[l.kind]} strokeWidth={1} />}
              <text x={g.plotW + 6} y={l.ty + 4} fontSize={FS} fontWeight={600} fill={LEVEL_COLOR[l.kind]} className="font-mono">
                {small ? fmt.format(l.v) : `${l.label} ${fmt.format(l.v)}`}
              </text>
            </g>
          )
        )}
        {/* mira */}
        {hb && hover != null && (
          <line x1={hover * g.slot + g.slot / 2} x2={hover * g.slot + g.slot / 2} y1={PAD_T} y2={H - PAD_B} stroke="currentColor" className="text-brand-ink-dim" strokeWidth={0.8} />
        )}
      </svg>
    </div>
  );
}
