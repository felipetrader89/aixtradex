import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { Button } from "@/components/ui/Button";
import { siteConfig } from "@/lib/site-config";
import { ROADMAP, ROADMAP_STORY, ROADMAP_UPDATED, roadmapText, type RoadmapStatus } from "@/lib/roadmap";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/roadmap", namespace: "Metadata.roadmap" });
}

// ROADMAP (2026-12-05): linha do tempo do projeto - entregue, em construção, próximos e em estudo. Dados em lib/roadmap.ts.
const GROUPS: { status: RoadmapStatus; dot: string; card: string; pill: string }[] = [
  { status: "done", dot: "bg-brand-accent text-brand-bg", card: "border-brand-accent/30 bg-brand-surface", pill: "bg-brand-accent/15 text-brand-accent" },
  { status: "building", dot: "bg-amber-400 text-brand-bg roadmap-pulse", card: "border-amber-400/50 bg-gradient-to-br from-amber-400/10 to-brand-surface", pill: "bg-amber-400/20 text-amber-200" },
  { status: "next", dot: "bg-sky-400 text-brand-bg", card: "border-sky-400/40 bg-brand-surface", pill: "bg-sky-400/15 text-sky-300" },
  { status: "study", dot: "bg-brand-surface-2 text-brand-ink-dim", card: "border-dashed border-brand-hairline bg-brand-bg/40", pill: "bg-brand-surface-2 text-brand-ink-dim" },
];

export default async function RoadmapPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Roadmap");
  const count = (s: RoadmapStatus) => ROADMAP.filter((i) => i.status === s).length;
  const updated = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${ROADMAP_UPDATED}T12:00:00Z`));

  return (
    <>
      <section className="hero-glow relative overflow-hidden border-b border-brand-hairline px-4 pb-12 pt-12 sm:px-6 sm:pb-16 sm:pt-16">
        <div className="hero-glow-layer pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-5 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-brand-accent">{t("eyebrow")}</p>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-[1.02] text-chrome sm:text-6xl">{t("title")}</h1>
          <p className="max-w-2xl text-base leading-relaxed text-brand-ink-dim sm:text-lg">{t("intro")}</p>
          <div className="mt-3 grid w-full grid-cols-2 gap-px overflow-hidden rounded-2xl border border-brand-hairline bg-brand-hairline sm:grid-cols-4">
            {GROUPS.map((g) => (
              <a key={g.status} href={`#${g.status}`} className="flex flex-col items-center gap-1 bg-brand-surface px-3 py-5 transition hover:bg-brand-surface-2">
                <span className="font-display text-3xl font-extrabold text-chrome sm:text-4xl">{count(g.status)}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${g.pill}`}>{t(`status.${g.status}`)}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* 15/12: no computador os cartões ficam em 2 colunas (antes uma coluna fina no meio da tela - parecia versão de celular) */}
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        {/* a história até aqui (2026-12-05): de 2012 ao projeto Ai X TradeX */}
        <section id="story" className="mb-12 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-baseline gap-3">
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase sm:text-3xl">
              <span aria-hidden="true">📖</span>
              <span className="text-chrome">{t("story.title")}</span>
            </h2>
            <p className="text-sm text-brand-ink-dim">{t("story.hint")}</p>
          </div>
          <ol className="relative ml-4 flex flex-col gap-4 border-l-2 border-brand-accent/30 pl-6 sm:ml-5 sm:pl-8 lg:ml-0 lg:grid lg:grid-cols-3 lg:border-l-0 lg:pl-0">
            {ROADMAP_STORY.map((it) => (
              <li key={it.year} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[45px] top-3 flex h-8 w-10 items-center justify-center rounded-lg bg-brand-surface-2 font-mono text-[11px] font-extrabold text-brand-accent ring-4 ring-brand-bg sm:-left-[53px] lg:-top-3 lg:left-4 lg:h-6 lg:w-12"
                >
                  {it.year}
                </span>
                <div className="h-full rounded-2xl border border-brand-hairline bg-gradient-to-br from-brand-surface-2 to-brand-surface p-4 sm:p-5 lg:pt-6">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl" aria-hidden="true">
                      {it.icon}
                    </span>
                    <h3 className="font-display text-lg font-bold text-brand-ink">{roadmapText(it.title, locale)}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-brand-ink-dim">{roadmapText(it.body, locale)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {GROUPS.map((g) => {
          const items = ROADMAP.filter((i) => i.status === g.status);
          if (!items.length) return null;
          return (
            <section key={g.status} id={g.status} className="relative mb-12 scroll-mt-24">
              <div className="mb-5 flex flex-wrap items-baseline gap-3">
                <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase sm:text-3xl">
                  {/* emoji fora do texto metálico (o gradiente pintava o emoji de branco) */}
                  <span aria-hidden="true">{{ done: "✅", building: "🔧", next: "🚀", study: "🔭" }[g.status]}</span>
                  <span className="text-chrome">{t(`group.${g.status}`)}</span>
                </h2>
                <p className="text-sm text-brand-ink-dim">{t(`groupHint.${g.status}`)}</p>
              </div>
              <ol className="relative flex flex-col gap-4 border-l-2 border-brand-hairline pl-6 sm:pl-8 lg:grid lg:grid-cols-2 lg:border-l-0 lg:pl-0">
                {items.map((it) => (
                  <li key={it.title.en} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[37px] top-4 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ring-4 ring-brand-bg sm:-left-[45px] lg:hidden ${g.dot}`}
                    >
                      {g.status === "done" ? "✓" : ""}
                    </span>
                    <div className={`h-full rounded-2xl border p-4 sm:p-5 ${g.card}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-2xl" aria-hidden="true">
                          {it.icon}
                        </span>
                        <h3 className="font-display text-lg font-bold text-brand-ink">{roadmapText(it.title, locale)}</h3>
                        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold ${g.pill}`}>
                          {it.when ? roadmapText(it.when, locale) : t(`status.${g.status}`)}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-brand-ink-dim">{roadmapText(it.body, locale)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}

        <div className="glow-border flex flex-col items-center gap-4 rounded-2xl bg-gradient-to-br from-brand-surface-2 to-brand-surface p-6 text-center sm:p-8">
          <h2 className="font-display text-2xl font-bold uppercase text-chrome">{t("cta.title")}</h2>
          <p className="max-w-xl text-brand-ink-dim">{t("cta.body")}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="/trial">{t("cta.plans")}</Button>
            <Button href={siteConfig.telegramUrl} variant="secondary">
              {t("cta.idea")}
            </Button>
          </div>
          <p className="text-xs text-brand-ink-dim">{t("updated", { date: updated })}</p>
        </div>
      </div>
    </>
  );
}
