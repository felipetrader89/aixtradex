import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAdminEmails, getSetting } from "@/lib/config";
import { PRODUCT } from "@/lib/plans";
import { isDemoServer } from "@/lib/panel";

// Ai X BOOK (2026-12-06, pendência 21/25): página pública de resultados verificados - no lugar do Myfxbook enquanto não há verba
// pra conta real de US$1k. Os números vêm DO ROBÔ (saldo e operações fechadas enviados direto da corretora a cada poucos minutos);
// ninguém digita nada. Só contas do próprio Alesson (licenças de um admin) podem ser publicadas, escolhidas em
// Admin → Configurações → Ai X Book (setting "book"). A curva é reconstruída do saldo de agora pra trás com o resultado de cada dia
// (depósito/saque não entram).
export type BookConfig = { accounts: { login: string; label: string; since?: string }[] };

export type BookAccount = {
  login: string;
  label: string;
  broker: string;
  demo: boolean;
  currency: string;
  balance: number;
  equity: number;
  updatedAt: string;
  since: string;
  startBalance: number;
  net: number;
  gainPct: number;
  maxDdPct: number;
  trades: number;
  winRate: number;
  pf: number | null;
  days: { d: string; balance: number; net: number }[];
  recent: { symbol: string; side: number; lots: number; openAt: string; closeAt: string; net: number }[];
};

const DAY = 86_400_000;
const maskLogin = (login: string) => (login.length > 4 ? `${login.slice(0, 2)}${"•".repeat(login.length - 4)}${login.slice(-2)}` : login);

export async function bookConfig(): Promise<BookConfig> {
  const raw = (await getSetting("book")) as BookConfig | null;
  return { accounts: Array.isArray(raw?.accounts) ? raw!.accounts.filter((a) => /^\d{4,12}$/.test(a.login)).slice(0, 12) : [] };
}

// contas que PODEM ir pro Book: as das licenças de quem é admin
export async function bookCandidates() {
  const admins = (await getAdminEmails()).all;
  if (!admins.length) return [];
  return db()
    .select({ login: schema.licenseAccounts.login, company: schema.accountStats.company, server: schema.accountStats.server, balance: schema.accountStats.balance, currency: schema.accountStats.currency })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .leftJoin(schema.accountStats, and(eq(schema.accountStats.login, schema.licenseAccounts.login), eq(schema.accountStats.product, PRODUCT.slug)))
    .where(inArray(schema.users.email, admins));
}

export async function bookAccounts(): Promise<BookAccount[]> {
  const cfg = await bookConfig();
  if (!cfg.accounts.length) return [];
  const allowed = new Set((await bookCandidates()).map((c) => c.login));
  const out: BookAccount[] = [];
  for (const a of cfg.accounts) {
    if (!allowed.has(a.login)) continue; // nunca publica conta de cliente
    const [stats] = await db().select().from(schema.accountStats).where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, a.login)));
    if (!stats) continue;
    const since = a.since && Number.isFinite(Date.parse(a.since)) ? new Date(a.since) : new Date(Date.now() - 90 * DAY);
    const trades = await db()
      .select({ symbol: schema.robotTrades.symbol, side: schema.robotTrades.side, lots: schema.robotTrades.lots, openAt: schema.robotTrades.openAt, closeAt: schema.robotTrades.closeAt, net: schema.robotTrades.net })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), eq(schema.robotTrades.login, a.login), gte(schema.robotTrades.closeAt, since)))
      .orderBy(desc(schema.robotTrades.closeAt));
    let wins = 0,
      gw = 0,
      gl = 0,
      net = 0;
    const byDay = new Map<string, number>();
    for (const t of trades) {
      const v = Number(t.net);
      net += v;
      if (v > 0) {
        wins++;
        gw += v;
      } else gl -= v;
      const d = t.closeAt.toISOString().slice(0, 10);
      byDay.set(d, (byDay.get(d) ?? 0) + v);
    }
    // curva diária: do saldo de agora pra trás
    const days: BookAccount["days"] = [];
    let bal = Number(stats.balance);
    const today = new Date(new Date().toISOString().slice(0, 10)).getTime();
    for (let t = today; t >= since.getTime() - DAY && days.length < 400; t -= DAY) {
      const d = new Date(t).toISOString().slice(0, 10);
      const n = byDay.get(d) ?? 0;
      days.unshift({ d, balance: Math.round(bal * 100) / 100, net: Math.round(n * 100) / 100 });
      bal -= n;
    }
    const startBalance = Math.max(bal, 0.01);
    let peak = days[0]?.balance ?? startBalance;
    let maxDd = 0;
    for (const p of days) {
      peak = Math.max(peak, p.balance);
      if (peak > 0) maxDd = Math.max(maxDd, (peak - p.balance) / peak);
    }
    out.push({
      login: maskLogin(a.login),
      label: a.label || stats.company || "MT4",
      broker: stats.company ?? "-",
      demo: isDemoServer(stats.server),
      currency: stats.currency ?? "USD",
      balance: Number(stats.balance),
      equity: Number(stats.equity),
      updatedAt: stats.reportedAt.toISOString(),
      since: since.toISOString(),
      startBalance,
      net,
      gainPct: (net / startBalance) * 100,
      maxDdPct: maxDd * 100,
      trades: trades.length,
      winRate: trades.length ? (wins / trades.length) * 100 : 0,
      pf: gl > 0 ? gw / gl : gw > 0 ? null : 0,
      days,
      recent: trades.slice(0, 12).map((t) => ({ symbol: t.symbol, side: t.side, lots: Number(t.lots), openAt: t.openAt.toISOString(), closeAt: t.closeAt.toISOString(), net: Number(t.net) })),
    });
  }
  return out;
}
