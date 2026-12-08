import { LocalClock } from "@/components/room/LocalTime";
import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { CopyRankedButton } from "@/components/portal/CopyRankedButton";
import { RANK_MIN_PF, RANK_MIN_TRADES, SIZING_KEYS, configPeriods, rankConfigs, rankPairs, rankSignalMethods, rankWatch, type ConfigRank, type PeriodStat, type RankStats } from "@/lib/ranking";
import { FollowComboButton } from "@/components/portal/FollowComboButton";
import { db, schema } from "@/lib/db";
import { eq, sql } from "drizzle-orm";
import { PRODUCT } from "@/lib/plans";
import { getRobotConfig } from "@/lib/robot-settings";
import { DEFAULT_PAIR, SLOT_KEYS } from "@/lib/robot-options";
import { isTestSignal } from "@/lib/signal-options";
import type { PairParams } from "@/lib/robot-options";
import { assetName, canonSymbol } from "@/lib/market-assets";
import { marketOf, signalBreakdown } from "@/lib/signals";
import { STRATEGY_BANK, bankText } from "@/lib/strategy-bank";
import { bankLiveStats } from "@/lib/strategy-bank-stats";
import { ICON_MARKET, TileBody, tileClass } from "@/components/ui/Tiles";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ d?: string; m?: string; bd?: string; sd?: string; pd?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.ranking" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// 2026-12-08 (Alesson): 24h, 7, 30, 60 e 90 dias - na página toda e em cada bloco (Ai X Estratégias, Ai X Signals, pares)
const PERIODS = [1, 7, 30, 60, 90] as const;
const pickDays = (v: string | undefined, fb: number) => (PERIODS.includes(Number(v) as (typeof PERIODS)[number]) ? Number(v) : fb);
const MARKETS = ["all", "forex", "metals", "indices", "crypto"] as const;
const tfName = (m: number) => (m >= 1440 ? `D${m / 1440}` : m >= 60 ? `H${m / 60}` : `M${m}`);
const MEDAL = ["🥇", "🥈", "🥉"];

