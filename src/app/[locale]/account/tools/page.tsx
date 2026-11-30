import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ToolsTabs } from "@/components/account/tools/ToolsTabs";
import { MarketPro, type ProAccount } from "@/components/account/tools/MarketPro";
import { proMarket } from "@/lib/market-pro";
import { chosenAccount, robotOnAssets } from "@/lib/account-tools";
import { myAlerts } from "@/lib/price-alerts";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.tools" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const serverNow = () => Date.now();

// Mesa Pro → Mercado (2026-11-30): a versão completa das ferramentas do site, só pra cliente logado.
export default async function ToolsMarketPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.tools");
  const [assets, row, alerts] = await Promise.all([proMarket().catch(() => []), chosenAccount(user.id), myAlerts(user.id).catch(() => [])]);
  let account: ProAccount = null;
  if (row) {
    const login = row.account.login;
    account = {
      login,
      currency: row.stats?.currency || "USD",
      href: `/${locale}/account/accounts/${login}`,
      robot: await robotOnAssets(login, row.stats?.brokerGmt, (n) => t("period", { n })),
    };
  }
  return (
    <div className="flex flex-col">
      <PortalHeader icon="tools" title={t("title")} intro={t("intro")} />
      <ToolsTabs locale={locale} active="market" />
      <MarketPro assets={assets} account={account} now={serverNow()} alerts={alerts} />
      <p className="mt-6 text-xs leading-relaxed text-brand-ink-dim">{t("disclaimer")}</p>
    </div>
  );
}
