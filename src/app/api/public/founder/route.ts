import { getCurrentUser } from "@/lib/auth";
import { founderState } from "@/lib/founder";

// Oferta de lançamento: se está valendo pra quem está vendo, até quando e quantas vagas restam. No pré-lançamento só cliente ativo logado vê.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getCurrentUser().catch(() => null);
    return Response.json(await founderState(Date.now(), me?.id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("founder state failed", error);
    return Response.json({ active: false, upcoming: false }, { status: 503 });
  }
}
