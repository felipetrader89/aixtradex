import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { AccountSummary, ActiveSummary, CurveMap, PeriodKey, SlotSummary } from "@/lib/dashboard";
import { AccountPanels } from "@/components/portal/DashboardPanels";
import type { AccountStats } from "@/lib/db/schema";
import type { AccountLiveState } from "@/lib/account-stats";
import { symbolLabel } from "@/lib/robot-options";
import { Card, StateBadge } from "@/components/portal/ui";
import { GoalBar, LivePositionCard, ReviewCard, type LivePosition, type ReviewItem } from "@/components/portal/insights";
import { RobotControls } from "@/components/portal/RobotControls";
import type { RemoteState } from "@/lib/remote";

// Topo do Dashboard: a conta escolhida no seletor - saldo, resultado de hoje com a meta do dia, curva de 30 dias,
// números que mostram a qualidade (acerto, fator de lucro, dias positivos, melhor par), a ordem ao vivo e o último comentário da IA.
export function DashboardHero({
  login,
  state,
  stats,
  summary,
  positions,
  liveComments,
  lastReview,
  lastResult,
  roomHref,
  remote,
  extra,
  period,
}: {
  login: string;
  state: AccountLiveState;
  stats: AccountStats | undefined;
  summary: AccountSummary;
  positions: LivePosition[];
  liveComments: Record<number, ReviewItem>;
  lastReview: ReviewItem | null;
  lastResult: number | null;
  roomHref: string;
  remote: RemoteState;
  extra: { curves: CurveMap; slots: SlotSummary[]; active?: ActiveSummary };
  period: PeriodKey;
}) {
  const t = useTranslations("Portal.insights");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cur = stats?.currency ?? null;
  const money = (v: number, signed = false) => `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${cur ? ` ${cur}` : ""}`;
  const today = Number(stats?.resultToday ?? 0);
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");
  const tiles = [
    { label: t("stats.winRate"), value: summary.trades ? `${Math.round(summary.winRate * 100)}%` : "-", hint: t("stats.trades", { n: summary.trades }) },
    {
      label: t("stats.profitFactor"),
      value: summary.trades ? (summary.profitFactor == null ? "∞" : nf.format(summary.profitFactor)) : "-",
      hint: t("stats.profitFactorHint"),
    },
    { label: t("stats.positiveDays"), value: summary.days ? `${summary.positiveDays}/${summary.days}` : "-", hint: t("stats.positiveDaysHint") },
    {
      label: t("stats.bestPair"),
      value: summary.bestPair ? symbolLabel(summary.bestPair.symbol) : "-",
      hint: summary.bestPair ? money(summary.bestPair.net, true) : t("stats.none"),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card className="glow-border overflow-hidden !p-0">
        <AccountPanels
          slots={extra.slots}
          curves={extra.curves}
          currency={cur}
          initialPeriod={period}
          header={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-brand-ink-dim">
                {t("hero.account")} <span className="font-mono font-semibold text-brand-ink">{login}</span>
                {stats?.company ? ` · ${stats.company}` : ""}
              </p>
              <StateBadge state={state} />
            </div>
          }
          whole={
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{t("hero.balance")}</p>
                <p className="font-display text-4xl font-extrabold text-chrome sm:text-5xl">{stats ? money(Number(stats.balance)) : "-"}</p>
                {stats && (
                  <p className="mt-1 text-xs text-brand-ink-dim">
                    {t("hero.equity")} <span className="font-mono text-brand-ink">{money(Number(stats.equity))}</span> · {t("hero.floating")}{" "}
                    <span className={`font-mono ${tone(Number(stats.floating))}`}>{money(Number(stats.floating), true)}</span>
                  </p>
                )}
              </div>
              {/* 2026-12-03: resultado só do que está ATIVO na conta (estratégias de agora + sinais ligados) */}
              {extra.active && extra.slots.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] uppercase tracking-wide text-brand-ink-dim">{t("hero.activeTitle")}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {([["d", extra.active.today], ["w", extra.active.week], ["m", extra.active.month]] as const).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-3 rounded-xl bg-brand-surface-2/70 px-3 py-2.5 sm:block">
                        <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t(`hero.active_${k}`)}</p>
                        <p className={`shrink-0 font-mono text-base font-extrabold ${tone(v)}`}>{money(v, true)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="rounded-xl bg-brand-surface-2/70 p-3.5">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{t("hero.today")}</p>
                  <p className={`font-mono text-xl font-extrabold ${tone(today)}`}>{stats ? money(today, true) : "-"}</p>
                </div>
                {summary.goal ? <GoalBar goal={summary.goal} /> : <p className="text-xs text-brand-ink-dim">{t("hero.noData")}</p>}
              </div>
            </div>
          }
          footer={
            <>
              <RobotControls login={login} state={remote} openOrders={stats?.openOrders ?? 0} />
              <NextLink href={roomHref} className="self-start text-sm font-semibold text-brand-accent hover:underline">
                {t("hero.room")} →
              </NextLink>
            </>
          }
        />
      </Card>

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((x) => (
          <Card key={x.label} className="!p-4">
            <p className="text-xs text-brand-ink-dim">{x.label}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-chrome">{x.value}</p>
            <p className="mt-0.5 text-[11px] text-brand-ink-dim">{x.hint}</p>
          </Card>
        ))}
      </div>

      {(positions.length > 0 || lastReview) && (
        <div className={`grid gap-4 ${positions.length > 0 && lastReview ? "lg:grid-cols-2" : ""}`}>
          {positions.slice(0, 2).map((p) => (
            <LivePositionCard
              key={p.ticket}
              pos={p}
              currency={cur}
              base={summary.goal?.base ?? 0}
              comment={liveComments[p.ticket] ?? null}
              login={remote.capable ? login : undefined}
              closing={remote.pending.some((c) => c.action === "closeall" || (c.action === "close" && c.ticket === p.ticket))}
            />
          ))}
          {lastReview && (
            <Card>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("hero.lastReview")}</p>
              <ReviewCard review={lastReview} result={lastResult} currency={cur} compact />
              <NextLink href={roomHref} className="mt-3 inline-block text-xs font-semibold text-brand-accent hover:underline">
                {t("hero.allReviews")} →
              </NextLink>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
