import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { TradingViewWidget } from "@/components/tools/TradingViewWidget";
import { Link } from "@/i18n/navigation";
import { Flag } from "@/components/ui/Flag";
import { db, schema } from "@/lib/db";
import { and, gte, lt, sql } from "drizzle-orm";
import { publicComments } from "@/lib/market-public";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/news", namespace: "News", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

const serverNow = () => Date.now();

// Ai X NEWS (2026-12-15, pedido do Alesson): portal de notícias. Agenda forte do calendário (o que já saiu e o que vem, com bandeira,
// previsão e anterior), comentários reais do trader sênior nas operações e as manchetes do mundo (TradingView).
export default async function NewsPortalPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("News");
  const now = serverNow();
  const [events, comments] = await Promise.all([
    db()
      .select()
      .from(schema.calendarEvents)
      .where(and(gte(schema.calendarEvents.at, new Date(now - 12 * 3600_000)), lt(schema.calendarEvents.at, new Date(now + 72 * 3600_000)), sql`${schema.calendarEvents.impact} ilike 'high%'`))
      .orderBy(schema.calendarEvents.at)
      .limit(40)
      .catch(() => [] as (typeof schema.calendarEvents.$inferSelect)[]),
    publicComments().catch(() => []),
  ]);
  const lang = locale === "en" || locale === "es" ? locale : "pt";
  const tz = "UTC";
  const day = new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit", timeZone: tz });
  const hour = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const past = events.filter((e) => e.at.getTime() <= now).reverse();
  const next = events.filter((e) => e.at.getTime() > now);
  const ago = (ms: number) => {
    const m = Math.max(1, Math.round(ms / 60000));
    return m < 60 ? t("inMin", { n: m }) : t("inH", { n: Math.round(m / 60) });
  };
  const card = (e: (typeof events)[number], released: boolean) => (
    <li key={e.key} className={`flex gap-3 rounded-2xl border p-4 ${released ? "border-brand-hairline bg-brand-surface/60" : "border-red-400/30 bg-red-500/5"}`}>
      <Flag ccy={e.country} className="!mt-0.5 !h-4 !w-6" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-brand-ink">
          <span className="font-mono text-xs text-brand-ink-dim">{e.country}</span>
          {e.title}
        </p>
        <p className="mt-1 text-xs text-brand-ink-dim">
          {day.format(e.at)} · {hour.format(e.at)} UTC
          {!released && <span className="ml-2 font-semibold text-red-300">{ago(e.at.getTime() - now)}</span>}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-x-4 font-mono text-[11px] text-brand-ink-dim">
          {e.actual && <span className="font-bold text-brand-accent">{t("actual")} {e.actual}</span>}
          {e.forecast && <span>{t("forecast")} {e.forecast}</span>}
          {e.previous && <span>{t("previous")} {e.previous}</span>}
        </p>
      </div>
    </li>
  );

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col gap-8">
            <section>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold uppercase text-chrome">⏰ {t("nextTitle")}</h2>
                <Link href="/tools/economic-calendar" className="text-xs font-semibold text-brand-accent hover:underline">
                  {t("calendar")} →
                </Link>
              </div>
              <p className="mt-1 text-xs text-brand-ink-dim">{t("nextIntro")}</p>
              {next.length ? <ul className="mt-4 flex flex-col gap-2.5">{next.slice(0, 8).map((e) => card(e, false))}</ul> : <p className="mt-4 rounded-2xl border border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("noNext")}</p>}
            </section>
            {past.length > 0 && (
              <section>
                <h2 className="font-display text-lg font-bold uppercase text-chrome">📰 {t("pastTitle")}</h2>
                <ul className="mt-4 flex flex-col gap-2.5">{past.slice(0, 6).map((e) => card(e, true))}</ul>
              </section>
            )}
            {comments.length > 0 && (
              <section>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold uppercase text-chrome">🤖 {t("seniorTitle")}</h2>
                  <Link href="/tools/ai-analysis" className="text-xs font-semibold text-brand-accent hover:underline">
                    {t("seniorMore")} →
                  </Link>
                </div>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {comments.slice(0, 4).map((c) => (
                    <li key={c.id} className="glow-border rounded-2xl bg-brand-surface p-4">
                      <p className="font-mono text-[11px] font-semibold text-brand-accent">{c.symbols}</p>
                      <p className="mt-1 font-display text-sm font-bold text-brand-ink">{c.title[lang] || c.title.pt}</p>
                      <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-brand-ink-dim">{c.text[lang] || c.text.pt}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <section>
            <h2 className="mb-4 font-display text-lg font-bold uppercase text-chrome">🌍 {t("worldTitle")}</h2>
            <TradingViewWidget script="timeline" config={{ feedMode: "all_symbols", displayMode: "regular" }} height={900} credit={t("source")} href="https://www.tradingview.com/news/" />
          </section>
        </div>
        <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-6 text-center sm:flex-row sm:text-left">
          <span className="text-4xl" aria-hidden="true">
            🛡️
          </span>
          <div className="flex-1">
            <p className="font-display text-lg font-bold text-chrome">{t("ctaTitle")}</p>
            <p className="mt-1 text-sm text-brand-ink-dim">{t("ctaBody")}</p>
          </div>
          <Link href="/trial" className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110">
            {t("cta")}
          </Link>
        </div>
      </div>
    </>
  );
}
