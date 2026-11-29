import { useLocale, useTranslations } from "next-intl";
import type { RobotTrade } from "@/lib/db/schema";
import { symbolLabel } from "@/lib/robot-options";
import { serverNow } from "@/lib/market-hours";
import { GradeBadge, ReviewCard, reviewText, type ReviewItem } from "@/components/portal/insights";
import { LocalRange } from "@/components/room/LocalTime";

// Diário da Mesa na Sala de Operações (2026-11-29): as operações das últimas 24 h agrupadas por período (15, 30 ou 60 min, o mesmo
// intervalo do Comentarista). Cada período é uma linha compacta (horário, título do comentário, operações, resultado, nota) que abre ao
// clicar e mostra o resumo do trader sênior e as operações do período. No modo "cada operação" o comentário de cada uma fica dentro do período.
// Os 8 períodos mais recentes aparecem; os mais antigos ficam num grupo "Períodos anteriores".

type Review = ReviewItem & { ticket: number };
type Group = { start: number; end: number; trades: RobotTrade[]; net: number; wins: number; summaries: Review[] };

const VISIBLE = 8;
const Chevron = ({ size = "h-4 w-4" }: { size?: string }) => (
  <svg viewBox="0 0 24 24" className={`${size} shrink-0 text-brand-ink-dim transition-transform group-open:rotate-90`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export function RoomJournal({ closed, reviews, every, currency }: { closed: RobotTrade[]; reviews: Review[]; every: number; currency: string | null }) {
  const t = useTranslations("Portal.room.journal");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (n: number) => `${n < 0 ? "-" : n > 0 ? "+" : ""}${nf.format(Math.abs(n))}${currency ? ` ${currency}` : ""}`;
  const tone = (n: number) => (n > 0 ? "text-brand-accent" : n < 0 ? "text-red-400" : "text-brand-ink");

  const now = serverNow();
  const span = (every || 30) * 60_000;
  const closeOf = new Map(reviews.filter((r) => r.event === "close").map((r) => [r.ticket, r]));
  const summaries = reviews.filter((r) => r.event === "window");
  const groups = new Map<number, Group>();
  for (const c of closed) {
    const start = Math.floor(c.closeAt.getTime() / span) * span;
    const g = groups.get(start) ?? { start, end: start + span, trades: [], net: 0, wins: 0, summaries: [] };
    g.trades.push(c);
    g.net += Number(c.net);
    if (Number(c.net) > 0) g.wins++;
    groups.set(start, g);
  }
  // resumos do período pelo horário guardado (continua certo mesmo se o admin trocar o intervalo)
  for (const r of summaries) {
    const from = Date.parse(String((r.analysis as { window?: { from?: string } }).window?.from ?? ""));
    if (!from) continue;
    const g = groups.get(Math.floor(from / span) * span);
    if (g) g.summaries.push(r);
  }
  const list = [...groups.values()].sort((a, b) => b.start - a.start);
  const total = closed.reduce((s, c) => s + Number(c.net), 0);
  const wins = closed.filter((c) => Number(c.net) > 0).length;

  const row = (g: Group) => {
    const main = g.summaries[0] ?? null;
    const tradeReviews = g.trades.map((c) => closeOf.get(c.ticket)).filter(Boolean) as Review[];
    const title = main ? reviewText(main.analysis, locale).title : tradeReviews[0] ? reviewText(tradeReviews[0].analysis, locale).title : null;
    const fresh = now - g.end < 6 * 60_000;
    const status = title || (every > 0 ? (now < g.end ? t("running") : fresh ? t("pending") : t("noReview")) : fresh ? t("pending") : t("noReview"));
    return (
      <li key={g.start}>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-start gap-2 text-sm">
              <span className="mt-0.5">
                <Chevron />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-brand-ink-dim">
                  <LocalRange from={g.start} to={g.end} now={now} />
                </span>
                <span className={`line-clamp-2 sm:line-clamp-1 ${title ? "font-medium text-brand-ink" : "text-xs italic text-brand-ink-dim"}`}>{status}</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-right text-[11px] leading-tight text-brand-ink-dim">
                <span className={`block font-mono text-xs font-bold ${tone(g.net)}`}>{money(g.net)}</span>
                {t("ops", { count: g.trades.length, wins: g.wins })}
              </span>
              {main?.grade != null && <GradeBadge grade={main.grade} />}
            </span>
          </summary>
          <div className="mb-3 flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-3 sm:ml-6">
            {g.summaries.map((r) => (
              <ReviewCard key={r.ticket} review={r} result={g.net} currency={currency} />
            ))}
            <ul className="flex flex-wrap gap-1.5">
              {g.trades.map((c) => {
                const r = closeOf.get(c.ticket);
                const chip = (
                  <>
                    <span className="font-mono font-semibold text-brand-ink">{symbolLabel(c.symbol)}</span> {t(c.side === 0 ? "buy" : "sell")}{" "}
                    <span className={`font-mono ${tone(Number(c.net))}`}>{money(Number(c.net))}</span>
                  </>
                );
                if (!r)
                  return (
                    <li key={c.id} className="rounded-md bg-brand-surface-2 px-2 py-1 text-[11px] text-brand-ink-dim">
                      {chip}
                    </li>
                  );
                // modo "cada operação": o comentário da operação abre embaixo dela
                return (
                  <li key={c.id} className="w-full">
                    <details className="group/op rounded-md bg-brand-surface-2 px-2 py-1 text-[11px] text-brand-ink-dim">
                      <summary className="flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
                        <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 transition-transform group-open/op:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                        <span className="min-w-0 truncate">
                          {chip} · <span className="text-brand-ink">{reviewText(r.analysis, locale).title}</span>
                        </span>
                      </summary>
                      <div className="mt-2 pb-1">
                        <ReviewCard review={r} result={Number(c.net)} currency={currency} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </div>
        </details>
      </li>
    );
  };

  return (
    <section className="panel-card mt-5 rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-accent">{t("eyebrow")}</p>
      <h2 className="mt-1 font-display text-lg font-bold text-brand-ink">{every > 0 ? t("titleEvery", { n: every }) : t("title")}</h2>
      <p className="mt-1 text-xs text-brand-ink-dim">{every > 0 ? t("introEvery", { n: every }) : t("intro")}</p>
      {closed.length > 0 && (
        <p className="mt-3 inline-flex flex-wrap items-baseline gap-x-2 rounded-lg bg-brand-surface-2/60 px-3 py-1.5 text-[11px] text-brand-ink-dim">
          <span className={`font-mono text-sm font-bold ${tone(total)}`}>{money(total)}</span>
          {t("day", { count: closed.length, wins })}
        </p>
      )}
      {list.length ? (
        <>
          <ul className="mt-3 flex flex-col divide-y divide-brand-hairline">{list.slice(0, VISIBLE).map(row)}</ul>
          {list.length > VISIBLE && (
            <details className="group mt-2 rounded-xl border border-brand-hairline bg-brand-surface/60">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <Chevron />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{t("older", { count: list.length - VISIBLE })}</span>
              </summary>
              <ul className="flex flex-col divide-y divide-brand-hairline px-3 pb-2">{list.slice(VISIBLE).map(row)}</ul>
            </details>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-brand-ink-dim">{t("empty")}</p>
      )}
    </section>
  );
}
