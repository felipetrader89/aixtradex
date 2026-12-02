import "server-only";
import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { licenseState } from "@/lib/licensing";

// Ai X SIGNALS (2026-12-01, definido pelo Alesson): sala de sinais. Cada sinal = ativo, compra/venda, entrada, stop, TP1/TP2/TP3
// e a análise. Vêm do Ai X Signal Engine (MT4 da Ai X, ea/make_signal_engine.py) ou do admin. O motor acompanha o preço e avisa
// quando bate TP1/TP2/TP3/stop. Depois do TP1 o stop do sinal vai pra entrada (padrão das salas). Resultado em pips = maior alvo
// atingido (ou -stop). O Ai X Connector (MT4 do cliente) executa com o gerenciamento escolhido no painel (signal_settings).

export const SIGNAL_ENGINE_LOGINS = ["4962145", "74033338", "74034980"]; // contas da Ai X que podem publicar sinais
export const MARKETS = ["forex", "metals", "indices", "crypto", "stocks", "energy"] as const;
export type Market = (typeof MARKETS)[number];
export const SIGNAL_MODES = ["tp1", "tp2", "tp3", "split12", "split123"] as const;
export const FINAL = ["tp3", "sl", "be", "closed", "cancelled"];
type Signal = typeof schema.signals.$inferSelect;

const CCY = /^(EUR|USD|GBP|JPY|AUD|NZD|CAD|CHF|SEK|NOK|DKK|SGD|HKD|MXN|ZAR|TRY|PLN|CZK|HUF|CNH)/;
export function marketOf(symbol: string): Market {
  const s = symbol.toUpperCase();
  if (/^(XAU|XAG|XPT|XPD|GOLD|SILVER)/.test(s)) return "metals";
  if (/^(BTC|ETH|LTC|XRP|SOL|ADA|DOGE|BNB|DOT|AVAX|LINK|BCH|TRX|MATIC|SHIB)/.test(s)) return "crypto";
  if (/^(US30|US500|US100|USTEC|NAS|SPX|SP500|DJ30|DJI|DE30|DE40|GER|DAX|UK100|FTSE|JP225|JPN|NIKKEI|AUS200|FRA40|HK50|STOXX|EU50|ESP35|IT40|US2000|VIX|USDX|DXY)/.test(s)) return "indices";
  if (/^(XTI|XBR|WTI|BRENT|USOIL|UKOIL|NGAS|XNG|OIL)/.test(s)) return "energy";
  if (s.length === 6 && CCY.test(s) && CCY.test(s.slice(3))) return "forex";
  return "stocks";
}

const n = (v: unknown) => Number(v ?? 0);
export const pipsOf = (sig: Signal, price: number) => ((sig.side === 0 ? price - n(sig.entry) : n(sig.entry) - price) / n(sig.pip));

