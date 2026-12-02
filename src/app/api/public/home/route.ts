import { homePublic } from "@/lib/home-public";

// Home (público): placar do Ai X Signals (só sinais encerrados), países com clientes e países das visitas. Sem dado pessoal.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await homePublic(), { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } });
  } catch (error) {
    console.error("public home failed", error);
    return Response.json({ signals: null, clientCountries: [], visitCountries: [] }, { status: 503 });
  }
}
