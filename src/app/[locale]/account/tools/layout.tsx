import { setRequestLocale } from "next-intl/server";
import { paidAccess, requireCustomer } from "@/lib/portal";
import { ProLocked } from "@/components/account/ProLocked";

// Mesa Pro (as 5 abas) só com licença ativa - o passe de teste conta (2026-11-30).
export default async function ToolsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const access = await paidAccess(user);
  if (access.paid) return children;
  return <ProLocked locale={locale} feature="tools" hadLicense={access.had} />;
}
