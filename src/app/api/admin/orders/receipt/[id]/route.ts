import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";

// 17/12: abre o comprovante de um pedido (só admin). Abre no navegador (foto/PDF), sem baixar.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [r] = await db().select().from(schema.orderReceipts).where(eq(schema.orderReceipts.orderId, id));
  if (!r) return new Response("Sem comprovante", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(r.dataBase64, "base64")), {
    headers: {
      "Content-Type": r.mime,
      "Content-Disposition": `inline; filename="${encodeURIComponent(r.name)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
