"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CountUp, VirtualCurve } from "@/components/portal/VirtualCurve";

// Conta virtual da casa do Ai X Signals na página pública de Sinais (2026-12-05): curva e números da sala executada no servidor.
type Data = { ok: boolean; start: number; risk: number; since: string; balance: number; profit: number; profitPct: number; trades: number; winRate: number; pf: number | null; maxDd: number; open: number; curve: { t: number; v: number }[] };
export type HouseLabels = { balance: string; since: string; trades: string; win: string; pf: string; dd: string; open: string; cta: string; note: string; setup: string };

export function HouseVirtual({ locale, labels }: { locale: string; labels: HouseLabels }) {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    fetch("/api/public/virtual")
      .then((r) => r.json())
      .then((x: Data) => x.ok && setD(x))
      .catch(() => {});
  }, []);
  if (!d) return <div className="h-72 animate-pulse rounded-3xl border border-brand-hairline bg-brand-surface/60" />;
  const pct = `${d.profitPct >= 0 ? "+" : ""}${d.profitPct.toFixed(2)}%`;
  const tone = d.profit >= 0 ? "text-brand-accent" : "text-red-300";
  return (
    <div className="hero-glow relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-surface-2 via-brand-surface to-brand-bg p-5 sm:p-7">
      <div className="hero-glow-layer pointer-events-none absolute inset-0" />
      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand-accent" /> {labels.since.replace("{date}", new Date(d.since).toLocaleDateString(locale))}
          </p>
          <p className="mt-3 text-xs text-brand-ink-dim">{labels.balance}</p>
          <CountUp value={d.balance} locale={locale} className="block font-display text-4xl font-extrabold tabular-nums text-chrome sm:text-5xl" />
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${tone}`}>{pct}</p>
          <p className="mt-2 text-xs text-brand-ink-dim">{labels.setup.replace("{start}", d.start.toLocaleString(locale)).replace("{risk}", String(d.risk))}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[
              [labels.trades, String(d.trades)],
              [labels.win, d.trades ? `${Math.round(d.winRate * 100)}%` : "-"],
              [labels.pf, d.pf == null ? "∞" : d.pf ? d.pf.toFixed(2) : "-"],
              [labels.dd, `-${(d.maxDd * 100).toFixed(1)}%`],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-brand-hairline bg-brand-bg/50 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{l}</p>
                <p className="font-display text-lg font-extrabold tabular-nums text-chrome">{v}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4">
          <VirtualCurve points={d.curve} start={d.start} locale={locale} height={240} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-[11px] leading-relaxed text-brand-ink-dim">⚠️ {labels.note}</p>
            <Link href={`/${locale}/account/signals/virtual`} className="rounded-xl bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] hover:brightness-110">
              {labels.cta}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
