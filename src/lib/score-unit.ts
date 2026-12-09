// UNIDADE DO PLACAR DA SALA DE SINAIS (2026-12-09, pedido do Alesson: "mude pra R, mas crie no admin a opção de R, Pips, Pontos
// ou USD"). Padrão R. Escolha em Admin → Configurações → Ai X Signals (setting signals_unit). Vale pra Sala de Sinais, telão da Sala
// de Operações, Home e página pública de Sinais.
//   r    = resultado em vezes o risco do sinal (pips do resultado ÷ pips do stop) - compara ouro, moeda, índice e cripto de forma justa
//   pips = como era (pip de cada ativo)
//   pts  = pontos do preço (moedas, ouro e prata: 1 pip = 10 pontos; o resto: 1 pip = 1 ponto)
//   usd  = dinheiro com risco fixo de US$100 por sinal (= R x 100, igual à conta da casa: US$10 mil com 1% de risco)
export type ScoreUnit = "r" | "pips" | "pts" | "usd";
export const SCORE_UNITS: ScoreUnit[] = ["r", "pips", "pts", "usd"];
export const USD_PER_R = 100;

const FX = /^(EUR|GBP|AUD|NZD|USD|CAD|CHF|JPY){2}$/;
export function ptsPerPip(symbol: string) {
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return FX.test(s.slice(0, 6)) || s.startsWith("XAU") || s.startsWith("XAG") ? 10 : 1;
}

type SigLike = { symbol: string; entry: string | number; sl: string | number; pip: string | number };
export function riskPips(s: SigLike) {
  const pip = Number(s.pip);
  return pip > 0 ? Math.abs(Number(s.entry) - Number(s.sl)) / pip : 0;
}
// converte um resultado em pips do sinal pra unidade escolhida
export function fromPips(pips: number, s: SigLike, unit: ScoreUnit) {
  if (unit === "pips") return pips;
  if (unit === "pts") return pips * ptsPerPip(s.symbol);
  const rp = riskPips(s);
  const r = rp > 0 ? pips / rp : 0;
  return unit === "usd" ? r * USD_PER_R : r;
}

export function fmtScore(v: number, unit: ScoreUnit, locale = "pt", signed = true) {
  const sign = signed ? (v > 0 ? "+" : v < 0 ? "-" : "") : v < 0 ? "-" : "";
  const a = Math.abs(v);
  const nf = (d: number) => a.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  if (unit === "r") return `${sign}${nf(1)}R`;
  if (unit === "usd") return `${sign}$${nf(2)}`;
  if (unit === "pts") return `${sign}${nf(0)} pts`;
  return `${sign}${nf(0)} pips`;
}
// só o sufixo (pra telas que mostram o número grande e a unidade menor ao lado)
export const unitSuffix = (unit: ScoreUnit) => (unit === "r" ? "R" : unit === "usd" ? "USD" : unit === "pts" ? "pts" : "pips");
