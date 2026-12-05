"use client";

import { useEffect, useRef, useState } from "react";

// Curva do saldo da conta virtual (2026-12-05): área com degradê, linha do saldo inicial tracejada, ponto de hoje pulsando e
// cruz + balão com a data e o saldo ao passar o dedo/mouse. Verde acima do saldo inicial, vermelho abaixo.
export function VirtualCurve({ points, start, locale, height = 220 }: { points: { t: number; v: number }[]; start: number; locale: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const W = 600;
  const H = height;
  const pts = points.length > 1 ? points : [...points, { t: (points[0]?.t ?? 0) + 1, v: points[0]?.v ?? start }];
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
  const vs = pts.map((p) => p.v);
  const lo = Math.min(start, ...vs), hi = Math.max(start, ...vs);
  const pad = (hi - lo || Math.max(1, start * 0.01)) * 0.12;
  const y = (v: number) => H - 14 - ((v - (lo - pad)) / (hi - lo + 2 * pad || 1)) * (H - 28);
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  const up = pts[pts.length - 1].v >= start;
  const color = up ? "#33d6a0" : "#f87171";
  // degraus: o saldo só muda quando uma operação fecha
  let d = `M ${x(pts[0].t)} ${y(pts[0].v)}`;
  for (let i = 1; i < pts.length; i++) d += ` H ${x(pts[i].t)} V ${y(pts[i].v)}`;
  const area = `${d} V ${H} H ${x(pts[0].t)} Z`;
  const money = (v: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(v);
  const date = (t: number) => new Date(t).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const hp = hover != null ? pts[hover] : null;

  const onMove = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const t = t0 + ((clientX - r.left) / r.width) * (t1 - t0);
    let best = 0;
    for (let i = 0; i < pts.length; i++) if (Math.abs(pts[i].t - t) < Math.abs(pts[best].t - t)) best = i;
    setHover(best);
  };

  return (
    <div className="relative">
      <div className="mb-1 h-5 text-xs">
        {hp ? (
          <span className="text-brand-ink">
            {date(hp.t)} · <b className="font-mono" style={{ color: hp.v >= start ? "#33d6a0" : "#f87171" }}>{money(hp.v)}</b>
          </span>
        ) : null}
      </div>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full touch-none"
        style={{ height: H }}
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => onMove(e.touches[0].clientX)}
        onTouchMove={(e) => onMove(e.touches[0].clientX)}
        onTouchEnd={() => setHover(null)}
        role="img"
        aria-label="curve"
      >
        <defs>
          <linearGradient id="vc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={y(start)} y2={y(start)} stroke="rgba(255,255,255,0.25)" strokeDasharray="4 5" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={area} fill="url(#vc-fill)" className="vc-draw-fill" />
        <path d={d} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" pathLength={1} className="vc-draw" />
        {hp && (
          <>
            <line x1={x(hp.t)} x2={x(hp.t)} y1="0" y2={H} stroke="rgba(255,255,255,0.3)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hp.t)} cy={y(hp.v)} r="4" fill={color} stroke="#010e20" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      {/* ponto de hoje pulsando (fora do SVG pra não esticar) */}
      <span
        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ left: `${(x(pts[pts.length - 1].t) / W) * 100}%`, top: 24 + y(pts[pts.length - 1].v), background: color, color, animation: "vc-pulse 1.8s ease-out infinite" }}
      />
    </div>
  );
}

// Número que sobe contando até o valor (saldo da conta virtual)
export function CountUp({ value, locale, currency = true, decimals = 2, className = "" }: { value: number; locale: string; currency?: boolean; decimals?: number; className?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1100);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const fmt = new Intl.NumberFormat(locale, currency ? { style: "currency", currency: "USD", minimumFractionDigits: decimals, maximumFractionDigits: decimals } : { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return <span className={className}>{fmt.format(v)}</span>;
}
