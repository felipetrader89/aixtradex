import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { affiliateSummary, BONUS_TIERS, HOLD_DAYS, LEVEL_PCT, MIN_PAYOUT } from "@/lib/affiliates";
import { AffiliatePanel } from "@/components/account/AffiliatePanel";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.aff" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// INDIQUE E GANHE (2026-12-05): link próprio, rede em 3 níveis, comissões e saque em USDT. Fora do (paid): qualquer cadastro
// pode indicar - comissão só nasce de licença paga.
export default async function AffiliatePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.aff");
  const sum = await affiliateSummary(user.id);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://app.aixtradex.com";
  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="gift" title={t("title")} intro={t("intro")} />
      <AffiliatePanel
        summary={sum}
        link={`${site}/${locale}?ref=${sum.code}`}
        rules={{ l1: LEVEL_PCT[0], l2: LEVEL_PCT[1], l3: LEVEL_PCT[2], tiers: BONUS_TIERS.map((b) => ({ min: b.min, extra: b.extra })).reverse(), hold: HOLD_DAYS, min: MIN_PAYOUT }}
      />
    </div>
  );
}
