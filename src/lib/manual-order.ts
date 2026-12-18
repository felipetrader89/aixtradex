import "server-only";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { newLicenseKey, newOrderCode } from "@/lib/licensing";
import { binanceRef, checkTx, type TxCheck } from "@/lib/tx-check";
import { MONTHLY_DAYS, PLAN_ACCOUNTS, PLAN_MAX_ACCOUNTS, PRODUCT, newLifetimeProUntil, planLabelPt } from "@/lib/plans";
import { logEvent } from "@/lib/config";

// 17/12 (Alesson): registrar o PAGAMENTO ANTIGO de um cliente (achou o comprovante, mas o pedido não existe no portal).
// Cria o pedido JÁ PAGO na data/hora do pagamento (entra na receita daquele dia/mês/ano, na ficha e em Pedidos), o recebimento
// (crypto_deposits source "manual", ligado ao pedido - aparece em Recebimentos), confere a hash na rede, guarda o comprovante
// e atualiza a licença como o pagamento automático (applyManualLicense), NÃO manda email, NÃO gera comissão e NÃO avisa o celular.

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

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

// 17/12 (Alesson: "o plano do Gabor continua mensal"): o pagamento registrado ATUALIZA A LICENÇA como o pagamento automático:
//   Vitalícia -> a licença vira Vitalícia (sem vencimento, ferramentas Pro incluídas por 3 meses, pelo menos 5 contas MT4);
//   Mensal    -> vira Mensal do nível pago, vencimento = o maior entre o atual e 30 dias depois do pagamento (nunca encurta);
//   sem licença escolhida (Vitalícia/Mensal) -> cria a licença nova, como na compra; Passe -> só o registro.
export async function applyManualLicense(tx: Tx, o: { id: string; code: string; userId: string; product: string; plan: string; tier: string }, licenseId: string | null, paidAt: Date) {
  const label = planLabelPt(o.plan, null, o.tier);
  if (o.plan === "trial") return null;
  if (licenseId) {
    const [lic] = await tx.select().from(schema.licenses).where(eq(schema.licenses.id, licenseId));
    if (!lic) return null;
    const note = `${lic.notes ? `${lic.notes} · ` : ""}${new Date().toISOString().slice(0, 10)}: virou ${label} pelo pagamento antigo registrado (pedido ${o.code})`.slice(0, 1000);
    if (o.plan === "lifetime") {
      await tx
        .update(schema.licenses)
        .set({ plan: "lifetime", tier: "full", status: "active", expiresAt: null, maxAccounts: Math.max(lic.maxAccounts, PLAN_MAX_ACCOUNTS.lifetime), proUntil: lic.proUntil && lic.proUntil > new Date() ? lic.proUntil : newLifetimeProUntil(), notes: note })
        .where(eq(schema.licenses.id, lic.id));
      return `licença ${lic.key}: ${planLabelPt(lic.plan, null, lic.tier)} → Vitalícia (sem vencimento)`;
    }
    if (lic.plan === "lifetime") return `licença ${lic.key} já é Vitalícia (não mudou)`;
    const until = new Date(Math.max(lic.expiresAt?.getTime() ?? 0, paidAt.getTime() + MONTHLY_DAYS * 86_400_000));
    await tx.update(schema.licenses).set({ plan: "monthly", tier: o.tier as "full" | "start" | "pro", status: "active", expiresAt: until, notes: note }).where(eq(schema.licenses.id, lic.id));
    return `licença ${lic.key}: ${planLabelPt(lic.plan, null, lic.tier)} → ${label}, vence ${until.toISOString().slice(0, 10)}`;
  }
  const key = newLicenseKey();
  await tx.insert(schema.licenses).values({
    key,
    userId: o.userId,
    product: o.product,
    plan: o.plan as "monthly" | "lifetime",
    tier: o.tier as "full" | "start" | "pro",
    maxAccounts: o.plan === "lifetime" ? PLAN_MAX_ACCOUNTS.lifetime : PLAN_ACCOUNTS[o.tier === "start" ? "licenseStart" : o.tier === "pro" ? "licensePro" : "licenseMonthly"],
    proUntil: o.plan === "lifetime" ? newLifetimeProUntil() : null,
    expiresAt: o.plan === "monthly" ? new Date(Math.max(Date.now(), paidAt.getTime() + MONTHLY_DAYS * 86_400_000)) : null,
    notes: `Criada pelo pagamento antigo registrado (pedido ${o.code})`,
  });
  return `licença nova ${key} (${label})`;
}

