import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { TradingViewWidget } from "@/components/tools/TradingViewWidget";
import { IconShield } from "@/components/brand/icons";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools/economic-calendar", namespace: "Tools.calendar", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

// Calendário econômico: widget gratuito da TradingView (impacto médio e alto das principais moedas), no fuso do aparelho.
export default async function EconomicCalendarPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Tools.calendar");

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/60 px-5 py-4 text-sm text-brand-ink-dim">
          <IconShield className="h-5 w-5 shrink-0 text-brand-accent" />
          {t("tip")}
        </div>
        <TradingViewWidget
          script="events"
          config={{ importanceFilter: "0,1", countryFilter: "us,eu,gb,jp,ca,au,nz,ch,cn" }}
          height={760}
          credit={t("source")}
          href="https://www.tradingview.com/economic-calendar/"
        />
        <ToolCta current="calendar" />
      </div>
    </>
  );
}
