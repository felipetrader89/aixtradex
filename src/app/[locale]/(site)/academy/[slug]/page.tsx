import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/sections/PageHeader";
import { Link } from "@/i18n/navigation";
import { GUIDES, lessonBySlug, lessons, pick, type GuideKey } from "@/lib/academy";
import { assetName } from "@/lib/market-assets";

type Props = { params: Promise<{ locale: string; slug: string }> };

const isGuide = (s: string): s is GuideKey => (GUIDES as readonly string[]).includes(s);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "Academy" });
  if (isGuide(slug)) return { title: `${t(`guides.${slug}.title`)} | Ai X Academy`, description: t(`guides.${slug}.lead`) };
  const l = lessonBySlug(slug);
  if (!l) return { title: "Ai X Academy" };
  return { title: `${pick(l.name, locale)} | Ai X Academy`, description: pick(l.how, locale).slice(0, 160) };
}

// Ai X ACADEMY - uma aula (estratégia aprovada no laboratório) ou um artigo prático (2026-12-15).
export default async function AcademyItemPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Academy");

  if (isGuide(slug)) {
    const sections = t.raw(`guides.${slug}.sections`) as { h: string; p: string[] }[];
    return (
      <>
        <PageHeader eyebrow={t("guideTag")} title={t(`guides.${slug}.title`)} intro={t(`guides.${slug}.lead`)} />
        <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-14">
          {sections.map((s) => (
            <section key={s.h} className="mb-8">
              <h2 className="font-display text-lg font-bold text-chrome">{s.h}</h2>
              {s.p.map((p) => (
                <p key={p} className="mt-3 leading-relaxed text-brand-ink-dim">
                  {p}
                </p>
              ))}
            </section>
          ))}
          <Footer t={t} />
        </article>
      </>
    );
  }

  const l = lessonBySlug(slug);
  if (!l) notFound();
  const nf1 = (v: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v);   // 10,1 em pt/es
  const others = lessons()
    .filter((x) => x.family === l.family && x.slug !== l.slug)
    .slice(0, 3);
  return (
    <>
      <PageHeader eyebrow={`${t("lessonTag")} · ${t(`families.${l.family}`)}`} title={pick(l.name, locale)} intro={t("lessonIntro")} />
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-14">
        <section className="mb-8">
          <h2 className="font-display text-lg font-bold text-chrome">1. {t("howTitle")}</h2>
          <p className="mt-3 leading-relaxed text-brand-ink-dim">{pick(l.how, locale)}</p>
        </section>
        <section className="mb-8">
          <h2 className="font-display text-lg font-bold text-chrome">2. {t("weakTitle")}</h2>
          <p className="mt-3 leading-relaxed text-brand-ink-dim">{pick(l.weak, locale)}</p>
        </section>
        <section className="mb-8">
          <h2 className="font-display text-lg font-bold text-chrome">3. {t("proofTitle")}</h2>
          <p className="mt-3 leading-relaxed text-brand-ink-dim">{pick(l.proof, locale)}</p>
          {l.best && (
            <p className="mt-3 rounded-xl border border-brand-accent/30 bg-brand-accent/5 px-4 py-3 text-sm text-brand-ink">
              🏆 {t("bestLine", { sym: l.best.sym, tf: l.best.tf, rpm: nf1(l.best.rpm ?? 0), opm: nf1(l.best.opm ?? 0) })}
            </p>
          )}
        </section>
        <section className="mb-8">
          <h2 className="font-display text-lg font-bold text-chrome">4. {t("assetsTitle")}</h2>
          <p className="mt-2 text-sm text-brand-ink-dim">{t("assetsIntro")}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {l.assets.map((a) => (
              <li key={a} className="rounded-full border border-brand-hairline bg-brand-surface px-3 py-1 text-xs font-semibold text-brand-ink">
                {assetName(a, locale)}
              </li>
            ))}
          </ul>
        </section>
        <section className="mb-8">
          <h2 className="font-display text-lg font-bold text-chrome">5. {t("useTitle")}</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-brand-ink-dim">
            {(t.raw("useSteps") as string[]).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>
        {others.length > 0 && (
          <section className="mb-8">
            <h2 className="font-display text-base font-bold text-chrome">{t("moreTitle")}</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-3">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link href={`/academy/${o.slug}`} className="glow-border hover-card block h-full rounded-xl bg-brand-surface p-3 text-sm font-semibold text-brand-ink">
                    {pick(o.name, locale)} →
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Footer t={t} />
      </article>
    </>
  );
}

function Footer({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  return (
    <>
      <p className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/5 p-4 text-xs leading-relaxed text-amber-100/90">⚠️ {t("risk")}</p>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/academy" className="text-sm font-semibold text-brand-accent hover:underline">
          ← {t("back")}
        </Link>
        <Link href="/trial" className="rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110">
          {t("cta")}
        </Link>
      </div>
    </>
  );
}
