import { v8Public } from "@/lib/v8-public";

// Home (público, 2026-12-14): vitrine das estratégias da v8 - nomes, família e números do laboratório. Sem receita, sem dado pessoal.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await v8Public(), { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error("public v8 failed", error);
    return Response.json({ live: false, total: 0, assets: 0, configs: 0, strategies: [] }, { status: 503 });
  }
}
