import "server-only";
import { and, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isDemoServer } from "@/lib/panel";
import { isTestSignal } from "@/lib/signal-options";
import { newsHit } from "@/lib/market-news";
import { accountActive } from "@/lib/signals";

type Signal = typeof schema.signals.$inferSelect;
type Settings = typeof schema.signalSettings.$inferSelect;

// ---------------------------------------------------------------- PENTE FINO DOS SINAIS (2026-12-08, Alesson)
// "Todas as contas com a sala ligada e cada uma com um resultado diferente" - não era o sinal, era o que cada Connector fazia
// com ele sem contar pra ninguém: mercado desligado na conta, moedas/varredura em teste (só na sala), mesma moeda já aberta,
// ativo fora da Observação de Mercado (erro 131)... Agora o Connector 3.8 manda o que fez com cada sinal e o painel mostra,
// sinal por sinal, "nesta conta": entrou (lote e resultado) ou o motivo de não ter entrado.

// códigos que significam "ainda esperando" (com o sinal aberto ele pode entrar depois)
const WAITING = new Set(["MOVED", "PASSED", "SPREAD", "CURRENCY", "MAXOPEN", "MAXRISK", "NODATA", "NOPRICE", "BREAKER", "ROLLOVER", "WEEKEND", "REFUSED"]);
// Connector 3.8 (motivo de cada sinal) entrou no ar nas demos em 08/12 13:24 UTC
const AUDIT_SINCE = Date.UTC(2026, 11, 8, 13, 20);
const CODES = new Set([...WAITING, "OPEN", "MARKET", "TEST", "BEFORE", "LATE", "LOTMIN", "NOSYM", "BLOCKED", "OFF", "ACCGOAL", "DAYGOAL", "DAYLOSS"]);

// POST assinado ?connev=1 do Connector 3.8:  E|sinal|código|detalhe|hora (unix UTC)
export async function saveConnectorEvents(login: string, body: string): Promise<number> {
  if (!(await accountActive(login))) return 0;
  let n = 0;
  for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 300)) {
    const p = raw.split("|");
    if (p[0] !== "E" || p.length < 5) continue;
    const id = Number(p[1]);
    const code = p[2].toUpperCase();
    const at = Number(p[4]);
    if (!Number.isInteger(id) || id <= 0 || !CODES.has(code) || !(at > 1_700_000_000)) continue;
    const detail = (p[3] ?? "").slice(0, 80) || null;
    const when = new Date(at * 1000);
    // OPEN nunca é trocado; LATE (passou do atraso máximo) só marca "expirou" quando já havia um motivo; BEFORE não apaga motivo antigo
    await db()
      .insert(schema.connectorEvents)
      .values({ login, signalId: id, code, detail, at: when, expired: code === "LATE" })
      .onConflictDoUpdate({
        target: [schema.connectorEvents.login, schema.connectorEvents.signalId],
        set: {
          code: sql`case when ${schema.connectorEvents.code} = 'OPEN' then 'OPEN' when excluded.code in ('LATE','BEFORE') and ${schema.connectorEvents.code} not in ('BEFORE','LATE') then ${schema.connectorEvents.code} else excluded.code end`,
          detail: sql`case when ${schema.connectorEvents.code} = 'OPEN' then ${schema.connectorEvents.detail} when excluded.code in ('LATE','BEFORE') and ${schema.connectorEvents.code} not in ('BEFORE','LATE') then ${schema.connectorEvents.detail} else excluded.detail end`,
          expired: sql`${schema.connectorEvents.expired} or excluded.code = 'LATE'`,
          at: sql`case when ${schema.connectorEvents.code} = 'OPEN' then ${schema.connectorEvents.at} else excluded.at end`,
          updatedAt: new Date(),
        },
      });
    n++;
  }
  return n;
}

// ---------------------------------------------------------------- meta do dia da conta
export const GOAL_CHOICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const goalDefault = (demo: boolean) => (demo ? 5 : 3);

