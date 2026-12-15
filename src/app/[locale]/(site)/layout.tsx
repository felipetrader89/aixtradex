import { getTranslations } from "next-intl/server";
import { hasLogo } from "@/lib/logo";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { MarketTicker } from "@/components/sections/MarketTicker";
import { ScrollToTopButton } from "@/components/ui/ScrollToTopButton";
import { LocaleSuggest } from "@/components/layout/LocaleSuggest";
import { Suspense } from "react";
import { FounderBanner } from "@/components/founder/FounderBanner";
import { getSetting } from "@/lib/config";
import type { HomeMenuPrefs } from "@/components/layout/Header";

// Páginas públicas: cabeçalho, cotações e rodapé do site.
export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Common" });
  // 2026-12-15: botão "Menu" flutuante da Home - Admin → Configurações → Aparência
  const ui = await getSetting("ui").catch(() => null);
  const homeMenu: HomeMenuPrefs = {
    pos: (["top", "right", "left", "bottom"] as const).find((v) => v === ui?.homeMenuPos) ?? "right",
    style: ui?.homeMenuStyle === "panel" ? "panel" : "drawer",
  };
  return (
    <>
      <FounderBanner />
      <Header logoExists={hasLogo()} homeMenu={homeMenu} />
      <main>{children}</main>
      {/* 2026-12-15: na Home (computador) a faixa de cotações + o rodapé ocupam a tela toda no fim (site-end, globals.css) */}
      <div className="site-end">
        <section aria-label={t("marketTicker")}>
          <MarketTicker />
        </section>
        <Footer />
      </div>
      <ScrollToTopButton />
      <Suspense fallback={null}>
        <LocaleSuggest />
      </Suspense>
    </>
  );
}
