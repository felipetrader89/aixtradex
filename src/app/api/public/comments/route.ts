import { publicComments } from "@/lib/market-public";

// 2026-12-15: comentários reais do trader sênior nas operações das contas da casa (Home, Análise do dia, faixa do painel).
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ comments: await publicComments() }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error("public comments failed", error);
    return Response.json({ comments: [] }, { status: 503 });
  }
}
