import "server-only";
import { and, eq, gt, gte, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";

// Oferta de lançamento (no código: "founder"; decidida pelo Alesson em 2026-11-29, renomeada pra "Oferta de lançamento" em 2026-11-30):
//  • 2026-11-30: pré-lançamento só pros clientes ativos (audience "clients") até o lançamento de quarta; depois "public";
//  • Vitalícia $299 (de $997) e Mensal $69 no primeiro mês;
//  • 2026-12-01 (Alesson): cliente da Mensal também renova por $69 enquanto a oferta estiver no prazo - 1 renovação por licença,
//    marcada "founder-renew", e NÃO gasta vaga (as vagas são das compras novas);
//  • 50 vagas, de segunda 30/11 00:00 até quarta 02/12 23:59 (Brasília), o que acabar primeiro;
//  • cupom FUNDADOR: mais $50 na Vitalícia (299 → 249), só os 20 primeiros;
//  • não soma com o desconto de corretora parceira: vale o maior desconto.
// Os valores podem ser trocados no Admin → Configurações → Oferta de fundador (chave "founder" no banco).

export type FounderConfig = {
  enabled: boolean;
  startsAt: string;
  endsAt: string;
  seats: number;
  monthly: number;
  lifetime: number;
  coupon: string;
  couponOff: number;
  couponUses: number;
  audience: "clients" | "public";
};

export const FOUNDER_DEFAULT: FounderConfig = {
  enabled: true,
  startsAt: "2026-11-30T03:00:00.000Z",
  endsAt: "2026-12-03T02:59:59.000Z",
  seats: 50,
  monthly: 69,
  lifetime: 299,
  coupon: "FUNDADOR",
  couponOff: 50,
  couponUses: 20,
  audience: "clients",
};

export type FounderState = {
  active: boolean;
  upcoming: boolean;
  startsAt: string;
  endsAt: string;
  seats: number;
  seatsLeft: number;
  monthly: number;
  lifetime: number;
  couponOff: number;
  couponLeft: number;
  clientsOnly: boolean;
};

// 2026-12-01: o cupom também vale em inglês (FOUNDER), pro público de fora. Os dois contam no mesmo limite de usos.
export const COUPON_ALIASES = ["FOUNDER"];
export function couponMatches(input: string | null | undefined, c: FounderConfig) {
  const code = (input ?? "").trim().toUpperCase();
  return Boolean(code) && (code === c.coupon.toUpperCase() || COUPON_ALIASES.includes(code));
}

// 2026-12-15 (Alesson: "remova tudo que foi da oferta antiga, nada pode ser mostrado"): a oferta de fundador/lançamento fica
// DESLIGADA de vez - faixa, preço de fundador, bônus e preço de lançamento das contas extras. Só valem os planos de 14/12.
export async function founderConfig(): Promise<FounderConfig> {
  return { ...FOUNDER_DEFAULT, ...((await getSetting("founder").catch(() => null)) ?? {}), enabled: false };
}

// Pedido pago, ou pendente há menos de 2 h (quem está pagando segura a vaga um pouco).
const holding = () =>
  or(eq(schema.orders.status, "paid"), and(eq(schema.orders.status, "pending"), gte(schema.orders.createdAt, new Date(Date.now() - 2 * 3600_000))));

async function countOrders(where: ReturnType<typeof and>) {
  const [row] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.orders).where(where);
  return row?.n ?? 0;
}

// Cliente ativo = tem alguma licença ativa e dentro da validade (vitalícia, mensal ou passe).
export async function isActiveClient(userId: string | null | undefined) {
  if (!userId) return false;
  const [row] = await db()
    .select({ id: schema.licenses.id })
    .from(schema.licenses)
    .where(
      and(
        eq(schema.licenses.userId, userId),
        eq(schema.licenses.status, "active"),
        or(isNull(schema.licenses.expiresAt), gt(schema.licenses.expiresAt, new Date()))
      )
    )
    .limit(1);
  return Boolean(row);
}

// viewer: quem está vendo (id do usuário logado). No pré-lançamento só cliente ativo vê a oferta; pros outros ela não existe.
export async function founderState(now = Date.now(), viewer?: string | null): Promise<FounderState> {
  const c = await founderConfig();
  const allowed = c.audience === "public" || (await isActiveClient(viewer));
  const start = new Date(c.startsAt).getTime();
  const end = new Date(c.endsAt).getTime();
  const [used, couponUsed] = c.enabled
    ? await Promise.all([
        countOrders(and(eq(schema.orders.promo, "founder"), holding())),
        countOrders(and(eq(schema.orders.coupon, c.coupon), holding())),
      ])
    : [0, 0];
  const seatsLeft = Math.max(0, c.seats - used);
  return {
    active: allowed && c.enabled && now >= start && now < end && seatsLeft > 0,
    upcoming: allowed && c.enabled && now < start,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    seats: c.seats,
    seatsLeft,
    monthly: c.monthly,
    lifetime: c.lifetime,
    couponOff: c.couponOff,
    couponLeft: Math.max(0, c.couponUses - couponUsed),
    clientsOnly: c.audience === "clients",
  };
}

// Renovação da Mensal no preço da oferta: oferta ligada e no prazo (não depende de vaga), 1 vez por licença.
// Devolve o preço da renovação na oferta, ou null.
export async function founderRenewalPrice(licenseId: string, regular: number, userId?: string | null) {
  const c = await founderConfig();
  const now = Date.now();
  if (!c.enabled || now < new Date(c.startsAt).getTime() || now >= new Date(c.endsAt).getTime()) return null;
  if (c.audience !== "public" && !(await isActiveClient(userId))) return null;
  const used = await countOrders(and(eq(schema.orders.licenseId, licenseId), eq(schema.orders.promo, "founder-renew"), eq(schema.orders.status, "paid")));
  if (used > 0) return null;
  return Math.min(regular, c.monthly);
}

// Preço da oferta de lançamento. Compra nova de Mensal/Vitalícia gasta vaga ("founder"); renovação da Mensal não ("founder-renew").
// Passe e recarga de passe não têm oferta. null = sem oferta agora.
export async function founderPrice(
  plan: "monthly" | "lifetime" | "trial",
  regular: number,
  coupon: string | null | undefined,
  renewalLicenseId: string | null | undefined,
  userId: string
): Promise<{ price: number; coupon: string | null; promo: "founder" | "founder-renew" } | null> {
  if (plan === "trial") return null;
  if (renewalLicenseId) {
    if (plan !== "monthly") return null;
    const price = await founderRenewalPrice(renewalLicenseId, regular, userId);
    return price == null ? null : { price, coupon: null, promo: "founder-renew" };
  }
  const s = await founderState(Date.now(), userId);
  if (!s.active) return null;
  const c = await founderConfig();
  const promo = Math.min(regular, plan === "lifetime" ? s.lifetime : s.monthly);
  const useCoupon = plan === "lifetime" && couponMatches(coupon, c) && s.couponLeft > 0;
  return { price: Math.max(1, promo - (useCoupon ? c.couponOff : 0)), coupon: useCoupon ? c.coupon : null, promo: "founder" };
}
