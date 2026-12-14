import "server-only";
import { V8_BANK } from "@/lib/strategy-bank-v8";
import { currentRobotVersion } from "@/lib/robot-update";

// 2026-12-14 (v8): vitrine pública das estratégias aprovadas no laboratório (Home). Só nomes, família e números do
// laboratório - nada da receita (chaves do robô) sai daqui. A seção da Home só liga quando a versão ATUAL publicada do robô
// é a v8 (v7.9.22 ou mais nova): publicar a v8 com --current na sexta já mostra pra todos, sem outro deploy.

export type V8Family = "trend" | "breakout" | "reversal" | "liquidity" | "special";
const FAMILY: Record<string, V8Family> = {
  "impulse-trend": "trend", "trend-pullback": "trend", turtle: "trend", "ma-cross": "trend", ichimoku: "trend", macd: "trend",
  fractais: "trend", "parabolico-sar": "trend", "swing-h1": "trend", fimathe: "trend", "fibonacci-retracao": "trend", "lta-ltb": "trend",
  "grade-tendencia": "trend", "sinais-impulso": "trend", "sinais-tartaruga": "trend", "sinais-fimathe": "trend",
  "gold-pdhl": "breakout", "zone-breakout": "breakout", "open-london": "breakout", "open-newyork": "breakout", "london-breakout": "breakout",
  "orb-nova-york": "breakout", "sinais-abertura": "breakout", "cycles-squeeze": "breakout", "bollinger-squeeze": "breakout", "ima-topos-fundos": "breakout",
  "rsi-extreme-gold": "reversal", "zone-reversal": "reversal", bollinger: "reversal", "estocastico-extremos": "reversal",
  "mesa-confluence": "reversal", "buy-dips-index": "reversal",
  "liquidity-sweep": "liquidity", "sinais-varredura": "liquidity", "smart-money-ict": "liquidity", "supply-demand": "liquidity", "asian-range": "liquidity",
  "index-scalper": "special", "crypto-momentum": "special", "correlacao-pares": "special",
};
export const familyOf = (id: string): V8Family => FAMILY[id.replace(/^v8-/, "")] ?? "special";

export type V8PublicStrategy = {
  id: string;
  name: { pt: string; en: string; es: string };
  family: V8Family;
  assets: number;
  best: { sym: string; tf: string; rpm: number | null } | null;
};
export type V8Public = { live: boolean; total: number; assets: number; configs: number; strategies: V8PublicStrategy[] };

const parts = (v: string | null | undefined) => (v ? (v.match(/\d+/g) ?? []).map(Number) : []);
export function isV8Version(v: string | null | undefined) {
  const [a = 0, b = 0, c = 0] = parts(v);
  return a > 7 || (a === 7 && (b > 9 || (b === 9 && c >= 22)));
}

let memo: { at: number; live: boolean } | null = null;
export async function v8Live() {
  if (memo && Date.now() - memo.at < 60_000) return memo.live;
  const cur = await currentRobotVersion();
  const live = isV8Version(cur?.version);
  memo = { at: Date.now(), live };
  return live;
}

const ORDER: V8Family[] = ["trend", "breakout", "reversal", "liquidity", "special"];
export async function v8Public(): Promise<V8Public> {
  const strategies = V8_BANK.map((e) => ({
    id: e.id,
    name: e.name,
    family: familyOf(e.id),
    assets: Object.keys(e.perSymbol).length,
    best: e.stats?.best ? { sym: e.stats.best.sym, tf: e.stats.best.tf, rpm: e.stats.best.rpm } : null,
  })).sort((a, b) => ORDER.indexOf(a.family) - ORDER.indexOf(b.family) || (b.best?.rpm ?? 0) - (a.best?.rpm ?? 0));
  return {
    live: await v8Live(),
    total: V8_BANK.length,
    assets: new Set(V8_BANK.flatMap((e) => Object.keys(e.perSymbol))).size,
    configs: V8_BANK.reduce((n, e) => n + Object.keys(e.perSymbol).length, 0),
    strategies,
  };
}
