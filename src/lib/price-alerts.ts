import "server-only";
import { and, desc, eq, gte, inArray, isNull, isNotNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { bars, num } from "@/lib/market-public";
import { assetName, priceFmt } from "@/lib/market-assets";
import { pushToUsers } from "@/lib/push";

// Alertas de preço (Mesa Pro, 2026-11-30). Quem confere é o resumo de mercado que os robôs mandam de 15 em 15 min:
// além do preço atual, olha a máxima/mínima das velas de M15 desde que o alerta foi criado, então um toque rápido entre
// dois resumos também dispara. O aviso chega em até ~15 min do toque (é o ritmo do resumo do robô).

export const MAX_ACTIVE_ALERTS = 20;
export type PriceAlertView = { id: number; symbol: string; price: number; direction: "above" | "below"; createdAt: string; triggeredAt: string | null };

const base = (s: string) => /^[A-Z0-9]+/.exec(s)?.[0] ?? s;

export const alertView = (r: typeof schema.priceAlerts.$inferSelect): PriceAlertView => ({
  id: r.id,
  symbol: r.symbol,
  price: Number(r.price),
  direction: r.direction,
  createdAt: r.createdAt.toISOString(),
  triggeredAt: r.triggeredAt ? r.triggeredAt.toISOString() : null,
});

// Alertas do cliente: os ativos + os que dispararam nos últimos 3 dias.
export async function myAlerts(userId: string): Promise<PriceAlertView[]> {
  const rows = await db()
    .select()
    .from(schema.priceAlerts)
    .where(eq(schema.priceAlerts.userId, userId))
    .orderBy(desc(schema.priceAlerts.id))
    .limit(80);
  const since = Date.now() - 3 * 86_400_000;
  return rows.filter((r) => !r.triggeredAt || r.triggeredAt.getTime() > since).map(alertView);
}

// Alertas que dispararam nos últimos 3 dias (pro sininho).
export async function triggeredAlerts(userId: string) {
  const rows = await db()
    .select()
    .from(schema.priceAlerts)
    .where(and(eq(schema.priceAlerts.userId, userId), isNotNull(schema.priceAlerts.triggeredAt), gte(schema.priceAlerts.triggeredAt, new Date(Date.now() - 3 * 86_400_000))))
    .orderBy(desc(schema.priceAlerts.triggeredAt))
    .limit(20);
  return rows.map(alertView);
}

const TEXT: Record<string, { title: (name: string, price: string) => string; body: (dir: "above" | "below") => string }> = {
  pt: { title: (n, p) => `🔔 ${n} chegou em ${p}`, body: (d) => (d === "above" ? "O preço subiu até o seu alerta." : "O preço desceu até o seu alerta.") },
  en: { title: (n, p) => `🔔 ${n} reached ${p}`, body: (d) => (d === "above" ? "Price rose to your alert." : "Price fell to your alert.") },
  es: { title: (n, p) => `🔔 ${n} llegó a ${p}`, body: (d) => (d === "above" ? "El precio subió hasta tu alerta." : "El precio bajó hasta tu alerta.") },
};

// Chamado a cada resumo de mercado recebido (handleSnapshot).
export async function checkPriceAlerts(blocks: { symbol: string; text: string }[]) {
  const bySym = new Map(blocks.map((b) => [base(b.symbol), b]));
  if (!bySym.size) return;
  const open = await db()
    .select()
    .from(schema.priceAlerts)
    .where(and(isNull(schema.priceAlerts.triggeredAt), inArray(schema.priceAlerts.symbol, [...bySym.keys()])));
  if (!open.length) return;
  const now = Date.now();
  const hits: (typeof open)[number][] = [];
  for (const a of open) {
    const b = bySym.get(a.symbol);
    if (!b) continue;
    const head = b.text.slice(0, 2000);
    const bid = num(head, "bid");
    const m15 = bars(b.text, "M15");
    // velas de M15 desde a criação do alerta (+1 de folga); a última é a vela em formação
    const k = Math.min(m15.length, Math.ceil((now - a.createdAt.getTime()) / 900_000) + 1);
    const recent = m15.slice(-k);
    const hi = Math.max(...recent.map((x) => x.h), bid ?? -Infinity);
    const lo = Math.min(...recent.map((x) => x.l), bid ?? Infinity);
    const p = Number(a.price);
    if ((a.direction === "above" && hi >= p) || (a.direction === "below" && lo <= p)) hits.push(a);
  }
  if (!hits.length) return;
  await db()
    .update(schema.priceAlerts)
    .set({ triggeredAt: new Date() })
    .where(inArray(schema.priceAlerts.id, hits.map((h) => h.id)));
  for (const h of hits) {
    const digits = num(bySym.get(h.symbol)!.text.slice(0, 2000), "digits") ?? 2;
    await pushToUsers([h.userId], (loc) => {
      const L = TEXT[loc] ? loc : "pt";
      return {
        title: TEXT[L].title(assetName(h.symbol, L), priceFmt(L, digits).format(Number(h.price))),
        body: TEXT[L].body(h.direction),
        tag: `alert-${h.id}`,
        url: `/${L}/account/tools#${h.symbol}`,
      };
    }).catch((error) => console.error("price alert push failed", h.id, error));
  }
}
