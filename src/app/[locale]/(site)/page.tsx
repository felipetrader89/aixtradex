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
import { SectionHeading } from "@/components/sections/SectionHeading";
import { ProfilesSection } from "@/components/sections/ProfilesSection";
import { StepList, type Step } from "@/components/sections/StepList";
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
import { partnerBrokers, siteConfig } from "@/lib/site-config";
import { hasPartnerLogo } from "@/lib/partnerLogos";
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
// Área do cliente (15/12): Dashboard, Sala de Operações, Signals, Estratégias, Mesa Pro, Contas MT4, Histórico, Ranking
const PANEL_ICONS = [IconChartUp, IconUser, IconTarget, IconSliders, IconCandles, IconServer, IconClock, IconSpark];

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

  const tProfiles = await getTranslations("Profiles");
  const benefits = t.raw("benefits.items") as Item[];
  const steps = t.raw("how.items") as Step[];
  const aiItems = t.raw("ai.items") as Item[];
  const ecoItems = t.raw("ecosystem.items") as EcoItem[];
  const safetyItems = t.raw("safety.items") as string[];
  const panelItems = t.raw("panel.items") as string[];
  const panelTiles = t.raw("panel.tiles") as string[];
  const howFacts = t.raw("how.facts") as { v: string; l: string }[];
  const safetyLayers = t.raw("safety.layers") as { t: string; d: string }[];
  const finalSteps = t.raw("finalCta.steps") as { t: string; d: string }[];
  const finalChips = t.raw("finalCta.chips") as string[];
  const partnerHow = t.raw("partners.how") as string[];
  const aboutPoints = t.raw("aboutTeaser.points") as string[];
  const aboutFacts = await withMembers((await getTranslations("About")).raw("facts") as { value: string; label: string }[], locale);
  const trust = await withMembers(t.raw("hero.trust") as string[], locale);
  const homeResults = getHomeResultImages();
  const members = await telegramMembers();
  const sl = t.raw("signalsLive") as SignalsLiveLabels & { eyebrow: string; title: string; intro: string; cta: string };
  const term = t.raw("terminal") as AiTerminalLabels;

  // 2026-12-14 (Alesson): a Home não mostra preço nem oferta - todo botão leva pro plano grátis (/trial)
  const freeSteps = t.raw("free.steps") as { t: string; d: string }[];
  const freeGets = t.raw("free.gets") as string[];

  return (
    <>
      {/* 2026-12-15 (Alesson): no computador a abertura é UMA TELA - menu em cima, faixa de cotações embaixo e, no meio, a headline,
          o painel e os números. Fica parada (sticky) e os cartões entram por cima, da direita pra esquerda (StackDeck). */}
      <div className="home-stage" data-home-stage>
      <Hero
        eyebrow={t("hero.eyebrow")}
        title={t("hero.title")}
        subtitle={t("hero.subtitle")}
        ctaPrimary={t("hero.ctaPrimary")}
        ctaPrimaryHref="/trial"
        ctaSecondary={t("hero.ctaSecondary")}
        ctaSecondaryHref="/how-it-works"
        ctaTertiary={t("hero.ctaTertiary")}
        ctaTertiaryHref={siteConfig.telegramUrl}
        trust={trust}
        visual={<HeroLive fallback={<PanelMockup />} />}
        brand
        canvas
      />

      <section aria-label={t("market.title")} className="home-stage-ticker">
        <MarketTicker />
      </section>

      {/* Números reais que sobem quando aparecem na tela (2026-12-02) */}
      <section className="home-stage-stats mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12" data-reveal>
        <HomeStats
          members={members}
          years={new Date().getFullYear() - 2015}
          locale={locale}
          labels={t.raw("stats") as { members: string; wins: string; countries: string; years: string }}
        />
      </section>
      </div>

      {/* Vitórias ao vivo: cada operação fechada no lucro, na hora (2026-11-29) - 2026-12-15: vira cartão também */}
      <section data-stack className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-16">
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
                <GlowCard className={`eco-tile spot h-full !p-3 sm:!p-6 ${pro ? "pro-ring" : ""}`}>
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
          <div className="eco-foot mx-auto mt-6 flex max-w-3xl flex-col items-center gap-4 text-center">
            <p className="text-sm text-brand-ink-dim">{t("ecosystem.proNote")}</p>
            <Button href="/trial" variant="secondary">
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
              <GlowCard className="ben-tile spot h-full !p-4 sm:!p-6">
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
          {/* 15/12 (Alesson: cartão meio vazio) - o que a pessoa precisa saber antes de começar */}
          <ul className="how-facts mt-6 hidden grid-cols-2 gap-3 sm:grid lg:grid-cols-4">
            {howFacts.map((f) => (
              <li key={f.v} className="rounded-2xl border border-brand-accent/25 bg-brand-accent/[0.05] px-4 py-3 text-center">
                <p className="font-display text-xl font-extrabold text-brand-accent">{f.v}</p>
                <p className="mt-1 text-[13px] leading-snug text-brand-ink-dim">{f.l}</p>
              </li>
            ))}
          </ul>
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
                className="ai-card spot glow-border hover-card flex flex-col items-start gap-2 rounded-2xl bg-gradient-to-b from-brand-surface-2 to-brand-surface p-3 sm:block sm:p-6"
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
          {/* 15/12: as 4 camadas (ordem, par, estratégia, conta) - cada uma com meta e limite próprios */}
          <div className="mt-5 hidden sm:block">
            <p className="mb-3 text-center text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("safety.layersTitle")}</p>
            <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {safetyLayers.map((l, i) => (
                <li key={l.t} className="relative rounded-2xl border border-brand-hairline bg-brand-surface/80 px-4 py-3">
                  <span className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-accent/15 font-display text-sm font-extrabold text-brand-accent">{i + 1}</span>
                    <span className="font-display text-base font-bold text-chrome">{l.t}</span>
                  </span>
                  <span className="mt-1.5 block text-[13px] leading-snug text-brand-ink-dim">{l.d}</span>
                  {i < safetyLayers.length - 1 && (
                    <span className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-lg text-brand-accent lg:block" aria-hidden>›</span>
                  )}
                </li>
              ))}
            </ol>
          </div>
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
          <Link href="/how-it-works" className="mt-4 inline-block text-sm font-semibold text-brand-accent hover:underline">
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
            <p className="mt-3 text-sm leading-relaxed text-brand-ink-dim">{t("panel.intro")}</p>
            <div className="mt-5">
              <Button href="/trial">{t("panel.cta")}</Button>
            </div>
          </div>
          <CheckList items={panelItems} />
          {/* 15/12: o que tem dentro do painel - um quadrado por área (mesmo desenho do menu do painel) */}
          <ul className="grid grid-cols-4 gap-2.5 md:col-span-2 lg:grid-cols-8">
            {panelTiles.map((label, i) => {
              const Icon = PANEL_ICONS[i % PANEL_ICONS.length];
              return (
                <li key={label} className="flex flex-col items-center gap-1.5 rounded-xl border border-brand-hairline bg-brand-bg/50 px-2 py-3 text-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-accent/10 text-brand-accent [&_svg]:!h-5 [&_svg]:!w-5" aria-hidden>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[12px] font-semibold leading-tight text-brand-ink">{label}</span>
                </li>
              );
            })}
          </ul>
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

      {/* 2026-12-14 COMECE GRÁTIS (no lugar da tabela de preços - os planos ficam dentro do painel) */}
      <section data-stack className="band relative overflow-hidden px-4 py-10 sm:px-6 sm:py-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-64 w-2/3 rounded-full bg-brand-accent/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto max-w-5xl">
          <SectionHeading eyebrow={t("free.eyebrow")} title={t("free.title")} intro={t("free.intro")} />
          <ol className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            {freeSteps.map((st, i) => (
              <li key={st.t} data-reveal style={delay(i)} className="free-step glow-border relative flex items-start gap-3 rounded-2xl bg-brand-surface/90 p-4 sm:flex-col sm:p-6">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-accent to-brand-accent-dark font-display text-lg font-extrabold text-brand-bg shadow-[0_0_20px_rgba(51,214,160,0.35)]">
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-base font-bold text-chrome sm:text-lg">{st.t}</span>
                  <span className="mt-1 block text-sm text-brand-ink-dim">{st.d}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="free-gets mt-5 rounded-2xl border border-brand-accent/40 bg-brand-accent/[0.06] p-4 sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("free.getsTitle")}</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {freeGets.map((g) => (
                <li key={g} className="flex items-start gap-2 text-sm text-brand-ink">
                  <span className="mt-0.5 text-brand-accent">✓</span>
                  <span>{g}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-brand-ink-dim">{t("free.more")}</p>
          </div>
          <div className="mt-8 flex flex-col items-center gap-2 text-center">
            <Button href="/trial">{t("free.cta")}</Button>
            <p className="text-xs text-brand-ink-dim">{t("free.note")}</p>
          </div>
        </div>
      </section>

      {/* Quem está por trás - 15/12 (Alesson: cartão meio vazio): o texto, o que ele faz no dia a dia, os números e o contato direto */}
      <section data-stack className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-20">
        <GlowCard className="grid gap-6 sm:!p-8 md:grid-cols-[1.45fr_1fr] md:items-center md:gap-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-accent/10">
              <IconUser className="h-9 w-9 text-brand-accent" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">{t("aboutTeaser.eyebrow")}</p>
              <h2 className="mt-2 font-display text-xl font-bold text-chrome sm:text-2xl">{t("aboutTeaser.title")}</h2>
              <p className="mt-3 text-brand-ink-dim">{t("aboutTeaser.body")}</p>
              <ul className="mt-4 grid gap-1.5 text-sm text-brand-ink">
                {aboutPoints.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <span className="text-brand-accent">✓</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Link href="/about" className="group inline-flex items-center gap-1.5 text-sm font-semibold text-brand-accent">
                  {t("aboutTeaser.cta")}
                  <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1">→</span>
                </Link>
                <a href={siteConfig.telegramBotUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink-dim hover:text-brand-accent">
                  <IconTelegram className="!h-4 !w-4" />
                  {t("aboutTeaser.telegram")}
                </a>
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-3 md:grid-cols-1">
            {aboutFacts.map((f) => (
              <div key={f.label} className="flex flex-col-reverse items-center rounded-2xl border border-brand-hairline bg-brand-bg/50 px-2 py-4 text-center md:flex-row-reverse md:justify-end md:gap-3 md:px-5 md:text-left">
                <dt className="mt-1 text-[11px] leading-snug text-brand-ink-dim sm:text-xs md:mt-0">{f.label}</dt>
                <dd className="font-display text-2xl font-extrabold text-chrome sm:text-3xl">{f.value}</dd>
              </div>
            ))}
          </dl>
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

      {/* Corretoras parceiras - 15/12 (Alesson: o desconto da parceira é a comissão dele - precisa aparecer no funil): a oferta
          (20% todo mês, sem mostrar preço - preço só no painel), como funciona em 3 passos e cada parceira com o link e o Código IB */}
      <section data-stack className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">{t("partners.eyebrow")}</p>
          <h2 className="mt-2 font-display text-xl font-bold uppercase text-chrome sm:text-2xl">{t("partners.title")}</h2>
        </div>
        <div className="mt-5 rounded-2xl border border-brand-accent/40 bg-brand-accent/[0.06] p-4 text-center sm:p-5">
          <p className="font-display text-2xl font-extrabold text-brand-accent sm:text-3xl">{t("partners.offerTitle")}</p>
          <p className="mx-auto mt-2 max-w-3xl text-sm leading-relaxed text-brand-ink-dim">{t("partners.offerBody")}</p>
          <ol className="mx-auto mt-4 grid max-w-3xl gap-2 text-left sm:grid-cols-3">
            {partnerHow.map((h, i) => (
              <li key={h} className="flex items-start gap-2 rounded-xl bg-brand-bg/50 px-3 py-2 text-[13px] text-brand-ink">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-accent/15 font-display text-xs font-extrabold text-brand-accent">{i + 1}</span>
                <span>{h}</span>
              </li>
            ))}
          </ol>
        </div>
        <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {partnerBrokers.map((b) => (
            <li key={b.slug} className="flex flex-col items-center gap-2 rounded-2xl border border-brand-hairline bg-brand-surface/80 p-3">
              <div className="flex h-14 w-full items-center justify-center rounded-xl bg-white p-2.5">
                {hasPartnerLogo(b.slug) ? (
                  <Image src={`/brokers/${b.slug}.png`} alt={b.name} width={140} height={48} unoptimized className="h-auto max-h-9 w-auto object-contain" />
                ) : (
                  <span className="text-sm font-bold text-brand-bg">{b.name}</span>
                )}
              </div>
              <p className="text-[11px] text-brand-ink-dim">
                {t("partners.ib")}: <span className="font-mono font-bold text-brand-ink">{b.ibCode}</span>
              </p>
              <a href={b.link} target="_blank" rel="noopener noreferrer sponsored" className="w-full rounded-full border border-brand-accent/50 px-3 py-1.5 text-center text-xs font-semibold text-brand-accent hover:bg-brand-accent/10">
                {t("partners.open")} →
              </a>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-4 max-w-3xl text-center text-xs text-brand-ink-dim">{t("partners.note")}</p>
      </section>

      {/* Chamada final - 15/12 (Alesson: cartão vazio): o convite, os 3 passos até a 1ª operação e o que tranquiliza (sem cartão,
          sem prazo, dinheiro na corretora, atendimento) */}
      <section data-stack className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
        <div className="hero-glow relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-surface-2 to-brand-surface px-6 py-10 sm:px-10">
          <div className="grid gap-8 md:grid-cols-[1fr_1.1fr] md:items-center">
            <div className="text-center md:text-left">
              <h2 className="text-balance font-display text-2xl font-extrabold uppercase text-chrome sm:text-3xl">{t("finalCta.title")}</h2>
              <p className="mt-3 text-brand-ink-dim">{t("finalCta.body")}</p>
              <ul className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
                {finalChips.map((c) => (
                  <li key={c} className="rounded-full border border-brand-accent/30 bg-brand-accent/[0.06] px-3 py-1 text-xs font-semibold text-brand-ink">
                    ✓ {c}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center md:justify-start">
                <Button href="/trial">{t("finalCta.primary")}</Button>
                <Button href={siteConfig.telegramBotUrl} variant="secondary">
                  <IconTelegram className="!h-4 !w-4" />
                  {t("finalCta.secondary")}
                </Button>
              </div>
            </div>
            <ol className="grid gap-3">
              {finalSteps.map((st, i) => (
                <li key={st.t} className="flex items-start gap-3 rounded-2xl border border-brand-hairline bg-brand-bg/50 p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-accent to-brand-accent-dark font-display text-base font-extrabold text-brand-bg">{i + 1}</span>
                  <span>
                    <span className="block font-display text-base font-bold text-chrome">{st.t}</span>
                    <span className="mt-0.5 block text-sm text-brand-ink-dim">{st.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <RevealOnScroll />
      {/* 2026-12-06: seções em cartões que empilham ao rolar */}
      <StackDeck />
      {/* avisos de lucro de clientes reais (2026-12-05) */}
      <HomeToasts locale={locale} labels={t.raw("toasts") as ToastLabels} />
    </>
  );
}
