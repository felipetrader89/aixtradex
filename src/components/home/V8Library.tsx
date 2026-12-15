"use client";

import { useEffect, useRef, useState } from "react";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { Button } from "@/components/ui/Button";
import { tileClass, tileGrid, TileBody } from "@/components/ui/Tiles";
import { CountUp } from "./CountUp";

// 2026-12-14 (v8): vitrine da biblioteca Ai X Estratégias na Home - as estratégias aprovadas no laboratório (2024-2026 com custo,
// conferidas no testador do MT4). Só aparece quando a v8 é a versão atual publicada (api/public/v8 live) ou com ?v8=1 (prévia).
// Escolha de família em GRADE DE QUADRADOS (regra do Alesson); no celular mostra 8 cartões e "Ver todas" (Home mais curta).

type Fam = "trend" | "breakout" | "reversal" | "liquidity" | "special";
type Strat = { id: string; name: { pt: string; en: string; es: string }; family: Fam; assets: number; best: { sym: string; tf: string; rpm: number | null } | null };
type Data = { live: boolean; total: number; assets: number; configs: number; strategies: Strat[] };
export type V8Labels = {
  eyebrow: string; title: string; intro: string;
  mStrategies: string; mAssets: string; mConfigs: string; mYears: string;
  all: string; families: Record<Fam, string>; assets: string; asset1: string; best: string; perMonth: string; grid: string;
  showAll: string; showLess: string; note: string; ctaPrimary: string; ctaSecondary: string;
};

const FAM_ICON: Record<Fam | "all", string> = { all: "🧪", trend: "📈", breakout: "⚡", reversal: "🔄", liquidity: "💧", special: "🎯" };
const FAM_COLOR: Record<Fam, string> = { trend: "#33d6a0", breakout: "#f5c451", reversal: "#7cc4ff", liquidity: "#b38cff", special: "#ff8f6b" };
const FAMS: Fam[] = ["trend", "breakout", "reversal", "liquidity", "special"];
const symLabel = (s: string) => (/^[A-Z]{6}$/.test(s) && !/^(US|GER|NAS)/.test(s) ? `${s.slice(0, 3)}/${s.slice(3)}` : s === "NAS100" ? "US100" : s);

