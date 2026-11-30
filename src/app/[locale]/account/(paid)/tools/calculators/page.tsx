import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ToolsTabs } from "@/components/account/tools/ToolsTabs";
import { LotCalculator } from "@/components/tools/LotCalculator";
import { GrowthCalculator } from "@/components/tools/GrowthCalculator";
import { RecoveryCalculator } from "@/components/tools/RecoveryCalculator";
import { chosenAccount, realDailyPace } from "@/lib/account-tools";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ c?: string }> };
export const dynamic = "force-dynamic";

const CALCS = ["lot", "compound", "simple", "recovery"] as const;
type Calc = (typeof CALCS)[number];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.tools" });
  return { title: `${t("tabs.calculators")} · ${t("title")}`, robots: { index: false, follow: false } };
}

// Mesa Pro → Calculadoras: as mesmas do site, já preenchidas com o saldo da conta escolhida e o ritmo real dela nos últimos 30 dias.
export default async function ToolsCalculatorsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { c } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.tools");
  const tc = await getTranslations("Tools.calculators");
  const calc: Calc = CALCS.includes(c as Calc) ? (c as Calc) : "lot";
  const row = await chosenAccount(user.id);
  const balance = Number(row?.stats?.balance ?? 0);
  const monthStart = Number(row?.stats?.balanceMonthStart ?? 0);
  const ccy = row?.stats?.currency || "USD";
  const pace = row && balance > 0 ? await realDailyPace(row.account.login, row.stats?.brokerGmt, balance) : null;
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const down = monthStart > 0 && balance > 0 && balance < monthStart;

  return (
    <div className="flex flex-col">
      <PortalHeader icon="tools" title={t("title")} intro={t("intro")} />
      <ToolsTabs locale={locale} active="calculators" />

      {row && balance > 0 && (
        <div className="mb-5 flex flex-wrap gap-3 rounded-2xl border border-brand-accent/30 bg-brand-accent/5 p-4 text-sm">
          <span className="text-brand-ink-dim">
            {t("calcAccount", { login: row.account.login })} <b className="font-mono text-brand-ink">{nf.format(balance)} {ccy}</b>
          </span>
          {pace && (
            <span className="text-brand-ink-dim">
              {t("calcPace", { days: pace.days, pos: pace.positive })}{" "}
              <b className={`font-mono ${pace.pct >= 0 ? "text-brand-accent" : "text-red-300"}`}>{pf.format(pace.pct)}%</b>
            </span>
          )}
          <span className="w-full text-xs text-brand-ink-dim">{t("calcNote")}</span>
        </div>
      )}

      <nav className="mb-6 flex flex-wrap gap-1 rounded-2xl border border-brand-hairline bg-brand-surface p-1">
        {CALCS.map((k) => (
          <NextLink
            key={k}
            href={`/${locale}/account/tools/calculators${k === "lot" ? "" : `?c=${k}`}`}
            aria-current={k === calc ? "page" : undefined}
            className={`flex-1 whitespace-nowrap rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${k === calc ? "bg-brand-accent text-brand-bg" : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"}`}
          >
            {tc(`items.${k}.tab`)}
          </NextLink>
        ))}
      </nav>

      {calc === "lot" && <LotCalculator initialBalance={balance} />}
      {calc === "compound" && <GrowthCalculator mode="compound" initialPrincipal={balance} initialRate={pace && pace.pct > 0 ? pace.pct : undefined} />}
      {calc === "simple" && <GrowthCalculator mode="simple" initialPrincipal={balance} initialRate={pace && pace.pct > 0 ? pace.pct : undefined} />}
      {calc === "recovery" && <RecoveryCalculator initial={down ? { before: monthStart, after: balance } : undefined} />}
    </div>
  );
}
