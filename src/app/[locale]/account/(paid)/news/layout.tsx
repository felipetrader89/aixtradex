import { TierGate } from "@/components/account/TierGate";

// 2026-12-14 planos novos: fora do plano = cadeado + prévia (components/account/TierGate.tsx)
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <TierGate feature="news" locale={locale}>
      {children}
    </TierGate>
  );
}
