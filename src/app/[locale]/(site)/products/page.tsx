import { permanentRedirect } from "next/navigation";

// 2026-12-14 (Alesson): o site de fora não mostra preço nem oferta - todo mundo começa pelo plano grátis.
// A página de Planos com os preços fica dentro do painel (/account/plans). Esta página antiga (o conteúdo está no git e em
// aix-lab/plans/backup/products-page.tsx) leva pro "Comece grátis".
type Props = { params: Promise<{ locale: string }> };

export default async function ProductsPage({ params }: Props) {
  const { locale } = await params;
  permanentRedirect(`/${locale}/trial`);
}
