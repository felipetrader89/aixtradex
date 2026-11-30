import { founderState } from "@/lib/founder";

// Oferta de fundador (público): se está valendo, até quando e quantas vagas restam. A faixa do site consulta a cada minuto.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await founderState(), { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("founder state failed", error);
    return Response.json({ active: false, upcoming: false }, { status: 503 });
  }
}
