"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BalancePoint, PeriodKey, SlotSummary } from "@/lib/dashboard";
import { symbolLabel } from "@/lib/robot-options";

const PERIODS: PeriodKey[] = ["24h", "7d", "30d", "90d", "365d"];
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");

// Curva do saldo com escolha do período (2026-12-02): 24 h operação a operação; 7/30/90/365 dias pelo fim de cada dia.
// Passando o dedo/mouse mostra o saldo e a data do ponto.
export function BalancePeriods({ curves, currency }: { curves: Record<PeriodKey, BalancePoint[]>; currency: string | null }) {
  const t = useTranslations("Portal.dash");
  const locale = useLocale();
  const [p, setP] = useState<PeriodKey>("30d");
  const [hover, setHover] = useState<number | null>(null);
  const pts = useMemo(() => curves[p] ?? [], [curves, p]);
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const when = new Intl.DateTimeFormat(locale, p === "24h" ? { hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short" });
  const chart = useMemo(() => {
    if (pts.length < 2) return null;
    const vals = pts.map((x) => x.balance);
    const min = Math.min(...vals), max = Math.max(...vals);
    const pad = (max - min) * 0.12 || Math.max(1, max * 0.01);
    const lo = min - pad, hi = max + pad;
    const W = 600, H = 200;
    const x = (i: number) => (i / (pts.length - 1)) * W;
    const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
    const line = pts.map((q, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(q.balance).toFixed(1)}`).join("");
    return { W, H, x, y, line };
  }, [pts]);
  const first = pts[0]?.balance ?? 0;
  const last = pts[pts.length - 1]?.balance ?? 0;
  const change = last - first;
  const pct = first > 0 ? (change / first) * 100 : 0;
  const up = change >= 0;
  const color = up ? "var(--color-brand-accent)" : "#f87171";
  const h = hover != null ? pts[hover] : null;

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{t("balance")}</p>
        <div className="flex rounded-full border border-brand-hairline bg-brand-bg/50 p-0.5" role="tablist">
          {PERIODS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={p === k}
              onClick={() => { setP(k); setHover(null); }}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${p === k ? "bg-brand-accent text-brand-bg" : "text-brand-ink-dim hover:text-brand-ink"}`}
            >
              {t(`p_${k}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-baseline gap-3">
        <p className={`font-mono text-2xl font-extrabold ${tone(change)}`}>
          {change >= 0 ? "+" : "-"}
          {nf.format(Math.abs(change))}
          {currency ? ` ${currency}` : ""}
        </p>
        <p className={`font-mono text-sm font-bold ${tone(change)}`}>
          {pct >= 0 ? "+" : ""}
          {nf.format(pct)}%
        </p>
      </div>
      {chart ? (
        <div className="relative">
          <svg
            viewBox={`0 0 ${chart.W} ${chart.H}`}
            preserveAspectRatio="none"
            className="h-44 w-full touch-none sm:h-52"
            role="img"
            aria-label={t("balance")}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1));
              setHover(Math.max(0, Math.min(pts.length - 1, i)));
            }}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id="bp-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.35" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1="0" x2={chart.W} y1={chart.H * g} y2={chart.H * g} stroke="rgba(143,160,172,0.12)" vectorEffect="non-scaling-stroke" />
            ))}
            <line x1="0" x2={chart.W} y1={chart.y(first)} y2={chart.y(first)} stroke="rgba(143,160,172,0.3)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
            <path d={`${chart.line}L${chart.W},${chart.H}L0,${chart.H}Z`} fill="url(#bp-fill)" />
            <path d={chart.line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="bp-draw" />
            {h && hover != null && (
              <>
                <line x1={chart.x(hover)} x2={chart.x(hover)} y1="0" y2={chart.H} stroke="rgba(215,224,230,0.35)" vectorEffect="non-scaling-stroke" />
                <circle cx={chart.x(hover)} cy={chart.y(h.balance)} r="4" fill={color} vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
          {h && hover != null && (
            <div
              className="pointer-events-none absolute top-1 rounded-lg border border-brand-hairline bg-brand-bg/90 px-2.5 py-1.5 text-[11px] shadow-lg"
              style={{ left: `${Math.min(78, Math.max(0, (hover / (pts.length - 1)) * 100 - 10))}%` }}
            >
              <p className="font-mono font-bold text-brand-ink">
                {nf.format(h.balance)}
                {currency ? ` ${currency}` : ""}
              </p>
              <p className="text-brand-ink-dim">{when.format(new Date(h.t))}</p>
            </div>
          )}
        </div>
      ) : (
        <p className="py-10 text-center text-xs text-brand-ink-dim">{t("noCurve")}</p>
      )}
      <div className="mt-auto flex items-center justify-between text-[11px] text-brand-ink-dim">
        <span>
          {t("from")} {nf.format(first)}
        </span>
        <span>{t("note")}</span>
      </div>
    </div>
  );
}

// Cartão da conta com escolha da estratégia (2026-12-02): "Conta" mostra o resumo de sempre; cada estratégia ativa mostra
// pares, resultado de hoje/7/30 dias, acerto e ordens abertas dela.
export function StrategyTabs({ slots, currency, children }: { slots: SlotSummary[]; currency: string | null; children: ReactNode }) {
  const t = useTranslations("Portal.dash");
  const locale = useLocale();
  const [tab, setTab] = useState<number>(-1);
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v: number) => `${v < 0 ? "-" : v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${currency ? ` ${currency}` : ""}`;
  const nameOf = (s: SlotSummary) => (s.slot === 9 ? t("news") : s.name || t("strategyN", { n: s.slot + 1 }));
  const cur = slots.find((s) => s.slot === tab);
  return (
    <div className="flex flex-col gap-4">
      {slots.length > 1 && (
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5" role="tablist">
          {[{ slot: -1 } as { slot: number }, ...slots].map((s) => (
            <button
              key={s.slot}
              type="button"
              role="tab"
              aria-selected={tab === s.slot}
              onClick={() => setTab(s.slot)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                tab === s.slot ? "border-brand-accent bg-brand-accent/15 text-brand-ink" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"
              }`}
            >
              <span className="inline-block max-w-[11rem] truncate align-middle">{s.slot === -1 ? t("wholeAccount") : nameOf(s as SlotSummary)}</span>
              {s.slot >= 0 && (s as SlotSummary).open > 0 && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-brand-accent align-middle" />}
            </button>
          ))}
        </div>
      )}
      {cur ? (
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{t("strategy")}</p>
            <p className="font-display text-2xl font-extrabold text-chrome">{nameOf(cur)}</p>
            {cur.symbols.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {cur.symbols.map((s) => (
                  <span key={s} className="rounded-full border border-brand-accent/30 bg-brand-accent/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand-accent">
                    {symbolLabel(s)}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([["today", cur.today], ["week", cur.week], ["month", cur.month]] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-brand-surface-2/70 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t(k)}</p>
                <p className={`font-mono text-sm font-extrabold sm:text-base ${tone(v)}`}>{money(v)}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-brand-hairline px-2 py-2">
              <p className="font-display text-lg font-extrabold text-chrome">{cur.trades}</p>
              <p className="text-[10px] text-brand-ink-dim">{t("trades30")}</p>
            </div>
            <div className="rounded-xl border border-brand-hairline px-2 py-2">
              <p className="font-display text-lg font-extrabold text-chrome">{cur.trades ? `${Math.round(cur.winRate * 100)}%` : "-"}</p>
              <p className="text-[10px] text-brand-ink-dim">{t("winRate")}</p>
            </div>
            <div className="rounded-xl border border-brand-hairline px-2 py-2">
              <p className="font-display text-lg font-extrabold text-chrome">{cur.open}</p>
              <p className="text-[10px] text-brand-ink-dim">{t("openNow")}</p>
            </div>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
