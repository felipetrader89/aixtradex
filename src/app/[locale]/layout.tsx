import { VisitTracker } from "@/components/analytics/VisitTracker";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Poppins, Inter } from "next/font/google";
import { routing } from "@/i18n/routing";
import { siteConfig } from "@/lib/site-config";
import "../globals.css";
import { AppSplash, PullRefresh } from "@/components/pwa/AppSplash";
import { ADMIN_APP_FLAG, AdminSplash } from "@/components/admin/AdminSplash";

const OG_LOCALE: Record<string, string> = {
  pt: "pt_BR",
  en: "en_US",
  es: "es_ES",
};

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata.home" });

  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: {
      default: t("title"),
      template: "Ai X TradeX - %s",
    },
    description: t("description"),
    openGraph: {
      siteName: siteConfig.name,
      type: "website",
      locale: OG_LOCALE[locale],
      alternateLocale: routing.locales
        .filter((l) => l !== locale)
        .map((l) => OG_LOCALE[l]),
    },
    twitter: {
      card: "summary_large_image",
    },
    // app instalável (src/app/manifest.ts): no iPhone abre em tela cheia com este nome
    appleWebApp: { capable: true, title: "Ai X TradeX", statusBarStyle: "black-translucent" },
  };
}

export const viewport = { themeColor: "#010e20" };

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        className={`${poppins.variable} ${inter.variable} font-body antialiased`}
      >
        {/* Site público em (site)/layout.tsx; área do cliente em account/layout.tsx (painel). */}
        <NextIntlClientProvider messages={messages}>
          {/* app instalado: abertura com a logo se montando + puxar pra atualizar com ícone e nome */}
          {/* no admin.aixtradex.com (login do app do admin) entra a abertura dourada do admin no lugar da do cliente */}
          <script dangerouslySetInnerHTML={{ __html: ADMIN_APP_FLAG }} />
          <AdminSplash />
          <AppSplash />
          <PullRefresh />
          <VisitTracker />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
