import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { MANUAL_METHODS, MANUAL_PLANS, MANUAL_PRODUCTS, RECEIPT_MAX, RECEIPT_TYPES, createManualOrder, type ManualMethod, type ManualPlan } from "@/lib/manual-order";

// 17/12: registrar pagamento antigo (ficha do cliente → Pedidos). Recebe o formulário com o comprovante (até 4 MB) e responde
// em JSON com os campos errados marcados (o formulário nunca falha calado).
const UUID = /^[0-9a-f-]{36}$/;

export async function POST(request: Request) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) return NextResponse.json({ ok: false, error: "Acesso negado" }, { status: 403 });
  const form = await request.formData();
  const f = (k: string) => String(form.get(k) ?? "").trim();
  const bad: Record<string, string> = {};

  const userId = f("userId");
  const plan = f("plan") as ManualPlan;
  const product = f("product");
  const method = f("method") as ManualMethod;
  const amount = Number(f("amount").replace(",", "."));
  const coinRaw = f("coinAmount").replace(",", ".");
  const coinAmount = coinRaw ? Number(coinRaw) : null;
  const when = f("paidAt"); // datetime-local, horário de Brasília
  const paidAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when) ? new Date(`${when}:00-03:00`) : null;
  const txId = f("txId").replace(/\s+/g, "").slice(0, 200) || null;
  const licenseId = f("licenseId") || null;
  const note = f("note").slice(0, 300) || null;

  if (!UUID.test(userId)) return NextResponse.json({ ok: false, error: "Cliente inválido." }, { status: 400 });
  if (!(plan in MANUAL_PLANS)) bad.plan = "Escolha o plano.";
  if (!(product in MANUAL_PRODUCTS)) bad.product = "Escolha o produto.";
  if (!(method in MANUAL_METHODS)) bad.method = "Escolha a forma de pagamento.";
  if (!(amount > 0 && amount < 100000)) bad.amount = "Valor pago em dólar (ex.: 499).";
  if (coinAmount !== null && !(coinAmount > 0)) bad.coinAmount = "Quantidade inválida (ou deixe vazio).";
  if (!paidAt || Number.isNaN(paidAt.getTime())) bad.paidAt = "Data e hora do pagamento.";
  else if (paidAt.getTime() > Date.now() + 5 * 60_000) bad.paidAt = "A data não pode ser no futuro.";
  else if (paidAt.getFullYear() < 2015) bad.paidAt = "Data muito antiga.";
  if (licenseId && !UUID.test(licenseId)) bad.licenseId = "Licença inválida.";

  let receipt: { name: string; mime: string; data: Buffer } | null = null;
  const file = form.get("receipt");
  if (file instanceof File && file.size > 0) {
    if (!RECEIPT_TYPES.includes(file.type)) bad.receipt = "Use foto (JPG, PNG, WEBP) ou PDF.";
    else if (file.size > RECEIPT_MAX) bad.receipt = "Arquivo maior que 4 MB.";
    else receipt = { name: file.name || "comprovante", mime: file.type, data: Buffer.from(await file.arrayBuffer()) };
  }
  if (Object.keys(bad).length) return NextResponse.json({ ok: false, error: "Confira os campos marcados em vermelho.", fields: bad }, { status: 400 });

  const r = await createManualOrder({ userId, plan, product, amountUsd: amount, paidAt: paidAt!, method, coinAmount, txId, licenseId, note, receipt, by: admin.email });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error, fields: r.error.includes("hash") ? { txId: r.error } : undefined }, { status: 400 });
  revalidatePath("/admin", "layout");
  return NextResponse.json({ ok: true, code: r.order.code, licenseInfo: r.licenseInfo, checkTxt: r.checkTxt, typedDiff: r.typedDiff });
}
