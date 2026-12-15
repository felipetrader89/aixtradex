"use client";

import { useEffect, useState } from "react";
import { fmtScore, unitSuffix } from "@/lib/score-unit";
import { IconCheck } from "@/components/brand/icons";
import { CountUp } from "./CountUp";
import { loadHomeData, type HomeData } from "./homeData";

export type SignalsLiveLabels = {
  period: string; waiting: string; net: string; won: string; lost: string; closed: string; hit: string; recent: string; empty: string;
  buy: string; sell: string; status: Record<string, string>; proof: string[]; proofTitle: string;
};

// Vitrine ao vivo do Ai X Signals na Home (2026-12-02): placar dos últimos 30 dias e os últimos sinais JÁ ENCERRADOS.
// Sinal aberto nunca aparece aqui (é da sala paga). O placar é o mesmo da sala: stop conta, ordem que não abriu não conta.
export function SignalsLive({ locale, labels }: { locale: string; labels: SignalsLiveLabels }) {
  const [data, setData] = useState<HomeData["signals"] | undefined>(undefined);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let alive = true;
    loadHomeData().then((d) => { if (alive) { setNow(new Date().getTime()); setData(d?.signals ?? null); } });
    return () => { alive = false; };
  }, []);

  const rep = data?.report;
  const unit = rep?.unit ?? "pips"; // 2026-12-09: unidade do placar (Admin → Ai X Signals)
  const has = !!rep && rep.closed > 0;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const ago = (iso: string) => {
    const m = Math.round((new Date(iso).getTime() - now) / 60000);
    return Math.abs(m) < 60 ? rtf.format(m, "minute") : Math.abs(m) < 1440 ? rtf.format(Math.round(m / 60), "hour") : rtf.format(Math.round(m / 1440), "day");
  };

  return (
    <div className="sig-grid grid gap-4 lg:grid-cols-[1.05fr_1fr]">
      <div className="signals-board glow-border relative lg:col-start-1 lg:row-start-1 overflow-hidden rounded-2xl bg-gradient-to-b from-brand-surface-2 to-brand-surface p-5 sm:p-7">
        <div className="signals-scan pointer-events-none absolute inset-0" aria-hidden="true" />
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-brand-accent">
          <span className="live-dot" aria-hidden="true" />
          {labels.period}
        </p>
        {has ? (
          <>
            <p className={`mt-3 font-display text-4xl font-extrabold sm:text-5xl ${rep!.net >= 0 ? "text-brand-accent" : "text-rose-400"}`}>
              <CountUp value={Math.abs(rep!.net)} locale={locale} decimals={unit === "r" ? 1 : 0} prefix={`${rep!.net >= 0 ? "+" : "-"}${unit === "usd" ? "$" : ""}`} suffix={unit === "usd" ? "" : unit === "r" ? "R" : ` ${unitSuffix(unit)}`} />
            </p>
            <p className="mt-1 text-sm text-brand-ink-dim">{labels.net}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Stat label={labels.won} value={fmtScore(rep!.won, unit, locale)} tone="ok" />
              <Stat label={labels.lost} value={fmtScore(-rep!.lost, unit, locale)} tone="bad" />
              <Stat label={labels.closed} value={String(rep!.closed)} />
              <Stat label={labels.hit} value={`${Math.round((rep!.wins / rep!.closed) * 100)}%`} />
            </div>
            <p className="mt-3 text-xs text-brand-ink-dim">
              TP1 {rep!.tp1} · TP2 {rep!.tp2} · TP3 {rep!.tp3} · TP4 {rep!.tp4} · TP5 {rep!.tp5}
            </p>
          </>
        ) : (
          <p className="mt-4 text-sm leading-relaxed text-brand-ink-dim">{data === undefined ? "…" : labels.empty}</p>
        )}
      </div>

      {/* como o placar é contado - caixa própria embaixo do placar (15/12: no cartão da Home do computador vira a coluna do meio -
          3 colunas, globals.css .sig-grid - pra caber numa tela de notebook) */}
      <div className="sig-proofbox glow-border hidden rounded-2xl lg:col-start-1 lg:row-start-2 bg-brand-surface p-5 sm:block sm:p-7">
        <p className="text-sm font-semibold text-brand-ink">{labels.proofTitle}</p>
        <ul className="sig-proof mt-3 grid gap-2">
          {labels.proof.map((p) => (
            <li key={p} className="flex items-start gap-2 text-[13px] leading-relaxed text-brand-ink-dim">
              <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="sig-box glow-border rounded-2xl lg:col-start-2 lg:row-span-2 lg:row-start-1 bg-brand-surface p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-accent">{labels.recent}</p>
        {data?.recent?.length ? (
          <ul className="sig-recent mt-4 grid gap-2 max-sm:[&>li:nth-child(n+5)]:hidden">
            {data.recent.map((s, i) => (
              <li key={s.id} className="signal-row flex items-center justify-between gap-3 rounded-xl border border-brand-hairline bg-brand-bg/40 px-3 py-2.5" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-brand-ink">
                    <span className={s.side === 0 ? "text-brand-accent" : "text-rose-400"}>{s.side === 0 ? labels.buy : labels.sell}</span> {s.symbol}
                  </p>
                  <p className="text-[11px] text-brand-ink-dim">
                    {labels.status[s.status] ?? s.status} · {ago(s.closedAt)}
                  </p>
                </div>
                <span className={`shrink-0 font-mono text-sm font-bold ${s.pips >= 0 ? "text-brand-accent" : "text-rose-400"}`}>
                  {fmtScore(s.pips, unit, locale)}
                </span>
              </li>
            ))}
          </ul>
        ) : data !== undefined ? (
          <div className="mt-4 flex min-h-[12rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-brand-hairline px-4 text-center">
            <span className="live-dot" aria-hidden="true" />
            <p className="text-sm text-brand-ink-dim">{labels.waiting}</p>
          </div>
        ) : (
          <div className="mt-4 grid gap-2" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton-row h-12 rounded-xl border border-brand-hairline bg-brand-bg/40" style={{ animationDelay: `${i * 180}ms` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "bad" }) {
  return (
    <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 px-3 py-2">
      <p className={`font-mono text-base font-bold ${tone === "ok" ? "text-brand-accent" : tone === "bad" ? "text-rose-400" : "text-brand-ink"}`}>{value}</p>
      <p className="text-[11px] text-brand-ink-dim">{label}</p>
    </div>
  );
}
