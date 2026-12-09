import NextLink from "next/link";
import { fmtScore, type ScoreUnit } from "@/lib/score-unit";
import { useLocale, useTranslations } from "next-intl";
import type { SlotSummary } from "@/lib/dashboard";
import { symbolLabel } from "@/lib/robot-options";

export type RoomSignal = { id: number; symbol: string; side: number; status: string; method: string | null; entry: string; digits: number };

// Central da Sala de Operações (2026-12-02): as estratégias ativas da conta (pares, resultado de hoje, ordens abertas) e os
// sinais do Ai X Signals em andamento, com o placar do dia em pips.
export function RoomCommand({
  slots,
  signals,
  dayPips,
  currency,
  signalsHref,
  strategiesHref,
  signalsSlot,
}: {
  slots: SlotSummary[];
  signals: RoomSignal[];
  dayPips: { net: number; closed: number; wins: number; real?: number; unit?: ScoreUnit };
  currency: string | null;
  signalsHref: string;
  strategiesHref: string;
  signalsSlot?: SlotSummary; // 2026-12-05: Ai X Signals ligado na conta = entra também em "estratégias ativas agora"
}) {
  const t = useTranslations("Portal.roomCmd");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v: number) => `${v < 0 ? "-" : v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${currency ? ` ${currency}` : ""}`;
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");
  const nameOf = (s: SlotSummary) => (s.slot === 9 ? t("news") : s.name || t("strategyN", { n: s.slot + 1 }));
  return (
    <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <section className="panel-card overflow-hidden rounded-2xl border border-brand-hairline bg-gradient-to-b from-brand-surface-2 to-brand-surface">
        <div className="flex items-center justify-between gap-2 border-b border-brand-hairline px-4 py-2.5">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">
            <span className="live-dot" aria-hidden /> {t("strategies")}
          </p>
          <NextLink href={strategiesHref} className="text-[11px] font-semibold text-brand-ink-dim hover:text-brand-accent">
            {t("bank")} →
          </NextLink>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-3 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          {slots.map((s) => (
            <div key={s.slot} className="spot min-w-0 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate font-display text-sm font-bold text-brand-ink" title={nameOf(s)}>{nameOf(s)}</p>
                {s.open > 0 ? (
                  <span className="shrink-0 rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">{t("open", { n: s.open })}</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-brand-accent/10 px-2 py-0.5 text-[10px] font-bold text-brand-accent">{t("watching")}</span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {s.symbols.slice(0, 6).map((x) => (
                  <span key={x} className="rounded bg-brand-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-brand-ink-dim">
                    {symbolLabel(x)}
                  </span>
                ))}
                {s.symbols.length > 6 && <span className="text-[10px] text-brand-ink-dim">+{s.symbols.length - 6}</span>}
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-brand-hairline/60 pt-2">
                <span className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("today")}</span>
                <span className={`font-mono text-sm font-bold ${tone(s.today)}`}>{money(s.today)}</span>
              </div>
              <p className="text-right text-[10px] text-brand-ink-dim">
                {t("month", { v: money(s.month) })} · {s.trades ? `${Math.round(s.winRate * 100)}%` : "-"} {t("hit")}
              </p>
            </div>
          ))}
          {signalsSlot && (
            <NextLink href={signalsHref} className="spot min-w-0 rounded-xl border border-sky-400/40 bg-sky-400/5 p-3 transition hover:border-sky-400/70">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate font-display text-sm font-bold text-sky-200">📡 Ai X Signals</p>
                {signalsSlot.open > 0 ? (
                  <span className="shrink-0 rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">{t("open", { n: signalsSlot.open })}</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">{t("watching")}</span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-brand-ink-dim">{t("signalsCard", { n: signals.length })}</p>
              <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-brand-hairline/60 pt-2">
                <span className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("today")}</span>
                <span className={`font-mono text-sm font-bold ${tone(signalsSlot.today)}`}>{money(signalsSlot.today)}</span>
              </div>
              <p className="text-right text-[10px] text-brand-ink-dim">
                {t("month", { v: money(signalsSlot.month) })} · {signalsSlot.trades ? `${Math.round(signalsSlot.winRate * 100)}%` : "-"} {t("hit")}
              </p>
            </NextLink>
          )}
        </div>
      </section>

      <section className="panel-card overflow-hidden rounded-2xl border border-brand-hairline bg-gradient-to-b from-brand-surface-2 to-brand-surface">
        <div className="flex items-center justify-between gap-2 border-b border-brand-hairline px-4 py-2.5">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">
            <span className="live-dot" aria-hidden /> Ai X Signals
          </p>
          <NextLink href={signalsHref} className="text-[11px] font-semibold text-brand-ink-dim hover:text-brand-accent">
            {t("room")} →
          </NextLink>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("dayScore")}</p>
          <p className={`text-right font-mono text-lg font-extrabold ${tone(dayPips.net)}`}>
            {fmtScore(dayPips.net, dayPips.unit ?? "pips", locale)}
            <span className="block text-[11px] font-semibold text-brand-ink-dim sm:ml-2 sm:inline">
              {dayPips.closed ? t("closed", { n: dayPips.closed, w: dayPips.wins }) : ""}
            </span>
          </p>
        </div>
        <ul className="grid gap-1.5 p-3">
          {signals.length === 0 && <li className="rounded-xl border border-dashed border-brand-hairline px-3 py-4 text-center text-xs text-brand-ink-dim">{t("noSignals")}</li>}
          {signals.slice(0, 6).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-brand-hairline bg-brand-bg/40 px-3 py-2">
              <span className="min-w-0">
                <span className={`text-xs font-bold ${s.side === 0 ? "text-brand-accent" : "text-red-300"}`}>{s.side === 0 ? t("buy") : t("sell")}</span>{" "}
                <span className="font-mono text-xs font-semibold text-brand-ink">{symbolLabel(s.symbol)}</span>
                <span className="ml-1.5 text-[10px] text-brand-ink-dim">@ {Number(s.entry).toFixed(s.digits)}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${s.status === "open" ? "bg-sky-400/15 text-sky-300" : "bg-brand-accent/20 text-brand-accent"}`}>
                {s.status === "open" ? t("waiting") : `${s.status.toUpperCase()} ✓`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