// maxRisk = proteção de banca pequena (18/12): % máximo do saldo por operação, 0 = desligada (padrão; o cliente liga)
export type AccountLimits = { pct: number; custom: boolean; demo: boolean; lossPct: number; lossCustom: boolean; maxRisk: number };
// 2026-12-10: limite de perda do dia da conta - padrão igual ao da meta (3% real / 5% demo)
export const lossDefault = (demo: boolean) => (demo ? 5 : 3);
export async function accountGoals(logins: string[]): Promise<Map<string, AccountLimits>> {
  const out = new Map<string, AccountLimits>();
  if (!logins.length) return out;
  const [prefs, stats, las] = await Promise.all([
    db().select().from(schema.accountPrefs).where(inArray(schema.accountPrefs.login, logins)),
    db().select({ login: schema.accountStats.login, server: schema.accountStats.server }).from(schema.accountStats).where(inArray(schema.accountStats.login, logins)),
    db().select({ login: schema.licenseAccounts.login, server: schema.licenseAccounts.lastServer }).from(schema.licenseAccounts).where(inArray(schema.licenseAccounts.login, logins)),
  ]);
  for (const login of logins) {
    const server = stats.find((s) => s.login === login && s.server)?.server ?? las.find((s) => s.login === login && s.server)?.server ?? null;
    const demo = isDemoServer(server);
    const pref = prefs.find((p) => p.login === login);
    const custom = pref?.dayGoalPct != null;
    const lossCustom = pref?.dayLossPct != null;
    out.set(login, { pct: custom ? Number(pref!.dayGoalPct) : goalDefault(demo), custom, demo, lossPct: lossCustom ? Number(pref!.dayLossPct) : lossDefault(demo), lossCustom, maxRisk: Number(pref?.maxRiskPct ?? 0) || 0 });
  }
  return out;
}
export async function accountGoal(login: string) {
  return (await accountGoals([login])).get(login)!;
}

// ---------------------------------------------------------------- situação de cada sinal em cada conta
export type AuditKind = "open" | "closed" | "skip" | "wait" | "test" | "off" | "none";
export type SignalAudit = {
  kind: AuditKind;
  code: string | null; // código do motivo (textos em Portal.audit.c_<CODE>)
  detail: string | null;
  lots: number | null;
  profit: number | null; // dinheiro da conta (fechado + aberto)
  currency: string | null;
  expired: boolean;
};

export async function signalAudit(logins: string[], signals: Signal[]): Promise<Map<string, Map<number, SignalAudit>>> {
  const out = new Map<string, Map<number, SignalAudit>>();
  if (!logins.length || !signals.length) return out;
  const ids = signals.map((s) => s.id);
  const [settings, events, trades, open] = await Promise.all([
    db().select().from(schema.signalSettings).where(inArray(schema.signalSettings.login, logins)),
    db().select().from(schema.connectorEvents).where(and(inArray(schema.connectorEvents.login, logins), inArray(schema.connectorEvents.signalId, ids))),
    db()
      .select()
      .from(schema.connectorTrades)
      .where(and(inArray(schema.connectorTrades.login, logins), inArray(schema.connectorTrades.signalId, ids))),
    db()
      .select()
      .from(schema.connectorOpen)
      .where(and(inArray(schema.connectorOpen.login, logins), inArray(schema.connectorOpen.signalId, ids), gte(schema.connectorOpen.updatedAt, new Date(Date.now() - 5 * 60_000)))),
  ]);
  for (const login of logins) {
    const st = settings.find((x) => x.login === login) ?? null;
    const m = new Map<number, SignalAudit>();
    for (const s of signals) m.set(s.id, await one(login, s, st, events, trades, open));
    out.set(login, m);
  }
  return out;
}

const verNum = (v: string | null | undefined) => {
  const m = /^(\d+)\.(\d+)/.exec(v ?? "");
  return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
};

