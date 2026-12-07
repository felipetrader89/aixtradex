// Ativos das páginas públicas de mercado (Cotações, Análise do dia, Notícias) - nomes, classe e ordem. Sem nada do servidor aqui.

export type AssetClass = "metal" | "crypto" | "fx" | "index" | "other";
export type L3 = { pt: string; en: string; es: string };
export type BiasKind = "buy" | "sell" | "both" | "none";

export type MarketBiasView = {
  kind: BiasKind;
  confidence: number;
  regime: string;
  text: L3;
  supports: number[];
  resistances: number[];
  invalidation: number;
  at: string;
};

export type MarketAsset = {
  symbol: string;
  pair: string;
  cls: AssetClass;
  digits: number;
  price: number;
  change: number | null; // % desde o fechamento do dia anterior (dia da corretora)
  hi24: number | null;
  lo24: number | null;
  spark: number[]; // fechamentos das últimas 24 velas de 1 h + o preço atual
  rsiH1: number | null;
  updatedAt: string;
  bias: MarketBiasView | null;
};

// Mesa Pro (painel do cliente, 2026-11-30): tudo o que o robô manda no resumo de mercado de 15 em 15 min.
export type Bar = { o: number; h: number; l: number; c: number };
export type ProTf = "M15" | "H1" | "H4" | "D1";
export type ProIndicators = {
  ema50d1: number | null; ema200d1: number | null; ema50h4: number | null; ema200h4: number | null; ema50h1: number | null; ema200h1: number | null;
  rsid1: number | null; rsih4: number | null; rsih1: number | null; adxh4: number | null; atrd1: number | null; atrh1: number | null;
  pdh: number | null; pdl: number | null; pwh: number | null; pwl: number | null;
};
export type ProAsset = MarketAsset & {
  ind: ProIndicators;
  bars: Record<ProTf, Bar[]>; // da mais antiga pra mais nova; a última é a vela em formação
  history: { at: string; kind: BiasKind; confidence: number }[]; // leituras do trader sênior IA nas últimas 48 h (mais nova primeiro)
  news: { at: string; text: { pt: string; en: string | null; es: string | null } } | null;
};

export type MarketNews = { symbol: string; pair: string; cls: AssetClass; at: string; text: { pt: string; en: string | null; es: string | null } };

const META: Record<string, { cls: AssetClass; pair: string; name?: L3 }> = {
  XAUUSD: { cls: "metal", pair: "XAU/USD", name: { pt: "Ouro", en: "Gold", es: "Oro" } },
  XAGUSD: { cls: "metal", pair: "XAG/USD", name: { pt: "Prata", en: "Silver", es: "Plata" } },
  BTCUSD: { cls: "crypto", pair: "BTC/USD", name: { pt: "Bitcoin", en: "Bitcoin", es: "Bitcoin" } },
  BTCUSDT: { cls: "crypto", pair: "BTC/USDT", name: { pt: "Bitcoin", en: "Bitcoin", es: "Bitcoin" } },
  ETHUSD: { cls: "crypto", pair: "ETH/USD", name: { pt: "Ethereum", en: "Ethereum", es: "Ethereum" } },
  US30: { cls: "index", pair: "US30", name: { pt: "Dow Jones", en: "Dow Jones", es: "Dow Jones" } },
  US500: { cls: "index", pair: "US500", name: { pt: "S&P 500", en: "S&P 500", es: "S&P 500" } },
  USTEC: { cls: "index", pair: "USTEC", name: { pt: "Nasdaq 100", en: "Nasdaq 100", es: "Nasdaq 100" } },
  NAS100: { cls: "index", pair: "NAS100", name: { pt: "Nasdaq 100", en: "Nasdaq 100", es: "Nasdaq 100" } },
  GER40: { cls: "index", pair: "GER40", name: { pt: "DAX", en: "DAX", es: "DAX" } },
  UK100: { cls: "index", pair: "UK100", name: { pt: "FTSE 100", en: "FTSE 100", es: "FTSE 100" } },
  JP225: { cls: "index", pair: "JP225", name: { pt: "Nikkei 225", en: "Nikkei 225", es: "Nikkei 225" } },
  // 2026-12-07: o motor 1.7 manda mais ativos - LTC/SOL caíam em "moedas" e o petróleo também (regra dos 6 letras)
  LTCUSD: { cls: "crypto", pair: "LTC/USD", name: { pt: "Litecoin", en: "Litecoin", es: "Litecoin" } },
  SOLUSD: { cls: "crypto", pair: "SOL/USD", name: { pt: "Solana", en: "Solana", es: "Solana" } },
  XRPUSD: { cls: "crypto", pair: "XRP/USD", name: { pt: "XRP", en: "XRP", es: "XRP" } },
  XTIUSD: { cls: "other", pair: "WTI", name: { pt: "Petróleo WTI", en: "WTI Crude Oil", es: "Petróleo WTI" } },
  XBRUSD: { cls: "other", pair: "Brent", name: { pt: "Petróleo Brent", en: "Brent Crude Oil", es: "Petróleo Brent" } },
  USOIL: { cls: "other", pair: "WTI", name: { pt: "Petróleo WTI", en: "WTI Crude Oil", es: "Petróleo WTI" } },
  UKOIL: { cls: "other", pair: "Brent", name: { pt: "Petróleo Brent", en: "Brent Crude Oil", es: "Petróleo Brent" } },
  XNGUSD: { cls: "other", pair: "Gás natural", name: { pt: "Gás natural", en: "Natural Gas", es: "Gas natural" } },
  DE30: { cls: "index", pair: "DE30", name: { pt: "DAX", en: "DAX", es: "DAX" } },
  DE40: { cls: "index", pair: "DE40", name: { pt: "DAX", en: "DAX", es: "DAX" } },
  US100: { cls: "index", pair: "US100", name: { pt: "Nasdaq 100", en: "Nasdaq 100", es: "Nasdaq 100" } },
  XPTUSD: { cls: "metal", pair: "XPT/USD", name: { pt: "Platina", en: "Platinum", es: "Platino" } },
};

