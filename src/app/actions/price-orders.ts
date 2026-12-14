"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { canConfigure } from "@/lib/robot-access";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { robotAtLeast } from "@/lib/robot-version";
import { cancelPriceOrder, createPriceOrder, priceOrdersFor, type NewPriceOrder } from "@/lib/price-orders";

// PRICE ACTION (2026-12-06): criar / cancelar ordem pendente pelo gráfico da Mesa Pro. Só vale pra conta com robô v7.9.13+
// (o antigo ignoraria a linha); admin pode sempre (teste nas demos).
export type PriceOrderView = Awaited<ReturnType<typeof listPriceOrdersAction>>[number];

export async function listPriceOrdersAction(login: string) {
  const user = await canConfigure(login);
  if (!user) return [];
  return (await priceOrdersFor(login)).map((r) => ({
    id: r.id,
    symbol: r.symbol,
    side: r.side,
    kind: r.kind,
    price: Number(r.price),
    sl: Number(r.sl),
    tp1: Number(r.tp1),
    tp2: Number(r.tp2),
    tp3: Number(r.tp3),
    risk: Number(r.riskPct),
    lots: Number(r.lots),
    level: r.level,
    status: r.expiresAt && r.expiresAt.getTime() < Date.now() && r.status !== "cancelled" ? "expired" : r.status,
    at: r.createdAt.toISOString(),
  }));
}

export async function createPriceOrderAction(input: Omit<NewPriceOrder, "userId">): Promise<{ ok: boolean; error?: string }> {
  const user = await canConfigure(input.login);
  if (!user) return { ok: false, error: "denied" };
  // 2026-12-14 planos: Price Action só no Pro, VIP e Vitalícia
  if (!user.isAdmin) {
    const { loginTier } = await import("@/lib/signals");
    const { TIERS } = await import("@/lib/plans");
    if (!TIERS[await loginTier(input.login)].pa) return { ok: false, error: "plan" };
  }
  if (!user.isAdmin) {
    const [st] = await db()
      .select({ v: schema.accountStats.eaVersion })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, input.login)));
    if (!robotAtLeast(st?.v, [7, 9, 13])) return { ok: false, error: "robot" };
  }
  if (!/^[A-Z0-9.#_-]{2,20}$/.test(input.symbol) || ![0, 1].includes(input.side) || ![0, 1].includes(input.kind)) return { ok: false, error: "values" };
  const r = await createPriceOrder({ ...input, userId: user.id, hours: [0, 4, 24, 72].includes(input.hours) ? input.hours : 24 });
  revalidatePath("/[locale]/account/tools", "page");
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export async function cancelPriceOrderAction(id: number, login: string) {
  const user = await canConfigure(login);
  if (!user) return { ok: false };
  await cancelPriceOrder(id, login);
  return { ok: true };
}
