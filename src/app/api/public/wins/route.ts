import { publicWins } from "@/lib/market-public";

// Vitórias ao vivo (público): últimas operações fechadas no lucro, sem dado que identifique a conta. O site consulta a cada 15 s.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await publicWins(), { headers: { "Cache-Control": "public, max-age=10, stale-while-revalidate=30" } });
  } catch (error) {
    console.error("public wins failed", error);
    return Response.json({ items: [], count24h: 0 }, { status: 503 });
  }
}
