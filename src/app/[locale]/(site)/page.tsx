import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { withMembers } from "@/lib/telegram";
import { Hero } from "@/components/sections/Hero";
import { PanelMockup } from "@/components/sections/PanelMockup";
import { MarketTicker } from "@/components/sections/MarketTicker";
import { LiveWins } from "@/components/sections/LiveWins";
import { HeroLive } from "@/components/sections/HeroLive";
import { FounderPrice } from "@/components/founder/FounderPrice";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { ProfilesSection } from "@/components/sections/ProfilesSection";
import { StepList, type Step } from "@/components/sections/StepList";
import { RiskNotice } from "@/components/sections/RiskNotice";
import { VerifiedSoon } from "@/components/sections/VerifiedSoon";
import { CheckList } from "@/components/sections/CheckList";
import { ResultsCarousel } from "@/components/results/ResultsCarousel";
import { GlowCard } from "@/components/brand/GlowCard";
import {
  IconCandles,
  IconChartUp,
  IconChat,
  IconClock,
  IconLock,
  IconRocket,
  IconServer,
  IconShield,
  IconSliders,
  IconSpark,
  IconTarget,
  IconTelegram,
  IconUser,
} from "@/components/brand/icons";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { siteConfig } from "@/lib/site-config";
import { PARTNER_LOGOS, hasPartnerLogo } from "@/lib/partnerLogos";
import { getHomeResultImages } from "@/lib/results";
import { telegramMembers } from "@/lib/telegram";
import { HomeStats } from "@/components/home/HomeStats";
import { SignalsLive, type SignalsLiveLabels } from "@/components/home/SignalsLive";
import { AiTerminal, type AiTerminalLabels } from "@/components/home/AiTerminal";
import { WorldMap } from "@/components/home/WorldMap";
import { RevealOnScroll } from "@/components/home/RevealOnScroll";
import { StackDeck } from "@/components/home/StackDeck";
import { HomeToasts, type ToastLabels } from "@/components/home/HomeToasts";
import { V8Library, type V8Labels } from "@/components/home/V8Library";
import type { CSSProperties } from "react";

// atraso da cascata de cada cartão (efeito ao rolar, 2026-12-02)
const delay = (i: number) => ({ ["--d" as string]: `${(i % 6) * 80}ms` }) as CSSProperties;

type Props = { params: Promise<{ locale: string }> };

const BENEFIT_ICONS = [
  IconClock,
  IconShield,
  IconSpark,
  IconCandles,
  IconLock,
  IconChat,
];
const AI_ICONS = [IconSpark, IconCandles, IconChartUp, IconChat];
// Tudo o que a licença entrega (2026-12-01): robô, Ai X Estratégias, Ai X Signals, Connector, Mesa Pro, Sala/Ranking
const ECO_ICONS = [IconRocket, IconSliders, IconTarget, IconServer, IconCandles, IconChartUp];

type EcoItem = { name: string; tag: string; body: string };

