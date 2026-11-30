import "server-only";
import { and, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentBias } from "@/lib/market-bias";
import { PRODUCT } from "@/lib/plans";
import { assetMeta, publicSymbols, type BiasKind, type MarketAsset, type MarketNews } from "@/lib/market-assets";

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

const num = (head: string, key: string) => {
  const m = new RegExp(`[;#]${key}=([-0-9.]+)`).exec(head);
  const v = m ? Number(m[1]) : NaN;
  return Number.isFinite(v) ? v : null;
};

// "H1 o,h,l,c o,h,l,c ..." → velas (da mais antiga pra mais nova)
function bars(text: string, tf: string) {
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

const okNews = (s: unknown): s is string => typeof s === "string" && s.length > 3 && !/BUSCA_FALHOU|não consegui|limite de uso|busca .*falhou/i.test(s);

export function publicMarket(): Promise<MarketAsset[]> {
  return cached("market", async () => {
    const rows = await db()
      .select()
      .from(schema.marketSnapshots)
      .where(gte(schema.marketSnapshots.updatedAt, new Date(Date.now() - 7 * 86_400_000)));
    const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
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

// Última busca de notícias que deu certo de cada ativo, nas últimas 24 h.
export function publicNews(): Promise<MarketNews[]> {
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
