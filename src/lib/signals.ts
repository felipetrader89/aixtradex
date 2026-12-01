import "server-only";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { licenseState } from "@/lib/licensing";
import { getRobotConfig } from "@/lib/robot-settings";

// Ai X SIGNALS (2026-12-01): as contas da Ai X rodam as estratégias; cada "fonte" = uma conta + uma estratégia (slot 0/1/2).
// O cliente segue fontes no painel (por conta MT4 dele, com multiplicador de lote) e o Ai X Connector, no MT4 dele, busca o
// pacote de sinais a cada 2 s pela consulta assinada de sempre (/api/license/check?feed=1) e copia entradas e saídas.

export type SourceView = {
  id: number;
  slug: string;
  name: { pt: string; en: string; es: string };
  description: { pt: string; en: string; es: string } | null;
  login: string;
  slot: number;
  active: boolean;
  symbols: string[];
  stats: { n: number; w: number; net: number; gw: number; gl: number };
  open: number;
  followers: number;
};

export async function listSources(onlyActive: boolean): Promise<SourceView[]> {
  const rows = await db()
    .select()
    .from(schema.signalSources)
    .where(onlyActive ? eq(schema.signalSources.active, true) : undefined)
    .orderBy(schema.signalSources.id);
  if (!rows.length) return [];
  const logins = [...new Set(rows.map((r) => r.login))];
  const [stats, open, follow] = await Promise.all([
    db()
      .select({
        login: schema.robotTrades.login,
        slot: schema.robotTrades.slot,
        n: sql<number>`count(*)::int`,
        w: sql<number>`count(*) filter (where ${schema.robotTrades.net} > 0)::int`,
        net: sql<string>`coalesce(sum(${schema.robotTrades.net}), 0)::text`,
        gw: sql<string>`coalesce(sum(${schema.robotTrades.net}) filter (where ${schema.robotTrades.net} > 0), 0)::text`,
        gl: sql<string>`coalesce(-sum(${schema.robotTrades.net}) filter (where ${schema.robotTrades.net} < 0), 0)::text`,
      })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, logins), gt(schema.robotTrades.closeAt, new Date(Date.now() - 30 * 86400_000))))
      .groupBy(schema.robotTrades.login, schema.robotTrades.slot),
    db()
      .select({ login: schema.openPositions.login, slot: schema.openPositions.slot, n: sql<number>`count(*)::int` })
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, PRODUCT.slug), inArray(schema.openPositions.login, logins)))
      .groupBy(schema.openPositions.login, schema.openPositions.slot),
    db()
      .select({ sourceId: schema.signalSubscriptions.sourceId, n: sql<number>`count(*)::int` })
      .from(schema.signalSubscriptions)
      .where(eq(schema.signalSubscriptions.active, true))
      .groupBy(schema.signalSubscriptions.sourceId),
  ]);
  const cfgs = new Map(await Promise.all(logins.map(async (l) => [l, await getRobotConfig(PRODUCT.slug, l)] as const)));
  return rows.map((r) => {
    const st = stats.find((s) => s.login === r.login && s.slot === r.slot);
    const cfg = cfgs.get(r.login);
    const symbols = r.slot === 0 ? (cfg?.symbols ?? []) : (cfg?.slots?.[String(r.slot + 1) as "2" | "3"]?.symbols ?? []);
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description ?? null,
      login: r.login,
      slot: r.slot,
      active: r.active,
      symbols,
      stats: { n: st?.n ?? 0, w: st?.w ?? 0, net: Number(st?.net ?? 0), gw: Number(st?.gw ?? 0), gl: Number(st?.gl ?? 0) },
      open: open.find((o) => o.login === r.login && o.slot === r.slot)?.n ?? 0,
      followers: follow.find((f) => f.sourceId === r.id)?.n ?? 0,
    };
  });
}

// Conta MT4 do cliente com licença ativa? (o Connector só recebe sinais nela)
export async function accountActive(login: string) {
  const [row] = await db()
    .select({ license: schema.licenses })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login)))
    .limit(1);
  return row ? licenseState(row.license) === "active" : false;
}

// Pacote do Connector: uma linha por ordem aberta agora nas fontes que a conta segue.
//   P|fonte|ticket|ativo|lado(0 compra,1 venda)|lotes|segundos desde a abertura|preço de entrada|stop|alvo|saldo da conta fonte|multiplicador
export async function connectorFeed(login: string): Promise<string[]> {
  // Connector online: marca a última busca (no máximo 1 gravação a cada 30 s por conta)
  await db()
    .update(schema.signalSubscriptions)
    .set({ lastSeenAt: new Date() })
    .where(and(eq(schema.signalSubscriptions.login, login), sql`(${schema.signalSubscriptions.lastSeenAt} is null or ${schema.signalSubscriptions.lastSeenAt} < now() - interval '30 seconds')`));
  const subs = await db()
    .select({ sub: schema.signalSubscriptions, src: schema.signalSources })
    .from(schema.signalSubscriptions)
    .innerJoin(schema.signalSources, eq(schema.signalSources.id, schema.signalSubscriptions.sourceId))
    .where(and(eq(schema.signalSubscriptions.login, login), eq(schema.signalSubscriptions.active, true), eq(schema.signalSources.active, true)));
  if (!subs.length) return [];
  const srcLogins = [...new Set(subs.map((s) => s.src.login))];
  const [pos, bal] = await Promise.all([
    db()
      .select()
      .from(schema.openPositions)
      .where(and(eq(schema.openPositions.product, PRODUCT.slug), inArray(schema.openPositions.login, srcLogins))),
    db()
      .select({ login: schema.accountStats.login, balance: schema.accountStats.balance })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, srcLogins))),
  ]);
  const now = Date.now();
  const lines: string[] = [];
  for (const { sub, src } of subs) {
    const b = Number(bal.find((x) => x.login === src.login)?.balance ?? 0);
    for (const p of pos.filter((x) => x.login === src.login && x.slot === src.slot)) {
      const age = Math.max(0, Math.round((now - p.openAt.getTime()) / 1000));
      lines.push(
        ["P", src.id, p.ticket, p.symbol, p.side, Number(p.lots).toFixed(2), age, p.openPrice, p.sl ?? 0, p.tp ?? 0, b.toFixed(2), Number(sub.mult).toFixed(2)].join("|")
      );
    }
  }
  return lines;
}
