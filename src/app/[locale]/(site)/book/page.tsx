import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/sections/PageHeader";
import { HouseVirtual, type HouseLabels } from "@/components/home/HouseVirtual";
import { BookAccountCard } from "@/components/home/BookAccountCard";
import { bookAccounts } from "@/lib/book";
import { publicVirtual, virtualDetail } from "@/lib/virtual-signals";
import { Button } from "@/components/ui/Button";
import { GlowCard } from "@/components/brand/GlowCard";

type Props = { params: Promise<{ locale: string }> };
export const revalidate = 300;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Book" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

// Ai X BOOK (2026-12-06): resultados verificados - contas da casa com os números enviados pelo próprio robô (lib/book.ts)
// + a conta virtual da sala de sinais. As contas publicadas são escolhidas em Admin → Configurações → Ai X Book.
// 2026-12-06 (Alesson: "está só no meio da página, diferente das demais"): cabeçalho de largura toda (PageHeader) com os números
// ao vivo, como Resultados/Sinais; conteúdo no mesmo container das outras páginas.
export default async function BookPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Book");
  const tS = await getTranslations("SignalsPage");
  const [accounts, house] = await Promise.all([
    bookAccounts().catch(() => []),
    publicVirtual()
      .then(async (acc) => (acc ? { acc, d: await virtualDetail(acc) } : null))
      .catch(() => null),
  ]);
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const facts = [
    { value: String(accounts.length || "-"), label: t("factAccounts") },
    { value: house ? `${house.d.profitPct >= 0 ? "+" : ""}${nf.format(house.d.profitPct)}%` : "-", label: t("factSignals") },
    { value: house ? String(house.d.trades) : "-", label: t("factTrades") },
    { value: "100%", label: t("factAuto") },
  ];
  const how = ["h1", "h2", "h3", "h4"] as const;
  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} facts={facts}>
        <Button href="/trial">{t("cta")}</Button>
        <Button href="/signals" variant="secondary">
          {t("ctaSignals")}
        </Button>
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <section className="mb-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-reveal>
          {how.map((k, i) => (
            <GlowCard key={k} className="spot !p-5">
              <p className="font-mono text-xs font-bold text-brand-accent">0{i + 1}</p>
              <p className="mt-2 font-display text-base font-bold text-brand-ink">{t(`${k}.t`)}</p>
              <p className="mt-1 text-sm leading-relaxed text-brand-ink-dim">{t(`${k}.b`)}</p>
            </GlowCard>
          ))}
        </section>

        <section className="mb-16">
          <div className="mb-5 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("robotEyebrow")}</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold uppercase text-chrome sm:text-3xl">{t("robotTitle")}</h2>
          </div>
          {accounts.length === 0 ? (
            <div className="relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-accent/10 via-brand-surface-2 to-brand-surface p-8 text-center sm:p-10">
              <div className="mx-auto flex max-w-xl flex-col items-center">
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-accent/50 bg-brand-accent/10 text-2xl">
                  📒
                  <span className="absolute -right-1 -top-1 h-3 w-3 animate-ping rounded-full bg-brand-accent/80 motion-reduce:animate-none" />
                </span>
                <p className="mt-4 font-display text-xl font-bold text-brand-ink">{t("soonTitle")}</p>
                <p className="mt-2 text-sm text-brand-ink-dim">{t("soonBody")}</p>
                <div className="mt-5 grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
                  {["FP Markets", "Exness", "Tickmill", "Vantage"].map((b) => (
                    <span key={b} className="rounded-xl border border-brand-hairline bg-brand-bg/50 px-3 py-2 text-xs font-semibold text-brand-ink-dim">
                      ⏳ {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-6">
              {accounts.map((a) => (
                <BookAccountCard key={a.login} a={a} />
              ))}
            </div>
          )}
        </section>

        <section className="mb-16">
          <div className="mb-5 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("signalsEyebrow")}</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold uppercase text-chrome sm:text-3xl">{t("signalsTitle")}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-brand-ink-dim">{t("signalsIntro")}</p>
          </div>
          <HouseVirtual locale={locale} labels={tS.raw("house.labels") as HouseLabels} />
        </section>

        <GlowCard className="flex flex-col items-center gap-4 text-center sm:!p-10">
          <p className="font-display text-2xl font-extrabold uppercase text-chrome">{t("endTitle")}</p>
          <p className="max-w-2xl text-sm text-brand-ink-dim">{t("endBody")}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="/trial">{t("cta")}</Button>
            <Button href="/results" variant="secondary">
              {t("ctaResults")}
            </Button>
          </div>
          <p className="max-w-2xl text-[11px] text-brand-ink-dim">{t("risk")}</p>
        </GlowCard>
      </div>
    </>
  );
}
