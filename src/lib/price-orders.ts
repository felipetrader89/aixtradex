import "server-only";
import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// PRICE ACTION (2026-12-06): ordens pendentes criadas no gráfico da Mesa Pro. O robô v7.9.13 recebe (a cada 30 s, junto com a
// configuração) as linhas assinadas
//   PO|id|par|lado|tipo|preço|stop|tp1|tp2|tp3|risco%|lote|validade_unix|assinatura   e   POX|id|assinatura (cancelar)
// e executa UMA vez cada id (GlobalVariable no MT4). Mandar de novo não duplica.
export const PA_MIN_ROBOT = "7.9.13";

const num = (v: string | number) => Number(v);
const fx = (v: string | number, d = 6) => num(v).toFixed(d).replace(/\.?0+$/, "");

export async function priceOrdersFor(login: string) {
  return db()
    .select()
    .from(schema.priceOrders)
    .where(and(eq(schema.priceOrders.login, login), gte(schema.priceOrders.createdAt, new Date(Date.now() - 7 * 86_400_000))))
    .orderBy(desc(schema.priceOrders.createdAt))
    .limit(30);
}

// linhas pro robô (resposta da configuração): ordens vivas + cancelamentos das últimas 48 h
export async function priceOrderLines(login: string, sign: (text: string) => string) {
  const now = new Date();
  const rows = await db()
    .select()
    .from(schema.priceOrders)
    .where(
      and(
        eq(schema.priceOrders.login, login),
        or(
          and(inArray(schema.priceOrders.status, ["pending", "sent"]), or(isNull(schema.priceOrders.expiresAt), gte(schema.priceOrders.expiresAt, now))),
          and(eq(schema.priceOrders.status, "cancelled"), gte(schema.priceOrders.cancelledAt, new Date(now.getTime() - 48 * 3_600_000)))
        )
      )
    )
    .limit(40);
  const lines: string[] = [];
  const pend: number[] = [];
  for (const r of rows) {
    const body =
      r.status === "cancelled"
        ? `POX|${r.id}`
        : `PO|${r.id}|${r.symbol}|${r.side}|${r.kind}|${fx(r.price)}|${fx(r.sl)}|${fx(r.tp1)}|${fx(r.tp2)}|${fx(r.tp3)}|${num(r.riskPct).toFixed(2)}|${num(r.lots).toFixed(2)}|${r.expiresAt ? Math.floor(r.expiresAt.getTime() / 1000) : 0}`;
    lines.push(`${body}|${sign(body)}`);
    if (r.status === "pending") pend.push(r.id);
  }
  if (pend.length) await db().update(schema.priceOrders).set({ status: "sent", sentAt: now }).where(inArray(schema.priceOrders.id, pend));
  return lines;
}

export type NewPriceOrder = { login: string; userId: string; symbol: string; side: 0 | 1; kind: 0 | 1; price: number; sl: number; tp1: number; tp2: number; tp3: number; riskPct: number; lots: number; level: string | null; hours: number };

// confere a geometria (stop do lado certo, alvos em ordem) e grava
export async function createPriceOrder(o: NewPriceOrder): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const vals = [o.price, o.sl, o.tp1, o.tp2, o.tp3];
  if (vals.some((v) => !Number.isFinite(v) || v <= 0)) return { ok: false, error: "values" };
  const buy = o.side === 0;
  if (buy ? !(o.sl < o.price && o.tp1 > o.price && o.tp2 >= o.tp1 && o.tp3 >= o.tp2) : !(o.sl > o.price && o.tp1 < o.price && o.tp2 <= o.tp1 && o.tp3 <= o.tp2)) return { ok: false, error: "geometry" };
  if (!(o.riskPct > 0 && o.riskPct <= 5) && !(o.lots > 0 && o.lots <= 50)) return { ok: false, error: "size" };
  const [{ n }] = await db().execute<{ n: number }>(sql`select count(*)::int n from price_orders where login = ${o.login} and status in ('pending','sent') and (expires_at is null or expires_at > now())`);
  if (n >= 10) return { ok: false, error: "limit" };
  const [row] = await db()
    .insert(schema.priceOrders)
    .values({
      login: o.login,
      userId: o.userId,
      symbol: o.symbol,
      side: o.side,
      kind: o.kind,
      price: String(o.price),
      sl: String(o.sl),
      tp1: String(o.tp1),
      tp2: String(o.tp2),
      tp3: String(o.tp3),
      riskPct: o.riskPct > 0 ? o.riskPct.toFixed(2) : "0",
      lots: o.riskPct > 0 ? "0" : o.lots.toFixed(2),
      level: o.level,
      expiresAt: o.hours > 0 ? new Date(Date.now() + o.hours * 3_600_000) : null,
    })
    .returning({ id: schema.priceOrders.id });
  return { ok: true, id: row.id };
}

export async function cancelPriceOrder(id: number, login: string) {
  await db()
    .update(schema.priceOrders)
    .set({ status: "cancelled", cancelledAt: new Date() })
    .where(and(eq(schema.priceOrders.id, id), eq(schema.priceOrders.login, login), inArray(schema.priceOrders.status, ["pending", "sent"])));
}
