import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { syncVirtualAccounts, virtualAccountsOf, virtualDetail, VIRTUAL_MAX_ACCOUNTS } from "@/lib/virtual-signals";
import { targetsOf } from "@/lib/signals";
import { CountUp, VirtualCurve } from "@/components/portal/VirtualCurve";
import { VirtualControls, VirtualForm, type VirtualChoices } from "@/components/portal/VirtualForm";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { symbolLabel } from "@/lib/robot-options";
import { CONNECTOR_TEST_METHODS } from "@/lib/signal-options";
import { signalBreakdown } from "@/lib/signals";
import { ICON_MARKET, TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ a?: string; new?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.virtual" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// CONTA VIRTUAL DO Ai X SIGNALS (2026-12-05, pedido do Alesson): a sala operando sozinha no servidor, sem MT4/computador.
export default async function VirtualPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { a, new: isNew } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.virtual");
  await syncVirtualAccounts().catch((error) => console.error("virtual sync", error));
  const accounts = await virtualAccountsOf(user.id);
  const acc = accounts.find((x) => String(x.id) === a) ?? accounts[0] ?? null;
  const showForm = !acc || isNew === "1";
  // ativos e métodos que a sala publicou nos últimos 90 dias (pra escolher na conta virtual)
  const tr = await getTranslations("Portal.ranking");
  const seen = await db().execute<{ symbol: string; market: string; method: string | null }>(sql`
    select distinct symbol, market, method from signals where created_at > now() - interval '90 days'`);
  const brk = await signalBreakdown(30);
  const symR = new Map(brk.bySymbol.map((x) => [x.symbol, x]));
  const metR = new Map(brk.byMethod.map((x) => [x.method, x]));
  const meLabel = (m: string) => (tr.has(`me_${m}`) ? tr(`me_${m}`) : m);
  const choices: VirtualChoices = {
    // ativos e métodos: os mais lucrativos (R dos últimos 30 dias) primeiro
    symbols: [...new Map(seen.map((r) => [r.symbol, { key: r.symbol, label: symbolLabel(r.symbol), market: r.market, r: symR.get(r.symbol)?.r, n: symR.get(r.symbol)?.signals }])).values()].sort(
      (a, b) => (b.r ?? -99) - (a.r ?? -99) || a.label.localeCompare(b.label),
    ),
    methods: [...new Set(seen.map((r) => r.method).filter((m): m is string => !!m && m !== "manual"))]
      .map((m) => ({ key: m, label: meLabel(m), test: CONNECTOR_TEST_METHODS.includes(m), r: metR.get(m)?.r, n: metR.get(m)?.signals }))
      .sort((a, b) => Number(a.test) - Number(b.test) || (b.r ?? -99) - (a.r ?? -99)),
    top: brk.byPair
      .filter((x) => !x.test && x.symbol && x.method && x.method !== "-" && x.signals >= 3 && x.r > 0)
      .sort((a, b) => b.r - a.r)
      .slice(0, 8)
      .map((x) => ({ symbol: x.symbol!, method: x.method!, label: `${symbolLabel(x.symbol!)} · ${meLabel(x.method!)}`, n: x.signals, winRate: x.wins / x.signals, r: x.r })),
  };
  const d = acc && !showForm ? await virtualDetail(acc) : null;
  // resumo de todas (comparar gerenciamentos)
  const all = accounts.length > 1 && !showForm ? await Promise.all(accounts.map(async (x) => ({ acc: x, d: await virtualDetail(x) }))) : [];

  const money = (v: number, sign = false) =>
    `${sign && v > 0 ? "+" : ""}${new Intl.NumberFormat(locale, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`;
  const pct = (v: number, sign = true) => `${sign && v > 0 ? "+" : ""}${v.toFixed(2).replace(".", locale === "en" ? "." : ",")}%`;
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
  const day = (dt: Date) => dt.toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const base = `/${locale}/account/signals/virtual`;
  const exitLabel = (lvl: number | null, exit: string | null) => (exit === "be" ? t("exit.be") : exit === "sl" ? t("exit.sl") : exit === "closed" ? t("exit.closed") : `TP${lvl ?? ""}`);

  return (
    <div>
      <PortalHeader title={t("title")} intro={t("intro")} icon="room">
        <NextLink href={`/${locale}/account/signals`} className="text-xs font-semibold text-brand-accent hover:underline">
          ← {t("backRoom")}
        </NextLink>
      </PortalHeader>

      {/* contas do cliente (até 3) em quadrados */}
      {accounts.length > 0 && (
        <div className={`${tileGrid(4, 2)} mb-5`}>
          {accounts.map((x) => (
            <NextLink key={x.id} href={`${base}?a=${x.id}`} className={tileClass(!showForm && acc?.id === x.id, "accent", true)}>
              <TileBody icon="🧪" label={x.name} sub={`${t(`modes.${x.mode}`)} · ${Number(x.riskPct)}%`} />
            </NextLink>
          ))}
          {accounts.length < VIRTUAL_MAX_ACCOUNTS && (
            <NextLink href={`${base}?new=1`} className={tileClass(showForm, "sky", true)}>
              <TileBody icon="➕" label={t("new")} />
            </NextLink>
          )}
        </div>
      )}

      {showForm ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="hero-glow relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-accent/10 via-brand-surface to-brand-bg p-6">
            <div className="hero-glow-layer pointer-events-none absolute inset-0" />
            <div className="relative">
              <p className="text-4xl">☁️📡</p>
              <h2 className="mt-3 font-display text-2xl font-extrabold text-chrome">{t("emptyTitle")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-ink-dim">{t("emptyText")}</p>
              <ul className="mt-4 space-y-2 text-sm text-brand-ink">
                {(["b1", "b2", "b3", "b4"] as const).map((k) => (
                  <li key={k} className="flex gap-2">
                    <span className="text-brand-accent">✓</span>
                    {t(`bullets.${k}`)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-5">
            <VirtualForm locale={locale} choices={choices} />
          </div>
        </div>
      ) : acc && d ? (
        <div className="flex flex-col gap-5">
          {/* saldo + curva */}
          <div className="hero-glow relative overflow-hidden rounded-3xl border border-brand-hairline bg-gradient-to-br from-brand-surface-2 via-brand-surface to-brand-bg p-5 sm:p-6">
            <div className="hero-glow-layer pointer-events-none absolute inset-0" />
            <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-brand-accent" /> {acc.name} · {t("since", { date: d.since.toLocaleDateString(locale) })}
                </p>
                <p className="mt-3 text-xs text-brand-ink-dim">{t("balanceNow")}</p>
                <CountUp value={d.balance} locale={locale} className="block font-display text-4xl font-extrabold tabular-nums text-chrome sm:text-5xl" />
                <p className={`mt-1 font-display text-xl font-bold tabular-nums ${tone(d.profit)}`}>
                  {money(d.profit, true)} <span className="text-base">({pct(d.profitPct)})</span>
                </p>
                <p className="mt-2 text-xs text-brand-ink-dim">
                  {t("equity")}: <b className="font-mono text-brand-ink">{money(d.equity)}</b>
                  {d.open.length > 0 && <span className={`ml-1 ${tone(d.floating)}`}>({money(d.floating, true)} {t("floating")})</span>}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-md bg-sky-400/15 px-2 py-0.5 font-semibold text-sky-100">{t(`modes.${acc.mode}`)}</span>
                  <span className="rounded-md bg-brand-accent/15 px-2 py-0.5 font-semibold text-brand-accent">
                    {t("risk")} {Number(acc.riskPct)}%
                  </span>
                  {acc.markets.map((m) => (
                    <span key={m} className="rounded-md bg-brand-surface-2 px-2 py-0.5 text-brand-ink-dim">
                      {ICON_MARKET[m]} {t(`mk.${m}`)}
                    </span>
                  ))}
                </div>
                {/* 2026-12-07 (Alesson): seguir as operações desta conta no MT4 de verdade (liga a sala com este gerenciamento) */}
                <NextLink
                  href={`/${locale}/account/signals/start?v=${acc.id}`}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.25)] transition hover:brightness-110"
                >
                  📲 {t("follow")}
                </NextLink>
                <p className="mt-1.5 text-[11px] text-brand-ink-dim">{t("followSub")}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">{t("curve")}</p>
                <VirtualCurve points={d.curve} start={Number(acc.startBalance)} locale={locale} />
              </div>
            </div>
          </div>

          {/* 2026-12-08 (Alesson: "não consigo ver o lugar pra editar"): editar logo abaixo do saldo (antes ficava no fim, depois do histórico) */}
          <div id="editar" className="scroll-mt-24 flex flex-col gap-2">
            {acc.isPublic && <p className="rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-2.5 text-xs text-amber-100">🏠 {t("houseNote")}</p>}
            <VirtualControls
              locale={locale}
              id={acc.id}
              choices={choices}
              initial={{ name: acc.name, balance: Number(acc.startBalance), riskPct: Number(acc.riskPct), mode: acc.mode, markets: acc.markets, maxOpen: acc.maxOpen, partialPct: acc.partialPct, symbols: acc.symbols, methods: acc.methods, trailMode: acc.trailMode, newsFilter: acc.newsFilter }}
            />
          </div>

          {/* números */}
          <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { l: t("trades"), v: String(d.trades), s: `${d.wins} ✓ · ${d.trades - d.wins} ✗` },
              { l: t("winRate"), v: d.trades ? `${Math.round(d.winRate * 100)}%` : "-", s: t("winRateSub") },
              { l: t("pf"), v: d.profitFactor === Infinity ? "∞" : d.profitFactor ? d.profitFactor.toFixed(2) : "-", s: t("pfSub") },
              { l: t("dd"), v: d.maxDd ? `-${(d.maxDd * 100).toFixed(1)}%` : "0%", s: t("ddSub"), c: d.maxDd > 0.1 ? "text-amber-200" : undefined },
              { l: t("best"), v: d.trades ? `${d.bestR >= 0 ? "+" : ""}${d.bestR.toFixed(2)}R` : "-", s: t("rSub"), c: "text-brand-accent" },
              { l: t("worst"), v: d.trades ? `${d.worstR.toFixed(2)}R` : "-", s: t("rSub"), c: d.worstR < 0 ? "text-red-300" : undefined },
            ].map((x) => (
              <div key={x.l} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{x.l}</p>
                <p className={`mt-1 font-display text-2xl font-extrabold tabular-nums ${x.c ?? "text-chrome"}`}>{x.v}</p>
                <p className="mt-0.5 text-[11px] text-brand-ink-dim">{x.s}</p>
              </div>
            ))}
          </div>

          {/* comparar as contas */}
          {all.length > 1 && (
            <section>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">{t("compare")}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {all.map(({ acc: x, d: y }) => (
                  <NextLink key={x.id} href={`${base}?a=${x.id}`} className={`rounded-2xl border p-4 transition hover:border-brand-accent/50 ${x.id === acc.id ? "border-brand-accent/50 bg-brand-accent/5" : "border-brand-hairline bg-brand-surface/80"}`}>
                    <p className="font-semibold text-brand-ink">{x.name}</p>
                    <p className="text-[11px] text-brand-ink-dim">
                      {t(`modes.${x.mode}`)} · {Number(x.riskPct)}%
                    </p>
                    <p className={`mt-1 font-display text-xl font-extrabold tabular-nums ${tone(y.profit)}`}>{pct(y.profitPct)}</p>
                    <VirtualCurve points={y.curve} start={Number(x.startBalance)} locale={locale} height={60} />
                  </NextLink>
                ))}
              </div>
            </section>
          )}

          {/* abertas agora */}
          <section className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-4 sm:p-5">
            <h2 className="mb-3 font-display text-lg font-bold text-chrome">
              {t("open")} · {d.open.length}
            </h2>
            {d.open.length === 0 ? (
              <p className="text-sm text-brand-ink-dim">{t("noOpen")}</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {d.open.map(({ trade, signal, r, pnl, price }) => {
                  const tps = targetsOf(signal);
                  const lvl = /^tp(\d)$/.exec(signal.status)?.[1];
                  const reached = Math.max(Number(lvl ?? 0), ...[signal.tp1At, signal.tp2At, signal.tp3At, signal.tp4At, signal.tp5At].map((x, i) => (x ? i + 1 : 0)));
                  return (
                    <div key={trade.id} className="rounded-2xl border border-brand-hairline bg-brand-bg/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-base font-bold text-brand-ink">
                          {ICON_MARKET[signal.market] ?? "•"} {signal.symbol}{" "}
                          <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${signal.side === 0 ? "bg-brand-accent/15 text-brand-accent" : "bg-red-500/15 text-red-300"}`}>{signal.side === 0 ? t("buy") : t("sell")}</span>
                        </p>
                        <p className={`font-mono text-sm font-bold ${pnl == null ? "text-brand-ink-dim" : tone(pnl)}`}>{pnl == null ? t("noPrice") : `${money(pnl, true)} · ${(r ?? 0).toFixed(2)}R`}</p>
                      </div>
                      <p className="mt-1 text-[11px] text-brand-ink-dim">
                        {t("riskUsd")} {money(Number(trade.riskUsd))} · {day(trade.openedAt)}
                        {price != null && ` · ${t("price")} ${price}`}
                      </p>
                      {/* escada dos alvos */}
                      <div className="mt-3 flex gap-1">
                        {tps.map((_, i) => (
                          <span key={i} className={`flex h-7 flex-1 items-center justify-center rounded-md text-[10px] font-bold ${i < reached ? "bg-brand-accent text-brand-bg shadow-[0_0_12px_rgba(51,214,160,0.5)]" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
                            TP{i + 1}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* histórico */}
          <section className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-4 sm:p-5">
            <h2 className="mb-3 font-display text-lg font-bold text-chrome">
              {t("history")} · {d.trades}
            </h2>
            {d.history.length === 0 ? (
              <p className="text-sm text-brand-ink-dim">{t("noHistory")}</p>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[620px] text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                    <tr>
                      <th className="px-2 pb-2">{t("col.date")}</th>
                      <th className="px-2 pb-2">{t("col.asset")}</th>
                      <th className="px-2 pb-2">{t("col.how")}</th>
                      <th className="px-2 pb-2 text-right">{t("col.risk")}</th>
                      <th className="px-2 pb-2 text-right">R</th>
                      <th className="px-2 pb-2 text-right">{t("col.result")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.history.map(({ trade, signal }) => (
                      <tr key={trade.id} className="border-t border-brand-hairline/60">
                        <td className="px-2 py-2 font-mono text-xs text-brand-ink-dim">{day(trade.closedAt ?? trade.openedAt)}</td>
                        <td className="px-2 py-2 font-mono text-brand-ink">
                          {signal.symbol} <span className={`text-[10px] font-bold ${signal.side === 0 ? "text-brand-accent" : "text-red-300"}`}>{signal.side === 0 ? t("buy") : t("sell")}</span>
                        </td>
                        <td className="px-2 py-2 text-xs text-brand-ink-dim">{exitLabel(trade.level, trade.exit)}</td>
                        <td className="px-2 py-2 text-right font-mono text-xs">{money(Number(trade.riskUsd))}</td>
                        <td className={`px-2 py-2 text-right font-mono text-xs ${tone(Number(trade.r))}`}>{Number(trade.r).toFixed(2)}</td>
                        <td className={`px-2 py-2 text-right font-mono font-bold ${tone(Number(trade.pnl))}`}>{money(Number(trade.pnl), true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-[11px] leading-relaxed text-brand-ink-dim">⚠️ {t("disclaimer")}</p>
        </div>
      ) : null}
    </div>
  );
}
