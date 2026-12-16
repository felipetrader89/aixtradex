import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ClaimForm } from "@/components/account/ClaimForm";
import { AuthLayout } from "@/components/account/AuthLayout";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ login?: string; email?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Claim" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function ClaimPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  // vindo do checkout (conta MT4 de licença importada): email e conta já preenchidos
  const initialLogin = (sp.login ?? "").replace(/\D/g, "").slice(0, 12);
  const initialEmail = (sp.email ?? "").trim().slice(0, 120);
  setRequestLocale(locale);
  return (
    <AuthLayout locale={locale}>
      <ClaimForm initialEmail={initialEmail} initialLogin={initialLogin} />
    </AuthLayout>
  );
}
