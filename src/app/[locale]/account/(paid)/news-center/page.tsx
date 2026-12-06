import type { Metadata } from "next";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { upcomingNews } from "@/lib/news-center";
import { getRobotConfig } from "@/lib/robot-settings";
import { PRODUCT } from "@/lib/plans";
import { db, schema } from "@/lib/db";
import { NewsCenter, type RobotNews } from "@/components/account/NewsCenter";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.newsCenter" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// CENTRAL DE NOTÍCIAS COM IA (2026-12-06) - ver lib/news-center.ts.
export default async function NewsCenterPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.newsCenter");
  const [{ rows }, jar, events] = await Promise.all([loadAccountsWithStats(user.id), cookies(), upcomingNews(96).catch(() => [])]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  let robot: RobotNews | null = null;
  if (login) {
    const [cfg, [sig]] = await Promise.all([getRobotConfig(PRODUCT.slug, login), db().select({ f: schema.signalSettings.newsFilter }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login))]);
    robot = { filter: cfg.newsFilter, before: cfg.newsBefore, after: cfg.newsAfter, medium: cfg.newsMedium, strategyOn: Boolean(cfg.newsStrategy?.on), signalsFilter: sig ? sig.f : null, nsPairs: (cfg.newsStrategy?.pairs ?? {}) as Record<string, string>, armMin: cfg.newsStrategy?.armMin ?? 5 };
  }
  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="globe" title={t("title")} intro={t("intro")} />
      <NewsCenter events={events} robot={robot} login={login} base={`/${locale}/account`} />
    </div>
  );
}
