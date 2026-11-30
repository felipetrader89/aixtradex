import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { QuotesBoard } from "@/components/tools/QuotesBoard";
import { MarketBoard } from "@/components/tools/MarketBoard";
import { publicMarket } from "@/lib/market-public";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools/quotes", namespace: "Tools.quotes", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

const serverNow = () => Date.now();

// 2026-11-29: preço da corretora que os robôs mandam (MarketBoard). Sem resumo de nenhum robô ainda, cai no quadro antigo de referência.
export default async function QuotesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Tools.quotes");
  const assets = await publicMarket().catch(() => []);
  // Dados estruturados: ferramenta gratuita (ajuda o Google a mostrar a página como aplicativo web).
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: t("metaTitle"),
    description: t("metaDescription"),
    applicationCategory: "FinanceApplication",
    operatingSystem: "Any",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        {assets.length ? <MarketBoard initial={assets} now={serverNow()} /> : <QuotesBoard />}
        <ToolCta current="quotes" />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
