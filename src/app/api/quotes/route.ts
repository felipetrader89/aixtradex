import { NextResponse } from "next/server";
import { publicMarket } from "@/lib/market-public";

// 15/12: a faixa de cotações sai PRIMEIRO do preço da corretora que os nossos robôs mandam a cada 15 min (market_snapshots) -
// o plano grátis da Twelve Data estourava o limite do dia (800 consultas) e a faixa ficava só com o ouro. As APIs de fora
// ficam de reserva (ex.: fim de semana, quando os robôs não mandam preço de moeda).
export const dynamic = "force-dynamic";
const TICKER = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCHF", "USDCAD", "BTCUSD"];
const slash = (s: string) => `${s.slice(0, 3)}/${s.slice(3)}`;

async function fromRobots(): Promise<Quote[]> {
  try {
    const assets = await publicMarket();
    const fresh = Date.now() - 2 * 3_600_000; // até 2 h (os robôs mandam a cada 15 min)
    const by = new Map(assets.filter((a) => Date.parse(a.updatedAt) > fresh).map((a) => [a.symbol, a]));
    return TICKER.flatMap((s) => {
      const a = by.get(s);
      return a && a.price > 0 ? [{ pair: slash(s), price: a.price }] : [];
    });
  } catch {
    return [];
  }
}

type Quote = { pair: string; price: number };

const FX_PAIRS = ["EUR/USD", "GBP/USD", "USD/JPY", "AUD/USD", "USD/CHF"];

// Upstream APIs (free tiers) occasionally fail or rate-limit. Keeping the last
// good response in memory means a transient failure degrades to slightly
// stale numbers instead of quotes silently disappearing from the ticker.
let goldCache: Quote | null = null;
let fxCache: Quote[] = [];

async function fetchGold(): Promise<Quote | null> {
  try {
    const res = await fetch("https://api.gold-api.com/price/XAU", {
      next: { revalidate: 900 },
    });
    if (!res.ok) return goldCache;
    const data = (await res.json()) as { price?: number };
    if (typeof data.price !== "number") return goldCache;
    goldCache = { pair: "XAU/USD", price: data.price };
    return goldCache;
  } catch {
    return goldCache;
  }
}

async function fetchFx(): Promise<Quote[]> {
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) return fxCache;

  try {
    const symbols = encodeURIComponent(FX_PAIRS.join(","));
    const res = await fetch(
      `https://api.twelvedata.com/price?symbol=${symbols}&apikey=${apiKey}`,
      { next: { revalidate: 900 } }
    );
    if (!res.ok) return fxCache;
    const data = (await res.json()) as Record<string, { price?: string } | undefined>;

    const quotes = FX_PAIRS.flatMap((pair) => {
      const raw = data[pair]?.price;
      const price = raw ? Number(raw) : NaN;
      if (Number.isNaN(price)) return [];
      return [{ pair, price }];
    });

    if (quotes.length > 0) fxCache = quotes;
    return quotes.length > 0 ? quotes : fxCache;
  } catch {
    return fxCache;
  }
}

export async function GET() {
  const own = await fromRobots();
  if (own.length >= 4) {
    return NextResponse.json(
      { quotes: own, updatedAt: new Date().toISOString(), source: "robots" },
      { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } }
    );
  }
  const [gold, fx] = await Promise.all([fetchGold(), fetchFx()]);
  const quotes: Quote[] = [...(gold ? [gold] : []), ...fx];

  return NextResponse.json(
    { quotes, updatedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } }
  );
}
