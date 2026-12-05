import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { AnalysisBoard } from "@/components/tools/AnalysisBoard";
import { IconSpark } from "@/components/brand/icons";
import { Link } from "@/i18n/navigation";
import { publicMarket } from "@/lib/market-public";
import { CLASS_ORDER, type AssetClass } from "@/lib/market-assets";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ c?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools/ai-analysis", namespace: "Tools.analysis", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

const serverNow = () => Date.now();

// Análise do dia com IA: o viés atual de cada ativo, o mesmo que o robô usa na Mesa de Análise.
// 2026-12-05 (Alesson): abas Todos/Metais/Cripto/Moedas/Índices/Outros (como em Cotações), todos os ativos com dados (sem leitura
// da IA = leitura técnica automática) e chamada pra Mesa Pro, onde estão todos os ativos com gráfico e níveis da IA.
export default async function AiAnalysisPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { c } = await searchParams;
  setRequestLocale(locale);
  const [t, tm] = await Promise.all([getTranslations("Tools.analysis"), getTranslations("Tools.market")]);
  const assets = await publicMarket().catch(() => []);
  const cls = (CLASS_ORDER as string[]).includes(c ?? "") ? (c as AssetClass) : null;
  const classes = CLASS_ORDER.filter((k) => assets.some((a) => a.cls === k));
  const shown = assets.filter((a) => !cls || a.cls === cls).sort((a, b) => Number(!!b.bias) - Number(!!a.bias));
  const tab = (on: boolean) =>
    `shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`;

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="mb-6 flex gap-4 rounded-2xl border border-brand-hairline bg-brand-surface/60 p-5">
          <IconSpark className="!h-6 !w-6 shrink-0 text-brand-accent" />
          <div>
            <p className="font-display text-sm font-bold text-brand-ink">{t("howTitle")}</p>
            <p className="mt-1 text-sm leading-relaxed text-brand-ink-dim">{t("howBody")}</p>
          </div>
        </div>

        <nav className="mb-5 flex gap-2 overflow-x-auto pb-1" aria-label={tm("all")}>
          <Link href="/tools/ai-analysis" className={tab(!cls)}>
            {tm("all")} <span className="text-xs opacity-70">{assets.length}</span>
          </Link>
          {classes.map((k) => (
            <Link key={k} href={`/tools/ai-analysis?c=${k}`} className={tab(cls === k)}>
              {tm(`cls.${k}`)} <span className="text-xs opacity-70">{assets.filter((a) => a.cls === k).length}</span>
            </Link>
          ))}
        </nav>

        <AnalysisBoard
          assets={shown}
          now={serverNow()}
          techLabels={{ title: t("techTitle"), up: t("techUp"), down: t("techDown"), neutral: t("techNeutral"), pro: t("techPro") }}
        />

        <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-6 text-center sm:flex-row sm:text-left">
          <span className="text-4xl" aria-hidden="true">
            📊
          </span>
          <div className="flex-1">
            <p className="font-display text-lg font-bold text-chrome">{t("proTitle")}</p>
            <p className="mt-1 text-sm text-brand-ink-dim">{t("proBody")}</p>
          </div>
          <Link href="/products" className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110">
            {t("proCta")}
          </Link>
        </div>

        <p className="mt-6 text-xs leading-relaxed text-brand-ink-dim">{t("disclaimer")}</p>
        <ToolCta current="analysis" />
      </div>
    </>
  );
}
