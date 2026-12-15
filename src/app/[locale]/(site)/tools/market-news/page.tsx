import { permanentRedirect } from "next/navigation";

// 2026-12-15: "Notícias do mercado" virou a Ai X News (portal de notícias, /news).
export default async function MarketNewsRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  permanentRedirect(`/${locale}/news`);
}