export async function createManualOrder(i: ManualOrderInput) {
  const p = MANUAL_PLANS[i.plan];
  const m = MANUAL_METHODS[i.method];
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, i.userId));
  if (!user) return { ok: false as const, error: "Cliente não encontrado." };
  if (i.licenseId) {
    const [lic] = await db().select().from(schema.licenses).where(eq(schema.licenses.id, i.licenseId));
    if (!lic || lic.userId !== i.userId) return { ok: false as const, error: "Essa licença não é deste cliente." };
  }
  // hash: confere na rede (valor real, destino e data do bloco) - o que a rede diz vale mais que o digitado
  let chain: Extract<TxCheck, { ok: true }> | null = null;
  let reuse: typeof schema.cryptoDeposits.$inferSelect | null = null;
  if (i.txId) {
    const c = await checkTx(i.method, i.txId);
    if (!c.ok && !c.unsupported) return { ok: false as const, error: `Hash: ${c.error}` };
    if (c.ok) chain = c;
    const dup = await depositOf(chain?.txId ?? i.txId, chain?.binance?.externalId);
    if (dup?.status === "matched") return { ok: false as const, error: "Essa hash já pagou outro pedido (veja em Recebimentos → Pagaram pedido)." };
    reuse = dup ?? null; // o portal já tinha visto esse depósito (carteira própria/Binance) e ele ficou sem pedido: liga nele
  }
  const txId = chain?.txId ?? i.txId;
  const stable = ["USDT", "USDC", "FDUSD"].includes(chain?.coin ?? m.coin);
  const realAmount = chain?.amount ? Number(chain.amount) : null;
  const amountUsd = stable && realAmount ? realAmount : i.amountUsd;
  const paidAt = chain?.at && chain.at.getTime() > 0 ? chain.at : i.paidAt;
  const coinAmount = realAmount ?? i.coinAmount ?? i.amountUsd;
  const checkTxt = chain ? checkText(chain) : null;
  const methodText = `${chain?.binance ? (chain.binance.kind === "pay" ? "Binance Pay" : `Binance · transferência interna (${chain.coin})`) : m.label} · registro manual${chain ? (chain.binance ? " · conferido na Binance" : " · hash conferida") : ""}`;
  let licenseInfo: string | null = null;
  const order = await db().transaction(async (tx) => {
    const [o] = await tx
      .insert(schema.orders)
      .values({
        code: newOrderCode(),
        userId: i.userId,
        product: i.product,
        plan: p.plan,
        tier: p.tier,
        amountUsd: amountUsd.toFixed(2),
        payAmount: null,
        locale: "pt",
        mt4Logins: [],
        licenseId: i.licenseId,
        status: "paid",
        paymentMethod: methodText,
        paymentRef: txId ? `tx:${txId}`.slice(0, 200) : `manual:${i.by}`,
        paidAt,
        createdAt: paidAt,
      })
      .returning();
    if (reuse)
      await tx.update(schema.cryptoDeposits).set({ status: "matched", orderId: o.id }).where(eq(schema.cryptoDeposits.id, reuse.id));
    else
      await tx.insert(schema.cryptoDeposits).values({
        source: "manual",
        externalId: `manual:${o.id}`,
        coin: chain?.coin ?? m.coin,
        network: chain?.binance ? chain.network : m.network,
        amount: String(coinAmount),
        txId,
        sender: chain?.from ?? null,
        receivedAt: paidAt,
        status: "matched",
        orderId: o.id,
      });
    if (i.receipt)
      await tx.insert(schema.orderReceipts).values({ orderId: o.id, name: i.receipt.name.slice(0, 120), mime: i.receipt.mime, size: i.receipt.data.length, dataBase64: i.receipt.data.toString("base64"), by: i.by });
    licenseInfo = await applyManualLicense(tx, o, i.licenseId, paidAt);
    if (!i.licenseId && licenseInfo) {
      const [nl] = await tx.select({ id: schema.licenses.id }).from(schema.licenses).where(eq(schema.licenses.userId, i.userId)).orderBy(desc(schema.licenses.createdAt)).limit(1);
      if (nl) await tx.update(schema.orders).set({ licenseId: nl.id }).where(eq(schema.orders.id, o.id));
    }
    // no histórico do cliente (Atividade da ficha), sem avisar o celular
    await tx.insert(schema.activity).values({ kind: "paid", userId: i.userId, email: user.email, detail: `${o.code} · ${p.label} · US$ ${amountUsd.toFixed(2)} · ${m.label} (pagamento antigo registrado)`.slice(0, 300), createdAt: paidAt });
    return o;
  });
  await logEvent(
    i.by,
    "order.manual",
    `${order.code} · ${user.email} · ${p.label} · US$ ${amountUsd.toFixed(2)} · ${m.label} · pago em ${paidAt.toISOString()}${checkTxt ? ` · ${checkTxt}` : ""}${licenseInfo ? ` · ${licenseInfo}` : ""}${i.note ? ` · ${i.note}` : ""}`,
  );
  return { ok: true as const, order, licenseInfo, checkTxt, typedDiff: stable && realAmount != null && Math.abs(realAmount - i.amountUsd) >= 0.01 ? i.amountUsd : null };
}

