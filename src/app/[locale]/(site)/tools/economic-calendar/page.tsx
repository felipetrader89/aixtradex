import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { AiXCalendar } from "@/components/tools/AiXCalendar";
import { listCalendar, rangeOf, type CalRange } from "@/lib/calendar";
import { IconShield } from "@/components/brand/icons";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ r?: string; d?: string }> };
export const dynamic = "force-dynamic";

const RANGES = ["lastweek", "yesterday", "today", "tomorrow", "week", "nextweek", "month"] as const;
// filtro da URL: ?r=hoje... ou ?d=AAAA-MM-DD (um dia)
function pickRange(sp: { r?: string; d?: string }): { range: CalRange | null; date: string | null; from: Date; to: Date } {
  if (sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d)) {
    const from = new Date(`${sp.d}T00:00:00Z`);
    return { range: null, date: sp.d, from, to: new Date(from.getTime() + 86_400_000) };
  }
  const range = (RANGES as readonly string[]).includes(sp.r ?? "") ? (sp.r as CalRange) : "week";
  const [from, to] = rangeOf(range);
  return { range, date: null, from, to };
}


export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools/economic-calendar", namespace: "Tools.calendar", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

// 2026-12-06: Ai X CALENDAR (nosso) no lugar do widget da TradingView - mais leve, filtros e histórico guardado.
export default async function EconomicCalendarPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const f = pickRange(await searchParams);
  const rows = await listCalendar(f.from, f.to).catch(() => []);
  setRequestLocale(locale);
  const t = await getTranslations("Tools.calendar");

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/60 px-5 py-4 text-sm text-brand-ink-dim">
          <IconShield className="h-5 w-5 shrink-0 text-brand-accent" />
          {t("tip")}
        </div>
        <AiXCalendar rows={rows} range={f.range} date={f.date} alerts={null} basePath={`/${locale}/tools/economic-calendar`} />
        <ToolCta current="calendar" />
      </div>
    </>
  );
}
