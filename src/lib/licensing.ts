import "server-only";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, notInArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { License } from "@/lib/db/schema";
import { findOrCreateUser } from "@/lib/auth";
import { partnerBrokers } from "@/lib/site-config";
import { recordActivity } from "@/lib/activity";
import { founderPrice } from "@/lib/founder";
import { LAUNCH_BONUS_SLOTS, NON_PASS_CREDIT_PROMOS, launchWindow, week1Until } from "@/lib/offers";
import {
  FREE_ACCOUNT_SWAPS,
  MONTHLY_DAYS,
  MT4_LOGIN,
  PLAN_DISCOUNT_USD,
  PLAN_MAX_ACCOUNTS,
  PLAN_PRICE_USD,
  PLAN_ACCOUNTS,
  type PlanTier,
  PASS_CREDIT_DAYS,
  PASS_PRICE_USD,
  PRODUCT,
  passKeyByDays,
  planLabelPt,
  planPrice,
  type PriceKey,
  newLifetimeProUntil,
  type PlanType,
} from "@/lib/plans";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I pra não confundir

function randomCode(length: number) {
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export const newOrderCode = () => `AX-${randomCode(6)}`;
export const newLicenseKey = () => `AXP-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;

export type LicenseState = "active" | "expired" | "suspended";

export function licenseState(license: Pick<License, "status" | "expiresAt">, now = new Date()): LicenseState {
  if (license.status === "suspended") return "suspended";
  if (license.expiresAt && license.expiresAt <= now) return "expired";
  return "active";
}

export function isPartnerBroker(slug: string | null | undefined): slug is string {
  return Boolean(slug && partnerBrokers.some((b) => b.slug === slug));
}

export function priceFor(plan: PlanType, broker: string | null | undefined, passDays?: number | null) {
  if (plan === "trial") {
    const key = passKeyByDays(passDays);
    return key ? PASS_PRICE_USD[key] : PLAN_PRICE_USD.trial;
  }
  return PLAN_PRICE_USD[plan] - (isPartnerBroker(broker) ? PLAN_DISCOUNT_USD[plan] : 0);
}


// Crédito de passes de teste: o que o cliente pagou em passes nos últimos 7 dias, menos o crédito que já usou.
export async function passCredit(userId: string) {
  const since = new Date(Date.now() - PASS_CREDIT_DAYS * 86_400_000);
  const [paid] = await db()
    .select({ v: sql<string>`coalesce(sum(${schema.orders.amountUsd}), 0)` })
    .from(schema.orders)
    .where(and(eq(schema.orders.userId, userId), eq(schema.orders.plan, "trial"), eq(schema.orders.status, "paid"), gte(schema.orders.paidAt, since)));
  const [used] = await db()
    .select({ v: sql<string>`coalesce(sum(${schema.orders.creditUsd}), 0)` })
    .from(schema.orders)
    .where(
      and(
        eq(schema.orders.userId, userId),
        ne(schema.orders.status, "cancelled"),
        gte(schema.orders.createdAt, new Date(Date.now() - 2 * PASS_CREDIT_DAYS * 86_400_000)),
        // crédito da Mensal → Vitalícia e desconto do fim do teste não gastam crédito de passe
        sql`(${schema.orders.promo} is null or ${schema.orders.promo} not in (${sql.join(NON_PASS_CREDIT_PROMOS.map((p) => sql`${p}`), sql`, `)}))`
      )
    );
  return Math.max(0, Number(paid?.v ?? 0) - Number(used?.v ?? 0));
}

export function cleanLogins(logins: string[], max: number) {
  const unique = [...new Set(logins.map((l) => l.trim()).filter(Boolean))];
  if (unique.length > max) return { error: "tooMany" as const };
  if (unique.some((l) => !MT4_LOGIN.test(l))) return { error: "invalid" as const };
  return { logins: unique };
}

// Contas que já estão em outra licença do mesmo produto.
export async function loginsInUse(logins: string[], exceptLicenseId?: string) {
  if (logins.length === 0) return [];
  const rows = await db()
    .select({ login: schema.licenseAccounts.login })
    .from(schema.licenseAccounts)
    .where(
      and(
        eq(schema.licenseAccounts.product, PRODUCT.slug),
        inArray(schema.licenseAccounts.login, logins),
        exceptLicenseId ? ne(schema.licenseAccounts.licenseId, exceptLicenseId) : undefined
      )
    );
  return rows.map((r) => r.login);
}

// Valor exato do pedido em USDT/USDC: preço + centavos que nenhum outro pedido pendente está usando
// (99.01 a 99.99; se acabarem, 100.01 a 103.99). É assim que o depósito da Binance acha o pedido certo.
async function freePayAmount(price: number) {
  const pending = await db()
    .select({ value: schema.orders.payAmount })
    .from(schema.orders)
    .where(and(eq(schema.orders.status, "pending"), isNotNull(schema.orders.payAmount)));
  const used = new Set(pending.map((r) => Number(r.value).toFixed(2)));
  for (const [from, to] of [
    [1, 99],
    [101, 499],
  ]) {
    const free: string[] = [];
    for (let cents = from; cents <= to; cents++) {
      if (cents % 100 === 0) continue;
      const value = (price + cents / 100).toFixed(2);
      if (!used.has(value)) free.push(value);
    }
    if (free.length) return free[randomInt(free.length)];
  }
  return null;
}

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";

export async function createOrder(input: {
  email: string;
  name: string;
  country: string;
  phone?: string;
  plan: PlanType;
  broker?: string | null;
  logins: string[];
  licenseId?: string;
  locale?: string;
  passDays?: number;
  coupon?: string | null;
  tier?: PlanTier;
  brokerEmail?: string | null; // 16/12: email do cliente na Exness (conferido no checkout)
  brokerCheck?: "ok" | "no" | "error" | null;
}) {
  const user = await findOrCreateUser(input.email, { name: input.name, country: input.country, phone: input.phone, track: true, fillOnly: true });
  const trial = input.plan === "trial";
  let broker: string | null = isPartnerBroker(input.broker) && !trial ? input.broker : null;
  let brokerEmail = broker === "exness" ? (input.brokerEmail ?? null) : null;
  let brokerCheck = broker === "exness" ? (input.brokerCheck ?? null) : null;
  // 16/12: RENOVAÇÃO com desconto da Exness = confere de novo na API de parceiro. Só tira o desconto quando o email já tinha sido
  // confirmado no IB antes (email da Exness guardado) e agora a Exness diz que não está mais; sem email confirmado só marca pro admin.
  if (broker === "exness" && input.licenseId && !input.brokerCheck) {
    try {
      const [prev] = await db()
        .select({ email: schema.orders.brokerEmail })
        .from(schema.orders)
        .where(and(eq(schema.orders.licenseId, input.licenseId), eq(schema.orders.brokerCheck, "ok")))
        .orderBy(desc(schema.orders.createdAt))
        .limit(1);
      const { exnessCheck } = await import("@/lib/exness-partner");
      brokerEmail = prev?.email ?? user.email;
      brokerCheck = await exnessCheck(brokerEmail);
      if (brokerCheck === "no" && prev?.email) broker = null;
    } catch (error) {
      console.error("exness renewal check", error);
      brokerCheck = "error";
    }
  }
  const passDays = trial ? (passKeyByDays(input.passDays) ? input.passDays! : 1) : null;
  let licenseId = input.licenseId;
  // 2026-12-10 PLANO START; 2026-12-14 + PRO: Start US$29 e Pro US$49 sem desconto de corretora; renovação segue o tier da licença
  const lowTier = (t: string | null | undefined): t is "start" | "pro" => t === "start" || t === "pro";
  let tier: PlanTier = input.plan === "monthly" && lowTier(input.tier) ? input.tier : "full";
  if (licenseId && input.plan === "monthly") {
    const [lt] = await db().select({ tier: schema.licenses.tier }).from(schema.licenses).where(eq(schema.licenses.id, licenseId));
    tier = lowTier(lt?.tier) ? lt.tier : "full";
  }
  // 15/12: preço = planPrice() (lib/plans.ts) - normal, 1ª semana e corretora parceira (todos os planos), vale o menor
  const priceKey: PriceKey | null = trial ? null : input.plan === "lifetime" ? "lifetime" : tier === "start" ? "start" : tier === "pro" ? "pro" : "vip";
  const week1 = !trial && !licenseId ? Boolean(await week1Until(user.id)) : false;
  const quoted = priceKey ? planPrice(priceKey, { partner: Boolean(broker), week1 }) : null;
  let price = quoted ? quoted.price : priceFor(input.plan, broker, passDays);
  let credit = 0;
  if (trial && !licenseId && input.logins.length) {
    // Recarga: a mesma conta MT4 já tem um passe deste cliente → soma os dias nele.
    const [own] = await db()
      .select({ id: schema.licenses.id })
      .from(schema.licenses)
      .innerJoin(schema.licenseAccounts, eq(schema.licenseAccounts.licenseId, schema.licenses.id))
      .where(and(eq(schema.licenses.userId, user.id), eq(schema.licenses.plan, "trial"), eq(schema.licenseAccounts.login, input.logins[0])))
      .limit(1);
    if (own) licenseId = own.id;
  }
  // Oferta de fundador (compra nova de Mensal/Vitalícia): vale o menor preço entre o de fundador e o normal com desconto de corretora.
  const founder = await founderPrice(input.plan, price, input.coupon, licenseId, user.id);
  if (founder) price = founder.price;
  let promo: string | null = founder ? founder.promo : null;
  let couponUsed: string | null = founder?.coupon ?? null;
  // 2026-12-09: ofertas pessoais (lib/offers.ts) - Mensal → Vitalícia com crédito, US$20 a menos no fim do teste. Vale o menor preço.
  let offerCredit = 0;
  if (quoted && quoted.promo && (!founder || quoted.price <= price)) {
    price = quoted.price;
    promo = quoted.promo === "partner" ? null : "week1";   // desconto de parceira fica marcado na coluna broker do pedido
    couponUsed = null;
    offerCredit = quoted.promo === "partner" ? 0 : quoted.regular - quoted.price;
  }
  // 2026-12-05: renovação da Mensal cobra também as contas MT4 extras compradas (US$49 cada, todo mês)
  if (licenseId && input.plan === "monthly") {
    const [lic] = await db().select({ extra: schema.licenses.extraAccounts }).from(schema.licenses).where(eq(schema.licenses.id, licenseId));
    if (lic?.extra) price += lic.extra * (await import("@/lib/addons")).ACCOUNT_MONTHLY_PRICE;   // 2026-12-10: US$25 por conta extra
  }
  // 2026-12-15: o "crédito de passe" (o que foi pago em passes virava desconto) era oferta antiga - saiu
  if (offerCredit) credit = offerCredit;
  // 2026-11-30: o mesmo cliente refazendo o checkout não acumula pedidos pendentes (cada um prende um valor exato da Binance).
  // Pedido igual (plano, contas, valor) → devolve o mesmo; diferente → o pendente anterior de compra nova é cancelado.
  if (!licenseId) {
    const pendings = await db()
      .select()
      .from(schema.orders)
      .where(and(eq(schema.orders.userId, user.id), eq(schema.orders.status, "pending"), isNull(schema.orders.licenseId)));
    const same = pendings.find(
      (o) =>
        o.plan === input.plan &&
        Number(o.amountUsd) === Number(price.toFixed(2)) &&
        (o.passDays ?? null) === passDays &&
        o.mt4Logins.length === input.logins.length &&
        o.mt4Logins.every((l) => input.logins.includes(l))
    );
    if (same) return same;
    if (pendings.length)
      await db()
        .update(schema.orders)
        .set({ status: "cancelled" })
        .where(inArray(schema.orders.id, pendings.map((o) => o.id)));
  }
  // Dois clientes no mesmo segundo podem sortear o mesmo valor: o índice único barra e tentamos de novo.
  for (let attempt = 0; ; attempt++) {
    try {
      const [order] = await db()
        .insert(schema.orders)
        .values({
          code: newOrderCode(),
          userId: user.id,
          product: PRODUCT.slug,
          plan: input.plan,
          amountUsd: price.toFixed(2),
          payAmount: await freePayAmount(price),
          locale: input.locale ?? null,
          broker,
          brokerEmail,
          brokerCheck,
          tier,
          mt4Logins: input.logins,
          licenseId,
          passDays,
          creditUsd: credit.toFixed(2),
          promo,
          coupon: couponUsed,
        })
        .returning();
      await recordActivity(
        "order",
        user,
        `${order.code} · ${planLabelPt(input.plan, passDays, tier)} $${order.amountUsd}${licenseId ? (trial ? " · recarga" : " · renovação") : ""}${promo === "upgrade-lifetime" ? ` · Mensal → Vitalícia (crédito $${credit})` : promo === "trial-20" ? " · fim do teste (-$20)" : promo === "week1" ? ` · 1ª semana do grátis (-$${credit})` : credit ? ` · crédito de passe $${credit}` : ""}${founder && promo === founder.promo ? ` · ${founder.promo === "founder-renew" ? "oferta de lançamento" : "fundador"}${couponUsed ? ` + cupom ${couponUsed}` : ""}` : ""}`
      );
      return order;
    } catch (error) {
      if (attempt >= 4 || !isUniqueViolation(error)) throw error;
    }
  }
}

export type ApproveResult =
  | { ok: true; licenseId: string; skippedLogins: string[] }
  | { ok: false; error: "notPending" | "notFound" };

// Confirma o pagamento: cria a licença (com as contas MT4 do pedido) ou estende a mensal na renovação.
// Tudo numa transação: ou grava pedido pago + licença, ou nada.
export async function approveOrder(orderId: string, payment: { method: string; ref?: string }): Promise<ApproveResult> {
  const result = await approveOrderTx(orderId, payment);
  if (result.ok) {
    const [row] = await db()
      .select({ order: schema.orders, user: schema.users })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(eq(schema.orders.id, orderId));
    if (row) await recordActivity("paid", row.user, `${row.order.code} · $${row.order.payAmount ?? row.order.amountUsd} · ${payment.method}`);
    // 2026-12-05: programa de indicação - comissões de quem indicou (até 3 níveis); erro aqui nunca segura a licença
    try {
      const { commissionsForOrder } = await import("@/lib/affiliates");
      await commissionsForOrder(orderId);
    } catch (e) {
      console.error("commissionsForOrder", e);
    }
  }
  return result;
}

function approveOrderTx(orderId: string, payment: { method: string; ref?: string }): Promise<ApproveResult> {
  return db().transaction(async (tx) => {
    const [order] = await tx
      .update(schema.orders)
      .set({ status: "paid", paidAt: new Date(), paymentMethod: payment.method, paymentRef: payment.ref ?? null })
      .where(and(eq(schema.orders.id, orderId), eq(schema.orders.status, "pending")))
      .returning();
    if (!order) {
      const [exists] = await tx.select({ id: schema.orders.id }).from(schema.orders).where(eq(schema.orders.id, orderId));
      return { ok: false, error: exists ? "notPending" : "notFound" } as const;
    }

    // 2026-12-05: pedido de ADICIONAL (estratégias ou contas extras) - só muda a licença, não renova nem cria
    if (order.addon && order.licenseId) {
      const { applyAddon } = await import("@/lib/addons");
      await applyAddon(tx, order);
      return { ok: true, licenseId: order.licenseId, skippedLogins: [] as string[] } as const;
    }
    if (order.licenseId) {
      const [license] = await tx.select().from(schema.licenses).where(eq(schema.licenses.id, order.licenseId));
      if (license) {
        const base = license.expiresAt && license.expiresAt > new Date() ? license.expiresAt : new Date();
        const days = order.plan === "trial" ? (order.passDays ?? 1) : MONTHLY_DAYS;
        await tx
          .update(schema.licenses)
          .set({ expiresAt: new Date(base.getTime() + days * 86_400_000) })
          .where(eq(schema.licenses.id, license.id));
        return { ok: true, licenseId: license.id, skippedLogins: [] as string[] } as const;
      }
    }

    const max = order.plan === "monthly" ? PLAN_ACCOUNTS[order.tier === "start" ? "licenseStart" : order.tier === "pro" ? "licensePro" : "licenseMonthly"] : PLAN_MAX_ACCOUNTS[order.plan];
    // 2026-12-14 PLANO GRÁTIS: assinar qualquer plano encerra o grátis do cliente e a conta demo dele entra na licença nova (se couber)
    const freeLogins =
      order.plan === "trial"
        ? []
        : (
            await tx
              .select({ login: schema.licenseAccounts.login })
              .from(schema.licenseAccounts)
              .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
              .where(and(eq(schema.licenses.userId, order.userId), eq(schema.licenses.freeTrial, true)))
          ).map((r) => r.login);
    const wanted = [...new Set([...order.mt4Logins, ...freeLogins])].slice(0, max);
    if (order.plan !== "trial" && wanted.length) {
      // Cliente subindo de plano com a mesma conta MT4: a conta sai da licença menor dele e entra na nova.
      // Passe → Mensal/Vitalícia: o passe termina agora. Mensal → Vitalícia (2026-11-30, clientes da Mensal na oferta de
      // lançamento): a Mensal termina só se ficar sem nenhuma conta; com outras contas, ela segue até o vencimento.
      const smaller = await tx
        .select({ id: schema.licenses.id, plan: schema.licenses.plan })
        .from(schema.licenses)
        .where(
          and(
            eq(schema.licenses.userId, order.userId),
            order.plan === "lifetime"
              ? inArray(schema.licenses.plan, ["trial", "monthly"])
              : order.tier === "full"
                ? sql`(${schema.licenses.plan} = 'trial' or (${schema.licenses.plan} = 'monthly' and ${schema.licenses.tier} in ('start', 'pro')))`   // Start/Pro → VIP
                : order.tier === "pro"
                  ? sql`(${schema.licenses.plan} = 'trial' or (${schema.licenses.plan} = 'monthly' and ${schema.licenses.tier} = 'start'))`   // Start → Pro
                  : eq(schema.licenses.plan, "trial")
          )
        );
      if (smaller.length) {
        const ids = smaller.map((t) => t.id);
        const moved = await tx
          .delete(schema.licenseAccounts)
          .where(and(inArray(schema.licenseAccounts.licenseId, ids), inArray(schema.licenseAccounts.login, wanted)))
          .returning({ licenseId: schema.licenseAccounts.licenseId });
        const note = `Virou ${planLabelPt(order.plan, null, order.tier)} (pedido ${order.code})`;
        for (const id of [...new Set(moved.map((m) => m.licenseId))]) {
          const plan = smaller.find((x) => x.id === id)?.plan;
          const [left] = await tx.select({ id: schema.licenseAccounts.id }).from(schema.licenseAccounts).where(eq(schema.licenseAccounts.licenseId, id)).limit(1);
          if (plan === "trial" || !left) await tx.update(schema.licenses).set({ expiresAt: new Date(), notes: note }).where(eq(schema.licenses.id, id));
          else await tx.update(schema.licenses).set({ notes: `Conta(s) ${wanted.join(", ")} foram pra Vitalícia (pedido ${order.code})` }).where(eq(schema.licenses.id, id));
        }
      }
    }
    // o grátis termina com a assinatura, mesmo que a conta demo não tenha cabido na licença nova
    if (order.plan !== "trial")
      await tx
        .update(schema.licenses)
        .set({ expiresAt: new Date(), notes: `Plano grátis encerrado: assinou ${planLabelPt(order.plan, null, order.tier)} (pedido ${order.code})` })
        .where(and(eq(schema.licenses.userId, order.userId), eq(schema.licenses.freeTrial, true), sql`(${schema.licenses.expiresAt} is null or ${schema.licenses.expiresAt} > now())`));
    const takenRows = wanted.length
      ? await tx
          .select({ login: schema.licenseAccounts.login })
          .from(schema.licenseAccounts)
          .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), inArray(schema.licenseAccounts.login, wanted)))
      : [];
    const taken = takenRows.map((r) => r.login);
    const logins = wanted.filter((l) => !taken.includes(l));
    const licenseId = randomUUID();
    // 2026-12-09: Vitalícia pedida durante a oferta de lançamento = +3 estratégias pra sempre
    const bonusSlots = order.plan === "lifetime" && (await launchWindow(order.createdAt.getTime())) ? LAUNCH_BONUS_SLOTS : 0;
    await tx.insert(schema.licenses).values({
      id: licenseId,
      bonusSlots,
      // 2026-12-14: Vitalícia = ferramentas Pro incluídas por 3 meses (depois US$29/mês - lib/plans.ts)
      proUntil: order.plan === "lifetime" ? newLifetimeProUntil() : null,
      key: newLicenseKey(),
      userId: order.userId,
      product: order.product,
      plan: order.plan,
      tier: order.tier,
      maxAccounts: max,
      broker: order.broker,
      expiresAt:
        order.plan === "monthly"
          ? new Date(Date.now() + MONTHLY_DAYS * 86_400_000)
          : order.plan === "trial"
            ? new Date(Date.now() + (order.passDays ?? 1) * 86_400_000)
            : null,
    });
    if (logins.length) {
      await tx
        .insert(schema.licenseAccounts)
        .values(logins.map((login) => ({ licenseId, product: order.product, login })));
    }
    await tx.update(schema.orders).set({ licenseId }).where(eq(schema.orders.id, order.id));
    return { ok: true, licenseId, skippedLogins: taken } as const;
  });
}

// Soma dias a partir do vencimento atual (ou de hoje, se já venceu).
export async function extendLicense(license: License, days: number) {
  const base = license.expiresAt && license.expiresAt > new Date() ? license.expiresAt : new Date();
  const expiresAt = new Date(base.getTime() + days * 86_400_000);
  await db().update(schema.licenses).set({ expiresAt }).where(eq(schema.licenses.id, license.id));
  return expiresAt;
}

export type SetAccountsResult =
  | { ok: true; swapped?: boolean }
  | { ok: false; error: "tooMany" | "invalid" | "inUse" | "locked"; logins?: string[] };

// Trocas que o cliente ainda pode fazer sozinho nessa licença.
export const swapsLeft = (license: Pick<License, "accountSwapsUsed">) =>
  Math.max(0, FREE_ACCOUNT_SWAPS - license.accountSwapsUsed);

// Troca as contas MT4 de uma licença, mantendo o histórico de checagem das que continuam.
// byCustomer: tirar uma conta já cadastrada gasta 1 troca (limite FREE_ACCOUNT_SWAPS); só adicionar em vaga vazia é livre.
// O admin não tem limite.
export async function setLicenseAccounts(
  license: License,
  rawLogins: string[],
  opts: { byCustomer?: boolean } = {}
): Promise<SetAccountsResult> {
  const cleaned = cleanLogins(rawLogins, license.maxAccounts);
  if ("error" in cleaned) return { ok: false, error: cleaned.error! };
  const { logins } = cleaned;
  const taken = await loginsInUse(logins, license.id);
  if (taken.length) return { ok: false, error: "inUse", logins: taken };

  const current = await db()
    .select({ login: schema.licenseAccounts.login })
    .from(schema.licenseAccounts)
    .where(eq(schema.licenseAccounts.licenseId, license.id));
  const toAdd = logins.filter((l) => !current.some((c) => c.login === l));
  const removed = current.filter((c) => !logins.includes(c.login));
  const isSwap = Boolean(opts.byCustomer) && removed.length > 0;
  if (isSwap && swapsLeft(license) <= 0) return { ok: false, error: "locked" };

  const done = await db().transaction(async (tx) => {
    if (isSwap) {
      // Gasta a troca de forma atômica (dois cliques ao mesmo tempo não viram duas trocas).
      const spent = await tx
        .update(schema.licenses)
        .set({ accountSwapsUsed: sql`${schema.licenses.accountSwapsUsed} + 1` })
        .where(and(eq(schema.licenses.id, license.id), lt(schema.licenses.accountSwapsUsed, FREE_ACCOUNT_SWAPS)))
        .returning({ id: schema.licenses.id });
      if (!spent.length) return false;
    }
    await tx
      .delete(schema.licenseAccounts)
      .where(
        and(
          eq(schema.licenseAccounts.licenseId, license.id),
          logins.length ? notInArray(schema.licenseAccounts.login, logins) : undefined
        )
      );
    if (toAdd.length) {
      await tx
        .insert(schema.licenseAccounts)
        .values(toAdd.map((login) => ({ licenseId: license.id, product: license.product, login })));
    }
    return true;
  });
  if (!done) return { ok: false, error: "locked" };
  return { ok: true, swapped: isSwap };
}

export type CheckStatus = "ACTIVE" | "EXPIRED" | "SUSPENDED" | "NOT_FOUND";

export async function checkLicense(input: {
  product: string;
  login: string;
  ip?: string | null;
  eaVersion?: string | null;
  server?: string | null;
}): Promise<{ status: CheckStatus; plan: string; expiresAt: Date | null }> {
  const [row] = await db()
    .select({ account: schema.licenseAccounts, license: schema.licenses })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, input.product), eq(schema.licenseAccounts.login, input.login)))
    .limit(1);
  if (!row) return { status: "NOT_FOUND", plan: "-", expiresAt: null };

  await db()
    .update(schema.licenseAccounts)
    .set({
      lastCheckAt: new Date(),
      lastIp: input.ip ?? null,
      lastEaVersion: input.eaVersion?.slice(0, 32) ?? null,
      lastServer: input.server?.slice(0, 64) ?? null,
    })
    .where(eq(schema.licenseAccounts.id, row.account.id));

  // 2026-12-06 teste grátis: só em demo; a 1ª conexão numa demo começa o relógio de 72 h
  const { trialGate } = await import("@/lib/trial");
  const gate = await trialGate(row.license, input.server);
  const license = { ...row.license, expiresAt: gate.expiresAt };
  const state = licenseState(license);
  const status: CheckStatus = gate.suspend && state === "active" ? "SUSPENDED" : state === "active" ? "ACTIVE" : state === "expired" ? "EXPIRED" : "SUSPENDED";
  return { status, plan: row.license.plan, expiresAt: license.expiresAt };
}
