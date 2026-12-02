import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { AccountStatsCard, Card, PortalHeader } from "@/components/portal/ui";
import { ConsistencyPanel } from "@/components/portal/Consistency";
import { brokerToday, dailyResultsFor } from "@/lib/consistency";
import { PRODUCT } from "@/lib/plans";
import { isDemoServer } from "@/lib/panel";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal" });
  return { title: t("nav.accounts"), robots: { index: false, follow: false } };
}

export default async function AccountsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal");
  const ta = await getTranslations("Account");
  const { rows } = await loadAccountsWithStats(user.id);
  const daily = await dailyResultsFor(PRODUCT.slug, rows.map((r) => r.account.login));
  // 2026-12-02: resumo da carteira + um cartão por conta com minigráfico de 30 dias
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v: number, cur?: string | null, signed = false) => `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${cur ? ` ${cur}` : ""}`;
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");
  const withStats = rows.filter((r) => r.stats);
  const curs = [...new Set(withStats.map((r) => r.stats!.currency || "USD"))];
  const sum = (k: "balance" | "floating" | "resultToday" | "resultWeek", cur: string) =>
    withStats.filter((r) => (r.stats!.currency || "USD") === cur).reduce((a, r) => a + Number(r.stats![k]), 0);
  const spark = (login: string, today: number, balance: number) => {
    const byDay = new Map((daily.get(login) ?? []).map((x) => [x.d, x.net]));
    const pts: number[] = [];
    let v = balance;
    for (let d = today; d > today - 30; d--) {
      pts.unshift(v);
      v -= byDay.get(d) ?? 0;
    }
    pts.unshift(v);
    const lo = Math.min(...pts), hi = Math.max(...pts);
    const y = (x: number) => 30 - ((x - lo) / (hi - lo || 1)) * 28 - 1;
    return { d: pts.map((x, i) => `${i ? "L" : "M"}${((i / (pts.length - 1)) * 120).toFixed(1)},${y(x).toFixed(1)}`).join(""), up: pts[pts.length - 1] >= pts[0] };
  };

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="accounts" title={t("accounts.title")} intro={t("accounts.intro")}>
        <NextLink href={`/${locale}/account/licenses`} className="text-sm font-semibold text-brand-accent hover:underline">
          {t("accounts.manage")} →
        </NextLink>
      </PortalHeader>
      {withStats.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-brand-accent/30 bg-gradient-to-br from-brand-accent/10 via-brand-surface-2 to-brand-surface p-4 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">{t("accounts.portfolio")}</p>
          {curs.map((cur) => (
            <div key={cur} className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="col-span-2 lg:col-span-1">
                <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("accounts.totalBalance")}</p>
                <p className="font-display text-3xl font-extrabold text-chrome">{money(sum("balance", cur), cur)}</p>
              </div>
              {(
                [
                  ["floating", t("accounts.totalFloating")],
                  ["resultToday", t("accounts.totalToday")],
                  ["resultWeek", t("accounts.totalWeek")],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="rounded-xl bg-brand-bg/40 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{label}</p>
                  <p className={`font-mono text-base font-bold ${tone(sum(k, cur))}`}>{money(sum(k, cur), cur, true)}</p>
                </div>
              ))}
              <div className="rounded-xl bg-brand-bg/40 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{t("accounts.running")}</p>
                <p className="font-mono text-base font-bold text-brand-ink">
                  {rows.filter((r) => r.state === "running").length}/{rows.length}
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {withStats.length > 0 && (
        <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {withStats.map(({ account, stats, state }) => {
            const sp = spark(account.login, brokerToday(stats!.brokerGmt), Number(stats!.balance));
            const demo = isDemoServer(stats!.server);
            return (
              <NextLink
                key={account.id}
                href={`/${locale}/account/accounts/${account.login}`}
                className="spot group flex flex-col gap-2 rounded-2xl border border-brand-hairline bg-brand-surface p-4 transition hover:border-brand-accent/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-mono text-sm font-bold text-brand-ink">
                      <span className={`h-2 w-2 rounded-full ${state === "running" ? "bg-brand-accent" : "bg-amber-300"}`} aria-hidden />
                      {account.login}
                      <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${demo ? "bg-amber-300/15 text-amber-200" : "bg-brand-accent/15 text-brand-accent"}`}>
                        {demo ? t("switcher.demo") : t("switcher.real")}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-brand-ink-dim">{stats!.company ?? "-"}</p>
                  </div>
                  <svg viewBox="0 0 120 30" className="h-8 w-28 shrink-0" aria-hidden>
                    <path d={sp.d} fill="none" stroke={sp.up ? "var(--color-brand-accent)" : "#f87171"} strokeWidth="1.8" strokeLinejoin="round" />
                  </svg>
                </div>
                <p className="font-display text-2xl font-extrabold text-chrome">{money(Number(stats!.balance), stats!.currency)}</p>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-brand-ink-dim">
                    {t("accounts.today")} <b className={`font-mono ${tone(Number(stats!.resultToday))}`}>{money(Number(stats!.resultToday), null, true)}</b>
                  </span>
                  <span className="text-brand-ink-dim">
                    {t("accounts.open", { n: stats!.openOrders })} · <span className="font-semibold text-brand-accent group-hover:underline">{t("robot.configure")} →</span>
                  </span>
                </div>
              </NextLink>
            );
          })}
        </div>
      )}

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm text-brand-ink-dim">{t("accounts.empty")}</p>
        </Card>
      ) : (
        rows.map(({ account, license, stats, state }) => (
          <AccountStatsCard
            key={account.id}
            defaultOpen={rows.length === 1}
            login={account.login}
            planLabel={ta(`plan.${license.plan}`)}
            state={state}
            stats={stats}
            lastCheckAt={account.lastCheckAt}
            configureHref={`/${locale}/account/accounts/${account.login}`}
            configureLabel={t("robot.configure")}
          >
            {stats && <ConsistencyPanel days={daily.get(account.login) ?? []} today={brokerToday(stats.brokerGmt)} currency={stats.currency} />}
          </AccountStatsCard>
        ))
      )}
      <p className="text-xs leading-relaxed text-brand-ink-dim">{t("stats.note")}</p>
    </div>
  );
}
