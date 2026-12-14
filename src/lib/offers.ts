import "server-only";
import { and, eq, gte, gt, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { founderConfig } from "@/lib/founder";
import { getSetting } from "@/lib/config";
import { WEEK1_DAYS, WEEK1_PRICE, type PlanTier } from "@/lib/plans";

// OFERTAS PRA VENDER MAIS (2026-12-09, aprovadas pelo Alesson):
//  1. MENSAL → VITALÍCIA COM CRÉDITO: o que o cliente pagou na Mensal nos últimos 90 dias vira desconto na Vitalícia
//     (até US$200, sobre o preço normal). Vale o menor preço entre isso e a oferta de lançamento. Promo "upgrade-lifetime".
//  2. LANÇAMENTO: Vitalícia comprada durante a oferta de lançamento (setting founder: startsAt..endsAt) ganha
//     +3 estratégias extras PRA SEMPRE (licenses.bonus_slots).
//  3. PACOTE DE ESTRATÉGIAS: +5 estratégias por US$39 a cada 30 dias (uma por uma continua US$10).
//  4. CONTA MT4 EXTRA NA SEMANA DO LANÇAMENTO: US$29 (de US$49) só pra Vitalícia, enquanto a oferta de lançamento valer.
//  5. FIM DO TESTE GRÁTIS: quem fizer a 1ª Mensal até 48 h depois do fim do teste paga US$20 a menos. Promo "trial-20".
export const UPGRADE_CREDIT_DAYS = 90;
export const UPGRADE_CREDIT_MAX = 200;
export const LAUNCH_BONUS_SLOTS = 3;
export const LAUNCH_ACCOUNT_PRICE = 29;
export const SLOT_PACK = { qty: 5, price: 39 } as const;
export const TRIAL_OFFER_OFF = 20;
export const TRIAL_OFFER_HOURS = 48;
// promoções que gravam creditUsd mas NÃO são crédito de passe (passCredit ignora)
export const NON_PASS_CREDIT_PROMOS = ["upgrade-lifetime", "trial-20", "week1"];

/** preço do pacote de estratégias extras (o pacote de 5 sai mais barato) */
export const slotAddonPrice = (qty: number) => (qty >= SLOT_PACK.qty ? SLOT_PACK.price + (qty - SLOT_PACK.qty) * 10 : qty * 10);

/** a oferta de lançamento está no prazo agora (ou na data dada)? - não depende de vaga */
export async function launchWindow(at = Date.now()) {
  const c = await founderConfig();
  return c.enabled && at >= new Date(c.startsAt).getTime() && at < new Date(c.endsAt).getTime() ? c : null;
}

/** crédito da Mensal pra virar Vitalícia: pago na Mensal nos últimos 90 dias, até US$200. 0 = não tem. */
export async function upgradeCredit(userId: string) {
  // precisa ter uma Mensal ativa e nunca ter comprado Vitalícia
  const [monthly] = await db()
    .select({ id: schema.licenses.id })
    .from(schema.licenses)
    .where(
      and(
        eq(schema.licenses.userId, userId),
        eq(schema.licenses.plan, "monthly"),
        eq(schema.licenses.status, "active"),
        or(isNull(schema.licenses.expiresAt), gt(schema.licenses.expiresAt, new Date()))
      )
    )
    .limit(1);
  if (!monthly) return 0;
  const [life] = await db()
    .select({ id: schema.licenses.id })
    .from(schema.licenses)
    .where(and(eq(schema.licenses.userId, userId), eq(schema.licenses.plan, "lifetime")))
    .limit(1);
  if (life) return 0;
  const [paid] = await db()
    .select({ v: sql<string>`coalesce(sum(${schema.orders.amountUsd}), 0)` })
    .from(schema.orders)
    .where(
      and(
        eq(schema.orders.userId, userId),
        eq(schema.orders.plan, "monthly"),
        eq(schema.orders.status, "paid"),
        isNull(schema.orders.addon),
        gte(schema.orders.paidAt, new Date(Date.now() - UPGRADE_CREDIT_DAYS * 86_400_000))
      )
    );
  // clientes que vieram do sistema antigo ou de convite não têm pagamento no portal: crédito mínimo do admin (setting upgrade_offer.flat, padrão 0)
  const flat = Number(((await getSetting("upgrade_offer").catch(() => null)) as { flat?: number } | null)?.flat ?? 0);
  return Math.min(UPGRADE_CREDIT_MAX, Math.max(Math.floor(Number(paid?.v ?? 0)), Number.isFinite(flat) ? flat : 0));
}

/** teste grátis terminou há menos de 48 h (ou ainda está rodando) e o cliente nunca pagou um plano */
export async function trialOfferUntil(userId: string): Promise<Date | null> {
  const [tr] = await db()
    .select({ exp: schema.licenses.expiresAt })
    .from(schema.licenses)
    .where(and(eq(schema.licenses.userId, userId), eq(schema.licenses.freeTrial, true)))
    .orderBy(sql`${schema.licenses.expiresAt} desc nulls last`)
    .limit(1);
  if (!tr?.exp) return null;
  const until = new Date(tr.exp.getTime() + TRIAL_OFFER_HOURS * 3_600_000);
  if (until.getTime() <= Date.now()) return null;
  const [bought] = await db()
    .select({ id: schema.orders.id })
    .from(schema.orders)
    .where(and(eq(schema.orders.userId, userId), eq(schema.orders.status, "paid"), sql`${schema.orders.plan} in ('monthly','lifetime')`))
    .limit(1);
  return bought ? null : until;
}

/** 2026-12-14 1ª SEMANA DO PLANO GRÁTIS: 7 dias a partir da 1ª conexão do robô na demo grátis, pra quem nunca assinou.
 *  Devolve o fim da semana (ou null). */
export async function week1Until(userId: string): Promise<Date | null> {
  const [fr] = await db()
    .select({ started: schema.licenses.trialStartedAt })
    .from(schema.licenses)
    .where(and(eq(schema.licenses.userId, userId), eq(schema.licenses.freeTrial, true)))
    .orderBy(sql`${schema.licenses.trialStartedAt} desc nulls last`)
    .limit(1);
  if (!fr?.started) return null;
  const until = new Date(fr.started.getTime() + WEEK1_DAYS * 86_400_000);
  if (until.getTime() <= Date.now()) return null;
  const [bought] = await db()
    .select({ id: schema.orders.id })
    .from(schema.orders)
    .where(and(eq(schema.orders.userId, userId), eq(schema.orders.status, "paid"), sql`${schema.orders.plan} in ('monthly','lifetime')`))
    .limit(1);
  return bought ? null : until;
}

export type PersonalOffer = { price: number; promo: "upgrade-lifetime" | "trial-20" | "week1"; credit: number; until?: string };

/** oferta pessoal pra uma compra NOVA (regular = preço normal com desconto de corretora, se tiver) */
export async function personalOffer(userId: string, plan: "monthly" | "lifetime" | "trial", regular: number, tier: PlanTier = "full"): Promise<PersonalOffer | null> {
  if (plan === "trial") return null;
  // 1ª semana do grátis: 1º mês Start $19 / Pro $29 / VIP $69 e Vitalícia $399 (vale o menor preço)
  const w1 = await week1Until(userId);
  if (w1) {
    const price = WEEK1_PRICE[plan === "lifetime" ? "lifetime" : tier === "start" ? "start" : tier === "pro" ? "pro" : "vip"];
    if (price < regular) return { price, promo: "week1", credit: regular - price, until: w1.toISOString() };
  }
  if (tier === "start" || tier === "pro") return null;   // fora da 1ª semana, Start e Pro já são os preços de entrada
  if (plan === "lifetime") {
    const credit = await upgradeCredit(userId);
    return credit > 0 ? { price: Math.max(1, regular - credit), promo: "upgrade-lifetime", credit } : null;
  }
  // 2026-12-14: o "fim do teste" (US$20 a menos) saiu - o grátis não termina mais; no lugar entrou a 1ª semana
  return null;
}
