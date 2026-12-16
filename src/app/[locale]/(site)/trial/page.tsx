import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { countryOf } from "@/lib/visits";
import { TrialFlow } from "@/components/payment/TrialFlow";
import { HouseVirtual, type HouseLabels } from "@/components/home/HouseVirtual";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Trial" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

// TESTE GRÁTIS DE 3 DIAS (2026-12-06): cadastro + conta demo + código no email = painel aberto na hora.
export default async function TrialPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Trial");
  const tS = await getTranslations("SignalsPage");
  const ipCountry = countryOf((await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null);
  const items = ["i1", "i2", "i3", "i4", "i5", "i6"] as const;
  const rules = ["r1", "r2", "r3", "r4"] as const;
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-brand-accent/40 bg-brand-accent/10 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">
          🎁 {t("eyebrow")}
        </p>
        <h1 className="mx-auto mt-4 max-w-4xl font-display text-3xl font-extrabold leading-tight text-chrome sm:text-5xl">{t("title")}</h1>
        <p className="mx-auto mt-4 max-w-3xl text-base text-brand-ink-dim sm:text-lg">{t("subtitle")}</p>
      </div>
      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
        <div className="flex flex-col gap-4">
          <div className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-5 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("includesTitle")}</p>
            <ul className="mt-4 grid gap-3">
              {items.map((k) => (
                <li key={k} className="flex items-start gap-3 text-sm text-brand-ink sm:text-base">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 text-[11px] font-bold text-brand-accent">✓</span>
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-amber-400/30 bg-amber-400/5 p-5 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">{t("rulesTitle")}</p>
            <ul className="mt-3 grid gap-2">
              {rules.map((k) => (
                <li key={k} className="flex items-start gap-2 text-sm leading-relaxed text-brand-ink-dim">
                  <span className="text-amber-300">•</span>
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <TrialFlow ipCountry={ipCountry} />
      </div>
      {/* 2026-12-06: prova ao vivo - a sala de sinais operando na conta virtual da casa (mesma da página de Sinais) */}
      <section className="mt-14">
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("proofEyebrow")}</p>
        <h2 className="mx-auto mt-2 max-w-4xl text-center font-display text-2xl font-extrabold text-chrome sm:text-3xl">{t("proofTitle")}</h2>
        <p className="mx-auto mt-2 mb-6 max-w-3xl text-center text-sm text-brand-ink-dim sm:text-base">{t("proofIntro")}</p>
        <HouseVirtual locale={locale} labels={tS.raw("house.labels") as HouseLabels} />
      </section>
    </div>
  );
}
