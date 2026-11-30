"use server";

import { and, count, eq, isNull } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { num } from "@/lib/market-public";
import { hasPaidAccess } from "@/lib/portal";
import { MAX_ACTIVE_ALERTS, myAlerts, type PriceAlertView } from "@/lib/price-alerts";

type Result = { ok: true; items: PriceAlertView[] } | { ok: false; error: "denied" | "symbol" | "price" | "limit" };

// Cria um alerta de preço (Mesa Pro). O lado (acima/abaixo) sai do preço atual do resumo de mercado do robô.
export async function createPriceAlertAction(symbol: string, price: number): Promise<Result> {
  const user = await getCurrentUser();
  if (!user || !(await hasPaidAccess(user))) return { ok: false, error: "denied" };
  if (typeof symbol !== "string" || !/^[A-Z0-9]{3,10}$/.test(symbol)) return { ok: false, error: "symbol" };
  const [snap] = await db().select({ text: schema.marketSnapshots.text }).from(schema.marketSnapshots).where(eq(schema.marketSnapshots.symbol, symbol));
  const bid = snap ? num(snap.text.slice(0, 2000), "bid") : null;
  if (!bid) return { ok: false, error: "symbol" };
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0 || Math.abs(p - bid) / bid > 0.5 || p === bid) return { ok: false, error: "price" };
  const [active] = await db()
    .select({ n: count() })
    .from(schema.priceAlerts)
    .where(and(eq(schema.priceAlerts.userId, user.id), isNull(schema.priceAlerts.triggeredAt)));
  if ((active?.n ?? 0) >= MAX_ACTIVE_ALERTS) return { ok: false, error: "limit" };
  await db().insert(schema.priceAlerts).values({ userId: user.id, symbol, price: String(p), direction: p > bid ? "above" : "below" });
  return { ok: true, items: await myAlerts(user.id) };
}

export async function deletePriceAlertAction(id: number): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "denied" };
  await db()
    .delete(schema.priceAlerts)
    .where(and(eq(schema.priceAlerts.id, Number(id)), eq(schema.priceAlerts.userId, user.id)));
  return { ok: true, items: await myAlerts(user.id) };
}
