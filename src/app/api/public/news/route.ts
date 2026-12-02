import { publicNews } from "@/lib/market-public";

// Notícias de impacto por ativo (última busca do trader sênior IA nas últimas 24 h). Faixa do painel do cliente e páginas públicas.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ news: await publicNews() }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error("public news failed", error);
    return Response.json({ news: [] }, { status: 503 });
  }
}
