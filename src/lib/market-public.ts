import "server-only";
import { and, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentBias } from "@/lib/market-bias";
import { PRODUCT } from "@/lib/plans";
import { assetMeta, freshSymbols, publicSymbols, type BiasKind, type MarketAsset, type MarketNews } from "@/lib/market-assets";

// Dados das páginas públicas (2026-11-29): cotações e análise do dia saem do resumo de mercado que os robôs mandam a cada 15 min
// (preço da corretora) + o viés do trader sênior IA; notícias saem da busca que o trader sênior já faz; vitórias saem das operações fechadas.
// Tudo fica 30 s em memória: muita gente abrindo a página não vira muita consulta no banco.

const TTL = 30_000;
const memo = ((globalThis as { __aixPublicMemo?: Map<string, { at: number; value: unknown }> }).__aixPublicMemo ??= new Map());
async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await fn();
  memo.set(key, { at: Date.now(), value });
  return value;
}

export const num = (head: string, key: string) => {
  const m = new RegExp(`[;#]${key}=([-0-9.]+)`).exec(head);
  const v = m ? Number(m[1]) : NaN;
  return Number.isFinite(v) ? v : null;
};

// "H1 o,h,l,c o,h,l,c ..." → velas (da mais antiga pra mais nova)
export function bars(text: string, tf: string) {
  const line = text.split("\n").find((l) => l.startsWith(`${tf} `));
  if (!line) return [];
  return line
    .slice(tf.length + 1)
    .trim()
    .split(/\s+/)
    .map((b) => b.split(",").map(Number))
    .filter((b) => b.length === 4 && b.every(Number.isFinite))
    .map(([o, h, l, c]) => ({ o, h, l, c }));
}

export const okNews = (s: unknown): s is string => typeof s === "string" && s.length > 3 && !/BUSCA_FALHOU|não consegui|limite de uso|busca .*falhou/i.test(s);

export function publicMarket(): Promise<MarketAsset[]> {
  return cached("market", async () => {
    const rows = await db()
      .select()
      .from(schema.marketSnapshots)
      .where(gte(schema.marketSnapshots.updatedAt, new Date(Date.now() - 7 * 86_400_000)));
    const bySymbol = new Map(freshSymbols(rows).map((r) => [r.symbol, r]));
    const symbols = publicSymbols([...bySymbol.keys()]);
    const bias = await currentBias(symbols);
    return symbols.flatMap((symbol): MarketAsset[] => {
      const r = bySymbol.get(symbol)!;
      const head = r.text.slice(0, 2000);
      const price = num(head, "bid");
      if (!price) return [];
      const digits = num(head, "digits") ?? 2;
      const d1 = bars(r.text, "D1");
      const h1 = bars(r.text, "H1").slice(-24);
      const prev = d1.at(-1)?.c ?? null;
      const highs = [...h1.map((b) => b.h), price];
      const lows = [...h1.map((b) => b.l), price];
      const b = bias.get(symbol);
      const a = (b?.analysis ?? {}) as { pt?: string; en?: string; es?: string; supports?: number[]; resistances?: number[]; invalidation?: number; regime?: string };
      const meta = assetMeta(symbol);
      return [
        {
          symbol,
          pair: meta.pair,
          cls: meta.cls,
          digits,
          price,
          change: prev ? ((price - prev) / prev) * 100 : null,
          hi24: h1.length ? Math.max(...highs) : null,
          lo24: h1.length ? Math.min(...lows) : null,
          spark: [...h1.map((x) => x.c), price],
          rsiH1: num(head, "rsih1"),
          updatedAt: r.updatedAt.toISOString(),
          bias: b
            ? {
                kind: b.bias as BiasKind,
                confidence: b.confidence,
                regime: a.regime ?? "",
                text: { pt: a.pt ?? "", en: a.en ?? a.pt ?? "", es: a.es ?? a.pt ?? "" },
                supports: a.supports ?? [],
                resistances: a.resistances ?? [],
                invalidation: Number(a.invalidation) || 0,
                at: b.createdAt.toISOString(),
              }
            : null,
        },
      ];
    });
  });
}