// Ranking (2026-12-02, versão PRO): pódio das configurações aprovadas, filtro de período e de mercado, configurações em
// observação, ranking das Ai X Estratégias (resultado ao vivo) e dos métodos do Ai X Signals, e a tabela de pares com barras.
export default async function RankingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { d, m, bd, sd, pd } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.ranking");
  const days = pickDays(d, 30);
  const bDays = pickDays(bd, days);
  const sDays = pickDays(sd, days);
  const pDays = pickDays(pd, days);
  const mk = (MARKETS as readonly string[]).includes(m ?? "") ? (m as (typeof MARKETS)[number]) : "all";
  const [{ rows }, jar, pairs0, configs0, watch0, bank, methods, brk] = await Promise.all([
    loadAccountsWithStats(user.id),
    cookies(),
    rankPairs(pDays),
    rankConfigs(days),
    rankWatch(days),
    bankLiveStats(bDays),
    rankSignalMethods(sDays),
    signalBreakdown(sDays),
  ]);
  const inMk = (sym: string) => mk === "all" || marketOf(canonSymbol(sym)) === mk;
  const sigSymbols = brk.bySymbol.filter((r) => r.symbol && inMk(r.symbol)).slice(0, 6);
  const pairs = pairs0.filter((p) => inMk(p.symbol));
  const configs = configs0.filter((c) => inMk(c.symbol));
  const watch = watch0.filter((c) => inMk(c.symbol));
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  const nf = (n: number, dg = 2) => new Intl.NumberFormat(locale, { minimumFractionDigits: dg, maximumFractionDigits: dg }).format(n);
  const pfText = (s: RankStats) => (s.pf === null ? "∞" : nf(s.pf));
  const money = (n: number) => `${n >= 0 ? "+" : "-"}$${nf(Math.abs(n))}`;
  // links: o filtro do topo vale pra tudo; cada bloco pode ter o próprio período (bd/sd/pd)
  const q = (o: Record<string, string | number | undefined>) => {
    const all: Record<string, string | number | undefined> = { d: days, m: mk !== "all" ? mk : undefined, bd: bd ? bDays : undefined, sd: sd ? sDays : undefined, pd: pd ? pDays : undefined, ...o };
    return `/${locale}/account/ranking?${Object.entries(all).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join("&")}`;
  };
  const href = (dd: number, mm: string) => q({ d: dd, m: mm !== "all" ? mm : undefined, bd: undefined, sd: undefined, pd: undefined });
  const pLabel = (p: number) => (p === 1 ? "24h" : t("days", { n: p }));
  // filtro de período dentro de um bloco (quadradinhos compactos)
  const blockNav = (key: "bd" | "sd" | "pd", cur: number, anchor: string) => (
    <nav className="mt-2 grid grid-cols-5 gap-1" aria-label={t("periodLabel")}>
      {PERIODS.map((p) => (
        <NextLink key={p} href={`${q({ [key]: p })}#${anchor}`} scroll={false} aria-current={p === cur ? "page" : undefined} className={`rounded-lg border py-1 text-center text-[11px] font-bold transition ${p === cur ? "border-brand-accent bg-brand-accent text-brand-bg" : "border-brand-hairline text-brand-ink-dim hover:border-brand-accent/50"}`}>
          {pLabel(p)}
        </NextLink>
      ))}
    </nav>
  );
  // Resumo legível da configuração (o que o cliente reconhece do robô).
  const chips = (p: PairParams) => {
    const z = Number(p.rsiZone) || 0;
    const out = [
      Number(p.engine) >= 2 ? t("engine", { n: p.engine }) : `RSI ${50 - 5 * z}/${50 + 5 * z}`,
      t("period", { n: p.rsiPeriod }),
      tfName(Number(p.rsiTf) || 1),
      t(p.breakout ? "breakout" : "reversal"),
      t(`dir${Number(p.direction) || 0}`),
      p.zones ? t(`zones${Number(p.zonesMode) || 0}`) : t("noZones"),
      p.adx ? `ADX ${p.adxLevel}` : t("noAdx"),
    ];
    if (Number(p.mesa) > 0) out.push(t("mesa", { n: p.mesa }));
    if (p.exitUnit === "money" && (p.profitValue || p.lossValue)) out.push(t("exitMoney", { tp: p.profitValue || "auto", sl: p.lossValue || "auto" }));
    else if (p.exitUnit === "pct" && (p.profitValue || p.lossValue)) out.push(t("exitPct", { tp: p.profitValue || "auto", sl: p.lossValue || "auto" }));
    else if (p.profitPips || p.lossPips) out.push(t("exitPips", { tp: p.profitPips || "auto", sl: p.lossPips || "auto" }));
    else out.push(t("exitAuto"));
    if (p.recovery) out.push(t("recovery"));
    return out;
  };
  const periods = await configPeriods([...configs, ...watch].map((c) => ({ symbol: c.symbol, fp: c.fp })));
  // configurações que a conta do topo JÁ usa (mesma impressão digital do ranking)
  const inUse = new Set<string>();
  const sig = login ? (await db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login)))[0] : undefined;
  if (login) {
    const cfg = await getRobotConfig(PRODUCT.slug, login);
    const mineP = [
      ...Object.entries(cfg.pairs ?? {}).filter(([k]) => cfg.symbols.includes(k)),
      ...SLOT_KEYS.flatMap((k) => Object.entries(cfg.slots?.[k]?.pairs ?? {}).filter(([sy]) => cfg.slots?.[k]?.symbols?.includes(sy))),
    ].map(([sy, pp]) => ({ sy, json: JSON.stringify({ ...DEFAULT_PAIR, ...pp }) }));
    if (mineP.length) {
      const keys = sql.raw(`array[${SIZING_KEYS.map((k) => `'${k}'`).join(",")}]`);
      const fps = await db().execute<{ sy: string; fp: string }>(
        sql`select x.sy, md5((x.j::jsonb - ${keys})::text) fp from (values ${sql.join(mineP.map((r) => sql`(${r.sy}, ${r.json})`), sql`, `)}) as x(sy, j)`
      );
      for (const r of fps) inUse.add(`${r.sy}|${r.fp}`);
    }
  }
  const following = (symbol: string, method: string) =>
    Boolean(sig?.active && sig.markets.includes(marketOf(symbol)) && (!sig.methods.length || sig.methods.includes(method)) && (!sig.symbols.length || sig.symbols.includes(symbol)));
  const combos = brk.byPair.filter((r) => r.symbol && r.method && inMk(r.symbol)).slice(0, 10);
  const per = (x: PeriodStat) => (x.n ? money(x.per001) : "-");
  const totalTrades = pairs.reduce((a, p) => a + p.n, 0);
  const totalAccounts = Math.max(0, ...pairs.map((p) => p.accounts));
  const best = pairs.find((p) => p.ok) ?? pairs[0];
  const bankList = STRATEGY_BANK.map((s) => ({ s, lv: bank[s.id] })).filter((x) => x.lv?.n).sort((a, b) => (b.lv!.pf ?? 99) - (a.lv!.pf ?? 99));

  // 2026-12-07: "em observação" também mostra os ajustes e deixa copiar (com aviso de testar numa demo antes) - antes só o pódio
  // tinha o botão, e com 1 configuração aprovada parecia que o Ranking só servia pro ouro.
  const configCard = (c: ConfigRank, i: number, kind: "podium" | "list" | "watch") => {
    const podium = kind === "podium";
    const watching = kind === "watch";
    return (
    <li
      key={`${c.symbol}-${c.fp}`}
      className={`spot flex flex-col gap-3 rounded-2xl p-4 sm:p-5 ${podium ? "pro-ring border border-brand-accent/50 bg-gradient-to-b from-brand-accent/10 to-brand-surface shadow-[0_0_30px_rgba(51,214,160,0.12)]" : watching ? "border border-sky-400/30 bg-gradient-to-b from-sky-400/[0.06] to-brand-surface" : "glow-border bg-brand-surface"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-display text-base font-bold text-brand-ink">
          <span className="mr-2 text-lg">{podium ? MEDAL[i] : watching ? "🔭" : <span className="text-brand-accent">#{i + 1}</span>}</span>
          {assetName(canonSymbol(c.symbol), locale)} <span className="font-mono text-xs text-brand-ink-dim">{c.symbol}</span>
        </p>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${watching ? "bg-sky-400/10 text-sky-200" : "bg-brand-accent/10 text-brand-accent"}`}>{t("pf", { v: pfText(c) })}</span>
      </div>
      <dl className="grid grid-cols-4 gap-2 text-center text-xs">
        {[
          [t("trades"), String(c.n)],
          [t("winRate"), `${nf(c.winRate, 0)}%`],
          [t("per001"), money(c.per001)],
          [t("accountsUsing"), String(c.accounts)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-brand-surface-2 px-1 py-2">
            <dd className="font-mono font-bold text-brand-ink">{v}</dd>
            <dt className="mt-0.5 text-[10px] uppercase tracking-wide text-brand-ink-dim">{k}</dt>
          </div>
        ))}
      </dl>
      {watching ? (
        <div>
          <div className="h-1.5 overflow-hidden rounded-full bg-brand-hairline">
            <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, (c.n / RANK_MIN_TRADES) * 100)}%` }} />
          </div>
          <p className="mt-1 text-[10px] text-brand-ink-dim">{t("watchProgress", { n: Math.min(c.n, RANK_MIN_TRADES), of: RANK_MIN_TRADES })}</p>
        </div>
      ) : (
        <div className="h-1.5 overflow-hidden rounded-full bg-brand-hairline">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-accent-dark to-brand-accent" style={{ width: `${Math.min(100, c.winRate)}%` }} />
        </div>
      )}
      {/* 2026-12-08: placar da configuração por período (a cada 0,01 lote) */}
      {(() => {
        const pp = periods.get(`${c.symbol}|${c.fp}`);
        return (
          <dl className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
            {([
              [t("pToday"), pp?.today],
              [t("pYesterday"), pp?.yesterday],
              [t("p7"), pp?.week],
              [t("p30"), pp?.month],
            ] as const).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-brand-hairline px-1 py-1.5">
                <dt className="text-[9px] uppercase tracking-wide text-brand-ink-dim">{k}</dt>
                <dd className={`font-mono font-bold ${!v?.n ? "text-brand-ink-dim" : v.per001 >= 0 ? "text-brand-accent" : "text-red-300"}`}>{v ? per(v) : "-"}</dd>
                <dd className="text-[9px] text-brand-ink-dim">{v?.n ? t("nOps", { n: v.n }) : ""}</dd>
              </div>
            ))}
          </dl>
        );
      })()}
      <ul className="flex flex-wrap gap-1.5">
        {chips(c.params).map((x) => (
          <li key={x} className="rounded-full border border-brand-hairline px-2 py-0.5 text-[11px] text-brand-ink-dim">
            {x}
          </li>
        ))}
      </ul>
      {inUse.has(`${c.symbol}|${c.fp}`) ? (
        <p className="rounded-full bg-brand-accent/15 px-4 py-2 text-center text-xs font-bold text-brand-accent">✓ {t("inUse", { login: login ?? "" })}</p>
      ) : (
        <CopyRankedButton login={login} symbol={c.symbol} fp={c.fp} watch={watching ? { n: c.n, of: RANK_MIN_TRADES } : undefined} />
      )}
    </li>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="ranking" title={t("title")} intro={t("intro", { n: RANK_MIN_TRADES, pf: nf(RANK_MIN_PF, 1) })} />

      {/* filtros */}
      <div className="grid gap-2 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <nav className="grid grid-cols-5 gap-1.5" aria-label={t("periodLabel")}>
          {PERIODS.map((p) => (
            <NextLink key={p} href={href(p, mk)} scroll={false} aria-current={p === days ? "page" : undefined} className={tileClass(p === days, "accent", true)}>
              <TileBody icon="📅" label={pLabel(p)} />
            </NextLink>
          ))}
        </nav>
        <nav className="grid grid-cols-5 gap-1.5" aria-label={t("marketLabel")}>
          {MARKETS.map((x) => (
            <NextLink key={x} href={href(days, x)} scroll={false} aria-current={x === mk ? "page" : undefined} className={tileClass(x === mk, "accent", true)}>
              <TileBody icon={ICON_MARKET[x]} label={t(`mk_${x}`)} />
            </NextLink>
          ))}
        </nav>
      </div>

      <p className="-mt-3 text-[11px] text-brand-ink-dim">
        🔄 {t("live", { time: "§" }).split("§")[0]}
        <LocalClock iso={new Date().toISOString()} now={new Date().getTime()} />
        {t("live", { time: "§" }).split("§")[1]}
      </p>

      {/* números gerais */}
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [t("kTrades"), String(totalTrades)],
          [t("kAccounts"), String(totalAccounts)],
          [t("kApproved"), String(configs.length)],
          [t("kBest"), best ? `${assetName(best.symbol, locale)} · ${pfText(best)}` : "-"],
        ].map(([k, v]) => (
          <div key={k} className="stat-tile rounded-2xl border border-brand-hairline bg-gradient-to-b from-brand-surface-2 to-brand-surface px-4 py-3.5">
            <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{k}</p>
            <p className="mt-1 truncate font-display text-xl font-extrabold text-chrome">{v}</p>
          </div>
        ))}
      </div>

      {/* pódio + configurações aprovadas */}
      <section>
        <h2 className="font-display text-lg font-bold text-chrome">🏆 {t("configsTitle")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("configsIntro")}</p>
        {configs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("configsEmpty", { n: RANK_MIN_TRADES, pf: nf(RANK_MIN_PF, 1) })}</p>
        ) : (
          <>
            <ol className="mt-4 grid gap-3 lg:grid-cols-3">{configs.slice(0, 3).map((c, i) => configCard(c, i, "podium"))}</ol>
            {configs.length > 3 && <ol className="mt-3 grid gap-3 lg:grid-cols-2">{configs.slice(3).map((c, i) => configCard(c, i + 3, "list"))}</ol>}
          </>
        )}
      </section>

      {/* em observação */}
      {watch.length > 0 && (
        <section>
          <h2 className="font-display text-lg font-bold text-chrome">🔭 {t("watchTitle")}</h2>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("watchIntro", { n: RANK_MIN_TRADES })}</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{watch.map((c, i) => configCard(c, i, "watch"))}</ol>
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
        {/* Ai X Estratégias */}
        <section id="r-bank" className="min-w-0 scroll-mt-32 rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-chrome">🧠 {t("bankTitle")}</h2>
            <NextLink href={`/${locale}/account/strategies`} className="text-xs font-semibold text-brand-accent hover:underline">
              {t("bankOpen")} →
            </NextLink>
          </div>
          {blockNav("bd", bDays, "r-bank")}
          {bankList.length ? (
            <ol className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
              {bankList.map(({ s, lv }, i) => (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl bg-brand-surface-2 px-3 py-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-brand-ink">
                    <span className="mr-1.5 text-brand-accent">#{i + 1}</span>
                    {bankText(s.name, locale)}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-brand-ink-dim">
                    {lv!.n} op · {nf(lv!.winRate, 0)}% · <b className={lv!.pf === null || lv!.pf >= 1 ? "text-brand-accent" : "text-red-300"}>{lv!.pf === null ? "∞" : nf(lv!.pf)}</b>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-brand-ink-dim">{t("bankEmpty")}</p>
          )}
        </section>

        {/* Ai X Signals por método */}
        <section id="r-sig" className="min-w-0 scroll-mt-32 rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-chrome">📡 {t("signalsTitle2")}</h2>
            <NextLink href={`/${locale}/account/signals`} className="text-xs font-semibold text-brand-accent hover:underline">
              {t("signalsOpen")} →
            </NextLink>
          </div>
          {blockNav("sd", sDays, "r-sig")}
          <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-brand-accent">{t("sigByMethod")}</p>
          {methods.length ? (
            <ol className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
              {methods.map((x, i) => (
                <li key={x.method} className="flex items-center justify-between gap-3 rounded-xl bg-brand-surface-2 px-3 py-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-brand-ink">
                    <span className="mr-1.5 text-brand-accent">#{i + 1}</span>
                    {t.has(`me_${x.method}`) ? t(`me_${x.method}`) : x.method}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-brand-ink-dim">
                    {x.n} · {x.n ? Math.round((x.wins / x.n) * 100) : 0}% ·{" "}
                    <b className={x.pips >= 0 ? "text-brand-accent" : "text-red-300"}>
                      {x.pips >= 0 ? "+" : ""}
                      {Math.round(x.pips)} pips
                    </b>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-brand-ink-dim">{t("signalsEmpty")}</p>
          )}
          <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-brand-accent">{t("sigBySymbol")}</p>
          {sigSymbols.length ? (
            <ol className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
              {sigSymbols.map((x, i) => (
                <li key={x.key} className="flex items-center justify-between gap-3 rounded-xl bg-brand-surface-2 px-3 py-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-brand-ink">
                    <span className="mr-1.5 text-brand-accent">#{i + 1}</span>
                    {assetName(canonSymbol(x.symbol ?? ""), locale)}
                    {x.test && <span className="ml-1.5 rounded bg-amber-300/15 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-200">{t("sigTest")}</span>}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-brand-ink-dim">
                    {x.signals} · {Math.round((x.wins / x.signals) * 100)}% ·{" "}
                    <b className={x.pips >= 0 ? "text-brand-accent" : "text-red-300"}>
                      {x.pips >= 0 ? "+" : ""}
                      {Math.round(x.pips)} pips
                    </b>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-brand-ink-dim">{t("signalsEmpty")}</p>
          )}
        </section>
      </div>

      {/* 2026-12-08: Ai X Signals por ativo + método, com "Seguir" na conta do topo */}
      <section id="r-combo" className="scroll-mt-32 rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-chrome">🎯 {t("comboTitle")}</h2>
          {login && <span className="text-[11px] text-brand-ink-dim">{t("comboAccount", { login })}</span>}
        </div>
        <p className="mt-1 text-[11px] text-brand-ink-dim">{t("comboIntro")}</p>
        {blockNav("sd", sDays, "r-combo")}
        {combos.length ? (
          <ol className="mt-3 grid gap-1.5 md:grid-cols-2">
            {combos.map((x, i) => {
              const test = isTestSignal({ market: marketOf(x.symbol ?? ""), method: x.method });
              return (
                <li key={x.key} className="flex items-center gap-2 rounded-xl bg-brand-surface-2 px-3 py-2">
                  <span className="w-5 shrink-0 text-xs font-bold text-brand-accent">#{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-brand-ink">
                      {assetName(canonSymbol(x.symbol ?? ""), locale)} · {t.has(`me_${x.method}`) ? t(`me_${x.method}`) : x.method}
                    </span>
                    <span className="block font-mono text-[10px] text-brand-ink-dim">
                      {x.signals} · {Math.round((x.wins / x.signals) * 100)}% ·{" "}
                      <b className={x.r >= 0 ? "text-brand-accent" : "text-red-300"}>
                        {x.r >= 0 ? "+" : ""}
                        {nf(x.r, 1)}R
                      </b>{" "}
                      · {x.pips >= 0 ? "+" : ""}
                      {Math.round(x.pips)} pips
                    </span>
                  </span>
                  <FollowComboButton login={login} symbol={x.symbol ?? ""} method={x.method ?? ""} following={following(x.symbol ?? "", x.method ?? "")} test={test} />
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-brand-ink-dim">{t("signalsEmpty")}</p>
        )}
      </section>

      {/* pares */}
      <section id="r-pairs" className="scroll-mt-32">
        <h2 className="font-display text-lg font-bold text-chrome">📊 {t("pairsTitle")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("pairsIntro")}</p>
        <div className="max-w-md">{blockNav("pd", pDays, "r-pairs")}</div>
        {pairs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("pairsEmpty")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-brand-hairline">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-brand-surface-2 text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-3 py-2 text-left">{t("pair")}</th>
                  <th className="px-3 py-2 text-right">{t("trades")}</th>
                  <th className="px-3 py-2 text-left">{t("winRate")}</th>
                  <th className="px-3 py-2 text-right">{t("pfShort")}</th>
                  <th className="px-3 py-2 text-right">{t("per001")}</th>
                  <th className="px-3 py-2 text-right">{t("accountsUsing")}</th>
                </tr>
              </thead>
              <tbody>
                {pairs.map((p) => (
                  <tr key={p.symbol} className="border-t border-brand-hairline hover:bg-brand-surface-2/50">
                    <td className="px-3 py-2">
                      <span className="font-semibold text-brand-ink">{assetName(p.symbol, locale)}</span>{" "}
                      {p.ok ? (
                        <span className="ml-1 rounded-full bg-brand-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-accent">{t("approved")}</span>
                      ) : p.n < RANK_MIN_TRADES ? (
                        <span className="ml-1 text-[10px] uppercase text-brand-ink-dim">{t("fewTrades")}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{p.n}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-brand-hairline">
                          <div className={`h-full rounded-full ${p.winRate >= 50 ? "bg-brand-accent" : "bg-amber-300"}`} style={{ width: `${Math.min(100, p.winRate)}%` }} />
                        </div>
                        <span className="font-mono text-xs">{nf(p.winRate, 0)}%</span>
                      </div>
                    </td>
                    <td className={`px-3 py-2 text-right font-mono font-bold ${p.pf === null || p.pf >= 1 ? "text-brand-accent" : "text-red-300"}`}>{pfText(p)}</td>
                    <td className={`px-3 py-2 text-right font-mono ${p.per001 >= 0 ? "text-brand-accent" : "text-red-300"}`}>{money(p.per001)}</td>
                    <td className="px-3 py-2 text-right font-mono">{p.accounts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="text-xs leading-relaxed text-brand-ink-dim">{t("note")}</p>
    </div>
  );
}
