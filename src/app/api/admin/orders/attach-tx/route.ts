import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { attachTxToOrder } from "@/lib/manual-order";

// 18/12 (Alesson): liga a hash / o ID da transferência da Binance a um pedido PAGO que já existe e corrige data, hora e valor
// pelo que a rede/Binance diz (ficha do cliente → Pedidos → "Conferir pagamento").
const UUID = /^[0-9a-f-]{36}$/;

export async function POST(request: Request) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) return NextResponse.json({ ok: false, error: "Acesso negado" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { orderId?: string; method?: string; txId?: string };
  const orderId = String(body.orderId ?? "");
  const txId = String(body.txId ?? "").trim().slice(0, 200);
  if (!UUID.test(orderId)) return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  if (!txId) return NextResponse.json({ ok: false, error: "Cole a hash ou o ID da transferência." }, { status: 400 });
  const r = await attachTxToOrder(orderId, String(body.method ?? "usdt-trc20"), txId, admin.email);
  if (!r.ok) return NextResponse.json(r, { status: 400 });
  revalidatePath("/admin", "layout");
  return NextResponse.json(r);
}
