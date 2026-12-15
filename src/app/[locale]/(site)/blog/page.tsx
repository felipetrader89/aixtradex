import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/sections/PageHeader";
import { TelegramCta } from "@/components/sections/TelegramCta";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { Link } from "@/i18n/navigation";
import { siteConfig } from "@/lib/site-config";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/blog", namespace: "Metadata.blog", noindex: true });
}

// Blog (em breve). 15/12: em vez de uma caixinha no meio da tela, leva pro conteúdo que já existe (Academy, News, Markets).
export default async function BlogPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Blog");
  const links = t.raw("links") as { t: string; d: string; href: string }[];

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("comingSoon")} />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <h2 className="mb-5 font-display text-xl font-bold uppercase text-chrome">{t("whileTitle")}</h2>
        <ul className="grid gap-4 md:grid-cols-3 md:gap-5">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="glow-border hover-card flex h-full flex-col gap-2 rounded-2xl bg-brand-surface p-6">
                <span className="font-display text-lg font-bold text-chrome">{l.t}</span>
                <span className="flex-1 text-sm leading-relaxed text-brand-ink-dim">{l.d}</span>
                <span className="text-sm font-semibold text-brand-accent">→</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mx-auto mt-12 max-w-2xl">
          <TelegramCta body={t("cta.body")} cta={t("cta.button")} href={siteConfig.telegramUrl} />
        </div>
      </div>
    </>
  );
}
