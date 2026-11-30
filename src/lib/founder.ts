import "server-only";
import { and, eq, gte, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";

// Oferta de fundador do lançamento (decidida pelo Alesson em 2026-11-29):
//  • Vitalícia US$299 (de US$997) e Mensal US$69 no primeiro mês (renovação volta ao preço normal);
//  • 50 vagas, de segunda 30/11 00:00 até quarta 02/12 23:59 (Brasília), o que acabar primeiro;
//  • cupom FUNDADOR: mais US$50 na Vitalícia (299 → 249), só os 20 primeiros;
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
};

export async function founderConfig(): Promise<FounderConfig> {
  return { ...FOUNDER_DEFAULT, ...((await getSetting("founder").catch(() => null)) ?? {}) };
}

// Pedido pago, ou pendente há menos de 2 h (quem está pagando segura a vaga um pouco).
const holding = () =>
  or(eq(schema.orders.status, "paid"), and(eq(schema.orders.status, "pending"), gte(schema.orders.createdAt, new Date(Date.now() - 2 * 3600_000))));

async function countOrders(where: ReturnType<typeof and>) {
  const [row] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.orders).where(where);
  return row?.n ?? 0;
}

export async function founderState(now = Date.now()): Promise<FounderState> {
  const c = await founderConfig();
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
    active: c.enabled && now >= start && now < end && seatsLeft > 0,
    upcoming: c.enabled && now < start,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    seats: c.seats,
    seatsLeft,
    monthly: c.monthly,
    lifetime: c.lifetime,
    couponOff: c.couponOff,
    couponLeft: Math.max(0, c.couponUses - couponUsed),
  };
}

// Preço de fundador de uma compra nova (não vale pra renovação nem passe). null = sem oferta agora.
export async function founderPrice(plan: "monthly" | "lifetime" | "trial", regular: number, coupon: string | null | undefined, renewal: boolean) {
  if (plan === "trial" || renewal) return null;
  const s = await founderState();
  if (!s.active) return null;
  const c = await founderConfig();
  const promo = Math.min(regular, plan === "lifetime" ? s.lifetime : s.monthly);
  const useCoupon = plan === "lifetime" && Boolean(coupon) && coupon!.trim().toUpperCase() === c.coupon.toUpperCase() && s.couponLeft > 0;
  return { price: Math.max(1, promo - (useCoupon ? c.couponOff : 0)), coupon: useCoupon ? c.coupon : null };
}