// ---------------------------------------------------------------- motor de sinais (POST assinado do MT4 da Ai X)
//   LIST                                   → "S|id|ativo|lado|entrada|stop|tp1|tp2|tp3|status|segundos"
//   NEW|ativo|lado|entrada|stop|tp1|tp2|tp3|dígitos|pip|método|tempo|análise pt|en|es → "OK|id" (ou "SKIP|motivo")
//   UPD|id|tp1|preço  (tp1, tp2, tp3, sl, be, closed, cancelled)   → "OK"
export async function engineCommand(login: string, body: string): Promise<string> {
  if (!SIGNAL_ENGINE_LOGINS.includes(login)) return "ERR|not_engine";
  const out: string[] = [];
  for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 200)) {
    const p = raw.split("|");
    if (p[0] === "LIST") {
      const open = await db().select().from(schema.signals).where(inArray(schema.signals.status, ["open", "tp1", "tp2"])).orderBy(schema.signals.id);
      for (const s of open)
        out.push(["S", s.id, s.symbol, s.side, s.entry, s.sl, s.tp1, s.tp2, s.tp3, s.status, Math.round((Date.now() - s.createdAt.getTime()) / 1000)].join("|"));
      out.push("END");
    } else if (p[0] === "NEW" && p.length >= 15) {
      const [, symbol, side, entry, sl, tp1, tp2, tp3, digits, pip, method, tf, pt, en, es] = p;
      if (!/^[A-Z0-9._#-]{2,20}$/i.test(symbol) || !["0", "1"].includes(side) || ![entry, sl, tp1, tp2, tp3, pip].every((x) => Number.isFinite(Number(x)) && Number(x) > 0)) {
        out.push("SKIP|bad");
        continue;
      }
      const [busy] = await db()
        .select({ id: schema.signals.id })
        .from(schema.signals)
        .where(and(eq(schema.signals.symbol, symbol.toUpperCase()), inArray(schema.signals.status, ["open", "tp1", "tp2"])));
      if (busy) {
        out.push("SKIP|busy");
        continue;
      }
      const [row] = await db()
        .insert(schema.signals)
        .values({
          symbol: symbol.toUpperCase(),
          market: marketOf(symbol),
          side: Number(side),
          entry,
          sl,
          tp1,
          tp2,
          tp3,
          digits: Math.min(8, Math.max(0, Number.parseInt(digits, 10) || 5)),
          pip,
          method: method.slice(0, 20),
          timeframe: tf.slice(0, 10),
          analysis: { pt: pt.slice(0, 600), en: (en || pt).slice(0, 600), es: (es || pt).slice(0, 600) },
          source: "engine",
        })
        .returning({ id: schema.signals.id });
      out.push(`OK|${row.id}`);
    } else if (p[0] === "HB" && p.length >= 5) {
      // sinal de vida do motor (2026-12-01): ativos lidos, sem dados e os que a corretora não tem
      const value = {
        login,
        at: new Date().toISOString(),
        read: Number(p[1]) || 0,
        noData: Number(p[2]) || 0,
        missing: (p[3] || "").slice(0, 300),
        session: p[4] === "1",
        version: (p[5] || "").slice(0, 10),
        stale: (p[6] || "").slice(0, 300),
      };
      await db()
        .insert(schema.settings)
        .values({ key: "signal_engine_hb", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
      out.push("OK|hb");
    } else if (p[0] === "UPD" && p.length >= 4) {
      await updateSignal(Number(p[1]), p[2], Number(p[3]));
      out.push("OK");
    }
  }
  return out.join("\n");
}

// Muda o estado de um sinal e calcula o resultado (usado pelo motor e pelo admin).
export async function updateSignal(id: number, status: string, price: number) {
  const [s] = await db().select().from(schema.signals).where(eq(schema.signals.id, id));
  if (!s || FINAL.includes(s.status) || !Number.isFinite(price)) return;
  const now = new Date();
  const best = s.status === "tp2" ? n(s.tp2) : s.status === "tp1" ? n(s.tp1) : null;
  const set: Partial<Signal> = {};
  if (status === "tp1" && s.status === "open") Object.assign(set, { status: "tp1", tp1At: now });
  else if (status === "tp2" && (s.status === "open" || s.status === "tp1")) Object.assign(set, { status: "tp2", tp2At: now, tp1At: s.tp1At ?? now });
  else if (status === "tp3") Object.assign(set, { status: "tp3", tp3At: now, tp2At: s.tp2At ?? now, tp1At: s.tp1At ?? now, closedAt: now, closePrice: String(price), resultPips: pipsOf(s, n(s.tp3)).toFixed(1) });
  else if (status === "sl" || status === "be") {
    // depois do TP1 o stop do sinal está na entrada: conta o maior alvo atingido
    if (best !== null) Object.assign(set, { status: "be", closedAt: now, closePrice: String(price), resultPips: pipsOf(s, best).toFixed(1) });
    else Object.assign(set, { status: "sl", closedAt: now, closePrice: String(price), resultPips: pipsOf(s, n(s.sl)).toFixed(1) });
  } else if (status === "closed") Object.assign(set, { status: "closed", closedAt: now, closePrice: String(price), resultPips: (best !== null ? Math.max(pipsOf(s, best), pipsOf(s, price)) : pipsOf(s, price)).toFixed(1) });
  else if (status === "cancelled") Object.assign(set, { status: "cancelled", closedAt: now });
  if (Object.keys(set).length) await db().update(schema.signals).set(set).where(eq(schema.signals.id, id));
}

// ---------------------------------------------------------------- relatórios (pips) e lista
export type Report = { signals: number; closed: number; won: number; lost: number; net: number; wins: number; losses: number; tp1: number; tp2: number; tp3: number };
export async function signalReport(since: Date): Promise<Report> {
  const rows = await db()
    .select({ status: schema.signals.status, r: schema.signals.resultPips, t1: schema.signals.tp1At, t2: schema.signals.tp2At, t3: schema.signals.tp3At })
    .from(schema.signals)
    .where(and(gte(schema.signals.createdAt, since), sql`${schema.signals.status} <> 'cancelled'`));
  const rep: Report = { signals: rows.length, closed: 0, won: 0, lost: 0, net: 0, wins: 0, losses: 0, tp1: 0, tp2: 0, tp3: 0 };
  for (const x of rows) {
    if (x.t1) rep.tp1++;
    if (x.t2) rep.tp2++;
    if (x.t3) rep.tp3++;
    if (x.r == null) continue;
    const r = Number(x.r);
    rep.closed++;
    if (r > 0) {
      rep.won += r;
      rep.wins++;
    } else if (r < 0) {
      rep.lost += -r;
      rep.losses++;
    }
    rep.net += r;
  }
  return rep;
}

export function periodStarts(now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const week = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86400_000);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return { day, week, month };
}

export async function listSignals(limit = 60) {
  return db().select().from(schema.signals).orderBy(desc(schema.signals.id)).limit(limit);
}

// ---------------------------------------------------------------- Ai X Connector (GET assinado: &feed=1)
export async function accountActive(login: string) {
  const [row] = await db()
    .select({ license: schema.licenses })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login)))
    .limit(1);
  return row ? licenseState(row.license) === "active" : false;
}

