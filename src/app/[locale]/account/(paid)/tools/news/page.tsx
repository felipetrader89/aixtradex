import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ToolsTabs } from "@/components/account/tools/ToolsTabs";
import { NewsFeed } from "@/components/account/tools/NewsFeed";
import { proNews } from "@/lib/market-pro";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.tools" });
  return { title: `${t("tabs.news")} · ${t("title")}`, robots: { index: false, follow: false } };
}

const serverNow = () => Date.now();

// Mesa Pro → Notícias: o que o trader sênior IA achou de notícia em cada ativo nos últimos 7 dias (o site mostra só a última de 24 h).
export default async function ToolsNewsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireCustomer(locale);
  const t = await getTranslations("Portal.tools");
  const items = await proNews(8).catch(() => []);
  return (
    <div className="flex flex-col">
      <PortalHeader icon="tools" title={t("title")} intro={t("intro")} />
      <ToolsTabs locale={locale} active="news" />
      <NewsFeed items={items} now={serverNow()} />
    </div>
  );
}