async function one(
  login: string,
  s: Signal,
  st: Settings | null,
  events: (typeof schema.connectorEvents.$inferSelect)[],
  trades: (typeof schema.connectorTrades.$inferSelect)[],
  open: (typeof schema.connectorOpen.$inferSelect)[]
): Promise<SignalAudit> {
  const base: SignalAudit = { kind: "none", code: null, detail: null, lots: null, profit: null, currency: null, expired: false };
  // 1) o que aconteceu de verdade na conta: ordens fechadas e abertas desse sinal
  const tr = trades.filter((x) => x.login === login && x.signalId === s.id);
  const op = open.filter((x) => x.login === login && x.signalId === s.id);
  if (tr.length || op.length) {
    const profit = tr.reduce((a, x) => a + Number(x.profit), 0) + op.reduce((a, x) => a + Number(x.profit), 0);
    // lote da entrada: a ordem que ainda está aberta + as partes fechadas (parciais)
    const lots = tr.reduce((a, x) => a + Number(x.lots), 0) + op.reduce((a, x) => a + Number(x.lots), 0);
    return { ...base, kind: op.length ? "open" : "closed", lots, profit, currency: (tr[0] ?? op[0])?.currency ?? null, code: "OPEN" };
  }
  // 2) o motivo que o Connector 3.8 mandou
  const ev = events.find((x) => x.login === login && x.signalId === s.id);
  if (ev) {
    if (ev.code === "OPEN") return { ...base, kind: "open", code: "OPEN", detail: ev.detail };
    if (ev.code === "TEST") return { ...base, kind: "test", code: "TEST" };
    const stillOpen = s.status === "open" && !ev.expired;
    return { ...base, kind: stillOpen && WAITING.has(ev.code) ? "wait" : "skip", code: ev.code, detail: ev.detail, expired: ev.expired };
  }
  // 3) sem registro: o que o portal sabe
  if (isTestSignal(s)) return { ...base, kind: "test", code: "TEST" };
  if (!st || !st.active) return { ...base, kind: "off", code: "OFF" };
  if (!st.markets.includes(s.market)) return { ...base, kind: "skip", code: "MARKET", detail: s.market };
  if ((st.methods?.length && !st.methods.includes(s.method ?? "")) || (st.symbols?.length && !st.symbols.includes(s.symbol))) return { ...base, kind: "skip", code: "FILTER" };
  if (st.newsFilter) {
    const hit = await newsHit(s.symbol, s.createdAt.getTime(), st.newsBefore, st.newsAfter, st.newsMedium);
    if (hit) return { ...base, kind: "skip", code: "BLOCKED", detail: hit };
  }
  if (!st.lastSeenAt) return { ...base, kind: "off", code: "NEVER" };
  if (s.status === "open" && Date.now() - s.createdAt.getTime() < st.maxDelayMin * 60_000) return { ...base, kind: "wait", code: "PENDING" };
  // Connector antigo não conta o motivo (e sinal de antes da 3.8 entrar no ar não tem registro); o 3.8+ sem registro = não estava
  // ligado quando o sinal saiu
  if (verNum(st.connVersion) < 308 || s.createdAt.getTime() < AUDIT_SINCE) return { ...base, kind: "none", code: "NOINFO" };
  return { ...base, kind: "skip", code: "OFFLINE" };
}

// conta na sala: quantos sinais da lista entraram e o resultado em dinheiro
export function auditSummary(m: Map<number, SignalAudit> | undefined) {
  const r = { entered: 0, skipped: 0, test: 0, profit: 0, currency: null as string | null };
  if (!m) return r;
  for (const a of m.values()) {
    if (a.kind === "open" || a.kind === "closed") {
      r.entered++;
      r.profit += a.profit ?? 0;
      r.currency = r.currency ?? a.currency;
    } else if (a.kind === "test") r.test++;
    else if (a.kind === "skip" || a.kind === "off") r.skipped++;
  }
  return r;
}