// 2026-12-15 (Alesson): o viés do dia saiu - as notícias da faixa vêm do CALENDÁRIO (Forex Factory, sem custo de IA): as notícias de
// impacto alto das últimas 6 h e das próximas 48 h, com previsão e valor anterior.
export function publicNews(): Promise<MarketNews[]> {
  return cached("news2", async () => {
    const rows = await db()
      .select()
      .from(schema.calendarEvents)
      .where(and(gte(schema.calendarEvents.at, new Date(Date.now() - 6 * 3600_000)), sql`${schema.calendarEvents.at} < now() + interval '48 hours'`, sql`${schema.calendarEvents.impact} ilike 'high%'`))
      .orderBy(schema.calendarEvents.at)
      .limit(40);
    const hh = (d: Date) => `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
    const day = (d: Date, l: "pt" | "en" | "es") => d.toLocaleDateString(l === "pt" ? "pt-BR" : l === "es" ? "es-ES" : "en-US", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
    const txt = (r: typeof schema.calendarEvents.$inferSelect, l: "pt" | "en" | "es") => {
      const past = r.at.getTime() < Date.now();
      const W = { pt: ["saiu", "previsão", "anterior"], en: ["released", "forecast", "previous"], es: ["salió", "previsión", "anterior"] }[l];
      return `${r.title}: ${past ? `${W[0]} ${hh(r.at)}` : `${day(r.at, l)} ${hh(r.at)}`}${r.forecast ? ` · ${W[1]} ${r.forecast}` : ""}${r.previous ? ` · ${W[2]} ${r.previous}` : ""}`;
    };
    return rows.map((r) => ({ symbol: `cal|${r.key}`, pair: r.country, cls: "fx" as MarketNews["cls"], at: r.at.toISOString(), text: { pt: txt(r, "pt"), en: txt(r, "en"), es: txt(r, "es") } }));
  });
}

// 2026-12-15 (Alesson): no lugar do viés do dia, os COMENTÁRIOS REAIS do trader sênior nas operações das contas da casa (demo), com base
// nas fichas do Ai X Cortex. Sem número da conta nem valores em dinheiro: ativos, quantas operações, quantas no lucro e o texto.
export type PublicComment = { id: number; symbols: string; title: { pt: string; en: string; es: string }; text: { pt: string; en: string; es: string }; grade: number | null; at: string; n: number | null; wins: number | null };
export function publicComments(): Promise<PublicComment[]> {
  return cached("comments", async () => {
    const { SIGNAL_ENGINE_LOGINS } = await import("@/lib/signals");
    const rows = await db()
      .select()
      .from(schema.tradeReviews)
      .where(and(inArray(schema.tradeReviews.login, SIGNAL_ENGINE_LOGINS), inArray(schema.tradeReviews.event, ["window", "close"]), gte(schema.tradeReviews.createdAt, new Date(Date.now() - 3 * 86_400_000))))
      .orderBy(desc(schema.tradeReviews.createdAt))
      .limit(30);
    const out: PublicComment[] = [];
    for (const r of rows) {
      const a = r.analysis as { title?: { pt?: string; en?: string; es?: string }; pt?: string; en?: string; es?: string; window?: { n?: number; wins?: number } };
      if (!a?.pt) continue;
      out.push({
        id: r.id,
        symbols: r.symbol,
        title: { pt: a.title?.pt ?? "", en: a.title?.en || a.title?.pt || "", es: a.title?.es || a.title?.pt || "" },
        text: { pt: a.pt, en: a.en || a.pt, es: a.es || a.pt },
        grade: r.grade,
        at: r.createdAt.toISOString(),
        n: a.window?.n ?? (r.event === "close" ? 1 : null),
        wins: a.window?.wins ?? null,
      });
      if (out.length >= 15) break;
    }
    return out;
  });
}

// (antigo) Última busca de notícias que deu certo de cada ativo, nas últimas 24 h - vinha do viés do dia (desligado em 14/12).
export function publicNewsFromBias(): Promise<MarketNews[]> {
  return cached("news", async () => {
    const rows = await db()
      .select({ id: schema.marketBias.id, symbol: schema.marketBias.symbol, analysis: schema.marketBias.analysis, createdAt: schema.marketBias.createdAt })
      .from(schema.marketBias)
      .where(and(gte(schema.marketBias.createdAt, new Date(Date.now() - 86_400_000)), sql`${schema.marketBias.analysis}->>'news' is not null`))
      .orderBy(desc(schema.marketBias.createdAt))
      .limit(300);
    const latest = new Map<string, MarketNews>();
    for (const r of rows) {
      if (latest.has(r.symbol)) continue;
      const a = r.analysis as { news?: string; newsEn?: string | null; newsEs?: string | null };
      if (!okNews(a.news) || /^sem notícia relevante\.?$/i.test(a.news.trim())) continue;
      const meta = assetMeta(r.symbol);
      latest.set(r.symbol, { symbol: r.symbol, pair: meta.pair, cls: meta.cls, at: r.createdAt.toISOString(), text: { pt: a.news, en: okNews(a.newsEn) ? a.newsEn : null, es: okNews(a.newsEs) ? a.newsEs : null } });
    }
    const order = publicSymbols([...latest.keys()]);
    return order.map((s) => latest.get(s)!);
  });
}

// ---------------- Vitórias ao vivo (Home e Resultados) ----------------
// Só operações fechadas no lucro, sem nome, email nem número da conta: corretora, demo ou real, par, lado, lote e resultado.

export type PublicWin = { id: number; symbol: string; side: number; lots: number; net: number; currency: string; closeAt: string; broker: string; demo: boolean };

function brokerName(company: string | null, server: string | null) {
  const s = `${company ?? ""} ${server ?? ""}`;
  if (/exness/i.test(s)) return "Exness";
  if (/fp ?markets|first prudential/i.test(s)) return "FP Markets";
  if (/tickmill/i.test(s)) return "Tickmill";
  if (/vantage/i.test(s)) return "Vantage";
  if (/ic ?markets|raw trading/i.test(s)) return "IC Markets";
  if (/pepperstone/i.test(s)) return "Pepperstone";
  return (company ?? server ?? "").split(/[\s-]/)[0] || "MT4";
}

export function publicWins(): Promise<{ items: PublicWin[]; count24h: number }> {
  return cached("wins", async () => {
    const since = new Date(Date.now() - 86_400_000);
    const where = and(eq(schema.robotTrades.product, PRODUCT.slug), gte(schema.robotTrades.closeAt, since), gt(schema.robotTrades.net, "0"));
    const [rows, [count]] = await Promise.all([
      db()
        .select({
          id: schema.robotTrades.id,
          login: schema.robotTrades.login,
          symbol: schema.robotTrades.symbol,
          side: schema.robotTrades.side,
          lots: schema.robotTrades.lots,
          net: schema.robotTrades.net,
          closeAt: schema.robotTrades.closeAt,
        })
        .from(schema.robotTrades)
        .where(where)
        .orderBy(desc(schema.robotTrades.closeAt), desc(schema.robotTrades.id))
        .limit(12),
      db().select({ n: sql<number>`count(*)::int` }).from(schema.robotTrades).where(where),
    ]);
    const logins = [...new Set(rows.map((r) => r.login))];
    const stats = logins.length
      ? await db()
          .select({ login: schema.accountStats.login, company: schema.accountStats.company, server: schema.accountStats.server, currency: schema.accountStats.currency })
          .from(schema.accountStats)
          .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins)))
      : [];
    const info = new Map(stats.map((s) => [s.login, s]));
    return {
      count24h: count?.n ?? 0,
      items: rows.map((r) => {
        const s = info.get(r.login);
        return {
          id: r.id,
          symbol: r.symbol,
          side: r.side,
          lots: Number(r.lots),
          net: Number(r.net),
          currency: s?.currency || "USD",
          closeAt: r.closeAt.toISOString(),
          broker: brokerName(s?.company ?? null, s?.server ?? null),
          demo: /demo|trial|contest/i.test(s?.server ?? ""),
        };
      }),
    };
  });
}

// ---------------- Vitrine da Home (2026-11-29) ----------------
// Primeira tela da Home com dados reais, no lugar da imagem ilustrativa: a conta que mais operou nos últimos 7 dias
// (ou a escolhida no banco, chave "showcase"), em % do saldo, com os últimos 14 dias verde/vermelho, ordens abertas agora e a última vitória.

export type Showcase = {
  broker: string;
  demo: boolean;
  todayPct: number;
  weekPct: number;
  monthPct: number;
  days: { d: number; net: number }[]; // últimos 14 dias da corretora (só os que operou)
  positive30: { pos: number; total: number };
  today: { n: number; wins: number };
  open: { symbols: string[]; n: number };
  reportedAt: string;
};

const pctOf = (v: unknown, base: unknown) => {
  const b = Number(base);
  return b > 0 ? (Number(v) / b) * 100 : 0;
};

export function publicShowcase(): Promise<Showcase | null> {
  return cached("showcase", async () => {
    const { dailyResultsFor, brokerToday } = await import("@/lib/consistency");
    const { getSetting } = await import("@/lib/config");
    const chosen = ((await getSetting("showcase").catch(() => null)) as { login?: string } | null)?.login;
    // 2026-11-30: só aparece com a conta escolhida pelo admin (chave "showcase"). A escolha automática (a que mais operou)
    // pegou uma conta de teste no vermelho; a vitrine é decisão do Alesson.
    let login = chosen ?? null;
    if (!login) return null;
    if (!login) {
      const [top] = await db()
        .select({ login: schema.robotTrades.login, n: sql<number>`count(*)::int` })
        .from(schema.robotTrades)
        .where(and(eq(schema.robotTrades.product, PRODUCT.slug), gte(schema.robotTrades.closeAt, new Date(Date.now() - 7 * 86_400_000))))
        .groupBy(schema.robotTrades.login)
        .orderBy(desc(sql`count(*)`))
        .limit(1);
      login = top?.login ?? null;
    }
    if (!login) return null;
    const [st] = await db()
      .select()
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login)));
    if (!st) return null;
    const today = brokerToday(st.brokerGmt);
    const daily = (await dailyResultsFor(PRODUCT.slug, [login])).get(login) ?? [];
    const last30 = daily.filter((x) => x.d > today - 30);
    const todayRow = daily.find((x) => x.d === today);
    const dayStart = new Date((today * 86400 - (st.brokerGmt ?? 0)) * 1000);
    const [[wins], open] = await Promise.all([
      db()
        .select({ n: sql<number>`count(*) filter (where ${schema.robotTrades.net} > 0)::int` })
        .from(schema.robotTrades)
        .where(and(eq(schema.robotTrades.product, PRODUCT.slug), eq(schema.robotTrades.login, login), gte(schema.robotTrades.closeAt, dayStart))),
      db()
        .select({ symbol: schema.openPositions.symbol })
        .from(schema.openPositions)
        .where(and(eq(schema.openPositions.product, PRODUCT.slug), eq(schema.openPositions.login, login), gte(schema.openPositions.updatedAt, new Date(Date.now() - 10 * 60_000)))),
    ]);
    return {
      broker: brokerName(st.company, st.server),
      demo: /demo|trial|contest/i.test(st.server ?? ""),
      // 2026-12-14: base = saldo antes das operações do período (sem depósitos/saques, que viravam "lucro")
      todayPct: pctOf(st.resultToday, String(Number(st.balance) - Number(st.resultToday))),
      weekPct: pctOf(st.resultWeek, String(Number(st.balance) - Number(st.resultWeek))),
      monthPct: pctOf(st.resultMonth, String(Number(st.balance) - Number(st.resultMonth))),
      days: daily.filter((x) => x.d > today - 14).map((x) => ({ d: x.d, net: x.net })),
      positive30: { pos: last30.filter((x) => x.net > 0).length, total: last30.length },
      today: { n: todayRow?.n ?? 0, wins: wins?.n ?? 0 },
      open: { symbols: [...new Set(open.map((o) => o.symbol))].slice(0, 4), n: open.length },
      reportedAt: st.reportedAt.toISOString(),
    };
  });
}
