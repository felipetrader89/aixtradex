"use client";

import { useMemo, useState, type ReactNode } from "react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { BalancePoint, CurveMap, PeriodKey, SlotSummary } from "@/lib/dashboard";
import { symbolLabel } from "@/lib/robot-options";

import { DASH_PERIOD_COOKIE, PANEL_SLOT_COOKIE, SIGNALS_TAB as SIGNALS, saveChoice } from "@/lib/ui-prefs";

const PERIODS: PeriodKey[] = ["today", "week", "month", "90d", "365d"];
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");

// Cartão da conta do Dashboard (2026-12-02, v2): a estratégia escolhida à ESQUERDA (Conta toda, Estratégia 1/2/3, Notícias,
// Ai X Signals) manda nos dois lados - à esquerda o resumo dela, à direita a curva dela no período escolhido
// (Conta toda = saldo; estratégia = resultado acumulado desde o começo do período).
export function AccountPanels({
  slots,
  curves,
  currency,
  header,
  whole,
  footer,
  initialPeriod = "today",
  initialTab = -1,
}: {
  initialTab?: number;
  slots: SlotSummary[];
  curves: CurveMap;
  currency: string | null;
  header: ReactNode;
  whole: ReactNode;
  footer: ReactNode;
  initialPeriod?: PeriodKey;
}) {
  const t = useTranslations("Portal.dash");
  const locale = useLocale();
  const [tab, setTabState] = useState<number>(slots.some((s) => s.slot === initialTab) ? initialTab : -1);
  const setTab = (k: number) => {
    setTabState(k);
    saveChoice(PANEL_SLOT_COOKIE, String(k));
  };
  // período escolhido fica guardado (cookie lido no servidor: abre igual da próxima vez) e vale pra todas as estratégias
  const [period, setPeriodState] = useState<PeriodKey>(initialPeriod);
  const setPeriod = (k: PeriodKey) => {
    setPeriodState(k);
    saveChoice(DASH_PERIOD_COOKIE, k);
  };
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v: number) => `${v < 0 ? "-" : v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${currency ? ` ${currency}` : ""}`;
  const nameOf = (s: SlotSummary) => (s.slot === 9 ? t("news") : s.slot === SIGNALS ? "Ai X Signals" : s.name || t("strategyN", { n: s.slot + 1 }));
  const cur = slots.find((s) => s.slot === tab);
  const curve = tab === -1 ? curves.all : curves[`s${tab}`];

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        {header}
        {/* 2026-12-02: grade de quadrados (ícone + nome), igual ao menu em grade - nada fica escondido no celular */}
        {/* 2026-12-09 (Alesson): "Gerenciar estratégias" virou um quadradinho da grade (antes era um link embaixo) */}
        {(
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 xl:grid-cols-6" role="tablist">
            {[-1, ...slots.map((s) => s.slot)].map((k) => {
              const s = slots.find((x) => x.slot === k);
              const on = tab === k;
              const icon = k === -1 ? "🏦" : k === SIGNALS ? "📡" : k === 9 ? "📰" : "🤖";
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(k)}
                  className={`relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center transition ${
                    on
                      ? k === SIGNALS
                        ? "border-sky-400 bg-sky-400/15 text-brand-ink shadow-[0_0_16px_rgba(56,189,248,0.25)]"
                        : "border-brand-accent bg-brand-accent/15 text-brand-ink shadow-[0_0_16px_rgba(51,214,160,0.25)]"
                      : "border-brand-hairline bg-brand-bg/40 text-brand-ink-dim hover:text-brand-ink"
                  }`}
                >
                  <span className="text-lg leading-none" aria-hidden>
                    {icon}
                  </span>
                  <span className="line-clamp-2 break-words text-[11px] font-semibold leading-tight">{k === -1 ? t("wholeAccount") : nameOf(s!).replace(/\//g, "/" + String.fromCharCode(8203))}</span>
                  {/* 2026-12-10 (Alesson): bolinha verde pulsando = ligada; cinza = desligada; número = ordens abertas agora */}
                  {s && (
                    <span className="absolute right-1.5 top-1.5 flex items-center gap-1" aria-label={s.active === false ? t("off") : t("onNow")}>
                      {s.open > 0 && <span className="font-mono text-[9px] font-bold text-brand-accent">{s.open}</span>}
                      {s.active === false ? <span className="h-2 w-2 rounded-full bg-brand-ink-dim/50" /> : <span className="live-dot !h-2 !w-2" />}
                    </span>
                  )}
                </button>
              );
            })}
            <NextLink
              href={`/${locale}/account/strategies`}
              className="flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-brand-accent/40 bg-brand-accent/5 px-1.5 py-2 text-center text-brand-accent transition hover:border-brand-accent hover:bg-brand-accent/10"
            >
              <span className="text-lg leading-none" aria-hidden>
                ⚙️
              </span>
              <span className="line-clamp-2 break-words text-[11px] font-semibold leading-tight">{t("manage")}</span>
            </NextLink>
          </div>
        )}
        {cur ? (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{cur.slot === SIGNALS ? t("signalsKind") : t("strategy")}</p>
              <p className="font-display text-2xl font-extrabold text-chrome">{nameOf(cur)}</p>
              {cur.since && (
                <p className="mt-0.5 text-[11px] text-amber-200">
                  {t("since", { d: new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(cur.since) })}
                </p>
              )}
              {cur.slot === SIGNALS && (
                <p className="mt-1 text-xs text-brand-ink-dim">
                  {t("signalsHint")}{" "}
                  <NextLink href={`/${locale}/account/signals`} className="font-semibold text-sky-300 hover:underline">
                    {t("signalsSetup")} →
                  </NextLink>
                </p>
              )}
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
            {/* celular: um embaixo do outro (nome à esquerda, valor à direita); a partir do tablet: lado a lado */}
            {/* 2026-12-09 (Alesson): Ontem / Hoje / Esta semana / Este mês (calendário da corretora); celular 2 em cima, 2 embaixo */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([["yesterday", cur.yesterday], ["today", cur.today], ["week", cur.week], ["month", cur.month]] as const).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-brand-surface-2/70 px-3 py-2.5">
                  <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t(k)}</p>
                  <p className={`shrink-0 font-mono text-base font-extrabold ${tone(v)}`}>{money(v)}</p>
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
                <p className="font-display text-lg font-extrabold text-chrome">{cur.open >= 0 ? cur.open : "-"}</p>
                <p className="text-[10px] text-brand-ink-dim">{t("openNow")}</p>
              </div>
            </div>
          </div>
        ) : (
          whole
        )}
        {footer}
      </div>
      <div className="border-t border-brand-hairline bg-brand-surface-2/30 p-5 sm:p-6 lg:border-l lg:border-t-0">
        {curve ? (
          <CurvePeriods
            key={tab}
            p={period}
            setP={setPeriod}
            curves={curve}
            currency={currency}
            title={tab === -1 || !cur ? t("balance") : t("resultOf", { name: nameOf(cur) })}
            cumulative={tab !== -1}
          />
        ) : (
          <p className="py-10 text-center text-xs text-brand-ink-dim">{t("noCurve")}</p>
        )}
      </div>
    </div>
  );
}

