import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isTestSignal } from "@/lib/signal-options";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { StartSignalsNotice } from "@/components/portal/StartSignalsNotice";
import { PortalHeader } from "@/components/portal/ui";
import { db, schema } from "@/lib/db";
import { MARKETS, connectorResults, getSignalDefaults, listSignals, periodStarts, signalBreakdown, signalReport, type BreakRow, type ConnectorResult, type Report } from "@/lib/signals";
import { SignalSettingsForm } from "@/components/portal/SignalSettingsForm";
import { SignalList } from "@/components/portal/SignalList";
import { ICON_MARKET, TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { auditSummary, signalAudit, type SignalAudit } from "@/lib/signal-audit";
import { SignalAuditChip } from "@/components/portal/SignalAuditChip";
import { StatusDot } from "@/components/portal/AccountStatusCard";
import { SignalPlans } from "@/components/portal/SignalPlans";
import { fmtScore, fromPips, unitSuffix } from "@/lib/score-unit";
import { getScoreUnit } from "@/lib/signals";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ m?: string; login?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.signals" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const pick = (l: { pt: string; en: string; es: string } | null | undefined, locale: string) =>
  l ? (locale === "pt" || locale === "en" || locale === "es" ? l[locale] : l.en) || l.pt : "";

// Ai X Signals (2026-12-01): sala de sinais (entrada, stop, TP1 a TP5 + análise, relatório em pips) e o Ai X Connector.
export default async function SignalsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { m, login: qLogin } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.signals");
  const tv = await getTranslations("Portal.virtual");
  const per = periodStarts();
  const nowMs = new Date().getTime();
  const [{ rows }, jar, list, yesterday, day, week, month, brk] = await Promise.all([
    loadAccountsWithStats(user.id),
    cookies(),
    listSignals(80),
    signalReport(new Date(per.day.getTime() - 86400_000), per.day),
    signalReport(per.day),
    signalReport(per.week),
    signalReport(per.month),
    signalBreakdown(30),
  ]);
  const logins = rows.map((r) => r.account.login);
  const chosen = qLogin && logins.includes(qLogin) ? qLogin : jar.get(ACCOUNT_COOKIE)?.value;
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  const settings = logins.length ? await db().select().from(schema.signalSettings).where(inArray(schema.signalSettings.login, logins)) : [];
  // resultado REAL do Connector em cada conta que tem ele configurado (2026-12-02)
  const [results, signalDefaults] = await Promise.all([
    Promise.all(settings.map(async (x) => ({ login: x.login, r: await connectorResults(x.login) }))),
    getSignalDefaults(), // 2026-12-03: conta ainda sem configuração abre com os padrões do admin
  ]);
  const money = (c: ConnectorResult) =>
    `${c.profit >= 0 ? "+" : ""}${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(c.profit)}${c.currency ? ` ${c.currency}` : ""}`;
  const [connector] = await db()
    .select({ id: schema.productVersions.id, version: schema.productVersions.version })
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, "pulse-connector"), eq(schema.productVersions.isCurrent, true)))
    .orderBy(desc(schema.productVersions.createdAt))
    .limit(1);
  const lang = ["pt", "en", "es"].includes(locale) ? locale : "en";
  const market = (MARKETS as readonly string[]).includes(m ?? "") ? m : null;
  const shown = list.filter((s) => !market || s.market === market);
  const unit = await getScoreUnit();
  const nf = (n: number, d = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  // 2026-12-08 (pente fino): o que cada sinal fez NESTA conta (entrou + resultado, ou o motivo de não entrar)
  const ta = await getTranslations("Portal.audit");
  const todayList = list.filter((x) => x.createdAt >= per.day);
  const auditAll: Map<number, SignalAudit> = login ? ((await signalAudit([login], [...new Map([...shown.slice(0, 80), ...todayList].map((x) => [x.id, x])).values()])).get(login) ?? new Map()) : new Map();
  const audit = auditAll;
  const mine = login ? settings.find((x) => x.login === login) : undefined;
  const mineOnline = Boolean(mine?.active && mine.lastSeenAt && mine.lastSeenAt.getTime() > nowMs - 120_000);
  const todayMap = new Map<number, SignalAudit>();
  for (const x of todayList) {
    const a = auditAll.get(x.id);
    if (a) todayMap.set(x.id, a);
  }
  const sumToday = auditSummary(todayMap);
  const mineRes = results.find((x) => x.login === login)?.r;
  const px = (v: string | null, d: number) => (v == null ? "-" : Number(v).toFixed(d));
  const when = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const repCard = (label: string, r: Report) => (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-accent">{label}</p>
      <p className={`font-display text-2xl font-bold ${r.net > 0 ? "text-brand-accent" : r.net < 0 ? "text-red-300" : "text-brand-ink"}`}>
        {fmtScore(r.net, r.unit, locale).replace(/ ?(pips|pts|R)$/, "")} <span className="text-sm font-semibold">{r.unit === "usd" ? "" : unitSuffix(r.unit)}</span>
      </p>
      <p className="text-xs text-brand-ink-dim">
        <span className="text-brand-accent">{fmtScore(r.won, r.unit, locale)}</span> · <span className="text-red-300">{fmtScore(-r.lost, r.unit, locale)}</span> · {t("repSignals", { n: r.signals })}
      </p>
      {r.closed > 0 && (
        <p className="text-xs text-brand-ink" title={t("repRealHint")}>
          {t("repReal")}{" "}
          <b className={`font-mono ${r.real > 0 ? "text-brand-accent" : r.real < 0 ? "text-red-300" : "text-brand-ink"}`}>
            {fmtScore(r.real, r.unit, locale)}
          </b>
        </p>
      )}
      <p className="text-[11px] text-brand-ink-dim">
        {r.closed ? t("repWin", { pct: Math.round((r.wins / r.closed) * 100) }) : t("repNone")} · TP1 {r.tp1} · TP2 {r.tp2} · TP3 {r.tp3} · TP4 {r.tp4} · TP5 {r.tp5}
      </p>
      {r.test.signals + r.test.closed > 0 && (
        <p className="text-[10px] text-amber-200/80" title={ta("testHint")}>
          🧪 {ta("testLine", { n: r.test.signals, pips: fmtScore(r.test.net, r.unit, locale) })}
        </p>
      )}
    </div>
  );

  const statusChip = (st: string) => {
    const map: Record<string, string> = {
      open: "bg-sky-400/15 text-sky-300",
      tp1: "bg-brand-accent/20 text-brand-accent",
      tp2: "bg-brand-accent/25 text-brand-accent",
      tp3: "bg-brand-accent/35 text-brand-accent",
      tp4: "bg-brand-accent/45 text-brand-ink",
      tp5: "bg-brand-accent text-brand-bg",
      be: "bg-brand-accent/15 text-brand-accent",
      sl: "bg-red-500/20 text-red-300",
      closed: "bg-brand-surface-2 text-brand-ink",
      cancelled: "bg-brand-surface-2 text-brand-ink-dim",
    };
    return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${map[st] ?? map.closed}`}>{t(`st_${st}`)}</span>;
  };

  // 2026-12-14 planos: quantos sinais por dia a conta escolhida recebe (-1 = sala completa)
  const tierNowS = login ? await (await import("@/lib/signals")).loginTier(login) : null;
  const capNow = tierNowS ? (await import("@/lib/plans")).TIERS[tierNowS].signalsDay : -1;

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="room" title={t("title")} intro={t("intro")} />
      {capNow >= 0 && (
        <StartSignalsNotice locale={locale} title={t("capTitle", { n: capNow })} body={t(tierNowS === "free" ? "capBodyFree" : "capBody")} cta={t("startCta")} />
      )}

      {/* atalhos (2026-12-05): grade de quadrados, parada no lugar (a barra flutuante que rolava de lado saiu - pedido do Alesson) */}
      <nav className="grid grid-cols-3 gap-1.5 sm:grid-cols-6" aria-label={t("title")}>
        {/* 2026-12-07: passo a passo pra ligar a sala (conta → como seguir → Connector) */}
        <NextLink href={`/${locale}/account/signals/start`} className={`${tileClass(true)} ring-1 ring-brand-accent/50`}>
          <TileBody icon="🚀" label={t("navStart")} sub={t("navStartSub")} />
        </NextLink>
        {[
          ["#resultados", "📊", t("navResults")],
          ["#ranking", "🏆", t("navRanking")],
          ["#lista", "📋", t("navSignals")],
        ].map(([href, icon, label]) => (
          <a key={href} href={href} className={tileClass(false)}>
            <TileBody icon={icon} label={label} />
          </a>
        ))}
        {/* 2026-12-05: conta virtual (a sala operando no servidor, sem MT4) */}
        <NextLink href={`/${locale}/account/signals/virtual`} className={`${tileClass(true, "sky")} ring-1 ring-sky-400/40`}>
          <TileBody icon="☁️" label={tv("title")} sub={tv("tileSub")} />
        </NextLink>
        <a href="#connector" className={tileClass(false)}>
          <TileBody icon="⚙️" label={t("navSetup")} />
        </a>
      </nav>

      {login && (
        <section id="nesta-conta" className="scroll-mt-32 rounded-2xl border border-sky-400/40 bg-gradient-to-br from-sky-400/[0.07] to-brand-surface p-4 sm:p-5">
          {logins.length > 1 && (
            <nav className={`mb-3 ${tileGrid(Math.max(3, Math.min(logins.length, 5)) as 3 | 4 | 5, 3)}`} aria-label={ta("pickAccount")}>
              {logins.map((lg) => (
                <NextLink key={lg} href={`/${locale}/account/signals?login=${lg}#nesta-conta`} scroll={false} aria-current={lg === login ? "page" : undefined} className={tileClass(lg === login, "sky", true)}>
                  <TileBody icon="💻" label={lg} />
                </NextLink>
              ))}
            </nav>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-display text-base font-bold text-brand-ink">
              <StatusDot tone={mineOnline ? "on" : mine?.active ? "warn" : "off"} />
              {mineOnline ? ta("hdrOn") : mine?.active ? ta("hdrWait") : ta("hdrOff")} <span className="font-mono text-sm text-brand-ink-dim">{login}</span>
            </p>
            <NextLink href={`/${locale}/account/signals/start?login=${login}`} className="rounded-lg border border-brand-hairline px-3 py-1.5 text-xs font-bold text-brand-ink hover:border-brand-accent/60">
              {mine?.active ? ta("adjust") : ta("activate")} →
            </NextLink>
          </div>
          {mine?.active && (
            <p className="mt-2 text-xs leading-relaxed text-brand-ink">
              {ta("follows")} <b>{mine.markets.map((k) => t(`mk_${k}`)).join(" · ")}</b>
              {" · "}
              {Number(mine.riskPct) > 0 ? ta("risk", { v: nf(Number(mine.riskPct), 2) }) : ta("lot", { v: nf(Number(mine.fixedLot), 2) })}
              {" · "}
              {ta(mine.mode.startsWith("tp") ? "modeTp" : mine.mode.startsWith("partial") ? "modePartial" : "modeSplit", { n: mine.mode.replace(/\D/g, "").slice(-1) || "3" })}
              {" · "}
              {ta("maxOpen", { n: mine.maxOpen })}
              {mine.connVersion ? ` · Connector ${mine.connVersion}` : ""}
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [ta("sumSignals"), String(todayList.filter((x) => !isTestSignal(x)).length), ""],
              [ta("sumEntered"), String(sumToday.entered), sumToday.entered ? "text-brand-accent" : ""],
              [ta("sumSkipped"), String(sumToday.skipped), sumToday.skipped ? "text-amber-200" : ""],
              [ta("sumTest"), String(sumToday.test), ""],
            ].map(([k, v, c]) => (
              <div key={k} className="rounded-xl bg-brand-bg/40 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{k}</p>
                <p className={`font-display text-xl font-extrabold ${c || "text-brand-ink"}`}>{v}</p>
              </div>
            ))}
          </div>
          {mineRes && <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-accent">{ta("realTitle")}</p>}
          {mineRes && (
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {([
                [t("today"), mineRes.day],
                [t("week"), mineRes.week],
                [t("month"), mineRes.month],
              ] as const).map(([label, c]) => (
                <div key={label} className="min-w-0 rounded-xl bg-brand-bg/40 px-3 py-2">
                  <p className="truncate text-[10px] uppercase tracking-wide text-brand-ink-dim">{label}</p>
                  <p className={`truncate font-mono text-[13px] font-bold sm:text-sm ${c.trades === 0 ? "text-brand-ink-dim" : c.profit >= 0 ? "text-brand-accent" : "text-red-300"}`}>{c.trades === 0 ? "-" : money(c)}</p>
                  <p className="text-[10px] text-brand-ink-dim">{t("resLine", { n: c.trades, w: c.wins })}</p>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] leading-relaxed text-brand-ink-dim">{ta("why")}</p>
        </section>
      )}

      {/* 2026-12-09: planos armados (motor 1.8) - "se perder o nível e confirmar no pullback, entramos" */}
      <SignalPlans locale={locale} />

      <section id="resultados" className="grid scroll-mt-32 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {repCard(t("yesterday"), yesterday)}
        {repCard(t("today"), day)}
        {repCard(t("week"), week)}
        {repCard(t("month"), month)}
      </section>

      {/* ranking (2026-12-05): o que rende mais nos últimos 30 dias */}
      <section id="ranking" className="scroll-mt-32 rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold text-chrome">🏆 {t("rankTitle", { d: brk.days })}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("rankHint")}</p>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {([
            [t("rankMethods"), brk.byMethod],
            [t("rankSymbols"), brk.bySymbol],
            [t("rankPairs"), brk.byPair],
          ] as [string, BreakRow[]][]).map(([title, list]) => (
            <div key={title} className="min-w-0">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-brand-accent">{title}</p>
              {list.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-hairline p-3 text-xs text-brand-ink-dim">{t("rankEmpty")}</p>
              ) : (
                <ol className="grid gap-1.5">
                  {list.slice(0, 6).map((r, i) => (
                    <li key={r.key} className="flex items-center justify-between gap-2 rounded-xl border border-brand-hairline bg-brand-bg/40 px-3 py-2">
                      <span className="min-w-0">
                        <span className="mr-1.5 text-xs font-bold text-brand-ink-dim">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}</span>
                        <span className="text-xs font-bold text-brand-ink">
                          {r.symbol ? <span className="font-mono">{r.symbol}</span> : null}
                          {r.symbol && r.method ? " · " : ""}
                          {r.method ? t(`me_${r.method}`) : ""}
                        </span>
                        {r.test && <span className="ml-1.5 rounded bg-amber-300/15 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-200">{t("testBadge")}</span>}
                        <span className="block text-[10px] text-brand-ink-dim">{t("rankLine", { n: r.signals, pct: Math.round((r.wins / r.signals) * 100) })}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`block font-mono text-sm font-bold ${r.r > 0 ? "text-brand-accent" : r.r < 0 ? "text-red-300" : "text-brand-ink"}`}>
                          {r.r >= 0 ? "+" : ""}
                          {nf(r.r)}R
                        </span>
                        <span className="block font-mono text-[10px] text-brand-ink-dim">
                          {r.pips >= 0 ? "+" : ""}
                          {nf(r.pips, 0)} pips
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      </section>

      <nav id="lista" className={`scroll-mt-24 ${tileGrid(7, 4)}`}>
        {[null, ...MARKETS].map((mk) => (
          <NextLink
            key={mk ?? "all"}
            href={`/${locale}/account/signals${mk ? `?m=${mk}` : ""}#lista`}
            scroll={false}
            aria-current={market === mk ? "page" : undefined}
            className={tileClass(market === mk, "accent", true)}
          >
            <TileBody icon={ICON_MARKET[mk ?? "all"]} label={t(`mk_${mk ?? "all"}`)} />
          </NextLink>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("empty")}</p>
      ) : (
        <SignalList first={8} more={t("showMore", { n: Math.max(0, shown.length - 8) })}>
          {shown.map((s) => {
            const buy = s.side === 0;
            const r = s.resultPips == null ? null : fromPips(Number(s.resultPips), s, unit);
            return (
              <li key={s.id} className={`flex min-w-0 flex-col gap-2 rounded-2xl border bg-brand-surface/90 p-4 ${buy ? "border-brand-accent/30" : "border-red-400/30"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 font-display text-base font-bold text-brand-ink">
                    {buy ? "🟢" : "🔴"} {t(buy ? "buy" : "sell")} <span className="font-mono">{s.symbol}</span>
                    {isTestSignal(s) && (
                      <span title={t("testHint")} className="ml-2 rounded bg-amber-300/15 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-amber-200">
                        {t("testBadge")}
                      </span>
                    )}
                  </p>
                  {statusChip(s.status)}
                </div>
                <p className="text-[11px] text-brand-ink-dim">
                  #{s.id} · {when.format(s.createdAt)} · {s.method ? t(`me_${s.method}`) : ""} {s.timeframe ? `· ${s.timeframe}` : ""}
                </p>
                <dl className={`grid gap-1.5 text-center text-[11px] ${s.tp5 ? "grid-cols-4 sm:grid-cols-7" : s.tp4 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-5"}`}>
                  {[
                    [t("entry"), px(s.entry, s.digits), ""],
                    ["SL", px(s.sl, s.digits), s.status === "sl" ? "text-red-300" : ""],
                    ["TP1", px(s.tp1, s.digits), s.tp1At ? "text-brand-accent" : ""],
                    ["TP2", px(s.tp2, s.digits), s.tp2At ? "text-brand-accent" : ""],
                    ["TP3", px(s.tp3, s.digits), s.tp3At ? "text-brand-accent" : ""],
                    ...(s.tp4 ? [["TP4", px(s.tp4, s.digits), s.tp4At ? "text-brand-accent" : ""]] : []),
                    ...(s.tp5 ? [["TP5", px(s.tp5, s.digits), s.tp5At ? "text-brand-accent" : ""]] : []),
                  ].map(([k, v, c]) => (
                    <div key={k} className="min-w-0 rounded-lg bg-brand-surface-2 px-0.5 py-1.5">
                      <dt className="text-[10px] uppercase text-brand-ink-dim">
                        {k}
                        {c === "text-brand-accent" ? " ✓" : ""}
                      </dt>
                      <dd className={`truncate font-mono font-semibold ${c || "text-brand-ink"}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
                {r != null && (
                  <p className={`text-sm font-bold ${r > 0 ? "text-brand-accent" : r < 0 ? "text-red-300" : "text-brand-ink"}`}>
                    {fmtScore(r, unit, locale)}
                  </p>
                )}
                {login && <SignalAuditChip a={audit.get(s.id)} locale={locale} />}
                {s.analysis && (
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold text-brand-accent">{t("analysis")}</summary>
                    <p className="mt-1 text-xs leading-relaxed text-brand-ink">{pick(s.analysis, locale)}</p>
                  </details>
                )}
              </li>
            );
          })}
        </SignalList>
      )}

      <section id="connector" className="scroll-mt-32 glow-border flex flex-col gap-4 rounded-2xl bg-brand-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-chrome">🔌 {t("connectorTitle")}</h2>
            <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t("connectorText")}</p>
            <NextLink href={`/${locale}/account/signals/start`} className="mt-2 inline-block text-xs font-bold text-brand-accent hover:underline">
              🚀 {t("startLink")} →
            </NextLink>
          </div>
          {connector && (
            <a href={`/api/download/${connector.id}?lang=${lang}`} className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-center text-sm font-bold text-brand-bg hover:brightness-110">
              ⬇ {t("download", { v: connector.version })}
            </a>
          )}
        </div>
        <details className="rounded-xl bg-brand-bg/40 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-brand-accent">{t("howTitle")}</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-brand-ink">
            <li>{t("step1")}</li>
            <li>{t("step2")}</li>
            <li>{t("step3")}</li>
            <li>{t("step4")}</li>
          </ol>
        </details>
        {results.length > 0 && (
          <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
            <p className="text-xs font-semibold text-brand-ink">{t("resTitle")}</p>
            <div className="mt-2 grid gap-2">
              {results.map(({ login: lg, r }) => (
                <div key={lg} className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr_1fr_1fr] sm:items-center">
                  <span className="font-mono text-xs text-brand-ink-dim">{lg}</span>
                  {r.month.trades === 0 ? (
                    <span className="text-xs text-brand-ink-dim sm:col-span-3">{t("resNone")}</span>
                  ) : (
                    ([
                      [t("today"), r.day],
                      [t("week"), r.week],
                      [t("month"), r.month],
                    ] as const).map(([label, c]) => (
                      <div key={label} className="rounded-lg bg-brand-surface-2 px-3 py-1.5">
                        <p className="text-[10px] uppercase text-brand-ink-dim">{label}</p>
                        <p className={`font-mono text-sm font-bold ${c.profit >= 0 ? "text-brand-accent" : "text-red-300"}`}>{money(c)}</p>
                        <p className="text-[10px] text-brand-ink-dim">{t("resLine", { n: c.trades, w: c.wins })}</p>
                      </div>
                    ))
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {login ? (
          <SignalSettingsForm
            accounts={logins}
            initialLogin={login}
            defaults={signalDefaults}
            symbolOptions={[...new Map(list.map((s) => [s.symbol, { symbol: s.symbol, market: s.market }])).values()].sort((a, b) => a.market.localeCompare(b.market) || a.symbol.localeCompare(b.symbol))}
            saved={settings.map((x) => ({
              login: x.login,
              active: x.active,
              mode: x.mode,
              breakEven: x.breakEven,
              riskPct: Number(x.riskPct),
              fixedLot: Number(x.fixedLot),
              markets: x.markets,
              maxOpen: x.maxOpen,
              maxDelayMin: x.maxDelayMin,
              newsFilter: x.newsFilter,
              newsMedium: x.newsMedium,
              newsBefore: x.newsBefore,
              newsAfter: x.newsAfter,
              trail: x.trail,
              trailMode: x.trailMode,
              maxRiskPct: Number(x.maxRiskPct),
              currencyGuard: x.currencyGuard,
              dailyLossPct: Number(x.dailyLossPct),
              dailyGoalPct: Number(x.dailyGoalPct),
              cbLosses: x.cbLosses,
              cbMinutes: x.cbMinutes,
              maxSpreadPct: x.maxSpreadPct,
              weekendClose: x.weekendClose,
              avoidRollover: x.avoidRollover,
              maxHoldHours: x.maxHoldHours,
              partialPct: x.partialPct,
              methods: x.methods,
              symbols: x.symbols,
              online: Boolean(x.lastSeenAt && x.lastSeenAt.getTime() > nowMs - 120_000),
            }))}
          />
        ) : (
          <p className="text-xs text-amber-200">{t("noAccount")}</p>
        )}
      </section>
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("footer")}</p>
    </div>
  );
}
