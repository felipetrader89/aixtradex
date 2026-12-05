"use client";

import { useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { saveNewsStrategyAction } from "@/app/actions/strategies";
import { NEWS_CURRENCIES, NEWS_DEFAULT, NEWS_OPTIONS, NEWS_PAIR_CHOICES, symbolLabel, type NewsCurrency, type NewsStrategy } from "@/lib/robot-options";

// ESTRATÉGIA DE NOTÍCIAS (robô v7.9.11, 2026-12-05): tela própria, só com os ajustes dela.
// Abre em Contas MT4 → Configurar → aba "Notícias" (?e=news) ou pelo cartão em Ai X Estratégias.
export function NewsStrategyPanel({
  login,
  initial,
  viaChart,
  robotOk,
  stats,
  currency,
  backHref,
}: {
  login: string;
  initial: NewsStrategy | null; // null = nunca salva pelo portal (o robô segue o gráfico)
  viaChart: boolean; // operou notícias nos últimos 14 dias sem ajuste do portal = ligada no gráfico do MT4
  robotOk: boolean; // robô da conta v7.9.11+
  stats: { n: number; w: number; net: number } | null;
  currency: string;
  backHref: string;
}) {
  const t = useTranslations("Portal.newsStrat");
  const locale = useLocale();
  const router = useRouter();
  const start0 = initial ?? NEWS_DEFAULT;
  const [v, setV] = useState<NewsStrategy>(start0);
  const [saved, setSaved] = useState(JSON.stringify(start0));
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(v) !== saved || !initial;
  const set = <K extends keyof NewsStrategy>(k: K, x: NewsStrategy[K]) => {
    setV((o) => ({ ...o, [k]: x }));
    setStatus(null);
  };
  const setPair = (c: NewsCurrency, p: string) =>
    setV((o) => {
      const pairs = { ...o.pairs };
      if (p) pairs[c] = p;
      else delete pairs[c];
      setStatus(null);
      return { ...o, pairs };
    });
  const save = (next: NewsStrategy) =>
    start(async () => {
      const r = await saveNewsStrategyAction(login, next);
      if (r.ok) {
        setV(next);
        setSaved(JSON.stringify(next));
        setStatus({ ok: true, text: t("saved") });
        router.refresh();
      } else setStatus({ ok: false, text: t(r.error === "noPairs" ? "noPairs" : "error") });
    });

  const pts = (n: number) => t("points", { n, pips: (n / 10).toLocaleString(locale, { maximumFractionDigits: 1 }) });
  const min = (n: number) => t("minutes", { n });
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";
  const field = "w-full min-w-0 rounded-xl border border-brand-hairline bg-brand-bg px-3 py-2 text-sm text-brand-ink focus:border-brand-accent focus:outline-none";
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const select = (k: keyof typeof NEWS_OPTIONS, fmt: (n: number) => string, hint?: string) => (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-brand-ink-dim">
      {t(k)}
      <select value={v[k] as number} onChange={(e) => set(k, Number(e.target.value) as never)} className={field}>
        {(NEWS_OPTIONS[k] as readonly number[]).map((o) => (
          <option key={o} value={o}>
            {fmt(o)}
          </option>
        ))}
      </select>
      {hint && <span className="font-normal leading-snug">{hint}</span>}
    </label>
  );
  const on = v.on;

  return (
    <div className="flex flex-col gap-5">
      <section className={`${card} border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-brand-surface-2 to-brand-surface`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-brand-ink">📰 {t("title")}</h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              on && initial ? "bg-brand-accent/20 text-brand-accent" : !initial && viaChart ? "bg-amber-400/20 text-amber-200" : "bg-brand-surface-2 text-brand-ink-dim"
            }`}
          >
            {on && initial ? t("statusOn") : !initial && viaChart ? t("viaChart") : t("statusOff")}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-brand-ink">{t("intro", { min: v.armMin })}</p>
        <p className="mt-2 text-xs leading-relaxed text-brand-ink-dim">{t("safe")}</p>
        <p className="mt-2 text-xs font-semibold text-brand-ink-dim">
          {stats?.n ? t("stats", { n: stats.n, pct: Math.round((stats.w / stats.n) * 100), net: `${nf.format(stats.net)} ${currency}` }) : t("noTrades")}
        </p>
        {!robotOk && <p className="mt-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("needRobot")}</p>}
        {!initial && viaChart && <p className="mt-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("viaChartHint")}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => save({ ...v, on: !on })}
            className={`rounded-full px-5 py-2 text-sm font-bold transition disabled:opacity-50 ${
              on ? "border border-red-400/40 text-red-300 hover:bg-red-500/10" : "bg-brand-accent text-brand-bg hover:brightness-110"
            }`}
          >
            {pending ? t("saving") : on ? t("turnOff") : t("turnOn")}
          </button>
          <NextLink href={backHref} className="text-xs font-semibold text-brand-accent hover:underline">
            {t("back")}
          </NextLink>
        </div>
      </section>

      <section className={card}>
        <h3 className="font-display text-base font-bold text-brand-ink">{t("pairsTitle")}</h3>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("pairsHint")}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {NEWS_CURRENCIES.map((c) => (
            <label key={c} className="flex min-w-0 flex-col gap-1 text-xs font-bold text-brand-ink-dim">
              {c}
              <select value={v.pairs[c] ?? ""} onChange={(e) => setPair(c, e.target.value)} className={`${field} ${v.pairs[c] ? "border-brand-accent/50 text-brand-accent" : ""}`}>
                <option value="">{t("none")}</option>
                {NEWS_PAIR_CHOICES[c].map((p) => (
                  <option key={p} value={p}>
                    {symbolLabel(p)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="font-display text-base font-bold text-brand-ink">{t("ordersTitle")}</h3>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("ordersHint")}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {select("dist", pts, t("distHint"))}
          {select("stop", pts)}
          {select("trailArm", pts)}
          {select("trailDist", pts)}
          {select("lots", (n) => n.toLocaleString(locale, { minimumFractionDigits: 2 }))}
        </div>
      </section>

      <section className={card}>
        <h3 className="font-display text-base font-bold text-brand-ink">{t("timeTitle")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {select("armMin", min)}
          {select("cancelMin", min)}
          {select("holdMin", min)}
        </div>
        <label className="mt-4 flex items-start gap-3 text-sm text-brand-ink">
          <input type="checkbox" checked={v.medium} onChange={(e) => set("medium", e.target.checked)} className="mt-1 h-4 w-4 accent-[#33d6a0]" />
          <span>
            {t("medium")}
            <span className="block text-xs text-brand-ink-dim">{t("mediumHint")}</span>
          </span>
        </label>
      </section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-hairline bg-brand-bg/85 p-3 backdrop-blur">
        <button
          type="button"
          disabled={pending}
          onClick={() => save(v)}
          className="btn-glow rounded-full bg-brand-accent px-6 py-2.5 text-sm font-bold text-brand-bg disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <button
          type="button"
          onClick={() => {
            setV({ ...NEWS_DEFAULT, on: v.on });
            setStatus(null);
          }}
          className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink hover:border-brand-accent/50"
        >
          {t("defaults")}
        </button>
        {status ? (
          <p role="status" className={`text-sm font-semibold ${status.ok ? "text-brand-accent" : "text-red-300"}`}>
            {status.text}
          </p>
        ) : (
          dirty && <p className="text-sm text-amber-300">{t("unsaved")}</p>
        )}
      </div>
    </div>
  );
}