//   SET|ligado(0/1)|modo|stop na entrada depois do TP1(0/1)|risco %|lote fixo|mercados,...|máx abertos|atraso máx (min)
//   S|id|ativo|lado|entrada|stop|tp1|tp2|tp3|status|segundos desde a publicação|mercado
// Vão os sinais em andamento e os que fecharam nos últimos 15 min (o Connector fecha as sobras deles).
export async function connectorFeed(login: string): Promise<string[]> {
  const [st] = await db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  if (st) {
    await db()
      .update(schema.signalSettings)
      .set({ lastSeenAt: new Date() })
      .where(and(eq(schema.signalSettings.login, login), or(isNull(schema.signalSettings.lastSeenAt), sql`${schema.signalSettings.lastSeenAt} < now() - interval '30 seconds'`)));
  }
  const set = st
    ? ["SET", st.active ? 1 : 0, st.mode, st.breakEven ? 1 : 0, Number(st.riskPct).toFixed(2), Number(st.fixedLot).toFixed(2), st.markets.join(","), st.maxOpen, st.maxDelayMin].join("|")
    : "SET|0|split123|1|1.00|0.00|forex|5|10";
  const rows = await db()
    .select()
    .from(schema.signals)
    .where(or(inArray(schema.signals.status, ["open", "tp1", "tp2"]), gte(schema.signals.closedAt, new Date(Date.now() - 15 * 60_000))))
    .orderBy(schema.signals.id);
  const now = Date.now();
  return [
    set,
    ...rows.map((s) => ["S", s.id, s.symbol, s.side, s.entry, s.sl, s.tp1, s.tp2, s.tp3, s.status, Math.round((now - s.createdAt.getTime()) / 1000), s.market].join("|")),
  ];
}

export type EngineHeartbeat = { login: string; at: string; read: number; noData: number; missing: string; session: boolean; version: string; stale?: string };
export async function engineHeartbeat(): Promise<EngineHeartbeat | null> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, "signal_engine_hb"));
  return (row?.value as EngineHeartbeat) ?? null;
}