// Curva com escolha do período. cumulative = resultado acumulado (começa em 0; sem %).
function CurvePeriods({
  curves,
  currency,
  title,
  cumulative,
  p,
  setP,
}: {
  curves: Record<PeriodKey, BalancePoint[]>;
  currency: string | null;
  title: string;
  cumulative: boolean;
  p: PeriodKey;
  setP: (k: PeriodKey) => void;
}) {
  const t = useTranslations("Portal.dash");
  const locale = useLocale();
  const [hover, setHover] = useState<number | null>(null);
  const pts = useMemo(() => curves[p] ?? [], [curves, p]);
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const when = new Intl.DateTimeFormat(locale, p === "today" || p === "week" || p === "month" ? { day: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short" });
  const chart = useMemo(() => {
    if (pts.length < 2) return null;
    const vals = pts.map((x) => x.balance);
    const min = Math.min(...vals), max = Math.max(...vals);
    const pad = (max - min) * 0.12 || Math.max(1, Math.abs(max) * 0.01);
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
  const pct = !cumulative && first > 0 ? (change / first) * 100 : null;
  const color = change >= 0 ? "var(--color-brand-accent)" : "#f87171";
  const h = hover != null ? pts[hover] : null;
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{title}</p>
        <div className="grid w-full grid-cols-5 gap-1 sm:w-auto" role="tablist">
          {PERIODS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={p === k}
              onClick={() => {
                setP(k);
                setHover(null);
              }}
              className={`min-w-0 rounded-lg border px-1 py-1.5 text-center text-[11px] font-bold transition sm:px-2 ${p === k ? "border-brand-accent bg-brand-accent/15 text-brand-ink" : "border-brand-hairline bg-brand-bg/40 text-brand-ink-dim hover:text-brand-ink"}`}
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
        {pct !== null && (
          <p className={`font-mono text-sm font-bold ${tone(change)}`}>
            {pct >= 0 ? "+" : ""}
            {nf.format(pct)}%
          </p>
        )}
      </div>
      {chart && pts.some((x) => x.balance !== first) ? (
        <div className="relative">
          <svg
            viewBox={`0 0 ${chart.W} ${chart.H}`}
            preserveAspectRatio="none"
            className="h-44 w-full touch-none sm:h-52"
            role="img"
            aria-label={title}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1));
              setHover(Math.max(0, Math.min(pts.length - 1, i)));
            }}
            onPointerLeave={() => setHover(null)}
          >
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1="0" x2={chart.W} y1={chart.H * g} y2={chart.H * g} stroke="rgba(143,160,172,0.12)" vectorEffect="non-scaling-stroke" />
            ))}
            <line x1="0" x2={chart.W} y1={chart.y(first)} y2={chart.y(first)} stroke="rgba(143,160,172,0.3)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
            <path d={`${chart.line}L${chart.W},${chart.H}L0,${chart.H}Z`} fill={color} fillOpacity="0.12" />
            <path key={p} d={chart.line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="bp-draw" />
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
                {cumulative && h.balance > 0 ? "+" : ""}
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
      <div className="mt-auto flex items-center justify-between gap-3 text-[11px] text-brand-ink-dim">
        {!cumulative && (
          <span>
            {t("from")} {nf.format(first)}
          </span>
        )}
        <span className="ml-auto text-right">{cumulative ? t("noteCum") : t("note")}</span>
      </div>
    </div>
  );
}
