"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { assetName } from "@/lib/market-assets";
import type { Showcase } from "@/lib/market-public";

type Win = { id: number; symbol: string; net: number; currency: string; closeAt: string };

// Primeira tela da Home com dados reais (2026-11-29): resultado da conta vitrine em % do saldo (mês, semana, hoje),
// os últimos 14 dias em verde/vermelho, operações de hoje, o que está aberto agora e a última vitória. Atualiza a cada 30 s.
// Enquanto carrega (ou se não houver conta), mostra a ilustração antiga (fallback).
export function HeroLive({ fallback }: { fallback: React.ReactNode }) {
  const t = useTranslations("Home.showcase");
  const tLive = useTranslations("Home.live");
  const locale = useLocale();
  const [data, setData] = useState<{ s: Showcase; win: Win | null; at: number } | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      if (document.hidden) return;
      try {
        const [a, b] = await Promise.all([fetch("/api/public/showcase", { cache: "no-store" }), fetch("/api/public/wins", { cache: "no-store" })]);
        const s = a.ok ? ((await a.json()) as { showcase: Showcase | null }).showcase : null;
        const w = b.ok ? ((await b.json()) as { items: Win[] }).items[0] ?? null : null;
        if (alive && s) setData({ s, win: w, at: Date.now() });
      } catch {}
    }
    load();
    const id = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const pct = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }), [locale]);
  const rel = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }), [locale]);
  if (!data) return <>{fallback}</>;
  const { s, win, at } = data;
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink");
  const max = Math.max(...s.days.map((d) => Math.abs(d.net)), 1);
  const ago = (iso: string) => {
    const sec = Math.max(0, Math.round((at - new Date(iso).getTime()) / 1000));
    return sec < 45 ? tLive("now") : sec < 3600 ? rel.format(-Math.round(sec / 60), "minute") : rel.format(-Math.round(sec / 3600), "hour");
  };
  const money = (w: Win) =>
    `+${new Intl.NumberFormat(locale, { style: "currency", currencyDisplay: "narrowSymbol", currency: /^[A-Z]{3}$/.test(w.currency) ? w.currency : "USD" }).format(w.net).replace(/\$\s/, "$")}`;

  return (
    <figure className="relative mx-auto w-full max-w-md" aria-label={t("label")}>
      <div aria-hidden className="absolute -inset-6 -z-10 rounded-[2rem] bg-brand-accent/10 blur-3xl" />
      <div className="glow-border overflow-hidden rounded-2xl bg-brand-surface/95 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] backdrop-blur">
        <div className="flex items-center justify-between gap-2 border-b border-brand-hairline px-4 py-3">
          <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">
            <span className="relative flex h-2 w-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-accent opacity-70 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-accent" />
            </span>
            {t("live")}
          </span>
          <span className="truncate text-xs text-brand-ink-dim">
            {t(s.demo ? "accountDemo" : "accountReal", { broker: s.broker })}
          </span>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              [t("month"), s.monthPct],
              [t("week"), s.weekPct],
              [t("today"), s.todayPct],
            ].map(([label, v], i) => (
              <div key={String(label)} className={`rounded-xl bg-brand-surface-2 px-2 py-3 ${i === 0 ? "ring-1 ring-brand-accent/40" : ""}`}>
                <p className={`font-mono text-lg font-extrabold tabular-nums sm:text-xl ${tone(Number(v))}`}>{pct.format(Number(v))}%</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-wide text-brand-ink-dim">{label}</p>
              </div>
            ))}
          </div>

          {s.days.length > 1 && (
            <div>
              <div className="mb-1.5 flex justify-between text-[10px] uppercase tracking-wide text-brand-ink-dim">
                <span>{t("days")}</span>
                {s.positive30.total > 0 && <span>{t("positive", { pos: s.positive30.pos, total: s.positive30.total })}</span>}
              </div>
              <div className="flex h-16 items-center gap-1 rounded-xl bg-brand-bg/50 px-2" aria-hidden>
                {s.days.map((d) => (
                  <span key={d.d} className="flex h-full flex-1 flex-col py-1.5">
                    <span className="flex flex-1 items-end justify-center border-b border-brand-hairline">
                      {d.net >= 0 && <span className="w-full max-w-[14px] rounded-t-sm bg-brand-accent" style={{ height: `${Math.max(8, (d.net / max) * 100)}%` }} />}
                    </span>
                    <span className="flex flex-1 items-start justify-center">
                      {d.net < 0 && <span className="w-full max-w-[14px] rounded-b-sm bg-red-400" style={{ height: `${Math.max(8, (-d.net / max) * 100)}%` }} />}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-brand-surface-2 px-3 py-2.5">
              <dt className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("todayTrades")}</dt>
              <dd className="mt-0.5 font-semibold text-brand-ink">{t("tradesValue", { n: s.today.n, wins: s.today.wins })}</dd>
            </div>
            <div className="rounded-xl bg-brand-surface-2 px-3 py-2.5">
              <dt className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("openNow")}</dt>
              <dd className="mt-0.5 truncate font-semibold text-brand-ink">
                {s.open.n ? s.open.symbols.map((x) => assetName(x, locale)).join(", ") : t("waiting")}
              </dd>
            </div>
          </dl>

          {win && (
            <p className="win-in flex items-center justify-between gap-2 rounded-xl border border-brand-accent/30 bg-brand-accent/5 px-3 py-2.5 text-xs" key={win.id}>
              <span className="truncate text-brand-ink-dim">
                {t("lastWin")} · <span className="font-semibold text-brand-ink">{assetName(win.symbol, locale)}</span> · {ago(win.closeAt)}
              </span>
              <span className="shrink-0 font-mono text-sm font-extrabold text-brand-accent">{money(win)}</span>
            </p>
          )}
          <p className="text-[10px] leading-relaxed text-brand-ink-dim">{t("note")}</p>
        </div>
      </div>
    </figure>
  );
}
