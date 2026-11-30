// Leitura técnica da Mesa Pro (painel do cliente). Só contas simples e transparentes em cima do que o robô manda:
// nada aqui é sinal de entrada, é o resumo do que o gráfico mostra agora. Funciona no servidor e no navegador.
import type { Bar, ProAsset } from "@/lib/market-assets";

export type Trend = "up" | "down" | "mixed" | "na";
export type RsiZone = "overbought" | "bullish" | "bearish" | "oversold" | "na";
export type AdxLevel = "flat" | "forming" | "strong" | "very" | "na";

// Tendência num tempo gráfico: preço acima da média 50 e a 50 acima da 200 = alta; o contrário = baixa; o resto = mista.
export function trendOf(price: number, ema50: number | null, ema200: number | null): Trend {
  if (ema50 == null || ema200 == null) return "na";
  if (price > ema50 && ema50 > ema200) return "up";
  if (price < ema50 && ema50 < ema200) return "down";
  return "mixed";
}

export function rsiZone(v: number | null): RsiZone {
  if (v == null) return "na";
  if (v >= 70) return "overbought";
  if (v <= 30) return "oversold";
  return v >= 50 ? "bullish" : "bearish";
}

export function adxLevel(v: number | null): AdxLevel {
  if (v == null) return "na";
  if (v < 20) return "flat";
  if (v < 25) return "forming";
  if (v < 40) return "strong";
  return "very";
}

// Tamanho do pip: forex de 5/3 casas = 10 pontos; o resto (ouro, índices, cripto) fica em preço.
export const pipSize = (a: Pick<ProAsset, "cls" | "digits">) => (a.cls === "fx" ? (a.digits === 3 || a.digits === 2 ? 0.01 : 0.0001) : null);

// Quanto o dia de hoje já andou (máxima - mínima da vela diária em formação) em relação ao movimento médio diário (ATR D1).
export function dayRangeUsed(a: ProAsset) {
  const today = a.bars.D1.at(-1);
  const atr = a.ind.atrd1;
  if (!today || !atr || atr <= 0) return null;
  return { range: today.h - today.l, pct: ((today.h - today.l) / atr) * 100 };
}

// Onde o preço está em relação à máxima/mínima de ontem e da semana passada.
export type Where = "abovePdh" | "belowPdl" | "insideDay" | "na";
export function whereVsYesterday(a: ProAsset): Where {
  const { pdh, pdl } = a.ind;
  if (pdh == null || pdl == null) return "na";
  if (a.price > pdh) return "abovePdh";
  if (a.price < pdl) return "belowPdl";
  return "insideDay";
}

// Posição na faixa da semana passada (0% = na mínima, 100% = na máxima; pode passar dos limites).
export function weekPosition(a: ProAsset) {
  const { pwh, pwl } = a.ind;
  if (pwh == null || pwl == null || pwh <= pwl) return null;
  return ((a.price - pwl) / (pwh - pwl)) * 100;
}

// Alinhamento dos tempos gráficos (D1, H4, H1): quantos estão em alta e quantos em baixa.
export function alignment(a: ProAsset) {
  const t = [
    trendOf(a.price, a.ind.ema50d1, a.ind.ema200d1),
    trendOf(a.price, a.ind.ema50h4, a.ind.ema200h4),
    trendOf(a.price, a.ind.ema50h1, a.ind.ema200h1),
  ];
  return { up: t.filter((x) => x === "up").length, down: t.filter((x) => x === "down").length, known: t.filter((x) => x !== "na").length };
}

// Suporte e resistência mais próximos do preço (dos níveis do trader sênior IA).
export function nearestLevels(a: ProAsset) {
  const b = a.bias;
  if (!b) return { support: null, resistance: null };
  const sup = b.supports.filter((v) => v < a.price).sort((x, y) => y - x)[0] ?? null;
  const res = b.resistances.filter((v) => v > a.price).sort((x, y) => x - y)[0] ?? null;
  return { support: sup, resistance: res };
}

// Média móvel exponencial das velas (pra linha do gráfico). null nas primeiras velas.
export function emaSeries(list: Bar[], period: number): (number | null)[] {
  if (list.length < period) return list.map(() => null);
  const k = 2 / (period + 1);
  let e = list.slice(0, period).reduce((s, b) => s + b.c, 0) / period;
  return list.map((b, i) => {
    if (i < period - 1) return null;
    if (i === period - 1) return e;
    e = b.c * k + e * (1 - k);
    return e;
  });
}
