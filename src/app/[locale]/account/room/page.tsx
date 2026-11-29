import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { PRODUCT } from "@/lib/plans";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { roomPairs } from "@/lib/room";
import { PortalHeader } from "@/components/portal/ui";
import { TradingRoom } from "@/components/room/TradingRoom";
import { AutoRefresh } from "@/components/room/AutoRefresh";
import { forexClosed, serverNow } from "@/lib/market-hours";
import { closedSince, dayGoal, liveData } from "@/lib/dashboard";
import { remoteState } from "@/lib/remote";
import { RobotControls } from "@/components/portal/RobotControls";
import { GoalBar, GradeBadge, LivePositionCard, ReviewCard, reviewText } from "@/components/portal/insights";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.room" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// Sala de Operações da conta escolhida no topo do painel.
export default async function RoomPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.room");
  const [{ rows }, jar] = await Promise.all([loadAccountsWithStats(user.id), cookies()]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const row = rows.find((r) => r.account.login === chosen) ?? rows[0];

  if (!row) {
    return (
      <>
        <PortalHeader icon="room" title={t("title")} intro={t("intro")} />
        <p className="text-sm text-brand-ink-dim">
          {t("noAccount")}{" "}
          <NextLink href={`/${locale}/account/licenses`} className="font-semibold text-brand-accent hover:underline">
            {t("addAccount")}
          </NextLink>
        </p>
      </>
    );
  }

  const s = row.stats;
  const login = row.account.login;
  const [pairs, goal, live, closed, remote] = await Promise.all([
    roomPairs(PRODUCT.slug, login, s?.brokerGmt),
    dayGoal(PRODUCT.slug, login, s),
    liveData(PRODUCT.slug, login),
    closedSince(PRODUCT.slug, login, new Date(serverNow() - 24 * 3600_000), 20),
    remoteState(PRODUCT.slug, login),
  ]);
  const reviewOf = new Map(live.reviews.filter((r) => r.event === "close").map((r) => [r.ticket, r]));
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cur = s?.currency ?? null;
  const money = (v: string | number | undefined, signed = true) => {
    const n = Number(v ?? 0);
    return `${n < 0 ? "-" : signed && n > 0 ? "+" : ""}${nf.format(Math.abs(n))}${cur ? ` ${cur}` : ""}`;
  };
  const tone = (v: string | number | undefined) => (Number(v) > 0 ? "text-brand-accent" : Number(v) < 0 ? "text-red-400" : "text-brand-ink");
  const tiles = s
    ? [
        { label: t("tiles.today"), value: money(s.resultToday), cls: tone(s.resultToday) },
        { label: t("tiles.floating"), value: money(s.floating), cls: tone(s.floating) },
        { label: t("tiles.open"), value: String(s.openOrders + s.pendingOrders), cls: "text-brand-ink" },
        { label: t("tiles.week"), value: money(s.resultWeek), cls: tone(s.resultWeek) },
      ]
    : [];

  return (
    <>
      <AutoRefresh seconds={30} />
      <PortalHeader icon="room" title={t("title")} intro={t("intro", { login: row.account.login })} />
      {tiles.length > 0 && (
        <div className="stagger mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((x) => (
            <div key={x.label} className="panel-tile rounded-xl bg-brand-surface px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{x.label}</p>
              <p className={`font-mono text-base font-bold ${x.cls}`}>{x.value}</p>
            </div>
          ))}
        </div>
      )}
      {(
        <section className="panel-card mb-5 rounded-2xl border border-brand-hairline bg-brand-surface p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-accent">{t("scoreboard")}</p>
            <RobotControls login={login} state={remote} openOrders={s?.openOrders ?? 0} />
          </div>
          {goal && <GoalBar goal={goal} />}
        </section>
      )}
      {live.positions.length > 0 && (
        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          {live.positions.map((p) => (
            <LivePositionCard
              key={p.ticket}
              pos={p}
              currency={cur}
              base={goal?.base ?? 0}
              comment={live.liveComments[p.ticket] ?? null}
              login={remote.capable ? login : undefined}
              closing={remote.pending.some((c) => c.action === "closeall" || (c.action === "close" && c.ticket === p.ticket))}
            />
          ))}
        </div>
      )}
      <TradingRoom pairs={pairs} online={row.state === "running"} dayStart={Number(s?.balanceDayStart ?? 0)} currency={cur} marketClosed={forexClosed()} />
      <section className="panel-card mt-5 rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-accent">{t("journal.eyebrow")}</p>
        <h2 className="mt-1 font-display text-lg font-bold text-brand-ink">{t("journal.title")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("journal.intro")}</p>
        {closed.length ? (
          <ul className="mt-4 flex flex-col divide-y divide-brand-hairline">
            {closed.map((c, i) => {
              const r = reviewOf.get(c.ticket);
              const line = (
                <p className="text-sm text-brand-ink-dim">
                  <span className="font-mono font-semibold text-brand-ink">{c.symbol}</span> · {t(c.side === 0 ? "journal.buy" : "journal.sell")} ·{" "}
                  <span className={`font-mono font-bold ${tone(c.net)}`}>{money(c.net)}</span> ·{" "}
                  {r ? (
                    <span className="text-brand-ink">{reviewText(r.analysis, locale).title}</span>
                  ) : (
                    t(serverNow() - c.closeAt.getTime() < 15 * 60_000 ? "journal.pending" : "journal.noReview")
                  )}
                </p>
              );
              // a mais recente aberta; as outras numa linha que abre ao clicar (a página não cresce sem fim)
              if (i === 0 || !r)
                return (
                  <li key={c.id} className="py-3">
                    {r ? <ReviewCard review={r} result={Number(c.net)} currency={cur} /> : line}
                  </li>
                );
              return (
                <li key={c.id}>
                  <details className="group py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 items-center gap-2">
                        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-brand-ink-dim transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                        <span className="min-w-0 truncate">{line}</span>
                      </span>
                      {r.grade != null && <GradeBadge grade={r.grade} />}
                    </summary>
                    <div className="mt-3 pl-6">
                      <ReviewCard review={r} result={Number(c.net)} currency={cur} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-brand-ink-dim">{t("journal.empty")}</p>
        )}
      </section>
    </>
  );
}
