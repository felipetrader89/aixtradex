import { publicShowcase } from "@/lib/market-public";

// Vitrine da primeira tela da Home: resultado real (em % do saldo) da conta que mais operou, sem número da conta.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ showcase: await publicShowcase() }, { headers: { "Cache-Control": "public, max-age=20, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("public showcase failed", error);
    return Response.json({ showcase: null }, { status: 503 });
  }
}
