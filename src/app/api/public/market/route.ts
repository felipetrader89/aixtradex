import { publicMarket } from "@/lib/market-public";

// Cotações públicas (preço da corretora que os robôs mandam a cada 15 min + viés do trader sênior IA). A página consulta a cada minuto.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ assets: await publicMarket() }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } });
  } catch (error) {
    console.error("public market failed", error);
    return Response.json({ assets: [] }, { status: 503 });
  }
}