type Item = { title: string; body: string };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({
    locale,
    href: "/",
    namespace: "Metadata.home",
    absoluteTitle: true,
  });
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  const tRisk = await getTranslations("Risk");
  const tProducts = await getTranslations("Products");
  const tProfiles = await getTranslations("Profiles");
  const benefits = t.raw("benefits.items") as Item[];
  const steps = t.raw("how.items") as Step[];
  const aiItems = t.raw("ai.items") as Item[];
  const ecoItems = t.raw("ecosystem.items") as EcoItem[];
  const safetyItems = t.raw("safety.items") as string[];
  const panelItems = t.raw("panel.items") as string[];
  const trust = await withMembers(t.raw("hero.trust") as string[], locale);
  const homeResults = getHomeResultImages();
  const members = await telegramMembers();
  const sl = t.raw("signalsLive") as SignalsLiveLabels & { eyebrow: string; title: string; intro: string; cta: string };
  const term = t.raw("terminal") as AiTerminalLabels;

  // Resumo das licenças: preços vêm das mesmas chaves que o checkout usa (Products.license.*).
  const plans: {
    key: string;
    label: string;
    price: string;
    period: string;
    from?: string;
    originalPrice?: string;
    note: string;
    href: string;
    highlight?: boolean;
  }[] = [
    {
      key: "pass",
      label: t("plans.passLabel"),
      price: t("plans.passPrice"),
      from: t("plans.passFrom"),
      period: "",
      note: t("plans.passNote"),
      href: "/trial",
    },
    // 2026-12-10: plano Start (porta de entrada)
    {
      key: "start",
      label: tProducts("license.start.label"),
      price: tProducts("license.start.price"),
      period: tProducts("license.start.period"),
      note: tProducts("license.start.note"),
      href: "/products#licenses",
    },
    {
      key: "monthly",
      label: tProducts("license.oneMonth.label"),
      price: tProducts("license.oneMonth.price"),
      period: tProducts("license.oneMonth.period"),
      note: tProducts("license.oneMonth.note"),
      href: "/products#licenses",
    },
    {
      key: "lifetime",
      label: tProducts("license.lifetime.label"),
      price: tProducts("license.lifetime.price"),
      period: tProducts("license.lifetime.period"),
      originalPrice: tProducts("license.lifetime.originalPrice"),
      note: tProducts("license.lifetime.note"),
      href: "/products#licenses",
      highlight: true,
    },
  ];

  return (
    <>
      <Hero
        eyebrow={t("hero.eyebrow")}
        title={t("hero.title")}
        subtitle={t("hero.subtitle")}
        ctaPrimary={t("hero.ctaPrimary")}
        ctaPrimaryHref="/products"
        ctaSecondary={t("hero.ctaSecondary")}
        ctaSecondaryHref="/trial"
        ctaTertiary={t("hero.ctaTertiary")}
        ctaTertiaryHref={siteConfig.telegramUrl}
        trust={trust}
        visual={<HeroLive fallback={<PanelMockup />} />}
        brand
        canvas
      />

      <section aria-label={t("market.title")}>
        <MarketTicker />
      </section>

      {/* Números reais que sobem quando aparecem na tela (2026-12-02) */}
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12" data-reveal>
        <HomeStats
          members={members}
          years={new Date().getFullYear() - 2015}
          locale={locale}
          labels={t.raw("stats") as { members: string; wins: string; countries: string; years: string }}
        />
      </section>

      {/* Vitórias ao vivo: cada operação fechada no lucro, na hora (2026-11-29) */}
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-16">
        <LiveWins />
      </section>

      {/* Tudo o que você recebe: cada produto e o que é do Ai X Pro (2026-12-01) */}
      <section data-stack className="band mt-10 px-4 py-10 sm:mt-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            eyebrow={t("ecosystem.eyebrow")}
            title={t("ecosystem.title")}
            intro={t("ecosystem.intro")}
          />
          {/* celular (2026-12-05): 2 colunas e texto em até 4 linhas - Home mais curta */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
            {ecoItems.map((item, i) => {
              const Icon = ECO_ICONS[i % ECO_ICONS.length];
              const pro = item.tag === "Ai X Pro";
              return (
                <div key={item.name} data-reveal style={delay(i)}>
                <GlowCard className={`spot h-full !p-3 sm:!p-6 ${pro ? "pro-ring" : ""}`}>
                  <div className="flex flex-col items-start gap-2 sm:flex-row sm:gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-accent/10 sm:h-11 sm:w-11">
                      <Icon className="h-5 w-5 text-brand-accent sm:h-6 sm:w-6" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold leading-tight text-chrome sm:text-lg">{item.name}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            pro ? "border border-brand-accent/50 text-brand-accent" : "bg-brand-accent text-brand-bg"
                          }`}
                        >
                          {item.tag}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-4 text-[12px] leading-snug text-brand-ink-dim sm:line-clamp-none sm:text-sm sm:leading-relaxed">{item.body}</p>
                    </div>
                  </div>
                </GlowCard>
                </div>
              );
            })}
          </div>
          <div className="mx-auto mt-6 flex max-w-3xl flex-col items-center gap-4 text-center">
            <p className="text-sm text-brand-ink-dim">{t("ecosystem.proNote")}</p>
            <Button href="/products" variant="secondary">
              {t("ecosystem.cta")}
            </Button>
          </div>
        </div>
      </section>

      {/* v8 (2026-12-14): biblioteca das estratégias aprovadas no laboratório - aparece sozinha quando a v8 for a versão atual */}
      <V8Library locale={locale} labels={t.raw("v8") as V8Labels} />

      {/* Ai X Signals ao vivo: placar dos últimos 30 dias e últimos sinais encerrados (2026-12-02) */}
      <section data-stack className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-20">
        <SectionHeading eyebrow={sl.eyebrow} title={sl.title} intro={sl.intro} />
        <div data-reveal>
          <SignalsLive locale={locale} labels={sl} />
        </div>
        <div className="mt-8 text-center">
          <Button href="/signals" variant="secondary">
            {sl.cta}
          </Button>
        </div>
      </section>

      {/* Por que usar: vantagens - só no computador (2026-12-05: no celular o mesmo conteúdo está no Como funciona) */}
      <section data-stack className="band hidden px-4 py-10 sm:block sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow={t("benefits.eyebrow")}
          title={t("benefits.title")}
          intro={t("benefits.intro")}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {benefits.map((item, i) => {
            const Icon = BENEFIT_ICONS[i % BENEFIT_ICONS.length];
            return (
              <div key={item.title} data-reveal style={delay(i)}>
              <GlowCard className="spot h-full !p-4 sm:!p-6">
                {/* celular: ícone ao lado do texto (Home mais curta, 2026-11-30); computador: ícone em cima */}
                <div className="flex items-start gap-3 sm:block">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-accent/10 sm:h-11 sm:w-11">
                    <Icon className="h-5 w-5 text-brand-accent sm:h-6 sm:w-6" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-bold text-brand-ink sm:mt-4 sm:text-base">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-brand-ink-dim sm:mt-1.5 sm:text-sm">
                      {item.body}
                    </p>
                  </div>
                </div>
              </GlowCard>
              </div>
            );
          })}
        </div>
        </div>
      </section>

      {/* Como funciona em 4 passos */}
      <section data-stack className="px-4 py-10 sm:px-6 sm:py-20" data-reveal>
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow={t("how.eyebrow")} title={t("how.title")} />
          <StepList steps={steps} columns={4} />
          <div className="mt-8 text-center">
            <Button href="/how-it-works" variant="secondary">
              {t("how.cta")}
            </Button>
          </div>
        </div>
      </section>

      {/* Onde está a IA */}
      <section data-stack className="band px-4 py-10 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={t("ai.eyebrow")} title={t("ai.title")} />
        {/* celular (2026-12-05): só o terminal com a análise real - os cartões ficam no computador */}
        <div className="hidden grid-cols-2 gap-2.5 sm:grid sm:gap-4 lg:grid-cols-4">
          {aiItems.map((item, i) => {
            const Icon = AI_ICONS[i % AI_ICONS.length];
            return (
              <div
                key={item.title}
                data-reveal
                style={delay(i)}
                className="spot glow-border hover-card flex flex-col items-start gap-2 rounded-2xl bg-gradient-to-b from-brand-surface-2 to-brand-surface p-3 sm:block sm:p-6"
              >
                <Icon className="h-7 w-7 shrink-0 text-brand-accent sm:h-8 sm:w-8" />
                <div>
                  <h3 className="font-display text-sm font-bold leading-tight text-chrome sm:mt-4 sm:text-lg">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-4 text-[12px] leading-snug text-brand-ink-dim sm:mt-2 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
                    {item.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        {/* Terminal: a análise real do trader sênior sendo digitada (2026-12-02) */}
        <div className="mx-auto max-w-3xl sm:mt-8" data-reveal>
          <AiTerminal locale={locale} labels={term} />
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-brand-ink-dim">
          {t("ai.honest")}
        </p>
        </div>
      </section>

      {/* Proteção da conta (2026-12-01): tudo que o robô faz pra proteger o saldo, sem parâmetro escondido */}
      <section data-stack className="px-4 py-10 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <SectionHeading
            eyebrow={t("safety.eyebrow")}
            title={t("safety.title")}
            intro={t("safety.intro")}
          />
          <GlowCard className="spot sm:!p-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-start md:gap-8" data-reveal>
              <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-accent/10 md:flex">
                <IconShield className="h-8 w-8 text-brand-accent" />
              </span>
              <CheckList items={safetyItems} className="flex-1 !gap-2 sm:!gap-3 sm:grid-cols-2 sm:gap-x-8" />
            </div>
          </GlowCard>
        </div>
      </section>

      {/* Perfis de risco */}
      <section data-stack className="band px-4 py-10 sm:px-6 sm:py-20">
        <div className="mx-auto hidden max-w-5xl sm:block">
          <ProfilesSection />
        </div>
        <div className="mx-auto max-w-md text-center sm:hidden">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">{tProfiles("eyebrow")}</p>
          <h2 className="mt-2 font-display text-xl font-extrabold uppercase text-chrome">{tProfiles("title")}</h2>
          <p className="mt-2 text-sm text-brand-ink-dim">{tProfiles("intro")}</p>
          <Link href="/products#profiles" className="mt-4 inline-block text-sm font-semibold text-brand-accent hover:underline">
            {tProfiles("seeAll")} →
          </Link>
        </div>
      </section>

      {/* Área do cliente - só no computador (2026-12-05: no celular repete o "Muito mais que um robô") */}
      <section data-stack className="mx-auto hidden max-w-5xl px-4 py-10 sm:block sm:px-6 sm:py-20">
        <GlowCard className="spot grid grid-cols-1 gap-6 sm:!p-8 md:grid-cols-[1fr_1.3fr] md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">
              {t("panel.eyebrow")}
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold uppercase text-chrome">
              {t("panel.title")}
            </h2>
          </div>
          <CheckList items={panelItems} />
        </GlowCard>
      </section>

      {/* Resultados */}
      <section data-stack className="pb-10 sm:pb-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={t("results.eyebrow")}
            title={t("results.title")}
            intro={t("results.intro")}
          />
        </div>
        {homeResults.length > 0 && <ResultsCarousel images={homeResults} />}
        <div className="mx-auto mt-10 max-w-3xl px-4 sm:px-6">
          <VerifiedSoon
            badge={t("results.verifiedBadge")}
            title={t("results.verifiedTitle")}
            body={t("results.verifiedBody")}
            href="/book"
            cta={t("results.bookCta")}
          />
          <div className="mt-8 text-center">
            <Button href="/results" variant="secondary">
              {t("results.cta")}
            </Button>
          </div>
        </div>
      </section>

      {/* Licenças (resumo) */}
      <section data-stack className="band px-4 py-10 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <SectionHeading
            eyebrow={t("plans.eyebrow")}
            title={t("plans.title")}
            intro={t("plans.intro")}
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <Link
                key={plan.key}
                href={plan.href}
                className={`hover-card relative flex flex-col rounded-2xl bg-brand-surface p-6 ${
                  plan.highlight
                    ? "border-2 border-brand-accent shadow-[0_0_40px_rgba(51,214,160,0.2)]"
                    : "glow-border"
                }`}
              >
                {plan.highlight && (
                  <span className="absolute -top-3 left-6 rounded-full bg-brand-accent px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-bg">
                    {t("plans.popular")}
                  </span>
                )}
                <span className="font-display text-base font-bold text-brand-accent">
                  {plan.label}
                </span>
                <span className="mt-3 font-display text-3xl font-extrabold text-chrome">
                  {plan.key === "pass" || plan.key === "start" ? (
                    <>
                      {plan.from && (
                        <span className="mr-2 text-base font-medium text-brand-ink-dim">
                          {plan.from}
                        </span>
                      )}
                      {plan.originalPrice && (
                        <span className="mr-2 text-base font-medium text-brand-ink-dim line-through">
                          {plan.originalPrice}
                        </span>
                      )}
                      {plan.price}
                      <span className="text-base font-medium text-brand-ink-dim">
                        {plan.period}
                      </span>
                    </>
                  ) : (
                    <FounderPrice
                      plan={plan.key === "lifetime" ? "lifetime" : "monthly"}
                      regular={plan.originalPrice ?? plan.price}
                      period={plan.period}
                    >
                      {plan.from && (
                        <span className="mr-2 text-base font-medium text-brand-ink-dim">
                          {plan.from}
                        </span>
                      )}
                      {plan.originalPrice && (
                        <span className="mr-2 text-base font-medium text-brand-ink-dim line-through">
                          {plan.originalPrice}
                        </span>
                      )}
                      {plan.price}
                      <span className="text-base font-medium text-brand-ink-dim">
                        {plan.period}
                      </span>
                    </FounderPrice>
                  )}
                </span>
                <span className="mt-2 text-sm text-brand-ink-dim">
                  {plan.note}
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-5 text-center text-sm text-brand-ink-dim">
            {t("plans.ibNote")}
          </p>
          <p className="mt-2 text-center text-sm text-brand-ink-dim">{t("plans.payNote")}</p>
          <div className="mt-8 text-center">
            <Button href="/products">{t("plans.cta")}</Button>
          </div>
        </div>
      </section>

      {/* Quem está por trás */}
      <section data-stack className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-20">
        <GlowCard className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8 sm:!p-8">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-accent/10">
            <IconUser className="h-9 w-9 text-brand-accent" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">
              {t("aboutTeaser.eyebrow")}
            </p>
            <h2 className="mt-2 font-display text-xl font-bold text-chrome sm:text-2xl">
              {t("aboutTeaser.title")}
            </h2>
            <p className="mt-3 text-brand-ink-dim">{t("aboutTeaser.body")}</p>
            <Link
              href="/about"
              className="group mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-accent"
            >
              {t("aboutTeaser.cta")}
              <span
                aria-hidden="true"
                className="transition-transform duration-200 group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
          </div>
        </GlowCard>
      </section>

      {/* Comunidade global: países com clientes e com visitas (2026-12-02) */}
      <section data-stack className="band px-4 py-10 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <SectionHeading eyebrow={t("world.eyebrow")} title={t("world.title")} intro={t("world.intro")} />
          <div data-reveal>
            <WorldMap labels={{ clients: t("world.clients"), visits: t("world.visits") }} />
          </div>
        </div>
      </section>

      {/* Corretoras parceiras */}
      <section data-stack className="mx-auto max-w-5xl px-4 py-10 text-center sm:px-6 sm:py-16">
        <h2 className="font-display text-xl font-bold uppercase text-chrome sm:text-2xl">
          {t("partners.title")}
        </h2>
        <p className="mx-auto mb-8 mt-3 max-w-2xl text-sm text-brand-ink-dim">
          {t("partners.body")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          {PARTNER_LOGOS.map(({ slug, name }) =>
            hasPartnerLogo(slug) ? (
              <div
                key={slug}
                className="flex h-16 w-32 items-center justify-center rounded-xl bg-white p-3 transition-transform duration-200 hover:scale-105 sm:h-20 sm:w-40 sm:p-4"
              >
                <Image
                  src={`/brokers/${slug}.png`}
                  alt={name}
                  width={140}
                  height={48}
                  unoptimized
                  className="h-auto max-h-10 w-auto object-contain"
                />
              </div>
            ) : (
              <span
                key={slug}
                className="cursor-default rounded-full border border-brand-accent/40 bg-brand-accent/5 px-4 py-2 text-sm font-semibold text-brand-accent"
              >
                {name}
              </span>
            ),
          )}
        </div>
      </section>

      {/* Chamada final */}
      <section data-stack className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
        <div className="hero-glow relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-surface-2 to-brand-surface px-6 py-12 text-center sm:px-12">
          <h2 className="text-balance font-display text-2xl font-extrabold uppercase text-chrome sm:text-3xl">
            {t("finalCta.title")}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-ink-dim">
            {t("finalCta.body")}
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button href="/trial">{t("finalCta.primary")}</Button>
            <Button href={siteConfig.telegramDmUrl} variant="secondary">
              <IconTelegram className="!h-4 !w-4" />
              {t("finalCta.secondary")}
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-10 sm:px-6 sm:pb-16">
        <RiskNotice title={tRisk("noticeTitle")} body={tRisk("noticeBody")} />
      </section>
      <RevealOnScroll />
      {/* 2026-12-06: seções em cartões que empilham ao rolar */}
      <StackDeck />
      {/* avisos de lucro de clientes reais (2026-12-05) */}
      <HomeToasts locale={locale} labels={t.raw("toasts") as ToastLabels} />
    </>
  );
}
