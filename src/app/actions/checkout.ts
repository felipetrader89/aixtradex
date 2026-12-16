"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { REF_COOKIE, attachReferral } from "@/lib/affiliates";
import { EMAIL_RE, getCurrentUser, isPlaceholderEmail } from "@/lib/auth";
import { cleanName, isValidFullName } from "@/lib/names";
import { normalizePhone } from "@/lib/phone";
import { isAutoPayActive } from "@/lib/config";
import { db, schema } from "@/lib/db";
import { cleanLogins, createOrder, priceFor } from "@/lib/licensing";
import { personalOffer } from "@/lib/offers";
import { allow, clientIp } from "@/lib/rate-limit";
import { couponMatches, founderConfig, founderState } from "@/lib/founder";
import { MIN_ACCOUNTS_LIFETIME, PASS_DAYS, PLAN_ACCOUNTS, PLAN_TIER, PLAN_TYPE, PRODUCT, isPassKey, isPlanKey } from "@/lib/plans";

// payAmount só vem quando a leitura automática da Binance está ligada; sem ela o checkout segue no fluxo manual (Telegram).
export type CreateOrderResult =
  | { ok: true; code: string; amount: string; payAmount: string | null; credit: string | null; recharge: boolean; founder: boolean; coupon: string | null; offer: "upgrade" | "trial" | "week1" | null }
  | { ok: false; error: "plan" | "fields" | "phone" | "logins" | "loginsLifetime" | "inUse" | "legacy" | "limit" | "server" | "exness"; logins?: string[]; brokerEmail?: string };

// Contas MT4 que já estão na licença de OUTRO cliente (as do próprio cliente podem: recarga de passe ou passe → plano).
async function loginsOfOthers(logins: string[], email: string) {
  if (!logins.length) return [];
  const rows = await db()
    .select({ login: schema.licenseAccounts.login, owner: schema.users.email })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), inArray(schema.licenseAccounts.login, logins), ne(schema.users.email, email)));
  return rows;
}

