import "server-only";

// 2026-12-15 Ai X MARKETS (página pública): tabela das criptomoedas.
//  - Binance (público, sem chave; data-api.binance.vision - o api.binance.com dá 451 pro servidor nos EUA): preço, variação e volume 24 h de uma lista fixa de pares em USDT (sem moedas estáveis nem tokens
//    alavancados) -> filtros "Mais negociadas" (volume), "Maiores altas" e "Maiores quedas".
//  - CoinGecko (público, sem chave): top por VALOR DE MERCADO (com o ícone de cada moeda).
// Guardado em memória por 3 min (Binance) e 10 min (CoinGecko): muita gente abrindo a página não vira muita chamada lá fora.

export type CryptoRow = { symbol: string; name: string; price: number; change: number; volume: number; marketCap: number | null; image: string | null };
export type CryptoSort = "volume" | "gainers" | "losers" | "cap";
export const CRYPTO_SORTS: CryptoSort[] = ["volume", "gainers", "losers", "cap"];

const BASES = [
  "BTC", "ETH", "BNB", "SOL", "XRP", "DOGE", "ADA", "TRX", "AVAX", "LINK", "TON", "DOT", "POL", "SHIB", "LTC", "BCH", "NEAR", "UNI",
  "APT", "ATOM", "XLM", "FIL", "ETC", "ARB", "OP", "INJ", "SUI", "PEPE", "AAVE", "HBAR", "ICP", "RENDER", "SEI", "TIA", "WIF",
];
const NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", BNB: "BNB", SOL: "Solana", XRP: "XRP", DOGE: "Dogecoin", ADA: "Cardano", TRX: "TRON", AVAX: "Avalanche",
  LINK: "Chainlink", TON: "Toncoin", DOT: "Polkadot", POL: "Polygon", SHIB: "Shiba Inu", LTC: "Litecoin", BCH: "Bitcoin Cash", NEAR: "NEAR",
  UNI: "Uniswap", APT: "Aptos", ATOM: "Cosmos", XLM: "Stellar", FIL: "Filecoin", ETC: "Ethereum Classic", ARB: "Arbitrum", OP: "Optimism",
  INJ: "Injective", SUI: "Sui", PEPE: "Pepe", AAVE: "Aave", HBAR: "Hedera", ICP: "Internet Computer", RENDER: "Render", SEI: "Sei",
  TIA: "Celestia", WIF: "dogwifhat",
};

const memo = ((globalThis as { __aixCrypto?: Map<string, { at: number; v: unknown }> }).__aixCrypto ??= new Map());
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T | null> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.v as T;
  try {
    const v = await fn();
    memo.set(key, { at: Date.now(), v });
    return v;
  } catch (error) {
    console.error("crypto markets", key, error);
    return (hit?.v as T) ?? null;   // falhou: devolve o último que deu certo
  }
}

async function binance(): Promise<CryptoRow[]> {
  const symbols = encodeURIComponent(JSON.stringify(BASES.map((b) => `${b}USDT`)));
  const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${symbols}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`binance ${r.status}`);
  const rows = (await r.json()) as { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume: string }[];
  return rows.map((x) => {
    const base = x.symbol.replace(/USDT$/, "");
    return { symbol: base, name: NAMES[base] ?? base, price: Number(x.lastPrice), change: Number(x.priceChangePercent), volume: Number(x.quoteVolume), marketCap: null, image: null };
  });
}

async function coingecko(): Promise<CryptoRow[]> {
  const r = await fetch("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=25&page=1&price_change_percentage=24h", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: { accept: "application/json" },
  });
  if (!r.ok) throw new Error(`coingecko ${r.status}`);
  const rows = (await r.json()) as { symbol: string; name: string; current_price: number; price_change_percentage_24h: number | null; total_volume: number; market_cap: number; image: string }[];
  const STABLE = new Set(["usdt", "usdc", "dai", "fdusd", "tusd", "usde", "usds", "pyusd", "usdd", "busd", "steth", "wsteth", "wbtc", "weth", "weeth", "cbbtc"]);
  return rows
    .filter((x) => !STABLE.has(x.symbol.toLowerCase()))
    .map((x) => ({ symbol: x.symbol.toUpperCase(), name: x.name, price: x.current_price, change: x.price_change_percentage_24h ?? 0, volume: x.total_volume, marketCap: x.market_cap, image: x.image }));
}

/** as 10 primeiras pelo filtro escolhido */
export async function cryptoTop(sort: CryptoSort): Promise<CryptoRow[]> {
  if (sort === "cap") {
    const cg = await cached("cg", 600_000, coingecko);
    if (cg?.length) return cg.slice(0, 10);
  }
  const rows = (await cached("bn", 180_000, binance)) ?? [];
  // altas e quedas: só moeda negociada de verdade (>= US$5 mi em 24 h) - moeda parada aparecia em 1º com +0,00%
  const min = rows.filter((r) => r.volume >= 5_000_000).length >= 10 ? 5_000_000 : 1_000_000;   // mercado fraco: baixa o corte pra sempre ter 10
  const list = [...rows].filter((r) => r.price > 0 && (sort === "volume" || r.volume >= min));
  if (sort === "gainers") list.sort((a, b) => b.change - a.change);
  else if (sort === "losers") list.sort((a, b) => a.change - b.change);
  else list.sort((a, b) => b.volume - a.volume);
  // ícone e valor de mercado: da CoinGecko (guardada 10 min); sem ela, a letra da moeda
  const cg = (await cached("cg", 600_000, coingecko)) ?? [];
  return list.slice(0, 10).map((r) => {
    const g = cg.find((c) => c.symbol === r.symbol);
    return { ...r, image: g?.image ?? null, marketCap: g?.marketCap ?? null };
  });
}
