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

  // 15/12 (Alesson: no computador parecia versão de celular): texto à esquerda numa linha boa de ler e, ao lado, um painel fixo
  // com o resumo (melhor resultado, ativos, outras aulas e o botão de começar). No celular continua uma coluna só.
  if (isGuide(slug)) {
    const sections = t.raw(`guides.${slug}.sections`) as { h: string; p: string[] }[];
    const otherGuides = GUIDES.filter((g) => g !== slug);
    return (
      <>
        <PageHeader eyebrow={t("guideTag")} title={t(`guides.${slug}.title`)} intro={t(`guides.${slug}.lead`)} />
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-12">
          <article className="min-w-0">
            {sections.map((s) => (
              <section key={s.h} className="mb-8">
                <h2 className="font-display text-lg font-bold text-chrome lg:text-xl">{s.h}</h2>
                {s.p.map((p) => (
                  <p key={p} className="mt-3 leading-relaxed text-brand-ink-dim lg:text-[17px]">
                    {p}
                  </p>
                ))}
              </section>
            ))}
            <Footer t={t} />
          </article>
          <aside className="mt-10 space-y-4 lg:sticky lg:top-24 lg:mt-0">
            <SideCta t={t} />
            <div className="rounded-2xl border border-brand-hairline bg-brand-surface/70 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("guidesTitle")}</p>
              <ul className="mt-3 space-y-2">
                {otherGuides.map((g) => (
                  <li key={g}>
                    <Link href={`/academy/${g}`} className="block rounded-lg px-2 py-1.5 text-sm font-semibold text-brand-ink hover:bg-brand-accent/10 hover:text-brand-accent">
                      {t(`guides.${g}.title`)} →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </>
    );
  }

  const l = lessonBySlug(slug);
  if (!l) notFound();
  const nf1 = (v: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v);   // 10,1 em pt/es
  const others = lessons()
    .filter((x) => x.family === l.family && x.slug !== l.slug)
    .slice(0, 3);
  const best = l.best ? t("bestLine", { sym: l.best.sym, tf: l.best.tf, rpm: nf1(l.best.rpm ?? 0), opm: nf1(l.best.opm ?? 0) }) : null;
  return (
    <>
      <PageHeader eyebrow={`${t("lessonTag")} · ${t(`families.${l.family}`)}`} title={pick(l.name, locale)} intro={t("lessonIntro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-12">
        <article className="min-w-0">
          <section className="mb-8">
            <h2 className="font-display text-lg font-bold text-chrome lg:text-xl">1. {t("howTitle")}</h2>
            <p className="mt-3 leading-relaxed text-brand-ink-dim lg:text-[17px]">{pick(l.how, locale)}</p>
          </section>
          <section className="mb-8">
            <h2 className="font-display text-lg font-bold text-chrome lg:text-xl">2. {t("weakTitle")}</h2>
            <p className="mt-3 leading-relaxed text-brand-ink-dim lg:text-[17px]">{pick(l.weak, locale)}</p>
          </section>
          <section className="mb-8">
            <h2 className="font-display text-lg font-bold text-chrome lg:text-xl">3. {t("proofTitle")}</h2>
            <p className="mt-3 leading-relaxed text-brand-ink-dim lg:text-[17px]">{pick(l.proof, locale)}</p>
            {best && (
              <p className="mt-3 rounded-xl border border-brand-accent/30 bg-brand-accent/5 px-4 py-3 text-sm text-brand-ink lg:hidden">
                🏆 {best}
              </p>
            )}
          </section>
          <section className="mb-8 lg:hidden">
            <h2 className="font-display text-lg font-bold text-chrome">4. {t("assetsTitle")}</h2>
            <p className="mt-2 text-sm text-brand-ink-dim">{t("assetsIntro")}</p>
            <Assets list={l.assets} locale={locale} />
          </section>
          <section className="mb-8">
            <h2 className="font-display text-lg font-bold text-chrome lg:text-xl">
              <span className="lg:hidden">5.</span>
              <span className="hidden lg:inline">4.</span> {t("useTitle")}
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-brand-ink-dim lg:text-[15px]">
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
        <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block">
          {best && (
            <div className="rounded-2xl border border-brand-accent/30 bg-brand-accent/5 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("proofTitle")}</p>
              <p className="mt-2 text-sm leading-relaxed text-brand-ink">🏆 {best}</p>
            </div>
          )}
          <div className="rounded-2xl border border-brand-hairline bg-brand-surface/70 p-5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("assetsTitle")}</p>
            <p className="mt-2 text-xs text-brand-ink-dim">{t("assetsIntro")}</p>
            <Assets list={l.assets} locale={locale} />
          </div>
          <SideCta t={t} />
        </aside>
      </div>
    </>
  );
}

function Assets({ list, locale }: { list: string[]; locale: string }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {list.map((a) => (
        <li key={a} className="rounded-full border border-brand-hairline bg-brand-surface px-3 py-1 text-xs font-semibold text-brand-ink">
          {assetName(a, locale)}
        </li>
      ))}
    </ul>
  );
}

function SideCta({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  return (
    <div className="glow-border rounded-2xl bg-gradient-to-b from-brand-surface-2 to-brand-surface p-5 text-center">
      <p className="font-display text-lg font-bold text-chrome">{t("ctaTitle")}</p>
      <p className="mt-2 text-sm leading-relaxed text-brand-ink-dim">{t("ctaBody")}</p>
      <Link href="/trial" className="mt-4 inline-block rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110">
        {t("cta")}
      </Link>
    </div>
  );
}

function Footer({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  return (
    <>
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
