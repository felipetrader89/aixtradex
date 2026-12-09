import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { AccountSummary, ActiveSummary, CurveMap, PeriodKey, SlotSummary, WholeSummary } from "@/lib/dashboard";
import { AccountPanels } from "@/components/portal/DashboardPanels";
import type { AccountStats } from "@/lib/db/schema";
import type { AccountLiveState } from "@/lib/account-stats";
import { Card, StateBadge } from "@/components/portal/ui";
import { LivePositionCard, type LivePosition, type ReviewItem } from "@/components/portal/insights";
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
  roomHref,
  remote,
  extra,
  period,
  tab = -1,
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
  extra: { curves: CurveMap; slots: SlotSummary[]; active?: ActiveSummary; whole?: WholeSummary };
  period: PeriodKey;
  tab?: number;
}) {
  const t = useTranslations("Portal.insights");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cur = stats?.currency ?? null;
  const money = (v: number, signed = false) => `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${cur ? ` ${cur}` : ""}`;
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");

  return (
    <div className="flex flex-col gap-4">
      <Card className="glow-border overflow-hidden !p-0">
        <AccountPanels
          slots={extra.slots}
          curves={extra.curves}
          currency={cur}
          initialPeriod={period}
          initialTab={tab}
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
              {/* 2026-12-09 (Alesson): "Conta toda" = o RESULTADO REAL da conta (robô, todas as estratégias, + Connector).
                  Embaixo, menor, só o que está ligado agora (desde que cada estratégia começou). Saiu o "Hoje" repetido. */}
              {extra.whole && (
                <div>
                  <p className="mb-1.5 text-[11px] uppercase tracking-wide text-brand-ink-dim">{t("hero.wholeTitle")}</p>
                  {/* 2026-12-09 (Alesson): Ontem / Hoje / Esta semana / Este mês, com %; celular: 2 em cima e 2 embaixo */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        ["y", extra.whole.yesterday, extra.whole.pct.yesterday],
                        ["d", extra.whole.today, extra.whole.pct.today],
                        ["w", extra.whole.week, extra.whole.pct.week],
                        ["m", extra.whole.month, extra.whole.pct.month],
                      ] as const
                    ).map(([k, v, pc]) => (
                      <div key={k} className="rounded-xl bg-brand-surface-2/70 px-3 py-2.5">
                        <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t(`hero.r_${k}`)}</p>
                        <p className={`font-mono text-base font-extrabold ${tone(v)}`}>{money(v, true)}</p>
                        {pc != null && <p className={`font-mono text-[11px] font-semibold ${tone(v)}`}>{`${pc > 0 ? "+" : ""}${nf.format(pc)}%`}</p>}
                      </div>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-brand-ink-dim">
                    {t("hero.wholeHint", { n: extra.whole.trades, w: extra.whole.trades ? Math.round((extra.whole.wins / extra.whole.trades) * 100) : 0 })}
                  </p>
                  {extra.active && extra.slots.length > 0 && (
                    <p className="mt-1 text-[11px] text-brand-ink-dim">
                      {t("hero.activeLine")}{" "}
                      <span className={`font-mono font-semibold ${tone(extra.active.today)}`}>{money(extra.active.today, true)}</span> {t("hero.r_d").toLowerCase()} ·{" "}
                      <span className={`font-mono font-semibold ${tone(extra.active.week)}`}>{money(extra.active.week, true)}</span> {t("hero.r_w").toLowerCase()} ·{" "}
                      <span className={`font-mono font-semibold ${tone(extra.active.month)}`}>{money(extra.active.month, true)}</span> {t("hero.r_m").toLowerCase()}
                    </p>
                  )}
                </div>
              )}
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


      {/* 2026-12-06 (Alesson): o bloco "último comentário do trader sênior" saiu da Dashboard (continua na Sala de Operações) */}
      {positions.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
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
        </div>
      )}
    </div>
  );
}
