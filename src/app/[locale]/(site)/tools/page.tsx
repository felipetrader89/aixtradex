import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { ToolCta } from "@/components/tools/ToolCta";
import { IconCalendar, IconCandles, IconChartUp, IconClock, IconGlobe, IconSpark } from "@/components/brand/icons";
import { Link } from "@/i18n/navigation";
import { TOOLS } from "@/lib/tools";
import { siteConfig } from "@/lib/site-config";

type Props = { params: Promise<{ locale: string }> };

const ICONS = { calculators: IconCandles, sessions: IconClock, quotes: IconChartUp, calendar: IconCalendar, analysis: IconSpark, news: IconGlobe, markets: IconChartUp } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/tools", namespace: "Metadata.tools" });
}

export default async function ToolsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Tools.hub");
  const tf = await getTranslations("Footer.toolsLinks");
  const ta = await getTranslations("AiTools");
  const custom = ta.raw("items") as { icon: string; title: string; body: string; tag: string }[];
  const steps = ta.raw("steps") as string[];

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} facts={(await getTranslations("PageFacts")).raw("tools") as { value: string; label: string }[]} />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((tool) => {
            const Icon = ICONS[tool.key];
            const body = (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-accent/10">
                    <Icon className="h-6 w-6 text-brand-accent" />
                  </span>
                  {tool.href ? (
                    <span className="text-sm font-semibold text-brand-accent">{t("open")} →</span>
                  ) : (
                    <span className="rounded-full border border-brand-hairline px-2 py-0.5 text-[11px] uppercase tracking-wide text-brand-ink-dim">
                      {t("soon")}
                    </span>
                  )}
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-brand-ink">{tf(tool.key)}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-brand-ink-dim">{t(`items.${tool.key}`)}</p>
              </>
            );
            return (
              <li key={tool.key}>
                {tool.href ? (
                  <Link href={tool.href} className="glow-border hover-card block h-full rounded-2xl bg-brand-surface p-6">
                    {body}
                  </Link>
                ) : (
                  <div className="h-full rounded-2xl border border-dashed border-brand-hairline p-6 opacity-80">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
        {/* 2026-12-15 Ai X TOOLS (Alesson): além das ferramentas grátis, ferramentas SOB MEDIDA com a marca Ai X (.ex4/.ex5) */}
        <section className="mt-14">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-accent">{ta("eyebrow")}</p>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase text-chrome">{ta("title")}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-brand-ink-dim">{ta("intro")}</p>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {custom.map((c) => (
              <li key={c.title} className="glow-border flex flex-col rounded-2xl bg-brand-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-3xl" aria-hidden="true">
                    {c.icon}
                  </span>
                  <span className="rounded-full border border-brand-accent/40 px-2 py-0.5 font-mono text-[10px] font-bold text-brand-accent">{c.tag}</span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-brand-ink">{c.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-brand-ink-dim">{c.body}</p>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-6 rounded-2xl border border-brand-accent/40 bg-gradient-to-br from-brand-accent/10 via-brand-surface to-brand-surface p-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
            <div>
              <p className="font-display text-lg font-bold text-chrome">{ta("howTitle")}</p>
              <ol className="mt-3 space-y-2 text-sm text-brand-ink">
                {steps.map((s, i) => (
                  <li key={s} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-accent text-xs font-bold text-brand-bg">{i + 1}</span>
                    <span className="leading-relaxed">{s}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex flex-col items-start gap-3 lg:items-center lg:text-center">
              <p className="text-sm text-brand-ink-dim">{ta("ctaNote")}</p>
              <a href={siteConfig.telegramBotUrl} target="_blank" rel="noopener noreferrer" className="rounded-full bg-brand-accent px-6 py-3 text-sm font-bold text-brand-bg hover:brightness-110">
                {ta("cta")} →
              </a>
            </div>
          </div>
        </section>
        <ToolCta />
      </div>
    </>
  );
}
