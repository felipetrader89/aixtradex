import "server-only";
import { fromPips } from "@/lib/score-unit";
import { and, desc, gte, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { signalReport, type Report } from "@/lib/signals";
import { COUNTRY_POS } from "@/lib/world-dots";

// País do cliente: o cadastro guarda o NOME ("Brasil", "Poland") ou o código; clientes antigos nem têm. Junta as três fontes:
// nome/código do cadastro, código do telefone e o país de onde a pessoa abre o site (logada).
let nameToIso: Map<string, string> | null = null;
export function isoOf(v: string | null | undefined): string | null {
  if (!v) return null;
  const t = v.trim();
  if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
  if (!nameToIso) {
    nameToIso = new Map();
    for (const lang of ["pt", "en", "es"]) {
      const dn = new Intl.DisplayNames([lang], { type: "region" });
      for (const code of Object.keys(COUNTRY_POS)) {
        const n = dn.of(code);
        if (n) nameToIso.set(n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), code);
      }
    }
  }
  return nameToIso.get(t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")) ?? null;
}

// Dados públicos da Home (2026-12-02): placar do Ai X Signals (só sinais JÁ ENCERRADOS - sinal aberto não aparece de graça),
// países com clientes e países das visitas (mapa-múndi). Nada que identifique pessoa ou conta. 60 s em memória.

const TTL = 60_000;
let memo: { at: number; value: HomePublic } | null = null;

export type ClosedSignal = { id: number; symbol: string; side: number; status: string; pips: number; closedAt: string };
export type HomePublic = {
  signals: { report: Report; recent: ClosedSignal[] };
  clientCountries: string[];
  visitCountries: string[];
};

// encerrado = tem data de fechamento e não foi cancelado (o último alvo de cada sinal fecha ele: TP3, TP4 ou TP5)

export async function homePublic(): Promise<HomePublic> {
  if (memo && Date.now() - memo.at < TTL) return memo.value;
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const since90 = new Date(Date.now() - 90 * 86_400_000);
  const [report, recent, clients, visits] = await Promise.all([
    signalReport(since30),
    db()
      .select({
        id: schema.signals.id,
        symbol: schema.signals.symbol,
        side: schema.signals.side,
        status: schema.signals.status,
        pips: schema.signals.resultPips,
        closedAt: schema.signals.closedAt,
        entry: schema.signals.entry,
        sl: schema.signals.sl,
        pip: schema.signals.pip,
      })
      .from(schema.signals)
      .where(and(sql`${schema.signals.status} <> 'cancelled'`, isNotNull(schema.signals.closedAt)))
      .orderBy(desc(schema.signals.closedAt))
      .limit(8),
    db()
      .select({
        c: schema.users.country,
        phone: schema.users.phone,
        seen: sql<string | null>`(select v.country from ${schema.siteVisitors} v where v.user_id = "users"."id" and v.country is not null order by v.last_seen desc limit 1)`,
      })
      .from(schema.users)
      .where(sql`exists (select 1 from ${schema.licenses} l where l.user_id = ${schema.users.id})`),
    db()
      .selectDistinct({ c: schema.siteVisitors.country })
      .from(schema.siteVisitors)
      .where(and(isNotNull(schema.siteVisitors.country), gte(schema.siteVisitors.lastSeen, since90))),
  ]);
  const iso = (v: string | null) => (v && /^[A-Z]{2}$/.test(v.toUpperCase()) ? v.toUpperCase() : null);
  const value: HomePublic = {
    signals: {
      report,
      recent: recent.map((r) => ({
        id: r.id,
        symbol: r.symbol,
        side: r.side,
        status: r.status,
        // 2026-12-09: na unidade do placar escolhida no admin (o nome "pips" ficou pelo formato antigo)
        pips: fromPips(Number(r.pips ?? 0), r, report.unit),
        closedAt: (r.closedAt ?? new Date()).toISOString(),
      })),
    },
    clientCountries: [
      ...new Set(
        clients
          .map((r) => isoOf(r.c) ?? (r.phone ? (parsePhoneNumberFromString(r.phone)?.country ?? null) : null) ?? isoOf(r.seen))
          .filter((x): x is string => !!x && !!COUNTRY_POS[x]),
      ),
    ],
    visitCountries: [...new Set(visits.map((r) => iso(r.c)).filter((x): x is string => !!x))],
  };
  memo = { at: Date.now(), value };
  return value;
}
