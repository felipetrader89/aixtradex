import "server-only";
import { and, desc, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { bars, num, okNews, publicMarket } from "@/lib/market-public";
import { assetMeta, publicSymbols, type BiasKind, type MarketNews, type ProAsset, type ProIndicators, type ProTf } from "@/lib/market-assets";

// Mesa Pro do painel do cliente (2026-11-30): as mesmas cotações da página pública + tudo o que o robô manda no resumo de
// mercado (médias, RSI, ADX, ATR, máximas e mínimas de ontem e da semana, velas de M15 a D1), o histórico das leituras
// do trader sênior IA nas últimas 48 h e a última notícia de cada ativo. 30 s em memória, igual às páginas públicas.

const TTL = 30_000;
const memo = ((globalThis as { __aixProMemo?: Map<string, { at: number; value: unknown }> }).__aixProMemo ??= new Map());
async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await fn();
  memo.set(key, { at: Date.now(), value });
  return value;
}

const IND_KEYS: (keyof ProIndicators)[] = [
  "ema50d1", "ema200d1", "ema50h4", "ema200h4", "ema50h1", "ema200h1",
  "rsid1", "rsih4", "rsih1", "adxh4", "atrd1", "atrh1", "pdh", "pdl", "pwh", "pwl",
];
const TFS: ProTf[] = ["M15", "H1", "H4", "D1"];

export function proMarket(): Promise<ProAsset[]> {
  return cached("pro", async () => {
    const since48 = new Date(Date.now() - 48 * 3_600_000);
    const [assets, snaps, reads, news] = await Promise.all([
      publicMarket(),
      db().select().from(schema.marketSnapshots).where(gte(schema.marketSnapshots.updatedAt, new Date(Date.now() - 7 * 86_400_000))),
      db()
        .select({ symbol: schema.marketBias.symbol, bias: schema.marketBias.bias, confidence: schema.marketBias.confidence, createdAt: schema.marketBias.createdAt })
        .from(schema.marketBias)
        .where(gte(schema.marketBias.createdAt, since48))
        .orderBy(desc(schema.marketBias.createdAt))
        .limit(1500),
      proNews(1),
    ]);
    const snapBy = new Map(snaps.map((s) => [s.symbol, s]));
    const lastNews = new Map(news.map((n) => [n.symbol, n]));
    return assets.map((a): ProAsset => {
      const text = snapBy.get(a.symbol)?.text ?? "";
      const head = text.slice(0, 2000);
      const ind = Object.fromEntries(IND_KEYS.map((k) => [k, num(head, k)])) as ProIndicators;
      const n = lastNews.get(a.symbol);
      return {
        ...a,
        ind,
        bars: Object.fromEntries(TFS.map((tf) => [tf, bars(text, tf)])) as ProAsset["bars"],
        history: reads
          .filter((r) => r.symbol === a.symbol)
          .slice(0, 24)
          .map((r) => ({ at: r.createdAt.toISOString(), kind: r.bias as BiasKind, confidence: r.confidence })),
        news: n ? { at: n.at, text: n.text } : null,
      };
    });
  });
}

// Notícias de cada ativo nos últimos 7 dias (as buscas do trader sênior IA), sem repetir o mesmo texto seguido.
// perSymbol = quantas por ativo (1 = só a mais nova).
export function proNews(perSymbol = 8): Promise<MarketNews[]> {
  return cached(`news-${perSymbol}`, async () => {
    const rows = await db()
      .select({ symbol: schema.marketBias.symbol, analysis: schema.marketBias.analysis, createdAt: schema.marketBias.createdAt })
      .from(schema.marketBias)
      .where(and(gte(schema.marketBias.createdAt, new Date(Date.now() - 7 * 86_400_000)), sql`${schema.marketBias.analysis}->>'news' is not null`))
      .orderBy(desc(schema.marketBias.createdAt))
      .limit(2000);
    const by = new Map<string, MarketNews[]>();
    for (const r of rows) {
      const a = r.analysis as { news?: string; newsEn?: string | null; newsEs?: string | null };
      if (!okNews(a.news) || /^sem notícia relevante\.?$/i.test(a.news.trim())) continue;
      const list = by.get(r.symbol) ?? [];
      if (list.length >= perSymbol || list.some((x) => x.text.pt === a.news)) continue;
      const meta = assetMeta(r.symbol);
      list.push({ symbol: r.symbol, pair: meta.pair, cls: meta.cls, at: r.createdAt.toISOString(), text: { pt: a.news, en: okNews(a.newsEn) ? a.newsEn : null, es: okNews(a.newsEs) ? a.newsEs : null } });
      by.set(r.symbol, list);
    }
    return publicSymbols([...by.keys()]).flatMap((s) => by.get(s)!);
  });
}

// Nome base do ativo na corretora ("XAUUSD.r", "XAUUSDm" → "XAUUSD"), pra ligar posição e configuração ao quadro de mercado.
export const baseSymbol = (s: string) => /^[A-Z0-9]+/.exec(s)?.[0] ?? s;
