import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ToolsTabs } from "@/components/account/tools/ToolsTabs";
import { RobotSchedule } from "@/components/account/tools/RobotSchedule";
import { MarketSessions } from "@/components/tools/MarketSessions";
import { chosenAccount, robotConfig } from "@/lib/account-tools";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.tools" });
  return { title: `${t("tabs.sessions")} · ${t("title")}`, robots: { index: false, follow: false } };
}

// Mesa Pro → Sessões: o relógio das sessões do site + o horário e os dias em que o robô da conta escolhida opera.
export default async function ToolsSessionsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.tools");
  const row = await chosenAccount(user.id);
  const cfg = row ? await robotConfig(row.account.login) : null;
  return (
    <div className="flex flex-col">
      <PortalHeader icon="tools" title={t("title")} intro={t("intro")} />
      <ToolsTabs locale={locale} active="sessions" />
      {row && cfg ? (
        <div className="mb-6">
          <RobotSchedule startHour={cfg.startHour} endHour={cfg.endHour} days={cfg.days} gmt={row.stats?.brokerGmt ?? 0} login={row.account.login} />
          <NextLink href={`/${locale}/account/accounts/${row.account.login}`} className="mt-2 inline-block text-xs font-semibold text-brand-accent hover:underline">
            {t("adjust")} →
          </NextLink>
        </div>
      ) : null}
      <MarketSessions />
    </div>
  );
}
