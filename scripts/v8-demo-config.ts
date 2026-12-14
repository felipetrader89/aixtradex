// 2026-12-14 (Alesson, versão final v8): monta a configuração das 3 demos dele com as estratégias aprovadas (banco v8), divididas por
// perfil, lote mínimo fixo (0,01 - o robô sobe pro mínimo da corretora), sem meta/limite do dia, sem filtro de notícia (igual ao
// laboratório) e até 300 posições. Regra do Alesson: mesma família no mesmo par na mesma conta -> fica só a melhor (R/mês do laboratório).
// Uso (local): npx tsx scripts/v8-demo-config.ts > v8-demos.json
import { readFileSync } from "node:fs";
import { STRATEGY_BANK, bankParams } from "../src/lib/strategy-bank";

const SEL = "C:\\Users\\Alves Veloso Family\\aix-lab\\v8\\selected.json";
const sel = JSON.parse(readFileSync(SEL, "utf8")) as Record<string, { card: string; sel: Record<string, { rpm: number }> }>;
const rpm = (cardKey: string, sym: string) => {
  const c = Object.values(sel).find((x) => x.card === cardKey);
  return c?.sel[sym]?.rpm ?? 0;
};

const ACCOUNTS: Record<string, { broker: "fp" | "exness"; cards: string[] }> = {
  "4962145": { broker: "fp", cards: ["impulse-trend", "fimathe", "open-london", "turtle", "ma-cross", "ichimoku", "bollinger-squeeze", "lta-ltb", "fibonacci-retracao", "gold-pdhl", "zone-breakout", "orb-nova-york", "smart-money-ict", "asian-range"] },
  "74033338": { broker: "exness", cards: ["rsi-extreme-gold", "zone-reversal", "trend-pullback", "mesa-confluence", "swing-h1", "bollinger", "liquidity-sweep", "cycles-squeeze", "macd", "sinais-fimathe", "sinais-tartaruga", "sinais-impulso", "london-breakout"] },
  "74034980": { broker: "exness", cards: ["index-scalper", "open-newyork", "sinais-abertura", "sinais-varredura", "crypto-momentum", "correlacao-pares", "grade-tendencia", "ima-topos-fundos", "estocastico-extremos", "fractais", "parabolico-sar", "buy-dips-index", "supply-demand"] },
};
const NAMES: Record<string, Record<string, string>> = { fp: { NAS100: "US100" }, exness: { NAS100: "USTEC", GER40: "DE30", XTIUSD: "USOIL" } };
// famílias que não operam o mesmo par na mesma conta (travas aprovadas pelo Alesson)
const FAMILIES: string[][] = [
  ["ma-cross", "macd", "fractais", "parabolico-sar"],
  ["bollinger-squeeze", "cycles-squeeze"],
  ["rsi-extreme-gold", "estocastico-extremos"],
  ["open-newyork", "orb-nova-york"],
  ["turtle", "sinais-tartaruga", "fractais"],
  ["fimathe", "sinais-fimathe"],
  ["impulse-trend", "sinais-impulso"],
  ["liquidity-sweep", "sinais-varredura", "gold-pdhl", "smart-money-ict"],
  ["open-london", "sinais-abertura", "london-breakout"],
];

const out: Record<string, unknown> = {};
for (const [login, acc] of Object.entries(ACCOUNTS)) {
  const strategies = acc.cards.map((c) => {
    const s = STRATEGY_BANK.find((b) => b.id === `v8-${c}`);
    if (!s) throw new Error(`sem estratégia v8 ${c}`);
    return { card: c, s, syms: [...s.symbols] };
  });
  // mesma família no mesmo par: fica a de maior R/mês do laboratório
  for (const fam of FAMILIES) {
    const inAcc = strategies.filter((x) => fam.includes(x.card));
    if (inAcc.length < 2) continue;
    const all = new Set(inAcc.flatMap((x) => x.syms));
    for (const sym of all) {
      const holders = inAcc.filter((x) => x.syms.includes(sym));
      if (holders.length < 2) continue;
      const best = holders.reduce((a, b) => (rpm(b.card, sym) > rpm(a.card, sym) ? b : a));
      for (const h of holders) if (h !== best) h.syms = h.syms.filter((x) => x !== sym);
      console.error(`[${login}] ${sym}: família ${fam.join("/")} -> fica ${best.card}`);
    }
  }
  const key = (sym: string) => NAMES[acc.broker][sym] ?? sym;
  const pairsOf = (st: (typeof strategies)[number]) =>
    Object.fromEntries(st.syms.map((sym) => [key(sym), { ...bankParams(st.s, sym), riskProfile: "moderate", fixedLot: 0.01, goalPct: 0, lossPct: 0 }]));
  const at = new Date().toISOString();
  const [first, ...rest] = strategies;
  const slots: Record<string, unknown> = {};
  const slotSince: Record<string, string> = { "1": at };
  rest.forEach((st, i) => {
    const k = String(i + 2);
    slots[k] = { name: st.s.name.pt.slice(0, 40), strategyId: null, symbols: st.syms.map(key), pairs: pairsOf(st) };
    slotSince[k] = at;
  });
  out[login] = {
    symbols: first.syms.map(key),
    pairs: pairsOf(first),
    name1: first.s.name.pt.slice(0, 40),
    slots,
    slotSince,
    maxPositions: 300,
    ddPct: 0,
    dailyGoalPct: 0,
    dailyLossPct: 0,
    startHour: 0,
    endHour: 24,
    days: [0, 1, 2, 3, 4, 5, 6],
    newsFilter: false,
    newsMedium: false,
    newsBefore: 30,
    newsAfter: 30,
    newsClose: 0,
    admin: true,
  };
  console.error(`[${login}] ${strategies.length} estratégias, ${strategies.reduce((n, x) => n + x.syms.length, 0)} pares`);
}
console.log(JSON.stringify(out));
