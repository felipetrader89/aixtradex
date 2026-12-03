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
import { RUNNING, listSignals, periodStarts, signalReport , connectorOpenFor } from "@/lib/signals";
import { RoomCommand } from "@/components/room/RoomCommand";
import { SignalsRoom } from "@/components/room/SignalsRoom";
import { StrategyWall } from "@/components/room/StrategyWall";
import { SIGNALS_SLOT } from "@/lib/dashboard";
import { remoteState } from "@/lib/remote";
import { RobotControls } from "@/components/portal/RobotControls";
import { GoalBar, LivePositionCard } from "@/components/portal/insights";
import { RoomJournal } from "@/components/room/RoomJournal";
import { reviewEvery, reviewsFor } from "@/lib/trade-review";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ sala?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.room" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// Sala de Operações da conta escolhida no topo do painel.
export default async function RoomPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { sala = "all" } = await searchParams;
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
  // 2026-12-02: sala por estratégia (só os pares dela) ou a Sala de Sinais (Ai X Signals)
  const per = periodStarts();
  const sigRoom = sala === "sig";
  const [sigWeek, sigMonth, mineOpen] = sigRoom ? await Promise.all([signalReport(per.week), signalReport(per.month), connectorOpenFor(login)]) : [null, null, []];
  const strategySlots = extra.slots.filter((x) => x.slot !== SIGNALS_SLOT);
  const slotSel = strategySlots.find((x) => `s${x.slot}` === sala);
  // "Todas" = os pares de TODAS as estratégias da conta (antes só os da Estratégia 1 - parecia igual à aba dela)
  const allSlotSymbols = new Set(strategySlots.flatMap((x) => x.symbols));
  const roomPairsShown = slotSel
    ? pairs.filter((p) => slotSel.symbols.includes(p.symbol)).map((p) => ({ ...p, active: true }))
    : pairs.map((p) => ({ ...p, active: p.active || allSlotSymbols.has(p.symbol) }));
  const slotName = (x: (typeof strategySlots)[number]) => (x.slot === 9 ? t("tabNews") : x.name || t("tabStrategy", { n: x.slot + 1 }));
  const tabs = [
    { key: "all", label: t("tabAll"), icon: "🏢" },
    ...strategySlots.filter((x) => x.slot !== 9).map((x) => ({ key: `s${x.slot}`, label: slotName(x), icon: "🤖" })),
    { key: "sig", label: "Ai X Signals", icon: "📡" },
  ];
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
      {/* escolha da sala: todas, cada estratégia ou a Sala de Sinais */}
      {/* grade de quadrados (ícone + nome), igual ao menu em grade: nada fica escondido no celular */}
      <nav className="mb-4 grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6" aria-label={t("tabsLabel")}>
        {tabs.map((x) => {
          const on = sala === x.key || (x.key === "all" && !tabs.some((y) => y.key === sala));
          return (
            <NextLink
              key={x.key}
              href={`/${locale}/account/room${x.key === "all" ? "" : `?sala=${x.key}`}`}
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center transition ${
                on
                  ? x.key === "sig"
                    ? "border-sky-400 bg-sky-400/15 text-brand-ink shadow-[0_0_16px_rgba(56,189,248,0.25)]"
                    : "border-brand-accent bg-brand-accent/15 text-brand-ink shadow-[0_0_16px_rgba(51,214,160,0.25)]"
                  : "border-brand-hairline bg-brand-surface text-brand-ink-dim hover:text-brand-ink"
              }`}
            >
              <span className="text-lg leading-none" aria-hidden>
                {x.icon}
              </span>
              <span className="line-clamp-2 break-words text-[11px] font-semibold leading-tight">{x.label}</span>
            </NextLink>
          );
        })}
      </nav>
      <RoomCommand
        slots={strategySlots}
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
      <div className={`room-stage ${sigRoom ? "room-stage-sig" : ""} rounded-3xl p-3 sm:p-5`}>
        {sigRoom ? (
          <SignalsRoom
            running={sigList
              .filter((x) => RUNNING.includes(x.status))
              .map((x) => ({
                id: x.id,
                symbol: x.symbol,
                side: x.side,
                status: x.status,
                method: x.method,
                entry: String(x.entry),
                sl: String(x.sl),
                tps: [x.tp1, x.tp2, x.tp3, x.tp4, x.tp5].map((v) => Number(v ?? 0)).filter((v) => v > 0),
                digits: x.digits,
                createdAt: x.createdAt.toISOString(),
              }))}
            day={{ net: sigDay.net, closed: sigDay.closed, wins: sigDay.wins }}
            week={{ net: sigWeek!.net, closed: sigWeek!.closed, wins: sigWeek!.wins }}
            month={{ net: sigMonth!.net, closed: sigMonth!.closed, wins: sigMonth!.wins }}
            closed={sigList
              .filter((x) => x.resultPips != null && x.status !== "cancelled")
              .slice(0, 8)
              .map((x) => ({ id: x.id, symbol: x.symbol, side: x.side, status: x.status, pips: Number(x.resultPips) }))}
            signalsHref={`/${locale}/account/signals`}
            mine={mineOpen.map((o) => ({ ticket: o.ticket, signalId: o.signalId, symbol: o.symbol, side: o.side, lots: Number(o.lots), profit: Number(o.profit), currency: o.currency }))}
            login={login}
          />
        ) : (
          <>
          <StrategyWall
            title={slotSel ? slotName(slotSel) : t("tabAll")}
            today={slotSel ? slotSel.today : extra.slots.length ? extra.active.today : Number(s?.resultToday ?? 0)}
            week={slotSel ? slotSel.week : extra.slots.length ? extra.active.week : Number(s?.resultWeek ?? 0)}
            month={slotSel ? slotSel.month : extra.slots.length ? extra.active.month : Number(s?.resultMonth ?? 0)}
            trades={slotSel ? slotSel.trades : extra.slots.length ? extra.active.trades : null}
            winRate={slotSel ? slotSel.winRate : extra.slots.length && extra.active.trades ? extra.active.wins / extra.active.trades : null}
            pairs={roomPairsShown}
            online={row.state === "running"}
            dayStart={Number(s?.balanceDayStart ?? 0)}
            marketClosed={forexClosed()}
            currency={cur}
            calendar={!slotSel}
          />
          <TradingRoom pairs={roomPairsShown} online={row.state === "running"} dayStart={Number(s?.balanceDayStart ?? 0)} currency={cur} marketClosed={forexClosed()} />
          </>
        )}
      </div>
      <RoomJournal closed={closed} reviews={reviews} every={every} currency={cur} />
    </>
  );
}
