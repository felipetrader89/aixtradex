"use server";

import { eq } from "drizzle-orm";
import { EMAIL_RE, getCurrentUser } from "@/lib/auth";
import { cleanName, isValidFullName } from "@/lib/names";
import { isAutoPayActive } from "@/lib/config";
import { db, schema } from "@/lib/db";
import { cleanLogins, createOrder } from "@/lib/licensing";
import { founderConfig, founderState } from "@/lib/founder";
import { PASS_DAYS, PLAN_MAX_ACCOUNTS, PLAN_TYPE, isPassKey, isPlanKey } from "@/lib/plans";

// payAmount só vem quando a leitura automática da Binance está ligada; sem ela o checkout segue no fluxo manual (Telegram).
export type CreateOrderResult =
  | { ok: true; code: string; amount: string; payAmount: string | null; credit: string | null; recharge: boolean; founder: boolean; coupon: string | null }
  | { ok: false; error: string };

// Grava o pedido do checkout como "pendente". A licença só nasce quando o pagamento é aprovado.
export async function createOrderAction(input: {
  planKey: string;
  email: string;
  name: string;
  country: string;
  broker?: string | null;
  logins: string[];
  locale?: string;
  coupon?: string;
}): Promise<CreateOrderResult> {
  if (!isPlanKey(input.planKey)) return { ok: false, error: "plan" };
  const plan = PLAN_TYPE[input.planKey];
  const email = input.email.trim().toLowerCase();
  const name = cleanName(input.name);
  const country = input.country.trim().slice(0, 80);
  if (!EMAIL_RE.test(email) || !isValidFullName(name) || !country) return { ok: false, error: "fields" };
  const cleaned = cleanLogins(input.logins, PLAN_MAX_ACCOUNTS[plan]);
  if ("error" in cleaned || cleaned.logins!.length === 0) return { ok: false, error: "logins" };

  try {
    const order = await createOrder({
      email,
      name,
      country,
      plan,
      broker: input.broker,
      logins: cleaned.logins!,
      locale: input.locale?.slice(0, 5),
      passDays: isPassKey(input.planKey) ? PASS_DAYS[input.planKey] : undefined,
      coupon: input.coupon?.slice(0, 30) ?? null,
    });
    const payAmount = (await isAutoPayActive()) && order.payAmount ? Number(order.payAmount).toFixed(2) : null;
    return {
      ok: true,
      code: order.code,
      amount: order.amountUsd,
      payAmount,
      credit: Number(order.creditUsd) > 0 ? Number(order.creditUsd).toFixed(2) : null,
      recharge: plan === "trial" && Boolean(order.licenseId),
      founder: order.promo === "founder",
      coupon: order.coupon,
    };
  } catch (error) {
    console.error("createOrderAction", error);
    return { ok: false, error: "server" };
  }
}

// A página de pagamento pergunta a cada poucos segundos se o pedido já foi pago (só devolve o status).
export async function orderStatusAction(code: string): Promise<"pending" | "paid" | "cancelled" | null> {
  if (!/^AX-[A-Z0-9]{6}$/.test(code)) return null;
  const [order] = await db()
    .select({ status: schema.orders.status })
    .from(schema.orders)
    .where(eq(schema.orders.code, code));
  return order?.status ?? null;
}

// Confere o cupom antes do pedido (só pra mostrar o preço na tela; quem decide o valor é o createOrder no servidor).
export async function checkCouponAction(code: string): Promise<{ ok: boolean; price: number | null }> {
  const me = await getCurrentUser();
  const [c, s] = await Promise.all([founderConfig(), founderState(Date.now(), me?.id)]);
  const ok = s.active && s.couponLeft > 0 && code.trim().toUpperCase() === c.coupon.toUpperCase();
  return { ok, price: ok ? Math.max(1, s.lifetime - c.couponOff) : null };
}