// texto do que a rede / a Binance confirmou (vai no aviso da tela e no histórico)
function checkText(c: Extract<TxCheck, { ok: true }>) {
  const when = `${c.at.toISOString().slice(0, 19).replace("T", " ")} UTC`;
  if (c.binance) return `conferido na sua Binance: ${c.amount} ${c.coin} · ${c.note ?? ""} · crédito em ${when}`;
  return `conferido na rede: ${c.amount ? `${c.amount} ${c.coin}` : c.coin}${c.to ? ` → ${c.to}${c.mine === true ? " (sua carteira ✓)" : c.mine === false ? " (NÃO é a carteira cadastrada)" : ""}` : ""} em ${when}${c.note ? ` · ${c.note}` : ""}`;
}

// recebimento que o portal já guardou com essa hash / esse depósito da Binance
async function depositOf(txId: string, externalId?: string) {
  const [d] = await db()
    .select()
    .from(schema.cryptoDeposits)
    .where(or(eq(schema.cryptoDeposits.txId, txId), externalId ? eq(schema.cryptoDeposits.externalId, externalId) : undefined))
    .limit(1);
  return d ?? null;
}

type OrderRef = { id: string; code: string; userId: string; email: string; name: string | null; amountUsd: string };
const orderRefCols = { id: schema.orders.id, code: schema.orders.code, userId: schema.orders.userId, email: schema.users.email, name: schema.users.name, amountUsd: schema.orders.amountUsd };

// 18/12 (Alesson): CONSULTAR uma hash ou um ID de transferência da Binance sem gravar nada - valor, moeda, rede, data e hora
// exatas e se já pagou algum pedido (qual, de quem). Usado no "Conferir" do registro de pagamento e em Recebimentos.
export async function lookupTx(method: string, raw: string): Promise<{ check: TxCheck; order: OrderRef | null; seen: boolean }> {
  const c = await checkTx(method, raw);
  if (!c.ok) return { check: c, order: null, seen: false };
  const ref = c.txId ?? raw.trim();
  const dep = await depositOf(ref, c.binance?.externalId);
  let order: OrderRef | null = null;
  if (dep?.orderId) {
    const [o] = await db().select(orderRefCols).from(schema.orders).innerJoin(schema.users, eq(schema.users.id, schema.orders.userId)).where(eq(schema.orders.id, dep.orderId));
    order = o ?? null;
  } else {
    // pedido pago com a mesma referência que ainda não tem recebimento ligado
    const [o] = await db()
      .select(orderRefCols)
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(and(eq(schema.orders.status, "paid"), ilike(schema.orders.paymentRef, `%${binanceRef(ref) ?? ref}%`)))
      .limit(1);
    order = o ?? null;
  }
  return { check: c, order, seen: Boolean(dep) };
}

