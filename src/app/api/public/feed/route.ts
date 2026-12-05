import { homeFeed } from "@/lib/home-feed";

// Avisos da Home (2026-12-05): lucros recentes de contas REAIS de clientes, sem dado que identifique a pessoa.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ items: await homeFeed() }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("home feed failed", error);
    return Response.json({ items: [] }, { status: 503 });
  }
}
