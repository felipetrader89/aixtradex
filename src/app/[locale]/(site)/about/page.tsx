import type { Metadata } from "next";
import { withMembers } from "@/lib/telegram";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { TelegramCta } from "@/components/sections/TelegramCta";
import { PageHeader } from "@/components/sections/PageHeader";
import { GlowCard } from "@/components/brand/GlowCard";
import { siteConfig } from "@/lib/site-config";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/about", namespace: "Metadata.about" });
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("About");
  const story = t.raw("story") as string[];
  const facts = await withMembers(t.raw("facts") as { value: string; label: string }[], locale);
  const values = t.raw("values.items") as { title: string; body: string }[];

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />

      {/* 15/12 (Alesson: "o texto está fino no meio, parece versão de celular"): no computador a história fica à esquerda e os
          valores ao lado; corretoras e contato lado a lado. No celular continua uma coluna só. */}
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <dl className="mb-14 grid grid-cols-3 gap-3 sm:gap-5">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="glow-border flex flex-col-reverse items-center rounded-2xl bg-brand-surface px-2 py-5 text-center sm:py-7"
            >
              <dt className="mt-1 text-[11px] leading-snug text-brand-ink-dim sm:text-sm">{fact.label}</dt>
              <dd className="font-display text-2xl font-extrabold text-chrome sm:text-4xl">{fact.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mb-14 grid gap-12 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-14">
          <section>
            <h2 className="mb-6 font-display text-xl font-bold uppercase text-chrome lg:text-2xl">{t("storyTitle")}</h2>
            <div className="space-y-5 border-l border-brand-hairline pl-5 sm:pl-7">
              {story.map((paragraph, i) => (
                <p key={i} className="leading-relaxed text-brand-ink lg:text-[17px]">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-6 font-display text-xl font-bold uppercase text-chrome lg:text-2xl">{t("values.title")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-1">
              {values.map((v) => (
                <GlowCard key={v.title} className="!p-5">
                  <h3 className="text-base font-bold text-brand-accent">{v.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-brand-ink-dim">{v.body}</p>
                </GlowCard>
              ))}
            </div>
          </section>
        </div>

        <div className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
          <section>
            <h2 className="mb-3 font-display text-xl font-bold uppercase text-chrome lg:text-2xl">{t("brokers.title")}</h2>
            <p className="mb-5 text-brand-ink-dim">{t("brokers.body")}</p>
            <div className="flex flex-wrap gap-3">
              {siteConfig.brokers.map((broker) => (
                <span
                  key={broker}
                  className="cursor-default rounded-full border border-brand-accent/40 bg-brand-accent/5 px-4 py-2 text-sm font-semibold text-brand-accent"
                >
                  {broker}
                </span>
              ))}
              <span className="cursor-default rounded-full border border-dashed border-brand-hairline px-4 py-2 text-sm font-semibold text-brand-ink-dim">
                {t("brokers.comingSoon")}
              </span>
            </div>
          </section>

          <TelegramCta
            title={t("closing.title")}
            body={t("closing.body")}
            cta={t("cta")}
            href={siteConfig.telegramBotUrl}
          />
        </div>
      </div>
    </>
  );
}