// 18/12 (Alesson, cliente Earth Pk): o pedido pago JÁ EXISTE (registrado sem a hash) - liga a hash / o ID da Binance a ele e
// corrige pelo que a rede/Binance diz: data e hora exatas, valor real (moeda estável), recebimento com a referência.
// Não mexe na licença (ela já foi atualizada quando o pedido foi registrado).
export async function attachTxToOrder(orderId: string, method: string, raw: string, by: string) {
  const [o] = await db().select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!o || o.status !== "paid") return { ok: false as const, error: "Pedido pago não encontrado." };
  const c = await checkTx(method, raw);
  if (!c.ok) return { ok: false as const, error: c.error };
  const txId = c.txId ?? raw.trim();
  const dup = await depositOf(txId, c.binance?.externalId);
  if (dup?.status === "matched" && dup.orderId !== o.id) return { ok: false as const, error: "Essa hash / transferência já pagou outro pedido (veja em Recebimentos → Pagaram pedido)." };
  const stable = ["USDT", "USDC", "FDUSD"].includes(c.coin);
  const real = c.amount ? Number(c.amount) : null;
  const amountUsd = stable && real ? real.toFixed(2) : o.amountUsd;
  const paidAt = c.at.getTime() > 0 ? c.at : (o.paidAt ?? o.createdAt);
  const wasManual = (o.paymentMethod ?? "").includes("registro manual");
  const label = c.binance ? (c.binance.kind === "pay" ? "Binance Pay" : `Binance · transferência interna (${c.coin})`) : `${c.coin} · ${c.network}`;
  await db().transaction(async (tx) => {
    await tx
      .update(schema.orders)
      .set({
        paymentRef: `tx:${txId}`.slice(0, 200),
        paymentMethod: `${label}${wasManual ? " · registro manual" : ""} · ${c.binance ? "conferido na Binance" : "hash conferida"}`,
        amountUsd,
        paidAt,
        ...(wasManual ? { createdAt: paidAt } : {}),
      })
      .where(eq(schema.orders.id, o.id));
    const mine = await tx.select().from(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.orderId, o.id));
    const vals = { coin: c.coin, network: c.network, amount: c.amount || String(amountUsd), txId, sender: c.from, receivedAt: paidAt, status: "matched" as const, orderId: o.id };
    if (dup && dup.orderId !== o.id) {
      // o portal já tinha esse depósito solto (leitura automática): liga nele e tira o registro manual repetido
      await tx.update(schema.cryptoDeposits).set({ status: "matched", orderId: o.id }).where(eq(schema.cryptoDeposits.id, dup.id));
      for (const d of mine.filter((d) => d.source === "manual")) await tx.delete(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.id, d.id));
    } else if (mine[0]) {
      await tx.update(schema.cryptoDeposits).set(vals).where(eq(schema.cryptoDeposits.id, mine[0].id));
    } else {
      await tx.insert(schema.cryptoDeposits).values({ source: "manual", externalId: `manual:${o.id}`, ...vals });
    }
    if (wasManual)
      await tx
        .update(schema.activity)
        .set({ createdAt: paidAt })
        .where(and(eq(schema.activity.userId, o.userId), eq(schema.activity.kind, "paid"), ilike(schema.activity.detail, `${o.code}%`)));
  });
  const txt = checkText(c);
  await logEvent(by, "order.attach_tx", `${o.code} · ${txId} · ${txt}${amountUsd !== o.amountUsd ? ` · valor US$ ${o.amountUsd} → ${amountUsd}` : ""}`);
  return { ok: true as const, code: o.code, checkTxt: txt, amountChanged: amountUsd !== o.amountUsd ? { from: o.amountUsd, to: amountUsd } : null };
}
