import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/account/LoginForm";
import { AuthLayout } from "@/components/account/AuthLayout";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string; tg?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { next, tg } = await searchParams;
  const t = await getTranslations({ locale, namespace: "Auth" });
  setRequestLocale(locale);

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
  if (await getCurrentUser()) redirect(safeNext ?? `/${locale}/account`);

  return (
    <AuthLayout locale={locale}>
      {tg === "expired" && <p className="mb-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">{t("tgExpired")}</p>}
      <LoginForm next={safeNext} />
      {/* 18/12: quem ligou o Telegram ao cadastro entra pelo bot, sem código */}
      <div className="mt-6 border-t border-brand-hairline pt-5 text-center">
        <a href="https://t.me/AiXTradeXBot?start=login" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-[#2aabee]/60 px-5 py-2.5 text-sm font-semibold text-[#7cc8f5] hover:bg-[#2aabee]/10">
          ✈️ {t("tgLogin")}
        </a>
        <p className="mt-2 text-xs text-brand-ink-dim">{t("tgHint")}</p>
      </div>
    </AuthLayout>
  );
}
