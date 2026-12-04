import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DAY_MS, loadAccountsWithStats, loadOrders, paidAccess, requireCustomer } from "@/lib/portal";
import { ProLocked } from "@/components/account/ProLocked";
import { PRODUCT } from "@/lib/plans";
import { Card, CardTitle, PortalHeader, StateBadge, resultTone } from "@/components/portal/ui";
import { plansFor } from "@/lib/plan";
import { db, schema } from "@/lib/db";
import { inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PERIOD_KEYS, accountSummary, dashboardExtra, liveData, type PeriodKey } from "@/lib/dashboard";
import { DASH_PERIOD_COOKIE, PANEL_SLOT_COOKIE, slotFromCookie } from "@/lib/ui-prefs";
import { symbolLabel } from "@/lib/robot-options";
import { remoteState } from "@/lib/remote";
import { DashboardHero } from "@/components/portal/DashboardHero";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Account" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const link = "text-sm font-semibold text-brand-accent hover:underline";

export default async function AccountOverview({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal");
  const base = `/${locale}/account`;

  // Sem licença ativa (2026-11-30): a Visão geral vira o caminho da compra - pedido aguardando pagamento + o que o painel libera.
  const access = await paidAccess(user);
  if (!access.paid) {
    const pendingOrders = (await loadOrders(user.id)).filter((o) => o.status === "pending");
    const first = user.name?.split(" ")[0];
    return (
      <div className="flex flex-col gap-5">
        {first && <p className="text-sm text-brand-ink-dim">{t("overview.title", { name: first })}</p>}
        {pendingOrders.map((o) => (
          <NextLink
            key={o.id}
            href={`${base}/orders`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-5 py-4 text-sm text-amber-100 transition hover:border-amber-300"
          >
            <span>
              ⏳ {t("locked.pending", { code: o.code, amount: `$${Number(o.payAmount ?? o.amountUsd).toFixed(2)}` })}
            </span>
            <span className="font-semibold text-amber-200">{t("locked.pendingCta")} →</span>
          </NextLink>
        ))}
        <ProLocked locale={locale} hadLicense={access.had} />
      </div>
    );
  }
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v: string | number, cur?: string | null, signed = false) => {
    const n = Number(v);
    return `${n < 0 ? "-" : signed && n > 0 ? "+" : ""}${nf.format(Math.abs(n))}${cur ? ` ${cur}` : ""}`;
  };

  const [{ licenses, rows }, orders, jar] = await Promise.all([loadAccountsWithStats(user.id), loadOrders(user.id), cookies()]);
  // destaque do topo: a conta escolhida no seletor
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const heroRow = rows.find((r) => r.account.login === chosen) ?? rows[0];
  const [heroSummary, heroLive, heroRemote, heroExtra] = heroRow
    ? await Promise.all([
        accountSummary(PRODUCT.slug, heroRow.account.login, heroRow.stats),
        liveData(PRODUCT.slug, heroRow.account.login),
        remoteState(PRODUCT.slug, heroRow.account.login),
        dashboardExtra(PRODUCT.slug, heroRow.account.login, heroRow.stats),
      ])
    : [null, null, null, null];
  const now = new Date().getTime();
  const active = licenses.filter((l) => !l.expiresAt || l.expiresAt.getTime() > now).filter((l) => l.status === "active");
  const nextExpiry = active
    .map((l) => l.expiresAt)
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const running = rows.filter((r) => r.state === "running").length;
  // Assistente: contas com plano ativo mostram o painel "Hoje"; as outras, o convite pra começar
  const plans = await plansFor(
    PRODUCT.slug,
    rows.map((r) => r.account.login)
  );
  // 2026-12-03: Ai X Signals de cada conta (coluna nova na tabela de contas)
  const sigRows = rows.length
    ? await db()
        .select({ login: schema.signalSettings.login, active: schema.signalSettings.active, v: schema.signalSettings.connVersion, seen: schema.signalSettings.lastSeenAt })
        .from(schema.signalSettings)
        .where(inArray(schema.signalSettings.login, rows.map((r) => r.account.login)))
    : [];
  const sigOf = new Map(sigRows.map((x) => [x.login, x]));
  const unplanned = rows.filter((r) => plans.get(r.account.login)?.status !== "active");
  const inProgress = unplanned.find((r) => plans.has(r.account.login));
  const startLogin = (inProgress ?? unplanned[0])?.account.login;
  const pending = orders.filter((o) => o.status === "pending");

  // Alertas: o que o cliente precisa fazer agora.
  const alerts: { tone: "warn" | "bad" | "info"; text: string; href: string; cta: string }[] = [];
  for (const l of licenses) {
    if (l.status === "suspended" || !l.expiresAt) continue;
    const days = Math.ceil((l.expiresAt.getTime() - now) / DAY_MS);
    if (days <= 0) alerts.push({ tone: "bad", text: t("overview.alerts.expired", { date: date.format(l.expiresAt) }), href: `${base}/licenses`, cta: t("overview.actions.renew") });
    else if (days <= 5) alerts.push({ tone: "warn", text: t("overview.alerts.expiring", { days, date: date.format(l.expiresAt) }), href: `${base}/licenses`, cta: t("overview.actions.renew") });
  }
  for (const o of pending) alerts.push({ tone: "warn", text: t("overview.alerts.pending", { code: o.code }), href: `${base}/orders`, cta: t("overview.actions.pay") });
  for (const r of rows.filter((r) => r.state === "autotradingOff"))
    alerts.push({ tone: "warn", text: t("overview.alerts.autotradingOff", { login: r.account.login }), href: `${base}/guide`, cta: t("overview.actions.guide") });
  for (const r of rows.filter((r) => r.state === "inactive" && r.licenseState === "active"))
    alerts.push({ tone: "bad", text: t("overview.alerts.inactive", { login: r.account.login }), href: `${base}/accounts`, cta: t("overview.actions.seeAccounts") });
  if (rows.length && rows.every((r) => r.state === "waiting"))
    alerts.push({ tone: "info", text: t("overview.alerts.waiting"), href: `${base}/downloads`, cta: t("overview.actions.download") });
  const freeSlots = active.reduce((sum, l) => sum + l.maxAccounts - rows.filter((r) => r.license.id === l.id).length, 0);

  const ALERT_STYLE = {
    bad: "border-red-400/40 bg-red-500/10",
    warn: "border-amber-400/40 bg-amber-400/10",
    info: "border-brand-accent/30 bg-brand-accent/5",
  } as const;

  // 2026-12-03 (Alesson): os 4 cartões de desempenho e os 4 da conta viram um bloco só, com ícone e explicação
  const sm = heroSummary;
  const heroCur = heroRow?.stats?.currency ?? null;
  const tiles: { icon: string; label: string; value: string; hint: string; tone?: string }[] = [
    { icon: "🎯", label: t("insights.stats.winRate"), value: sm?.trades ? `${Math.round(sm.winRate * 100)}%` : "-", hint: t("insights.stats.trades", { n: sm?.trades ?? 0 }) },
    {
      icon: "⚖️",
      label: t("insights.stats.profitFactor"),
      value: sm?.trades ? (sm.profitFactor == null ? "∞" : nf.format(sm.profitFactor)) : "-",
      hint: t("insights.stats.profitFactorHint"),
      tone: sm?.trades && sm.profitFactor != null ? (sm.profitFactor >= 1 ? "text-brand-accent" : "text-red-300") : undefined,
    },
    { icon: "📅", label: t("insights.stats.positiveDays"), value: sm?.days ? `${sm.positiveDays}/${sm.days}` : "-", hint: t("insights.stats.positiveDaysHint") },
    { icon: "🏆", label: t("insights.stats.bestPair"), value: sm?.bestPair ? symbolLabel(sm.bestPair.symbol) : "-", hint: sm?.bestPair ? money(sm.bestPair.net, heroCur, true) : t("insights.stats.none") },
    { icon: "🔑", label: t("overview.kpis.activeLicenses"), value: String(active.length), hint: t("overview.kpis.licensesHint") },
    { icon: "💻", label: t("overview.kpis.accounts"), value: String(rows.length), hint: freeSlots > 0 ? t("overview.kpis.slotsHint", { n: freeSlots }) : t("overview.kpis.noSlotsHint") },
    { icon: "🟢", label: t("overview.kpis.running"), value: `${running}/${rows.length}`, hint: t("overview.kpis.runningHint"), tone: running ? "text-brand-accent" : undefined },
    {
      icon: "⏳",
      label: t("overview.kpis.nextExpiry"),
      value: nextExpiry ? date.format(nextExpiry) : active.length ? t("overview.kpis.lifetime") : "-",
      hint: t("overview.kpis.expiryHint"),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="dashboard" title={t("overview.titleNoName")} intro={user.name ? `${t("overview.title", { name: user.name.split(" ")[0] })} ${t("overview.intro", { product: PRODUCT.name })}` : t("overview.intro", { product: PRODUCT.name })} />

      {/* 2026-12-04: licença ativa e NENHUMA conta MT4 (cliente antigo recém-cadastrado, licença criada pelo admin) - pede as contas logo no 1º acesso */}
      {active.length > 0 && rows.length === 0 && (
        <section className="rounded-2xl border border-brand-accent/50 bg-gradient-to-br from-brand-accent/15 to-brand-surface p-5">
          <p className="font-display text-lg font-extrabold text-chrome">💻 {t("overview.firstAccounts.title")}</p>
          <p className="mt-1 text-sm text-brand-ink">{t("overview.firstAccounts.body", { n: freeSlots })}</p>
          <NextLink href={`${base}/licenses`} className="mt-3 inline-flex rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg">
            {t("overview.firstAccounts.cta")} →
          </NextLink>
        </section>
      )}

      {freeSlots > 0 && rows.length > 0 && (
        <NextLink
          href={`${base}/licenses`}
          className="-mt-3 inline-flex max-w-max items-center gap-2 self-end rounded-full border border-brand-accent/30 bg-brand-accent/5 px-3.5 py-1.5 text-xs text-brand-ink transition hover:border-brand-accent/60"
        >
          💻 {t("overview.alerts.emptySlot", { count: freeSlots })} <span className="font-semibold text-brand-accent">{t("overview.actions.addAccount")} →</span>
        </NextLink>
      )}

      {heroRow && heroSummary && heroLive && heroRemote && heroExtra && (
        <DashboardHero
          login={heroRow.account.login}
          state={heroRow.state}
          stats={heroRow.stats}
          summary={heroSummary}
          positions={heroLive.positions}
          liveComments={heroLive.liveComments}
          lastReview={heroLive.lastReview}
          lastResult={heroLive.lastResult}
          roomHref={`${base}/room`}
          remote={heroRemote}
          extra={heroExtra}
          period={(PERIOD_KEYS as string[]).includes(jar.get(DASH_PERIOD_COOKIE)?.value ?? "") ? (jar.get(DASH_PERIOD_COOKIE)!.value as PeriodKey) : "24h"}
          tab={slotFromCookie(jar.get(PANEL_SLOT_COOKIE)?.value)}
        />
      )}

      {alerts.length > 0 && (
        <ul className="flex flex-col gap-2">
          {alerts.map((a, i) => (
            <li key={i} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm text-brand-ink ${ALERT_STYLE[a.tone]}`}>
              <span>{a.text}</span>
              <NextLink href={a.href} className={link}>
                {a.cta} →
              </NextLink>
            </li>
          ))}
        </ul>
      )}

      {startLogin && (
        <Card className="border-brand-accent/40">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("overview.plan.kicker")}</p>
              <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("overview.plan.title")}</h2>
              <p className="mt-1 text-sm text-brand-ink-dim">{t("overview.plan.text")}</p>
              <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand-ink">
                {(["account", "mode", "goal", "analyze", "review"] as const).map((k, i) => (
                  <li key={k}>
                    <span className="font-mono text-brand-accent">{i + 1}.</span> {t(`overview.plan.steps.${k}`)}
                  </li>
                ))}
              </ol>
            </div>
            <NextLink
              href={`${base}/start?login=${startLogin}`}
              className="rounded-xl bg-brand-accent px-5 py-3 text-sm font-bold text-brand-bg transition hover:brightness-110"
            >
              {inProgress ? t("overview.plan.continue") : t("overview.plan.start")} →
            </NextLink>
          </div>
        </Card>
      )}

      {heroRow && (
        <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((k) => (
            <div key={k.label} className="panel-card flex items-start gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-accent/10 text-lg" aria-hidden>
                {k.icon}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{k.label}</p>
                <p className={`truncate font-display text-xl font-extrabold ${k.tone ?? "text-chrome"}`}>{k.value}</p>
                <p className="text-[11px] leading-snug text-brand-ink-dim">{k.hint}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {licenses.length === 0 ? (
        <Card className="text-center">
          <p className="text-sm text-brand-ink-dim">{t("overview.noLicense")}</p>
          <NextLink href={`/${locale}/products`} className={`${link} mt-4 inline-block`}>
            {t("overview.actions.seePlans")} →
          </NextLink>
          <p className="mt-5 border-t border-brand-hairline pt-4 text-xs text-brand-ink-dim">
            {t("overview.oldClient")}{" "}
            <NextLink href={`/${locale}/claim`} className="font-semibold text-brand-accent hover:underline">
              {t("overview.oldClientCta")} →
            </NextLink>
          </p>
        </Card>
      ) : (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("overview.accountsTitle")}</CardTitle>
            <NextLink href={`${base}/accounts`} className="mb-4 text-xs font-semibold text-brand-accent hover:underline">
              {t("overview.seeAll")} →
            </NextLink>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">{t("accounts.empty")}</p>
          ) : (
            <div className="-mx-5 overflow-x-auto px-5">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-brand-ink-dim">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">{t("overview.table.account")}</th>
                    <th className="pb-2 pr-3 font-medium">{t("overview.table.status")}</th>
                    <th className="pb-2 pr-3 font-medium">{t("overview.table.robot")}</th>
                    <th className="pb-2 pr-3 font-medium">Ai X Signals</th>
                    <th className="pb-2 pr-3 text-right font-medium">{t("overview.table.balance")}</th>
                    <th className="pb-2 pr-3 text-right font-medium">{t("overview.table.floating")}</th>
                    <th className="pb-2 text-right font-medium">{t("overview.table.today")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ account, stats, state }) => {
                    const sg = sigOf.get(account.login);
                    const sgOn = Boolean(sg?.active && sg.seen && now - sg.seen.getTime() < 120_000);
                    return (
                    <tr key={account.id} className={`border-t border-brand-hairline ${account.login === heroRow?.account.login ? "bg-brand-accent/5" : ""}`}>
                      <td className="py-2.5 pr-3">
                        <NextLink href={`${base}/accounts/${account.login}`} className="font-mono font-semibold text-brand-ink hover:text-brand-accent">
                          {account.login}
                        </NextLink>
                        <p className="text-[11px] text-brand-ink-dim">{stats?.company ?? "-"}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <StateBadge state={state} />
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-brand-ink">{stats?.eaVersion ? (stats.eaVersion.match(/v[\d.]+/)?.[0] ?? "-") : "-"}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {!sg ? (
                          <span className="text-brand-ink-dim">-</span>
                        ) : (
                          <span className={sgOn ? "text-sky-300" : sg.active ? "text-amber-200" : "text-brand-ink-dim"}>
                            {sgOn ? "📡 " : ""}
                            {sgOn ? t("overview.table.sigOn") : sg.active ? t("overview.table.sigOff") : t("overview.table.sigDisabled")}
                            {sg.v ? ` · ${sg.v}` : ""}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-brand-ink">{stats ? money(stats.balance, stats.currency) : "-"}</td>
                      <td className={`py-2.5 pr-3 text-right font-mono ${stats ? resultTone(stats.floating) : ""}`}>
                        {stats ? `${money(stats.floating, null, true)} (${stats.openOrders})` : "-"}
                      </td>
                      <td className={`py-2.5 text-right font-mono ${stats ? resultTone(stats.resultToday) : ""}`}>
                        {stats ? money(stats.resultToday, null, true) : "-"}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

    </div>
  );
}
