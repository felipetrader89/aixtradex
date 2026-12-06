"use client";

import { useLocale, useTranslations } from "next-intl";
import { VirtualCurve } from "@/components/portal/VirtualCurve";
import type { BookAccount } from "@/lib/book";

// Cartão de uma conta do Ai X Book (2026-12-06): curva do saldo, números e as últimas operações - tudo vindo do robô.
export function BookAccountCard({ a }: { a: BookAccount }) {
  const t = useTranslations("Book");
  const locale = useLocale();
  const money = (v: number, signed = false) =>
    `${signed && v > 0 ? "+" : ""}${new Intl.NumberFormat(locale, { style: "currency", currency: /^[A-Z]{3}$/.test(a.currency) ? a.currency : "USD", minimumFractionDigits: 2 }).format(v)}`;
  const when = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const since = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(a.since));
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink");
  const stats: [string, string, string?][] = [
    [t("gain"), `${a.gainPct >= 0 ? "+" : ""}${a.gainPct.toFixed(2)}%`, tone(a.gainPct)],
    [t("net"), money(a.net, true), tone(a.net)],
    [t("maxDd"), `${a.maxDdPct.toFixed(1)}%`],
    [t("trades"), String(a.trades)],
    [t("winRate"), `${a.winRate.toFixed(1)}%`],
    [t("pf"), a.pf == null ? "∞" : a.pf.toFixed(2)],
  ];
  return (
    <article className="overflow-hidden rounded-3xl border border-brand-accent/25 bg-gradient-to-b from-brand-surface-2 to-brand-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-brand-hairline p-5">
        <div>
          <p className="font-display text-xl font-extrabold text-brand-ink">{a.label}</p>
          <p className="mt-1 text-xs text-brand-ink-dim">
            {a.broker} · MT4 {a.login} ·{" "}
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${a.demo ? "bg-sky-400/15 text-sky-300" : "bg-brand-accent/15 text-brand-accent"}`}>{a.demo ? t("demo") : t("real")}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{t("balance")}</p>
          <p className="font-display text-2xl font-extrabold text-brand-ink">{money(a.balance)}</p>
          <p className="flex items-center justify-end gap-1.5 text-[11px] text-brand-ink-dim">
            <span className="live-dot" aria-hidden /> {t("updated", { at: when.format(new Date(a.updatedAt)) })}
          </p>
        </div>
      </header>
      <div className="p-5">
        <p className="mb-2 text-[11px] text-brand-ink-dim">{t("since", { date: since })}</p>
        <VirtualCurve points={a.days.map((d) => ({ t: Date.parse(d.d), v: d.balance }))} start={a.startBalance} locale={locale} height={200} />
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map(([l, v, c]) => (
            <div key={l} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
              <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{l}</p>
              <p className={`mt-1 font-mono text-base font-extrabold ${c ?? "text-brand-ink"}`}>{v}</p>
            </div>
          ))}
        </div>
        {a.recent.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">{t("recent")}</p>
            <table className="w-full min-w-[420px] text-xs">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wide text-brand-ink-dim">
                  <th className="pb-1.5">{t("closed")}</th>
                  <th className="pb-1.5">{t("asset")}</th>
                  <th className="pb-1.5">{t("side")}</th>
                  <th className="pb-1.5 text-right">{t("lots")}</th>
                  <th className="pb-1.5 text-right">{t("result")}</th>
                </tr>
              </thead>
              <tbody>
                {a.recent.map((r, i) => (
                  <tr key={i} className="border-t border-brand-hairline">
                    <td className="py-1.5 text-brand-ink-dim">{when.format(new Date(r.closeAt))}</td>
                    <td className="py-1.5 font-mono font-bold text-brand-ink">{r.symbol}</td>
                    <td className={`py-1.5 font-semibold ${r.side === 0 ? "text-sky-300" : "text-amber-300"}`}>{r.side === 0 ? t("buy") : t("sell")}</td>
                    <td className="py-1.5 text-right font-mono text-brand-ink-dim">{r.lots.toFixed(2)}</td>
                    <td className={`py-1.5 text-right font-mono font-bold ${tone(r.net)}`}>{money(r.net, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </article>
  );
}
