import { and, count, desc, eq, gt, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getBinanceCreds } from "@/lib/config";
import { getBinanceState } from "@/lib/payments";
import { aiBudget, spentToday } from "@/lib/ai-usage";
import { engineHeartbeat } from "@/lib/signals";
import { forexWeekOpen } from "@/lib/market-hours";

// Pendências do admin (2026-12-03): uma lista só, usada no topo de TODAS as páginas do admin (selo "Tudo funcionando" /
// "N pontos pedindo atenção") e aberta no Centro de Comando. Os pedidos aguardando confirmação vêm aqui (com a lista),
// no lugar do painel que ficava no fim do Dashboard.

export type PendingOrder = {
  id: string;
  code: string;
  plan: string;
  amount: number;
  payAmount: number | null;
  createdAt: Date;
  email: string;
  name: string | null;
};
export type AdminAlert = { key: string; text: string; href: string; tone: "warn" | "bad"; orders?: PendingOrder[] };

export async function adminAlerts(): Promise<AdminAlert[]> {
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 86_400_000);
  const [creds, state, [unmatched], pending, [claims], [expiring], aiB, aiToday, hb, hbC, [snap]] = await Promise.all([
    getBinanceCreds(),
    getBinanceState(),
    db().select({ n: count() }).from(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.status, "unmatched")),
    db()
      .select({ order: schema.orders, user: schema.users })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(eq(schema.orders.status, "pending"))
      .orderBy(desc(schema.orders.createdAt))
      .limit(10),
    db().select({ n: count() }).from(schema.licenseClaims).where(eq(schema.licenseClaims.status, "pending")),
    db()
      .select({ n: count() })
      .from(schema.licenses)
      .where(and(eq(schema.licenses.status, "active"), gt(schema.licenses.expiresAt, now), lte(schema.licenses.expiresAt, weekAhead))),
    aiBudget(),
    spentToday(true),
    engineHeartbeat(),
    engineHeartbeat(true),
    db().execute<{ at: string | null }>(sql`select max(updated_at)::text at from market_snapshots`),
  ]);

  const binanceStale = !state || now.getTime() - new Date(state.lastRunAt).getTime() > 5 * 60_000;
  const aiPct = aiB.daily > 0 ? (aiToday / aiB.daily) * 100 : 0;
  // 2026-12-06 (Alesson): no fim de semana a FP não opera (sem cripto) - o motor principal só precisa estar vivo com o forex aberto;
  // o de cripto (Exness) roda todo dia
  const hbAge = !forexWeekOpen(now.getTime()) ? 0 : hb ? now.getTime() - new Date(hb.at).getTime() : Infinity;
  const hbCryptoAge = hbC ? now.getTime() - new Date(hbC.at).getTime() : 0;
  const snapAge = snap?.at ? now.getTime() - new Date(snap.at).getTime() : Infinity;
  const orders: PendingOrder[] = pending.map(({ order, user }) => ({
    id: order.id,
    code: order.code,
    plan: order.plan,
    amount: Number(order.amountUsd),
    payAmount: order.payAmount ? Number(order.payAmount) : null,
    createdAt: order.createdAt,
    email: user.email,
    name: user.name,
  }));

  const list: (AdminAlert | null)[] = [
    orders.length > 0
      ? { key: "orders", tone: "warn", text: `${orders.length} pedido(s) aguardando pagamento/confirmação.`, href: "/admin/orders?status=pending", orders }
      : null,
    claims.n > 0 ? { key: "claims", tone: "warn", text: `${claims.n} pedido(s) de acesso de clientes antigos esperando você.`, href: "/admin/claims" } : null,
    unmatched.n > 0 ? { key: "unmatched", tone: "warn", text: `${unmatched.n} recebimento(s) na Binance sem pedido - vincule ou ignore.`, href: "/admin/binance" } : null,
    creds && state && !state.ok ? { key: "binance-err", tone: "bad", text: `Leitura da Binance com erro: ${state.error}`, href: "/admin/settings/binance" } : null,
    creds && binanceStale ? { key: "binance-stale", tone: "bad", text: "A leitura da Binance não roda há mais de 5 minutos.", href: "/admin/settings/system" } : null,
    expiring.n > 0 ? { key: "expiring", tone: "warn", text: `${expiring.n} licença(s) vencem nos próximos 7 dias.`, href: "/admin/licenses?filter=expiring" } : null,
    aiPct >= aiB.alertPct
      ? {
          key: "ai",
          tone: aiPct >= 100 ? "bad" : "warn",
          text:
            aiPct >= 100
              ? `IA no limite do dia ($${aiToday.toFixed(2)} de $${aiB.daily.toFixed(2)}): trader sênior, notícias e Comentarista pausados até amanhã.`
              : `IA já gastou $${aiToday.toFixed(2)} hoje (${Math.round(aiPct)}% do limite de $${aiB.daily.toFixed(2)}).`,
          href: "/admin/settings/ai",
        }
      : null,
    hbAge > 15 * 60_000
      ? { key: "engine", tone: "bad", text: "O motor de sinais (MT4 da demo FP) não dá sinal de vida há mais de 15 min - a sala está sem sinais novos.", href: "/admin/signals" }
      : null,
    hbCryptoAge > 15 * 60_000
      ? { key: "engine-crypto", tone: "bad", text: "O motor de cripto (MT4 da demo Exness) não dá sinal de vida há mais de 15 min - sem sinais novos de cripto.", href: "/admin/signals" }
      : null,
    snapAge > 45 * 60_000
      ? { key: "snapshot", tone: "warn", text: "Nenhum robô mandou o resumo de mercado nos últimos 45 min (Cotações e Mesa Pro paradas).", href: "/admin/accounts" }
      : null,
  ];
  return list.filter((a): a is AdminAlert => Boolean(a));
}
