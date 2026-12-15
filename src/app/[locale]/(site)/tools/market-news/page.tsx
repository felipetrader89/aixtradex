import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { TradingViewWidget } from "@/components/tools/TradingViewWidget";
import { LocalClock } from "@/components/room/LocalTime";
import { publicNews } from "@/lib/market-public";
import { assetName, pick } from "@/lib/market-assets";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools/market-news", namespace: "Tools.news", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

const serverNow = () => Date.now();

// Notícias: o resumo que o trader sênior IA busca na web antes de cada leitura (por ativo, no idioma da página) + manchetes da TradingView.
export default async function MarketNewsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Tools.news");
  const now = serverNow();
  const news = (await publicNews().catch(() => [])).flatMap((n) => {
    const text = pick(n.text, locale);
    if (!text) return [];
    const lines = text
      .split("\n")
      .map((l) => l.replace(/^[-•*]\s*|^\d+[.)]\s*/, "").trim())
      .filter(Boolean);
    return [{ ...n, lines }];
  });

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_1fr]">
          <section>
            <h2 className="font-display text-lg font-bold uppercase text-chrome">{t("aiTitle")}</h2>
            <p className="mt-2 text-xs leading-relaxed text-brand-ink-dim">{t("aiNote")}</p>
            {news.length === 0 ? (
              <p className="mt-5 rounded-2xl border border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("empty")}</p>
            ) : (
              <ul className="mt-5 space-y-3">
                {news.map((n) => {
                  const name = n.symbol.startsWith("cal|") ? n.pair : assetName(n.symbol, locale);   // 2026-12-15: notícia do calendário
                  return (
                    <li key={n.symbol} className="glow-border rounded-2xl bg-brand-surface p-5">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-display text-base font-bold text-brand-ink">
                          {name}
                          {name !== n.pair && <span className="ml-2 font-mono text-[11px] font-normal text-brand-ink-dim">{n.pair}</span>}
                        </p>
                        <p className="shrink-0 text-[11px] text-brand-ink-dim">{t.rich("readAt", { time: () => <LocalClock iso={n.at} now={now} /> })}</p>
                      </div>
                      <ul className="mt-3 space-y-2">
                        {n.lines.slice(0, 6).map((l, i) => (
                          <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-brand-ink-dim">
                            <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-accent" />
                            <span>{l}</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-4 font-display text-lg font-bold uppercase text-chrome">{t("headlines")}</h2>
            <TradingViewWidget
              script="timeline"
              config={{ feedMode: "all_symbols", displayMode: "regular" }}
              height={720}
              credit={t("source")}
              href="https://www.tradingview.com/news/"
            />
          </section>
        </div>
        <ToolCta current="news" />
      </div>
    </>
  );
}
