import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { GlowCard } from "@/components/brand/GlowCard";
import { IconClock, IconShield, IconSpark, IconTarget } from "@/components/brand/icons";
import { SpecTable } from "@/components/sections/SpecTable";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { ProfilesSection } from "@/components/sections/ProfilesSection";
import { RiskNotice } from "@/components/sections/RiskNotice";
import { Button } from "@/components/ui/Button";
import { HeroCanvas } from "@/components/home/HeroCanvas";
import { HomeStats } from "@/components/home/HomeStats";
import { RevealOnScroll } from "@/components/home/RevealOnScroll";
import { telegramMembers } from "@/lib/telegram";
import type { CSSProperties } from "react";

type Props = { params: Promise<{ locale: string }> };
type Item = { title: string; body: string };
type Way = { icon: string; tag: string; title: string; lead: string; points: string[] };

const DAY_ICONS = [IconClock, IconTarget, IconShield, IconSpark];
const delay = (i: number) => ({ ["--d" as string]: `${(i % 6) * 80}ms` }) as CSSProperties;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/how-it-works", namespace: "Metadata.howItWorks" });
}

// COMO FUNCIONA (refeita em 2026-12-05, pedido do Alesson: "precisa gerar impacto à primeira vista"):
// topo com o fluxo animado Você escolhe → o robô executa → você acompanha, números reais, 4 passos, as duas formas de operar
// (robô e Ai X Signals + Connector), o dia do robô, as proteções, IA x regra, perfis, detalhes técnicos e o Roadmap.
export default async function HowItWorksPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tHome, tRisk, members] = await Promise.all([getTranslations("HowItWorks"), getTranslations("Home"), getTranslations("Risk"), telegramMembers()]);
  const flow = t.raw("hero.flow") as Item[];
  const facts = t.raw("hero.facts") as { value: string; label: string }[];
  const steps = t.raw("steps.items") as Item[];
  const ways = t.raw("ways.items") as Way[];
  const dayItems = t.raw("day.items") as Item[];
  const safety = tHome.raw("safety.items") as string[];
  const techSteps = t.raw("tech.steps") as Item[];
  const specs = [
    { label: t("specs.platform"), value: t("specs.platformValue") },
    { label: t("specs.chart"), value: t("specs.chartValue") },
    { label: t("specs.accountType"), value: t("specs.accountTypeValue") },
    { label: t("specs.spread"), value: t("specs.spreadValue") },
    { label: t("specs.operation"), value: t("specs.operationValue") },
    { label: t("specs.dashboard"), value: t("specs.dashboardValue") },
    { label: t("specs.languages"), value: t("specs.languagesValue") },
  ];

  return (
    <>
      <RevealOnScroll />
      {/* ===== TOPO: o fluxo inteiro numa tela ===== */}
      <section className="hero-glow relative overflow-hidden border-b border-brand-hairline px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14">
        <div className="hero-glow-layer pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <HeroCanvas />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-brand-accent">{t("hero.eyebrow")}</p>
          <h1 className="max-w-4xl font-display text-[2.1rem] font-extrabold uppercase leading-[1.02] text-chrome sm:text-6xl">{t("hero.title")}</h1>
          <p className="max-w-2xl text-base leading-relaxed text-brand-ink-dim sm:text-lg">{t("hero.intro")}</p>

          {/* fluxo animado: um pulso corre de um passo pro outro */}
          <ol className="mt-2 grid w-full max-w-5xl grid-cols-1 gap-0 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
            {flow.map((f, i) => (
              <li key={f.title} className="contents">
                <div className="flow-node glow-border flex flex-row items-center gap-3 rounded-2xl bg-brand-surface/90 px-4 py-3 text-left backdrop-blur sm:flex-col sm:gap-2 sm:py-5 sm:text-center" style={{ animationDelay: `${i * 1.2}s` }}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-accent/15 text-2xl sm:h-12 sm:w-12" aria-hidden="true">
                    {["🎛️", "🤖", "📱"][i]}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5 sm:items-center sm:gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-accent">{`0${i + 1}`}</span>
                    <h2 className="font-display text-base font-bold text-brand-ink sm:text-lg">{f.title}</h2>
                    <p className="text-[13px] leading-snug text-brand-ink-dim sm:text-sm">{f.body}</p>
                  </span>
                </div>
                {i < flow.length - 1 && (
                  <div aria-hidden="true" className="flow-link relative mx-auto h-5 w-0.5 sm:my-auto sm:h-0.5 sm:w-14">
                    <span className="flow-packet" style={{ animationDelay: `${i * 1.2}s` }} />
                  </div>
                )}
              </li>
            ))}
          </ol>

          <div className="grid w-full max-w-5xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-brand-hairline bg-brand-hairline sm:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label} className="flex flex-col items-center justify-center bg-brand-surface/95 px-3 py-4 text-center">
                <span className="font-display text-2xl font-extrabold text-brand-accent sm:text-3xl">{f.value}</span>
                <span className="mt-1 text-[12px] leading-snug text-brand-ink-dim sm:text-sm">{f.label}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="/products" variant="neon">
              {t("hero.cta")}
            </Button>
            <Button href="/results" variant="secondary">
              {t("hero.cta2")}
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        {/* ===== 4 PASSOS ===== */}
        <section className="mb-16 sm:mb-20" data-reveal>
          <SectionHeading eyebrow={t("steps.eyebrow")} title={t("steps.heading")} />
          <ol className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} data-reveal style={delay(i)} className="relative rounded-2xl border border-brand-hairline bg-brand-surface p-5">
                <span className="font-display text-4xl font-extrabold text-brand-accent/30">{i + 1}</span>
                <h3 className="mt-1 text-base font-bold text-brand-ink">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-brand-ink-dim">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ===== DUAS FORMAS DE OPERAR ===== */}
        <section className="mb-16 sm:mb-20" data-reveal>
          <SectionHeading eyebrow={t("ways.eyebrow")} title={t("ways.heading")} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {ways.map((w, i) => (
              <div
                key={w.title}
                data-reveal
                style={delay(i)}
                className={`pro-ring flex flex-col gap-3 rounded-2xl border p-5 sm:p-6 ${i === 0 ? "border-brand-accent/40 bg-gradient-to-br from-brand-accent/10 to-brand-surface" : "border-sky-400/40 bg-gradient-to-br from-sky-400/10 to-brand-surface"}`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl" aria-hidden="true">
                    {w.icon}
                  </span>
                  <div>
                    <p className={`text-[11px] font-bold uppercase tracking-[0.18em] ${i === 0 ? "text-brand-accent" : "text-sky-300"}`}>{w.tag}</p>
                    <h3 className="font-display text-xl font-bold text-brand-ink">{w.title}</h3>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-brand-ink">{w.lead}</p>
                <ul className="grid gap-2">
                  {w.points.map((p) => (
                    <li key={p} className="flex gap-2 text-sm leading-snug text-brand-ink-dim">
                      <span className={i === 0 ? "text-brand-accent" : "text-sky-300"}>✓</span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-sm text-brand-ink-dim">{t("ways.note")}</p>
        </section>

        {/* ===== O DIA DO ROBÔ ===== */}
        <section className="mb-16 sm:mb-20" data-reveal>
          <SectionHeading eyebrow={t("day.eyebrow")} title={t("day.heading")} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {dayItems.map((item, i) => {
              const Icon = DAY_ICONS[i % DAY_ICONS.length];
              return (
                <GlowCard key={item.title} className="flex items-start gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-accent/10">
                    <Icon className="h-6 w-6 text-brand-accent" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-brand-ink">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-brand-ink-dim">{item.body}</p>
                  </div>
                </GlowCard>
              );
            })}
          </div>
        </section>

        {/* ===== PROTEÇÕES (as mesmas da Home) ===== */}
        <section className="mb-16 sm:mb-20" data-reveal>
          <SectionHeading eyebrow={tHome("safety.eyebrow")} title={t("safetyTitle", { n: safety.length })} />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {safety.map((s, i) => (
              <li key={s} data-reveal style={delay(i)} className="flex gap-3 rounded-xl border border-brand-hairline bg-brand-surface p-4 text-sm leading-snug text-brand-ink">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-accent/15 text-xs font-extrabold text-brand-accent">{i + 1}</span>
                {s}
              </li>
            ))}
          </ul>
        </section>

        {/* ===== IA x REGRA ===== */}
        <section className="mb-16 sm:mb-20" data-reveal>
          <div className="glow-border rounded-2xl bg-gradient-to-br from-brand-surface-2 to-brand-surface p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold uppercase text-chrome">{t("honest.title")}</h2>
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <p className="rounded-xl bg-brand-bg/40 p-4 text-sm leading-relaxed text-brand-ink">{t("honest.ai")}</p>
              <p className="rounded-xl bg-brand-bg/40 p-4 text-sm leading-relaxed text-brand-ink">{t("honest.rules")}</p>
            </div>
            <p className="mt-4 text-sm text-brand-ink-dim">{t("honest.note")}</p>
          </div>
        </section>

        <section className="mb-14">
          <ProfilesSection />
        </section>

        {/* ===== NÚMEROS REAIS ===== */}
        <section className="mb-14" data-reveal>
          <HomeStats members={members} years={new Date().getFullYear() - 2015} locale={locale} labels={tHome.raw("stats") as { members: string; wins: string; countries: string; years: string }} />
        </section>

        {/* Detalhes técnicos (fechado por padrão) */}
        <details className="faq-item glow-border mb-14 rounded-2xl bg-brand-surface">
          <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 sm:px-6">
            <h2 className="font-display text-base font-semibold uppercase text-brand-ink">{t("tech.title")}</h2>
            <span aria-hidden="true" className="faq-plus flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-brand-accent/40 text-lg leading-none text-brand-accent">
              +
            </span>
          </summary>
          <div className="grid grid-cols-1 gap-6 px-5 pb-6 sm:px-6 lg:grid-cols-2">
            <ul className="grid gap-4">
              {techSteps.map((s) => (
                <li key={s.title} className="text-sm">
                  <p className="font-semibold text-brand-ink">{s.title}</p>
                  <p className="mt-1 leading-relaxed text-brand-ink-dim">{s.body}</p>
                </li>
              ))}
            </ul>
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">{t("specs.heading")}</p>
              <SpecTable rows={specs} bare />
            </div>
          </div>
        </details>

        {/* ===== ROADMAP ===== */}
        <section className="mb-14" data-reveal>
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-brand-surface-2 to-brand-surface p-6 text-center sm:flex-row sm:text-left">
            <span className="text-4xl" aria-hidden="true">
              🗺️
            </span>
            <div className="flex-1">
              <h2 className="font-display text-xl font-bold uppercase text-chrome">{t("roadmap.title")}</h2>
              <p className="mt-1 text-sm text-brand-ink-dim">{t("roadmap.body")}</p>
            </div>
            <Button href="/roadmap" variant="secondary">
              {t("roadmap.button")}
            </Button>
          </div>
        </section>

        <div className="mb-14">
          <RiskNotice title={tRisk("noticeTitle")} body={tRisk("noticeBody")} />
        </div>

        <GlowCard className="flex flex-col items-center gap-4 text-center">
          <h2 className="font-display text-2xl font-bold uppercase text-chrome">{t("cta.title")}</h2>
          <p className="max-w-md text-brand-ink-dim">{t("cta.body")}</p>
          <Button href="/products">{t("cta.button")}</Button>
        </GlowCard>
      </div>
    </>
  );
}
