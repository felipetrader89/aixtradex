import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { AnalysisBoard } from "@/components/tools/AnalysisBoard";
import { IconSpark } from "@/components/brand/icons";
import { publicMarket } from "@/lib/market-public";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools/ai-analysis", namespace: "Tools.analysis", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

const serverNow = () => Date.now();

// Análise do dia com IA: o viés atual de cada ativo, o mesmo que o robô usa na Mesa de Análise.
export default async function AiAnalysisPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Tools.analysis");
  const assets = await publicMarket().catch(() => []);

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="mb-6 flex gap-4 rounded-2xl border border-brand-hairline bg-brand-surface/60 p-5">
          <IconSpark className="h-6 w-6 shrink-0 text-brand-accent" />
          <div>
            <p className="font-display text-sm font-bold text-brand-ink">{t("howTitle")}</p>
            <p className="mt-1 text-sm leading-relaxed text-brand-ink-dim">{t("howBody")}</p>
          </div>
        </div>
        <AnalysisBoard assets={assets} now={serverNow()} />
        <p className="mt-6 text-xs leading-relaxed text-brand-ink-dim">{t("disclaimer")}</p>
        <ToolCta current="analysis" />
      </div>
    </>
  );
}
