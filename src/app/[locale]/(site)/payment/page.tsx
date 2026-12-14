import { headers } from "next/headers";
import { countryOf } from "@/lib/visits";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheckoutFlow, type CheckoutPrefill } from "@/components/payment/CheckoutFlow";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { isPlanKey } from "@/lib/plans";
import { getPublicPaymentMethods } from "@/lib/config";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ plan?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Payment" });
  return {
    title: t("title"),
    robots: { index: false, follow: false },
  };
}

export default async function PaymentPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { plan } = await searchParams;
  setRequestLocale(locale);
  // 2026-12-14 (Alesson): preço só dentro do painel - quem não está logado começa pelo plano grátis
  const me = await getCurrentUser();
  if (!me) redirect(`/${locale}/trial`);
  const free = await db()
    .select({ login: schema.licenseAccounts.login })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenses.userId, me.id), eq(schema.licenses.freeTrial, true)));
  const prefill: CheckoutPrefill = { name: me.name ?? "", email: me.email, country: me.country ?? "", phone: me.phone ?? "", logins: free.map((r) => r.login) };
  const t = await getTranslations("Payment");
  const methods = await getPublicPaymentMethods();
  const ipCountry = countryOf((await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <header className="mb-10 text-center">
        <h1 className="mb-4 font-display text-3xl font-extrabold uppercase text-chrome sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mx-auto max-w-xl text-brand-ink-dim">{t("intro")}</p>
      </header>

      <CheckoutFlow initialPlan={isPlanKey(plan) ? plan : undefined} methods={methods} ipCountry={ipCountry} prefill={prefill} />
    </div>
  );
}
