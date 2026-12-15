// Ferramentas públicas pro trader. href = null → ainda não existe (aparece como "em breve", sem link).
// Calendário econômico: o feed do ForexFactory/faireconomy proíbe republicar (forexfactory.com/notices) - desde 2026-11-29 a página usa
// o widget gratuito da TradingView. Análise do dia e Notícias saem do trader sênior IA (src/lib/market-public.ts).
const TOOL_LIST = [
  { key: "calculators", href: "/tools/calculators" },
  { key: "sessions", href: "/tools/market-sessions" },
  { key: "quotes", href: "/tools/quotes" },
  { key: "calendar", href: "/tools/economic-calendar" },
  { key: "analysis", href: "/tools/ai-analysis" },
  { key: "news", href: "/news" },   // 2026-12-15: Ai X News (portal de notícias)
  { key: "markets", href: "/markets" },   // 2026-12-15: Ai X Markets
] as const;

export type ToolKey = (typeof TOOL_LIST)[number]["key"];
// href null = "em breve" (aparece sem link)
export const TOOLS: readonly { key: ToolKey; href: string | null }[] = TOOL_LIST;
export const LIVE_TOOL_PATHS = TOOLS.flatMap((t) => (t.href ? [t.href] : []));

// Página Calculadoras (desde 2026-11-27): cada calculadora tem a sua página, com abas pra trocar entre elas.
// A antiga /tools/lot-calculator redireciona pra /tools/calculators/lot.
export const CALCULATORS = [
  { key: "lot", href: "/tools/calculators/lot" },
  { key: "simple", href: "/tools/calculators/simple-interest" },
  { key: "compound", href: "/tools/calculators/compound-interest" },
  { key: "recovery", href: "/tools/calculators/loss-recovery" },
] as const;

export type CalculatorKey = (typeof CALCULATORS)[number]["key"];