export function V8Library({ locale, labels }: { locale: string; labels: V8Labels }) {
  const [data, setData] = useState<Data | null>(null);
  const [fam, setFam] = useState<Fam | "all">("all");
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const wall = useRef<HTMLDivElement | null>(null);
  const lang = (locale === "en" || locale === "es" ? locale : "pt") as "pt" | "en" | "es";

  useEffect(() => {
    let alive = true;
    const preview = new URLSearchParams(window.location.search).get("v8") === "1";
    fetch("/api/public/v8")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Data | null) => { if (alive && d && d.total > 0 && (d.live || preview)) setData(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const el = wall.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [data, seen]);

  // sem dados (ou antes do lançamento) o cartão existe escondido: o baralho da Home (StackDeck) já o conhece e o encaixa quando aparecer
  if (!data) return <section data-stack className="hidden" aria-hidden />;
  const nf = (v: number, d = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  // "Todas": alterna as famílias (a 1ª de cada, depois a 2ª...) - os primeiros cartões já mostram a variedade
  const byFam = FAMS.map((f) => data.strategies.filter((s) => s.family === f));
  const mixed = Array.from({ length: Math.max(...byFam.map((x) => x.length)) }, (_, i) => byFam.map((x) => x[i]).filter(Boolean)).flat() as Strat[];
  const list = fam === "all" ? mixed : data.strategies.filter((s) => s.family === fam);
  const count = (f: Fam) => data.strategies.filter((s) => s.family === f).length;

  return (
    <section data-stack className="band relative overflow-hidden px-4 py-10 sm:px-6 sm:py-20">
      <style>{`
        @keyframes v8in { from { opacity: 0; transform: translateY(14px) scale(.97); } to { opacity: 1; transform: none; } }
        @keyframes v8scan { 0% { top: -10%; opacity: 0; } 10% { opacity: .9; } 90% { opacity: .9; } 100% { top: 105%; opacity: 0; } }
        .v8-tile { opacity: 0; }
        .v8-on .v8-tile { animation: v8in .5s cubic-bezier(.2,.8,.2,1) forwards; animation-delay: var(--d); }
        .v8-scan { position: absolute; left: 0; right: 0; height: 70px; pointer-events: none; top: -10%; opacity: 0;
          background: linear-gradient(180deg, transparent, rgba(51,214,160,.14) 45%, rgba(51,214,160,.55) 50%, rgba(51,214,160,.14) 55%, transparent); }
        .v8-on .v8-scan { animation: v8scan 2.2s ease-in-out .15s 1 forwards; }
        @media (prefers-reduced-motion: reduce) { .v8-tile { opacity: 1; } .v8-on .v8-tile, .v8-on .v8-scan { animation: none; } .v8-scan { display: none; } }
      `}</style>
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={labels.eyebrow} title={labels.title.replace("{n}", String(data.total))} intro={labels.intro} />

        {/* números da biblioteca */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
          {[
            [data.total, labels.mStrategies],
            [data.assets, labels.mAssets],
            [data.configs, labels.mConfigs],
            [3, labels.mYears],
          ].map(([v, l]) => (
            <div key={String(l)} className="v8-stat glow-border rounded-2xl bg-brand-surface/80 px-3 py-4 text-center sm:py-5">
              <p className="font-display text-3xl font-extrabold text-brand-accent sm:text-4xl">
                <CountUp value={Number(v)} locale={locale} />
              </p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim sm:text-xs">{l}</p>
            </div>
          ))}
        </div>

        {/* família: grade de quadrados */}
        <div role="radiogroup" aria-label={labels.eyebrow} className={`mt-6 ${tileGrid(6, 3)}`}>
          {(["all", ...FAMS] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={fam === f} onClick={() => { setFam(f); setOpen(false); }} className={tileClass(fam === f, "accent", true)}>
              <TileBody icon={FAM_ICON[f]} label={f === "all" ? labels.all : labels.families[f]} sub={f === "all" ? data.total : count(f)} />
            </button>
          ))}
        </div>

        {/* mural das estratégias */}
        <div ref={wall} className={`relative mt-4 ${seen ? "v8-on" : ""}`}>
          <div className="v8-scan" aria-hidden />
          <ul data-open={open ? "" : undefined} className="v8-list grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
            {list.map((s, i) => (
              <li
                key={s.id}
                className={`v8-tile ${open ? "" : i >= 12 ? "hidden" : i >= 8 ? "hidden sm:block" : ""}`}
                style={{ ["--d" as string]: `${Math.min(i, 24) * 45}ms` }}
              >
                <div className="hover-card relative h-full min-w-0 overflow-hidden rounded-xl border border-brand-hairline bg-brand-surface/80 p-3 sm:p-4">
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: FAM_COLOR[s.family] }} aria-hidden />
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: FAM_COLOR[s.family] }}>
                    <span aria-hidden>{FAM_ICON[s.family]}</span>
                    <span className="truncate">{labels.families[s.family]}</span>
                  </p>
                  <h3 title={s.name[lang]} className="v8-name mt-1 line-clamp-2 break-words font-display text-[13px] font-bold leading-tight text-brand-ink sm:text-[15px]">
                    {s.name[lang].replace(/\//g, "/" + String.fromCharCode(8203))}
                  </h3>
                  <p className="mt-1.5 text-[11px] text-brand-ink-dim">{s.assets === 1 ? labels.asset1 : labels.assets.replace("{n}", String(s.assets))}</p>
                  {s.best && (
                    <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-[11px] sm:text-xs">
                      <span className="text-brand-ink-dim">{s.best.rpm != null ? `${labels.best} ${symLabel(s.best.sym)} ${s.best.tf}` : symLabel(s.best.sym)}</span>
                      <span className="font-bold text-brand-accent">{s.best.rpm != null ? `+${nf(s.best.rpm)}R${labels.perMonth}` : labels.grid}</span>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
        {list.length > 8 && (
          <div className={`v8-more mt-4 text-center ${list.length > 12 || open ? "" : "sm:hidden"}`}>
            <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-full border border-brand-accent/40 px-5 py-2 text-xs font-semibold text-brand-ink hover:border-brand-accent">
              {open ? labels.showLess : labels.showAll.replace("{n}", String(list.length))}
            </button>
          </div>
        )}

        <p className="mx-auto mt-6 max-w-3xl text-center text-[11px] leading-relaxed text-brand-ink-dim sm:text-xs">{labels.note}</p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button href="/trial" variant="primary">{labels.ctaPrimary}</Button>
          <Button href="/how-it-works" variant="secondary">{labels.ctaSecondary}</Button>
          {/* Home no computador (cartão do tamanho da tela): o "Ver todas" vem pra esta linha e economiza uma fileira */}
          {list.length > 8 && (
            <button type="button" onClick={() => setOpen((v) => !v)} className="v8-more-inline hidden rounded-full border border-brand-accent/40 px-5 py-2.5 text-sm font-semibold text-brand-ink hover:border-brand-accent">
              {open ? labels.showLess : labels.showAll.replace("{n}", String(list.length))}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