// Grava o pedido do checkout como "pendente". A licença só nasce quando o pagamento é aprovado.
export async function createOrderAction(input: {
  planKey: string;
  email: string;
  name: string;
  country: string;
  phone: string;
  broker?: string | null;
  logins: string[];
  locale?: string;
  coupon?: string;
  brokerEmail?: string; // 16/12: email da conta na Exness quando é diferente do cadastro
}): Promise<CreateOrderResult> {
  if (!isPlanKey(input.planKey)) return { ok: false, error: "plan" };
  // 2026-12-06 (Alesson): passes de 1 e 3 dias saíram - no lugar entrou o teste grátis de 3 dias em demo (/trial)
  if (input.planKey === "pass1" || input.planKey === "pass3") return { ok: false, error: "plan" };
  // 2026-12-14 (planos novos): o passe de 7 dias também saiu - o plano grátis sem prazo toma o lugar
  if (input.planKey === "pass7") return { ok: false, error: "plan" };
  const plan = PLAN_TYPE[input.planKey];
  const email = input.email.trim().toLowerCase();
  const name = cleanName(input.name);
  const country = input.country.trim().slice(0, 80);
  if (!EMAIL_RE.test(email) || !isValidFullName(name) || !country) return { ok: false, error: "fields" };
  // 2026-12-01: telefone obrigatório, válido pro país (nem dígito a mais, nem a menos)
  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, error: "phone" };
  const cleaned = cleanLogins(input.logins, PLAN_ACCOUNTS[input.planKey]);
  // Sem ID MT4 não tem pedido: é a conta que o pagamento licencia (o robô confere a licença pela conta).
  if ("error" in cleaned || cleaned.logins!.length === 0) return { ok: false, error: "logins" };
  // 2026-12-01 (Alesson): a Vitalícia exige pelo menos 2 contas MT4.
  if (plan === "lifetime" && cleaned.logins!.length < MIN_ACCOUNTS_LIFETIME) return { ok: false, error: "loginsLifetime" };
  // Limite contra robô/spam: cada pedido reserva um valor exato pra Binance e cria cadastro.
  const ip = await clientIp();
  if (!allow(`order-ip:${ip}`, 8, 30 * 60_000) || !allow(`order-email:${email}`, 6, 24 * 3_600_000)) return { ok: false, error: "limit" };
  const taken = await loginsOfOthers(cleaned.logins!, email).catch(() => []);
  // Licença importada do robô antigo (cliente que comprou antes do portal): não é compra nova - vai pro pedido de acesso,
  // que liga a licença ao email dele depois que o admin confere (o número da conta MT4 aparece em prints, não prova dono).
  const legacy = [...new Set(taken.filter((r) => isPlaceholderEmail(r.owner)).map((r) => r.login))];
  if (legacy.length) return { ok: false, error: "legacy", logins: legacy };
  if (taken.length) return { ok: false, error: "inUse", logins: [...new Set(taken.map((r) => r.login))] };

  // 16/12: desconto da EXNESS = confere na API de parceiro se o email está no IB. Não está = volta pro cliente (outro email ou sem
  // desconto). Erro ou conexão desligada = segue com o desconto e fica marcado pro admin conferir.
  let brokerEmail: string | null = null;
  let brokerCheck: "ok" | "no" | "error" | null = null;
  if (input.broker === "exness") {
    const be = (input.brokerEmail ?? "").trim().toLowerCase();
    brokerEmail = be && EMAIL_RE.test(be) ? be : email;
    if (!allow(`exness-check:${ip}`, 12, 30 * 60_000)) return { ok: false, error: "limit" };
    try {
      const { exnessCheck } = await import("@/lib/exness-partner");
      brokerCheck = await exnessCheck(brokerEmail);
    } catch (error) {
      console.error("exness check", error);
      brokerCheck = "error";
    }
    if (brokerCheck === "no") return { ok: false, error: "exness", brokerEmail };
  }

  try {
    const order = await createOrder({
      email,
      name,
      country,
      phone,
      plan,
      broker: input.broker,
      logins: cleaned.logins!,
      locale: input.locale?.slice(0, 5),
      passDays: isPassKey(input.planKey) ? PASS_DAYS[input.planKey] : undefined,
      coupon: input.coupon?.slice(0, 30) ?? null,
      tier: PLAN_TIER[input.planKey],
      brokerEmail,
      brokerCheck,
    });
    // 2026-12-05: veio pelo link de alguém (?ref=CODIGO, cookie de 30 dias) = fica ligado a quem indicou
    try {
      const ref = (await cookies()).get(REF_COOKIE)?.value;
      if (ref) await attachReferral(order.userId, ref);
    } catch (e) {
      console.error("attachReferral", e);
    }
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
      offer: order.promo === "upgrade-lifetime" ? "upgrade" : order.promo === "trial-20" ? "trial" : order.promo === "week1" ? "week1" : null,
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
  const ok = s.active && s.couponLeft > 0 && couponMatches(code, c);
  return { ok, price: ok ? Math.max(1, s.lifetime - c.couponOff) : null };
}

// 2026-12-09: oferta pessoal de quem está logado (Mensal → Vitalícia com crédito; US$20 a menos no fim do teste) pro checkout mostrar o preço certo.
export async function personalOfferAction(planKey: string): Promise<{ price: number; kind: "upgrade" | "trial" | "week1"; credit: number; until?: string } | null> {
  if (!isPlanKey(planKey) || isPassKey(planKey)) return null;
  const me = await getCurrentUser();
  if (!me) return null;
  const plan = PLAN_TYPE[planKey];
  const o = await personalOffer(me.id, plan, priceFor(plan, null), PLAN_TIER[planKey]).catch(() => null);
  return o ? { price: o.price, kind: o.promo === "upgrade-lifetime" ? "upgrade" : o.promo === "week1" ? "week1" : "trial", credit: o.credit, until: o.until } : null;
}
