import { setRequestLocale } from "next-intl/server";
import { paidAccess, requireCustomer } from "@/lib/portal";
import { ProLocked } from "@/components/account/ProLocked";

// ÁREA PAGA DO PAINEL (2026-11-30, revisão antes do lançamento): tudo dentro de (paid) - Sala, Comece em 5 passos, Mesa Pro,
// Ranking, Contas MT4, Downloads e Guia - só abre com licença ativa (Mensal, Vitalícia ou Passe de teste). Sem licença fica
// só a Visão geral, Licenças e Pedidos (o caminho pra comprar/pagar). Página nova do painel que for pra cliente pagante: criar aqui dentro.
export default async function PaidLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const access = await paidAccess(user);
  if (access.paid) return children;
  return <ProLocked locale={locale} hadLicense={access.had} />;
}
