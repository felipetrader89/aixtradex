import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/sections/PageHeader";
import { HouseVirtual, type HouseLabels } from "@/components/home/HouseVirtual";
import { BookAccountCard } from "@/components/home/BookAccountCard";
import { bookAccounts } from "@/lib/book";
import { Button } from "@/components/ui/Button";

type Props = { params: Promise<{ locale: string }> };
export const revalidate = 300;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Book" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

// Ai X BOOK (2026-12-06): resultados verificados - contas da casa com os números enviados pelo próprio robô (lib/book.ts)
// + a conta virtual da sala de sinais. As contas publicadas são escolhidas em Admin → Configurações → Ai X Book.
export default async function BookPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Book");
  const tS = await getTranslations("SignalsPage");
  const accounts = await bookAccounts().catch(() => []);
  const how = ["h1", "h2", "h3"] as const;
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <section className="mb-10 grid gap-3 md:grid-cols-3">
        {how.map((k) => (
          <div key={k} className="rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4">
            <p className="font-display text-sm font-bold text-brand-ink">✓ {t(`${k}.t`)}</p>
            <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t(`${k}.b`)}</p>
          </div>
        ))}
      </section>

      <section className="mb-14">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("robotTitle")}</p>
        {accounts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-brand-accent/40 bg-brand-accent/5 p-8 text-center">
            <p className="font-display text-lg font-bold text-brand-ink">{t("soonTitle")}</p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-brand-ink-dim">{t("soonBody")}</p>
          </div>
        ) : (
          <div className="grid gap-6">
            {accounts.map((a) => (
              <BookAccountCard key={a.login} a={a} />
            ))}
          </div>
        )}
      </section>

      <section className="mb-14">
        <p className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("signalsTitle")}</p>
        <p className="mb-4 text-sm text-brand-ink-dim">{t("signalsIntro")}</p>
        <HouseVirtual locale={locale} labels={tS.raw("house.labels") as HouseLabels} />
      </section>

      <div className="flex flex-col items-center gap-3 text-center">
        <Button href="/trial">{t("cta")}</Button>
        <p className="max-w-2xl text-[11px] text-brand-ink-dim">{t("risk")}</p>
      </div>
    </div>
  );
}