// mesmo ativo com outro nome de corretora: some quando o nome principal existe (DE30 = GER40, USOIL = XTIUSD...)
const ALIAS_OF: Record<string, string> = { BTCUSDT: "BTCUSD", DE30: "GER40", DE40: "GER40", USOIL: "XTIUSD", UKOIL: "XBRUSD", US100: "USTEC", NAS100: "USTEC" };
const CRYPTO_BASE = /^(BTC|ETH|LTC|SOL|XRP|BCH|ADA|DOT|DOGE|BNB|LINK|AVAX|TRX|XLM)/;

const ORDER = ["XAUUSD", "BTCUSD", "EURUSD", "GBPUSD", "USDJPY", "XAGUSD", "ETHUSD", "US30", "GER40", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD"];

export const CLASS_ORDER: AssetClass[] = ["metal", "crypto", "fx", "index", "other"];

export function assetMeta(symbol: string) {
  const m = META[symbol];
  if (m) return m;
  if (CRYPTO_BASE.test(symbol) && /USDT?$/.test(symbol)) return { cls: "crypto" as const, pair: symbol.replace(/(USDT?)$/, "/$1") };
  if (/^X(AU|AG|PT|PD)[A-Z]{3}$/.test(symbol)) return { cls: "metal" as const, pair: `${symbol.slice(0, 3)}/${symbol.slice(3)}` };
  if (/^X(TI|BR|NG)/.test(symbol)) return { cls: "other" as const, pair: symbol };
  if (/^[A-Z]{6}$/.test(symbol)) return { cls: "fx" as const, pair: `${symbol.slice(0, 3)}/${symbol.slice(3)}` };
  return { cls: "other" as const, pair: symbol };
}

// "Ouro" / "Gold" quando o ativo tem nome; senão o próprio par (EUR/USD)
export const assetName = (symbol: string, locale: string) => {
  const n = META[symbol]?.name;
  return n ? (n[locale as keyof L3] ?? n.pt) : assetMeta(symbol).pair;
};

export const assetRank = (symbol: string) => {
  const i = ORDER.indexOf(symbol);
  return i < 0 ? 100 : i;
};

// 2026-12-07: nome único do ativo entre corretoras - XAUUSD.r → XAUUSD, US30c/EURUSDm → US30/EURUSD, BTCUSDT → BTCUSD, DE40 → GER40.
// Usado pra somar o mesmo ativo de contas diferentes (Ranking) e achar o par equivalente na corretora do cliente.
export function canonSymbol(symbol: string) {
  let x = symbol.trim().replace(/[._#-].*$/, "");
  x = x.replace(/^([A-Z0-9]{4,})[a-z]+$/, "$1").toUpperCase();
  return ALIAS_OF[x] ?? x;
}

// Nome base limpo (sem sufixo de corretora como ".r"). Apelido some quando já existe o nome principal (BTCUSDT/BTCUSD, DE30/GER40...).
export function publicSymbols(symbols: string[]) {
  const clean = symbols.filter((s) => /^[A-Z0-9]{3,8}$/.test(s));
  const set = new Set(clean);
  return clean.filter((s) => !(ALIAS_OF[s] && set.has(ALIAS_OF[s]))).sort((a, b) => assetRank(a) - assetRank(b) || a.localeCompare(b));
}

// Ativo que parou de chegar (o robô que mandava saiu do gráfico): some quando está 30 h mais velho que o mais novo da mesma classe.
// No fim de semana a classe inteira fica parada junto, então nada some por isso.
export function freshSymbols<T extends { symbol: string; updatedAt: Date }>(rows: T[]) {
  const newest = new Map<AssetClass, number>();
  for (const r of rows) {
    const c = assetMeta(r.symbol).cls;
    newest.set(c, Math.max(newest.get(c) ?? 0, r.updatedAt.getTime()));
  }
  return rows.filter((r) => r.updatedAt.getTime() >= (newest.get(assetMeta(r.symbol).cls) ?? 0) - 30 * 3_600_000);
}

export const pick = (t: { pt: string; en?: string | null; es?: string | null }, locale: string) =>
  (locale === "en" ? t.en : locale === "es" ? t.es : t.pt) || null;

// Cores e símbolo de cada viés (texto sempre junto, nunca só a cor) e formato de preço com as casas do ativo.
export const BIAS_STYLE: Record<BiasKind, string> = {
  buy: "border-brand-accent/40 bg-brand-accent/10 text-brand-accent",
  sell: "border-red-400/40 bg-red-400/10 text-red-300",
  both: "border-amber-300/40 bg-amber-300/10 text-amber-200",
  none: "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim",
};
export const BIAS_ICON: Record<BiasKind, string> = { buy: "▲", sell: "▼", both: "⇅", none: "■" };

export function priceFmt(locale: string, digits: number) {
  const d = Math.min(Math.max(digits, 0), 5);
  return new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
}
