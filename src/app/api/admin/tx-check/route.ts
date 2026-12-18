import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { lookupTx } from "@/lib/manual-order";

// 18/12 (Alesson): CONSULTA de pagamento - hash da rede ou ID de transferência interna da Binance ("Off-chain transfer 347714633124").
// Só lê: devolve valor, moeda, rede, data/hora exata e se já pagou algum pedido. Usado na ficha (registro de pagamento) e em Recebimentos.
export async function POST(request: Request) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) return NextResponse.json({ ok: false, error: "Acesso negado" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { method?: string; txId?: string };
  const txId = String(body.txId ?? "").trim().slice(0, 200);
  if (!txId) return NextResponse.json({ ok: false, error: "Cole a hash ou o ID da transferência." }, { status: 400 });
  const r = await lookupTx(String(body.method ?? "usdt-trc20"), txId);
  if (!r.check.ok) return NextResponse.json({ ok: false, error: r.check.error, unsupported: r.check.unsupported ?? false });
  const c = r.check;
  return NextResponse.json({
    ok: true,
    amount: c.amount,
    coin: c.coin,
    network: c.network,
    from: c.from,
    to: c.to,
    at: c.at.toISOString(),
    done: c.binance?.done?.toISOString() ?? null,
    mine: c.mine,
    note: c.note ?? null,
    source: c.binance ? (c.binance.kind === "pay" ? "Binance Pay" : "Binance") : "rede",
    txId: c.txId ?? txId,
    seen: r.seen,
    order: r.order ? { id: r.order.id, code: r.order.code, userId: r.order.userId, name: r.order.name, email: r.order.email, amountUsd: r.order.amountUsd } : null,
  });
}
