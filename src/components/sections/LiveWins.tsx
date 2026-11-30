"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { assetMeta, assetName } from "@/lib/market-assets";

type Win = { id: number; symbol: string; side: number; lots: number; net: number; currency: string; closeAt: string; broker: string; demo: boolean };

const SHOW = 6;
const POLL_MS = 15_000;

// Vitórias ao vivo (Home e Resultados): cada operação fechada no lucro nas contas que rodam o robô aparece aqui na hora,
// sem nada que identifique a conta. A mais nova entra no topo com brilho. Consulta a cada 15 s (para com a aba escondida).
export function LiveWins({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("Home.live");
  const locale = useLocale();
  const [items, setItems] = useState<Win[] | null>(null);
  const [count, setCount] = useState(0);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [now, setNow] = useState(0);
  const lastTop = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/public/wins", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { items: Win[]; count24h: number };
        if (!alive) return;
        const prev = lastTop.current;
        if (prev !== null) setFresh(new Set(data.items.filter((w) => w.id > prev).map((w) => w.id)));
        lastTop.current = data.items.reduce((m, w) => Math.max(m, w.id), prev ?? 0);
        setItems(data.items);
        setCount(data.count24h);
        setNow(Date.now());
      } catch {
        // sem rede: mantém o que já está na tela
      }
    }
    load();
    const poll = setInterval(load, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 10_000);
    const vis = () => !document.hidden && load();
    document.addEventListener("visibilitychange", vis);
    return () => {
      alive = false;
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  const rel = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }), [locale]);
  const ago = (iso: string) => {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 45) return t("now");
    if (s < 3600) return rel.format(-Math.round(s / 60), "minute");
    if (s < 86_400) return rel.format(-Math.round(s / 3600), "hour");
    return rel.format(-Math.round(s / 86_400), "day");
  };
  const money = (w: Win) =>
    `+${new Intl.NumberFormat(locale, { style: "currency", currencyDisplay: "narrowSymbol", currency: /^[A-Z]{3}$/.test(w.currency) ? w.currency : "USD", minimumFractionDigits: 2 }).format(w.net).replace(/\$\s/, "$")}`;
  const list = (items ?? []).slice(0, SHOW);

  return (
    <div className={`grid grid-cols-1 gap-8 ${compact ? "" : "lg:grid-cols-[1fr_1.25fr] lg:items-center lg:gap-12"}`}>
      <div className={compact ? "text-center" : "text-center lg:text-left"}>
        <p className="inline-flex items-center gap-2 rounded-full border border-brand-accent/40 bg-brand-accent/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-accent">
          <span className="relative flex h-2 w-2" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-accent opacity-70 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-accent" />
          </span>
          {t("eyebrow")}
        </p>
        <h2 className="mt-4 text-balance font-display text-2xl font-extrabold uppercase text-chrome sm:text-3xl">{t("title")}</h2>
        <p className={`mx-auto mt-3 max-w-2xl text-brand-ink-dim ${compact ? "" : "lg:mx-0"}`}>{t("intro")}</p>
        {count > 0 && (
          <p className="mt-6 font-display text-brand-ink">
            <span className="font-mono text-4xl font-extrabold text-brand-accent sm:text-5xl">{new Intl.NumberFormat(locale).format(count)}</span>
            <span className="ml-2 text-sm font-semibold uppercase tracking-wide text-brand-ink-dim">{t("count")}</span>
          </p>
        )}
        <p className={`mx-auto mt-4 max-w-2xl text-xs leading-relaxed text-brand-ink-dim ${compact ? "" : "lg:mx-0"}`}>{t("note")}</p>
        {!compact && (
          <Link href="/results" className="group mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-accent">
            {t("cta")}
            <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-1">
              →
            </span>
          </Link>
        )}
      </div>

      <div className="glow-border relative overflow-hidden rounded-2xl bg-gradient-to-b from-brand-surface-2 to-brand-surface p-2 sm:p-3" aria-live="polite">
        {items === null ? (
          <ul aria-hidden>
            {Array.from({ length: SHOW }, (_, i) => (
              <li key={i} className="m-1 h-[62px] animate-pulse rounded-xl bg-brand-bg/40 motion-reduce:animate-none" />
            ))}
          </ul>
        ) : list.length === 0 ? (
          <p className="px-4 py-16 text-center text-sm text-brand-ink-dim">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {list.map((w, idx) => {
              const meta = assetMeta(w.symbol);
              const name = assetName(w.symbol, locale);
              return (
                <li key={w.id} className={`flex items-center gap-3 rounded-xl bg-brand-bg/40 px-3 py-2.5 sm:px-4 ${idx >= 4 ? "max-sm:hidden" : ""} ${fresh.has(w.id) ? "win-in" : ""}`}>
                  <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-accent/10 font-mono text-[10px] font-bold leading-tight text-brand-accent">
                    {meta.cls === "fx" ? (
                      <>
                        <span>{meta.pair.slice(0, 3)}</span>
                        <span className="opacity-70">{meta.pair.slice(4)}</span>
                      </>
                    ) : meta.cls === "index" ? (
                      meta.pair.slice(0, 5)
                    ) : (
                      meta.pair.slice(0, 3)
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="font-semibold text-brand-ink">{name}</span>
                      {name !== meta.pair && <span className="font-mono text-[11px] text-brand-ink-dim">{meta.pair}</span>}
                      <span className={`rounded px-1.5 text-[10px] font-bold uppercase ${w.side === 0 ? "bg-sky-400/10 text-sky-300" : "bg-amber-400/10 text-amber-300"}`}>
                        {t(w.side === 0 ? "buy" : "sell")}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-brand-ink-dim">
                      {ago(w.closeAt)} · {w.broker} · {t(w.demo ? "demo" : "real")} · {t("lot", { lots: w.lots.toFixed(2) })}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-base font-extrabold text-brand-accent sm:text-lg">{money(w)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
