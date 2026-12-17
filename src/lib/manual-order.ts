import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { newOrderCode } from "@/lib/licensing";
import { PRODUCT } from "@/lib/plans";
import { logEvent } from "@/lib/config";

// 17/12 (Alesson): registrar o PAGAMENTO ANTIGO de um cliente (achou o comprovante, mas o pedido não existe no portal).
// Cria o pedido JÁ PAGO na data/hora do pagamento (entra na receita daquele dia/mês/ano, na ficha e em Pedidos), o recebimento
// (crypto_deposits source "manual", ligado ao pedido - aparece em Recebimentos) e guarda o comprovante. NÃO cria nem mexe em
// licença (o cliente antigo já tem a dele), NÃO manda email, NÃO gera comissão de indicação e NÃO avisa o celular.

export const MANUAL_PLANS = {
  lifetime: { label: "Vitalícia", plan: "lifetime", tier: "full" },
  vip: { label: "Mensal VIP", plan: "monthly", tier: "full" },
  pro: { label: "Mensal Pro", plan: "monthly", tier: "pro" },
  start: { label: "Mensal Start", plan: "monthly", tier: "start" },
  pass: { label: "Passe de teste", plan: "trial", tier: "full" },
} as const;
export type ManualPlan = keyof typeof MANUAL_PLANS;

export const MANUAL_PRODUCTS = {
  [PRODUCT.slug]: PRODUCT.name,
  "aix-hft-v8": "Ai X HFT v8 (antigo)",
} as const;

// forma de pagamento: moeda + rede (o que fica no pedido e no recebimento)
export const MANUAL_METHODS = {
  "usdt-trc20": { label: "USDT · TRC-20 (Tron)", coin: "USDT", network: "TRC20" },
  "usdt-erc20": { label: "USDT · ERC-20 (Ethereum)", coin: "USDT", network: "ERC20" },
  "usdt-bep20": { label: "USDT · BEP-20 (BNB)", coin: "USDT", network: "BEP20" },
  "usdc-erc20": { label: "USDC · ERC-20 (Ethereum)", coin: "USDC", network: "ERC20" },
  "usdc-bep20": { label: "USDC · BEP-20 (BNB)", coin: "USDC", network: "BEP20" },
  "usdc-base": { label: "USDC · Base", coin: "USDC", network: "BASE" },
  "usdc-sol": { label: "USDC · Solana", coin: "USDC", network: "SOL" },
  btc: { label: "Bitcoin", coin: "BTC", network: "BTC" },
  "binance-pay": { label: "Binance Pay", coin: "USDT", network: "BINANCE_PAY" },
  other: { label: "Outra (Pix, cartão, transferência)", coin: "USD", network: null },
} as const;
export type ManualMethod = keyof typeof MANUAL_METHODS;

export const RECEIPT_MAX = 4 * 1024 * 1024;
export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export type ManualOrderInput = {
  userId: string;
  plan: ManualPlan;
  product: string;
  amountUsd: number;
  paidAt: Date;
  method: ManualMethod;
  coinAmount: number | null; // quanto chegou na moeda (ex.: 0.0071 BTC); vazio = o valor em USD
  txId: string | null;
  licenseId: string | null;
  note: string | null;
  receipt: { name: string; mime: string; data: Buffer } | null;
  by: string;
};

export async function createManualOrder(i: ManualOrderInput) {
  const p = MANUAL_PLANS[i.plan];
  const m = MANUAL_METHODS[i.method];
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, i.userId));
  if (!user) return { ok: false as const, error: "Cliente não encontrado." };
  if (i.licenseId) {
    const [lic] = await db().select().from(schema.licenses).where(eq(schema.licenses.id, i.licenseId));
    if (!lic || lic.userId !== i.userId) return { ok: false as const, error: "Essa licença não é deste cliente." };
  }
  if (i.txId) {
    const [dup] = await db().select({ id: schema.cryptoDeposits.id }).from(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.txId, i.txId));
    if (dup) return { ok: false as const, error: "Esse código da transação (hash) já está registrado em outro recebimento." };
  }
  const methodText = `${m.label} · registro manual`;
  const order = await db().transaction(async (tx) => {
    const [o] = await tx
      .insert(schema.orders)
      .values({
        code: newOrderCode(),
        userId: i.userId,
        product: i.product,
        plan: p.plan,
        tier: p.tier,
        amountUsd: i.amountUsd.toFixed(2),
        payAmount: null,
        locale: "pt",
        mt4Logins: [],
        licenseId: i.licenseId,
        status: "paid",
        paymentMethod: methodText,
        paymentRef: i.txId ? `tx:${i.txId}`.slice(0, 200) : `manual:${i.by}`,
        paidAt: i.paidAt,
        createdAt: i.paidAt,
      })
      .returning();
    await tx.insert(schema.cryptoDeposits).values({
      source: "manual",
      externalId: `manual:${o.id}`,
      coin: m.coin,
      network: m.network,
      amount: String(i.coinAmount ?? i.amountUsd),
      txId: i.txId,
      sender: null,
      receivedAt: i.paidAt,
      status: "matched",
      orderId: o.id,
    });
    if (i.receipt)
      await tx.insert(schema.orderReceipts).values({ orderId: o.id, name: i.receipt.name.slice(0, 120), mime: i.receipt.mime, size: i.receipt.data.length, dataBase64: i.receipt.data.toString("base64"), by: i.by });
    // no histórico do cliente (Atividade da ficha), sem avisar o celular
    await tx.insert(schema.activity).values({ kind: "paid", userId: i.userId, email: user.email, detail: `${o.code} · ${p.label} · US$ ${i.amountUsd.toFixed(2)} · ${m.label} (pagamento antigo registrado)`.slice(0, 300), createdAt: i.paidAt });
    return o;
  });
  await logEvent(i.by, "order.manual", `${order.code} · ${user.email} · ${p.label} · US$ ${i.amountUsd.toFixed(2)} · ${m.label} · pago em ${i.paidAt.toISOString()}${i.note ? ` · ${i.note}` : ""}`);
  return { ok: true as const, order };
}
