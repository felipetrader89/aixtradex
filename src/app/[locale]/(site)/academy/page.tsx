import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { Link } from "@/i18n/navigation";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { FAMILIES, GUIDES, lessons, pick } from "@/lib/academy";
import type { V8Family } from "@/lib/v8-public";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/academy", namespace: "Academy", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

const FAM_ICON: Record<V8Family, string> = { trend: "📈", breakout: "⚡", reversal: "🔄", liquidity: "💧", special: "🎯" };

// Ai X ACADEMY (2026-12-15): minicursos (em breve), artigos práticos e uma aula pra cada estratégia aprovada no laboratório.
export default async function AcademyPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { f } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("Academy");
  const all = lessons();
  const fam = (FAMILIES as string[]).includes(f ?? "") ? (f as V8Family) : null;
  const list = fam ? all.filter((l) => l.family === fam) : all;
  const courses = t.raw("courses") as { icon: string; title: string; body: string; lessons: number }[];

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        {/* minicursos */}
        <section>
          <h2 className="font-display text-xl font-bold uppercase text-chrome">🎓 {t("coursesTitle")}</h2>
          <p className="mt-1 text-sm text-brand-ink-dim">{t("coursesIntro")}</p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {courses.map((c) => (
              <li key={c.title} className="relative flex flex-col rounded-2xl border border-dashed border-brand-hairline bg-brand-surface/50 p-5">
                <span className="absolute right-4 top-4 rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-200">{t("soon")}</span>
                <span className="text-3xl" aria-hidden="true">
                  {c.icon}
                </span>
                <h3 className="mt-3 font-display text-base font-bold text-brand-ink">{c.title}</h3>
                <p className="mt-1 flex-1 text-sm leading-relaxed text-brand-ink-dim">{c.body}</p>
                <p className="mt-3 text-[11px] font-semibold text-brand-accent">{t("lessonsN", { n: c.lessons })}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* artigos práticos */}
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold uppercase text-chrome">📚 {t("guidesTitle")}</h2>
          <p className="mt-1 text-sm text-brand-ink-dim">{t("guidesIntro")}</p>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {GUIDES.map((g) => (
              <li key={g}>
                <Link href={`/academy/${g}`} className="glow-border hover-card flex h-full flex-col rounded-2xl bg-brand-surface p-5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("guideTag")}</span>
                  <h3 className="mt-2 font-display text-base font-bold text-brand-ink">{t(`guides.${g}.title`)}</h3>
                  <p className="mt-1 flex-1 text-sm leading-relaxed text-brand-ink-dim">{t(`guides.${g}.lead`)}</p>
                  <span className="mt-3 text-sm font-semibold text-brand-accent">{t("read")} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* uma aula por estratégia */}
        <section id="estrategias" className="mt-12 scroll-mt-24">
          <h2 className="font-display text-xl font-bold uppercase text-chrome">🧪 {t("lessonsTitle", { n: all.length })}</h2>
          <p className="mt-1 text-sm text-brand-ink-dim">{t("lessonsIntro")}</p>
          <nav className={`mt-4 ${tileGrid(6, 3)}`} aria-label={t("lessonsTitle", { n: all.length })}>
            <Link href="/academy#estrategias" className={tileClass(!fam, "accent", true)}>
              <TileBody icon="🧠" label={t("all")} sub={all.length} />
            </Link>
            {FAMILIES.map((k) => (
              <Link key={k} href={`/academy?f=${k}#estrategias`} className={tileClass(fam === k, "accent", true)}>
                <TileBody icon={FAM_ICON[k]} label={t(`families.${k}`)} sub={all.filter((l) => l.family === k).length} />
              </Link>
            ))}
          </nav>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((l) => (
              <li key={l.id}>
                <Link href={`/academy/${l.slug}`} className="glow-border hover-card flex h-full flex-col rounded-2xl bg-brand-surface p-5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">
                    {FAM_ICON[l.family]} {t(`families.${l.family}`)}
                  </span>
                  <h3 className="mt-2 font-display text-base font-bold text-brand-ink">{pick(l.name, locale)}</h3>
                  <p className="mt-1 line-clamp-3 flex-1 text-sm leading-relaxed text-brand-ink-dim">{pick(l.how, locale)}</p>
                  <span className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-brand-ink-dim">{t("assetsN", { n: l.assets.length })}</span>
                    <span className="font-semibold text-brand-accent">{t("lesson")} →</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-12 flex flex-col items-center gap-3 rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-6 text-center sm:flex-row sm:text-left">
          <span className="text-4xl" aria-hidden="true">
            🚀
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
