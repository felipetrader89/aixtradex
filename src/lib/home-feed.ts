import "server-only";
import { and, desc, eq, gt, gte, inArray } from "drizzle-orm";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { isDemoServer } from "@/lib/panel";
import { isoOf } from "@/lib/home-public";
import { getRobotConfig } from "@/lib/robot-settings";
import { slotBankMatch } from "@/lib/strategy-bank";
import { NEWS_SLOT, PA_SLOT, slotKeyOfOffset } from "@/lib/robot-options";
import { getAdminEmails } from "@/lib/config";

// AVISOS DA HOME (2026-12-05, pedido do Alesson): "cliente de <país> lucrou +$X na estratégia Y / na sala de sinais em <ativo>".
// HONESTO: só CONTA REAL de cliente (as demos de teste ficam fora), nada que identifique a pessoa (sem nome, email ou conta).
// Estratégia: o nome da estratégia pronta reconhecida no lugar; sem estratégia pronta = "robô Ai X PULSE RS" (o nome que o
// cliente deu pode ter dado pessoal).
type L = { pt: string; en: string; es: string };
export type FeedItem = { id: string; kind: "robot" | "news" | "signals"; country: string | null; symbol: string; net: number; currency: string; strategy: L | null; at: string };

let memo: { at: number; items: FeedItem[] } | null = null;

export async function homeFeed(): Promise<FeedItem[]> {
  if (memo && Date.now() - memo.at < 60_000) return memo.items;
  const since = new Date(Date.now() - 48 * 3600_000);
  const [robot, conn] = await Promise.all([
    db()
      .select({ id: schema.robotTrades.id, login: schema.robotTrades.login, symbol: schema.robotTrades.symbol, net: schema.robotTrades.net, slot: schema.robotTrades.slot, closeAt: schema.robotTrades.closeAt })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), gte(schema.robotTrades.closeAt, since), gt(schema.robotTrades.net, "0")))
      .orderBy(desc(schema.robotTrades.closeAt))
      .limit(60),
    db()
      .select({ ticket: schema.connectorTrades.ticket, login: schema.connectorTrades.login, symbol: schema.connectorTrades.symbol, profit: schema.connectorTrades.profit, currency: schema.connectorTrades.currency, closeAt: schema.connectorTrades.closeAt })
      .from(schema.connectorTrades)
      .where(and(gte(schema.connectorTrades.closeAt, since), gt(schema.connectorTrades.profit, "0")))
      .orderBy(desc(schema.connectorTrades.closeAt))
      .limit(40),
  ]);
  const logins = [...new Set([...robot.map((r) => r.login), ...conn.map((c) => c.login)])];
  if (!logins.length) {
    memo = { at: Date.now(), items: [] };
    return [];
  }
  const [stats, owners] = await Promise.all([
    db()
      .select({ login: schema.accountStats.login, server: schema.accountStats.server, currency: schema.accountStats.currency })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins))),
    db()
      .select({ login: schema.licenseAccounts.login, country: schema.users.country, phone: schema.users.phone, email: schema.users.email })
      .from(schema.licenseAccounts)
      .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
      .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
      .where(inArray(schema.licenseAccounts.login, logins)),
  ]);
  const admins = new Set((await getAdminEmails()).all.map((e: string) => e.toLowerCase()));
  const st = new Map(stats.map((s) => [s.login, s]));
  const own = new Map(owners.map((o) => [o.login, o]));
  // conta real de cliente: servidor sem "demo" e dono que não é admin
  const real = (login: string) => {
    const s = st.get(login);
    const o = own.get(login);
    return !!s?.server && !isDemoServer(s.server) && !!o && !admins.has(o.email.toLowerCase());
  };
  const countryOf = (login: string) => {
    const o = own.get(login);
    if (!o) return null;
    return isoOf(o.country) ?? (o.phone ? (parsePhoneNumberFromString(o.phone)?.country ?? null) : null);
  };
  const strat = new Map<string, Awaited<ReturnType<typeof getRobotConfig>>>();
  const items: FeedItem[] = [];
  for (const r of robot) {
    if (!real(r.login)) continue;
    let strategy: L | null = null;
    if (r.slot === PA_SLOT) strategy = { pt: "Price Action", en: "Price Action", es: "Price Action" };
    else if (r.slot !== NEWS_SLOT) {
      if (!strat.has(r.login)) strat.set(r.login, await getRobotConfig(PRODUCT.slug, r.login));
      const c = strat.get(r.login)!;
      const key = slotKeyOfOffset(r.slot);
      const grp = key === "1" ? { symbols: c.symbols, pairs: c.pairs } : key ? c.slots?.[key] : null;
      const bank = grp?.symbols?.length ? slotBankMatch(grp.symbols, grp.pairs) : null;
      strategy = bank ? bank.name : null;
    }
    items.push({ id: `r${r.id}`, kind: r.slot === 9 ? "news" : "robot", country: countryOf(r.login), symbol: r.symbol, net: Number(r.net), currency: st.get(r.login)?.currency || "USD", strategy, at: r.closeAt.toISOString() });
    if (items.length >= 20) break;
  }
  for (const c of conn) {
    if (!real(c.login)) continue;
    items.push({ id: `c${c.login}-${c.ticket}`, kind: "signals", country: countryOf(c.login), symbol: c.symbol, net: Number(c.profit), currency: c.currency || st.get(c.login)?.currency || "USD", strategy: null, at: c.closeAt.toISOString() });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  memo = { at: Date.now(), items: items.slice(0, 24) };
  return memo.items;
}
