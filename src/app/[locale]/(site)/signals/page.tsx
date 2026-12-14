import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { GlowCard } from "@/components/brand/GlowCard";
import { IconCheck } from "@/components/brand/icons";
import { PageHeader } from "@/components/sections/PageHeader";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { StepList, type Step } from "@/components/sections/StepList";
import { RiskNotice } from "@/components/sections/RiskNotice";
import { SignalsLive, type SignalsLiveLabels } from "@/components/home/SignalsLive";
import { Button } from "@/components/ui/Button";
import { HouseVirtual, type HouseLabels } from "@/components/home/HouseVirtual";

type Props = { params: Promise<{ locale: string }> };

// Página só do Ai X Signals RS (2026-12-03, Alesson: "o público dos sinais é gigantesco"): placar ao vivo conferido, como funciona,
// escada do stop TP1-TP5, proteções do Connector, o que não tem, como começar (com ou sem o robô) e perguntas.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/signals", namespace: "Metadata.signals" });
}

export default async function SignalsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("SignalsPage");
  const th = await getTranslations("Home");
  const tRisk = await getTranslations("Risk");
  const sl = th.raw("signalsLive") as SignalsLiveLabels;
  const steps = t.raw("how.steps") as Step[];
  const ladder = t.raw("ladder.items") as string[];
  const guards = t.raw("guards.items") as Step[];
  const nots = t.raw("not.items") as string[];
  const faq = t.raw("faq.items") as { q: string; a: string }[];

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} facts={(await getTranslations("PageFacts")).raw("signals") as { value: string; label: string }[]} />

      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <section className="mb-20">
          <SectionHeading eyebrow={t("live.eyebrow")} title={t("live.title")} intro={t("live.intro")} />
          <SignalsLive locale={locale} labels={sl} />
        </section>

        {/* 2026-12-05: conta virtual da casa - a sala executada no servidor, sem MT4 */}
        <section className="mb-20">
          <SectionHeading eyebrow={t("house.eyebrow")} title={t("house.title")} intro={t("house.intro")} />
          <HouseVirtual locale={locale} labels={t.raw("house.labels") as HouseLabels} />
          {/* 2026-12-06: convite pro Ai X Book (resultados verificados) */}
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {/* 2026-12-07: seguir a conta da casa no MT4 do cliente (o painel pede login e abre o passo a passo) */}
            <Button href="/account/signals/start?v=house">📲 {t("house.follow")}</Button>
            <Button href="/book" variant="secondary">
              📒 {t("house.book")}
            </Button>
          </div>
        </section>

        <section className="mb-20">
          <SectionHeading eyebrow={t("how.eyebrow")} title={t("how.title")} />
          <StepList steps={steps} />
        </section>

        <section className="mb-20 grid gap-4 lg:grid-cols-2">
          <GlowCard>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">{t("ladder.eyebrow")}</p>
            <h2 className="mt-2 font-display text-xl font-bold uppercase text-chrome">{t("ladder.title")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-brand-ink-dim">{t("ladder.intro")}</p>
            <ol className="mt-4 grid gap-2">
              {ladder.map((x, i) => (
                <li key={x} className="flex items-center gap-3 rounded-xl bg-brand-bg/40 px-3 py-2 text-sm text-brand-ink">
                  <span className="w-10 shrink-0 rounded-md bg-sky-400/15 py-0.5 text-center font-mono text-xs font-bold text-sky-300">TP{i + 1}</span>
                  {x}
                </li>
              ))}
            </ol>
          </GlowCard>
          <GlowCard>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">{t("not.eyebrow")}</p>
            <h2 className="mt-2 font-display text-xl font-bold uppercase text-chrome">{t("not.title")}</h2>
            <ul className="mt-4 grid gap-2.5">
              {nots.map((x) => (
                <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-brand-ink-dim">
                  <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </GlowCard>
        </section>

        <section className="mb-20">
          <SectionHeading eyebrow={t("guards.eyebrow")} title={t("guards.title")} intro={t("guards.intro")} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {guards.map((g) => (
              <div key={g.title} className="glow-border rounded-2xl bg-brand-surface p-4">
                <p className="text-sm font-bold text-brand-ink">🛡 {g.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{g.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-20">
          <SectionHeading eyebrow={t("start.eyebrow")} title={t("start.title")} intro={t("start.intro")} />
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Button href="/trial">{t("start.buy")}</Button>
            <Button href="/how-it-works" variant="secondary">
              {t("start.plans")}
            </Button>
          </div>
          <p className="mt-4 text-center text-xs text-brand-ink-dim">{t("start.note")}</p>
        </section>

        <section className="mb-16">
          <SectionHeading eyebrow={t("faq.eyebrow")} title={t("faq.title")} />
          <div className="grid gap-3">
            {faq.map((f) => (
              <details key={f.q} className="faq-item glow-border rounded-2xl bg-brand-surface">
                <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4">
                  <span className="text-sm font-semibold text-brand-ink">{f.q}</span>
                  <span aria-hidden="true" className="faq-plus flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-brand-accent/40 text-lg leading-none text-brand-accent">
                    +
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-brand-ink-dim">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <RiskNotice title={tRisk("noticeTitle")} body={tRisk("noticeBody")} />
      </div>
    </>
  );
}
