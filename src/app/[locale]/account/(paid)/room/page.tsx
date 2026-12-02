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
import { closedSince, dashboardExtra, dayGoal, liveData } from "@/lib/dashboard";
import { RUNNING, listSignals, periodStarts, signalReport } from "@/lib/signals";
import { RoomCommand } from "@/components/room/RoomCommand";
import { remoteState } from "@/lib/remote";
import { RobotControls } from "@/components/portal/RobotControls";
import { GoalBar, LivePositionCard } from "@/components/portal/insights";
import { RoomJournal } from "@/components/room/RoomJournal";
import { reviewEvery, reviewsFor } from "@/lib/trade-review";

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
  const [pairs, goal, live, closed, remote, every, reviews, extra, sigList, sigDay] = await Promise.all([
    roomPairs(PRODUCT.slug, login, s?.brokerGmt),
    dayGoal(PRODUCT.slug, login, s),
    liveData(PRODUCT.slug, login),
    closedSince(PRODUCT.slug, login, new Date(serverNow() - 24 * 3600_000), 600),
    remoteState(PRODUCT.slug, login),
    reviewEvery(),
    reviewsFor(PRODUCT.slug, login, new Date(serverNow() - 25 * 3600_000), 800),
    dashboardExtra(PRODUCT.slug, login, s),
    listSignals(40),
    signalReport(periodStarts().day),
  ]);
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
      <RoomCommand
        slots={extra.slots}
        signals={sigList.filter((x) => RUNNING.includes(x.status)).map((x) => ({ id: x.id, symbol: x.symbol, side: x.side, status: x.status, method: x.method, entry: String(x.entry), digits: x.digits }))}
        dayPips={{ net: sigDay.net, closed: sigDay.closed, wins: sigDay.wins }}
        currency={cur}
        signalsHref={`/${locale}/account/signals`}
        strategiesHref={`/${locale}/account/strategies`}
      />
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
      <RoomJournal closed={closed} reviews={reviews} every={every} currency={cur} />
    </>
  );
}
