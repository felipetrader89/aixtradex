import { DEFAULT_PAIR, type PairParams } from "@/lib/robot-options";

// BANCO DE ESTRATÉGIAS (2026-12-01, pedido do Alesson pro lançamento): estratégias prontas, montadas só com os parâmetros que o robô
// já entende, pra o cliente aplicar com 1 toque na Estratégia 1, 2 ou 3 de uma conta. Cada uma diz como entra, o ponto fraco e
// como ele é tratado. O resultado ao vivo vem de TODAS as contas que usam a estratégia sem mudar (mesma "impressão digital" do
// ranking: os parâmetros sem o tamanho da posição) - as mais seguras sobem no ranking conforme os clientes usam.
// Status: "research" = aprovada na pesquisa (ajuste + prova em período que o ajuste não viu); "demo" = rodando nas contas demo da
// Ai X; "new" = estratégia conhecida do mercado, ainda sem histórico próprio. Saídas: no ouro em pips (1 pip = 0,01); nos outros
// pares 0 = automático (o robô ajusta pela volatilidade do par).

type L = { pt: string; en: string; es: string };
export type BankStatus = "research" | "demo" | "new";
export type BankRisk = "low" | "medium" | "high";
export type BankStrategy = {
  id: string;
  name: L;
  how: L; // como entra
  weak: L; // ponto fraco e como foi tratado
  proof?: L; // números da pesquisa/demos
  status: BankStatus;
  risk: BankRisk;
  symbols: string[]; // pares indicados
  tf: string; // tempo gráfico principal (texto)
  base: Partial<PairParams>;
  gold?: Partial<PairParams>; // saídas no ouro (pips de 0,01)
  other?: Partial<PairParams>; // saídas nos outros pares
};

const trail = (start: number, dist: number, step: number): Partial<PairParams> => ({
  exitUnit: "pips",
  mgmtUnit: "pips",
  trailing: true,
  trailStart: start,
  trailDistance: dist,
  trailStep: step,
  breakEven: false,
});
const AUTO_EXITS: Partial<PairParams> = { ...trail(0, 0, 0), profitClose: true, profitPips: 0, lossClose: true, lossPips: 0 };

export const STRATEGY_BANK: BankStrategy[] = [
  {
    id: "impulse-trend",
    name: { pt: "Impulso a favor da tendência", en: "Trend impulse", es: "Impulso a favor de la tendencia" },
    how: {
      pt: "Só opera a favor da tendência forte (ADX do M15 acima de 25 e subindo) e entra quando o RSI do M5 mostra o empurrão de força. Volatilidade acima da média obrigatória e só na sessão de Nova York (9h-15h de Brasília). Sai pelo stop móvel: garante o custo e um pouco mais e vai seguindo o preço.",
      en: "Trades only with a strong trend (M15 ADX above 25 and rising) and enters when the M5 RSI shows the push of strength. Above-average volatility required and only in the New York session (12-18 UTC). Exits with the trailing stop: covers the cost plus a little and follows the price.",
      es: "Opera solo a favor de la tendencia fuerte (ADX de M15 sobre 25 y subiendo) y entra cuando el RSI de M5 muestra el empujón de fuerza. Volatilidad sobre la media obligatoria y solo en la sesión de Nueva York (12-18 UTC). Sale con el stop móvil: cubre el costo y un poco más y va siguiendo el precio.",
    },
    weak: {
      pt: "Ponto fraco: entrar no fim do movimento. Tratado com: tendência maior obrigatória, força acima da média e stop móvel curto, sem zero a zero.",
      en: "Weak point: entering at the end of the move. Handled with: mandatory higher-timeframe trend, above-average strength and a short trailing stop, no break-even.",
      es: "Punto débil: entrar al final del movimiento. Tratado con: tendencia mayor obligatoria, fuerza sobre la media y stop móvil corto, sin break-even.",
    },
    proof: {
      pt: "Pesquisa no ouro 2024-2026 (sessão de Nova York): 80% de acerto e fator de lucro 1,27 no ajuste e na prova.",
      en: "Gold research 2024-2026 (New York session): 80% win rate and profit factor 1.27 in both fitting and proof periods.",
      es: "Investigación en oro 2024-2026 (sesión de Nueva York): 80% de acierto y factor de ganancia 1,27 en ajuste y prueba.",
    },
    status: "research",
    risk: "medium",
    symbols: ["XAUUSD", "US30", "GBPUSD"],
    tf: "M5 + M15",
    base: { rsiZone: 2, rsiPeriod: 7, rsiTf: 5, breakout: true, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrTf: 5, atrPeriod: 14, atrBars: 200, atrMin: 1, atrMax: 3, zones: false, mesa: 0, htfRsi: 0, pairStartHour: 12, pairEndHour: 18 },
    gold: { ...trail(150, 100, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 750 },
    other: AUTO_EXITS,
  },
  {
    id: "rsi-extreme-gold",
    name: { pt: "Reversão RSI 85/15", en: "RSI 85/15 reversal", es: "Reversión RSI 85/15" },
    how: {
      pt: "Espera o RSI do M5 chegar no extremo (acima de 85 ou abaixo de 15) e entra na volta. Em tendência forte (ADX) só opera a favor dela.",
      en: "Waits for the M5 RSI to reach the extreme (above 85 or below 15) and enters on the turn. In a strong trend (ADX) it only trades with it.",
      es: "Espera que el RSI de M5 llegue al extremo (sobre 85 o bajo 15) y entra en la vuelta. En tendencia fuerte (ADX) solo opera a su favor.",
    },
    weak: {
      pt: "Ponto fraco: o preço continua esticando depois do extremo. Tratado com: ADX virando a direção em tendência forte e limite de perda por operação.",
      en: "Weak point: price keeps stretching after the extreme. Handled with: ADX switching to trend direction in strong trends and a per-trade loss limit.",
      es: "Punto débil: el precio sigue estirándose después del extremo. Tratado con: ADX que cambia a la dirección de la tendencia fuerte y límite de pérdida por operación.",
    },
    proof: { pt: "Rodando nas contas demo da Ai X.", en: "Running on Ai X demo accounts.", es: "Funcionando en las cuentas demo de Ai X." },
    status: "demo",
    risk: "medium",
    symbols: ["XAUUSD"],
    tf: "M5",
    base: { rsiZone: 7, rsiPeriod: 5, rsiTf: 5, breakout: false, pending: false, adx: true, adxTf: 5, adxPeriod: 14, adxLevel: 30, adxRising: true, atr: true, atrTf: 5, atrPeriod: 14, atrBars: 200, atrMin: 0.3, atrMax: 2, zones: false, mesa: 0 },
    gold: { ...trail(250, 50, 25), profitClose: true, profitPips: 250, lossClose: true, lossPips: 500 },
    other: AUTO_EXITS,
  },
  {
    id: "index-scalper",
    name: { pt: "Scalper de índice 50/50", en: "Index scalper 50/50", es: "Scalper de índice 50/50" },
    how: {
      pt: "RSI rápido (3) do M5 cruzando o meio. Filtros de volatilidade e de tendência. Feito pra índices como o US30, com alvos curtos.",
      en: "Fast RSI (3) on M5 crossing the middle. Volatility and trend filters. Made for indices like US30, with short targets.",
      es: "RSI rápido (3) de M5 cruzando el medio. Filtros de volatilidad y tendencia. Hecho para índices como el US30, con objetivos cortos.",
    },
    weak: {
      pt: "Ponto fraco: cada perda vale vários ganhos. Tratado com: meta do par baixa (para no dia depois de atingir) e operar só com força a favor.",
      en: "Weak point: each loss is worth several wins. Handled with: low pair goal (stops for the day once hit) and trading only with strength in favor.",
      es: "Punto débil: cada pérdida vale varias ganancias. Tratado con: meta del par baja (para en el día al alcanzarla) y operar solo con fuerza a favor.",
    },
    proof: { pt: "Demo FP (US30): 101 operações, 78-83% de acerto.", en: "FP demo (US30): 101 trades, 78-83% win rate.", es: "Demo FP (US30): 101 operaciones, 78-83% de acierto." },
    status: "demo",
    risk: "medium",
    symbols: ["US30"],
    tf: "M5",
    base: { rsiZone: 0, rsiPeriod: 3, rsiTf: 5, breakout: true, pending: false, adx: true, adxTf: 5, adxPeriod: 5, adxLevel: 20, adxRising: true, atr: true, atrTf: 5, atrPeriod: 5, atrBars: 200, atrMin: 0.1, atrMax: 1.4, zones: true, zonesMode: 2, mesa: 0 },
    other: AUTO_EXITS,
  },
  {
    id: "zone-reversal",
    name: { pt: "Reversão em suporte e resistência", en: "Support & resistance reversal", es: "Reversión en soporte y resistencia" },
    how: {
      pt: "Só opera quando o preço está num topo ou fundo importante (M15 até o semanal) e o RSI 70/30 confirma o exagero. Compra no fundo, vende no topo.",
      en: "Only trades when price is at a key top or bottom (M15 up to weekly) and RSI 70/30 confirms the stretch. Buys at the bottom, sells at the top.",
      es: "Solo opera cuando el precio está en un techo o piso importante (M15 hasta semanal) y el RSI 70/30 confirma el exceso. Compra en el piso, vende en el techo.",
    },
    weak: {
      pt: "Ponto fraco: o nível rompe. Tratado com: ADX (em tendência forte não opera contra) e perda curta.",
      en: "Weak point: the level breaks. Handled with: ADX (no counter-trend trades in strong trends) and a short loss limit.",
      es: "Punto débil: el nivel se rompe. Tratado con: ADX (no opera en contra en tendencia fuerte) y pérdida corta.",
    },
    status: "new",
    risk: "low",
    symbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY"],
    tf: "M5 + zonas M15-W1",
    base: { rsiZone: 4, rsiPeriod: 14, rsiTf: 5, breakout: false, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrMin: 0.2, atrMax: 2, zones: true, zonesMode: 2, zoneTfs: [15, 60, 240, 1440, 10080], zoneLines: [60, 240, 1440], zoneCandles: 20, mesa: 0 },
    gold: { ...trail(200, 80, 25), profitClose: true, profitPips: 400, lossClose: true, lossPips: 300 },
    other: AUTO_EXITS,
  },
  {
    id: "zone-breakout",
    name: { pt: "Rompimento com força", en: "Breakout with strength", es: "Ruptura con fuerza" },
    how: {
      pt: "Entra na direção do rompimento quando o RSI passa de 65/35 com ADX forte e subindo. Não abre contra um topo/fundo próximo.",
      en: "Enters in the breakout direction when RSI passes 65/35 with a strong, rising ADX. Won't open into a nearby top/bottom.",
      es: "Entra en la dirección de la ruptura cuando el RSI pasa 65/35 con ADX fuerte y subiendo. No abre contra un techo/piso cercano.",
    },
    weak: {
      pt: "Ponto fraco: rompimento falso. Tratado com: ADX subindo obrigatório, bloqueio contra a zona e stop móvel que protege cedo.",
      en: "Weak point: false breakouts. Handled with: mandatory rising ADX, zone blocking and a trailing stop that protects early.",
      es: "Punto débil: ruptura falsa. Tratado con: ADX subiendo obligatorio, bloqueo contra la zona y stop móvil que protege temprano.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "GBPUSD", "US30", "BTCUSD"],
    tf: "M15",
    base: { rsiZone: 3, rsiPeriod: 9, rsiTf: 15, breakout: true, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 30, adxRising: true, atr: true, atrMin: 0.5, atrMax: 3, zones: true, zonesMode: 1, zoneTfs: [60, 240, 1440], zoneLines: [240, 1440], mesa: 0 },
    gold: { ...trail(200, 100, 25), profitClose: false, profitPips: 0, lossClose: true, lossPips: 600 },
    other: AUTO_EXITS,
  },
  {
    id: "extreme-90",
    name: { pt: "Extremo 90/10 conservador", en: "Conservative 90/10 extreme", es: "Extremo 90/10 conservador" },
    how: {
      pt: "Poucas operações: só quando o RSI 14 do M5 passa de 90 ou 10 e o RSI do H1 também está esticado (75). Mercado calmo obrigatório.",
      en: "Few trades: only when the M5 RSI 14 passes 90 or 10 and the H1 RSI is also stretched (75). Calm market required.",
      es: "Pocas operaciones: solo cuando el RSI 14 de M5 pasa 90 o 10 y el RSI de H1 también está estirado (75). Mercado tranquilo obligatorio.",
    },
    weak: {
      pt: "Ponto fraco: notícia forte vira o extremo em tendência. Tratado com: volatilidade máxima 1,2x, confirmação no H1 e filtro de notícias da conta.",
      en: "Weak point: strong news turns the extreme into a trend. Handled with: max volatility 1.2x, H1 confirmation and the account news filter.",
      es: "Punto débil: una noticia fuerte convierte el extremo en tendencia. Tratado con: volatilidad máxima 1,2x, confirmación en H1 y filtro de noticias de la cuenta.",
    },
    status: "new",
    risk: "low",
    symbols: ["EURUSD", "AUDUSD", "USDCHF", "NZDUSD", "XAUUSD"],
    tf: "M5 + H1",
    base: { rsiZone: 8, rsiPeriod: 14, rsiTf: 5, breakout: false, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrMin: 0.1, atrMax: 1.2, zones: false, mesa: 0, htfRsi: 75 },
    gold: { ...trail(150, 60, 25), profitClose: true, profitPips: 300, lossClose: true, lossPips: 400 },
    other: AUTO_EXITS,
  },
  {
    id: "trend-pullback",
    name: { pt: "Recuo na tendência", en: "Trend pullback", es: "Retroceso en la tendencia" },
    how: {
      pt: "Com tendência forte no H1 (ADX 25+), compra os recuos da alta e vende os repiques da baixa quando o RSI do M15 chega em 35/65.",
      en: "With a strong H1 trend (ADX 25+), buys dips in uptrends and sells rallies in downtrends when the M15 RSI reaches 35/65.",
      es: "Con tendencia fuerte en H1 (ADX 25+), compra los retrocesos de la subida y vende los rebotes de la bajada cuando el RSI de M15 llega a 35/65.",
    },
    weak: {
      pt: "Ponto fraco: o recuo vira reversão. Tratado com: ADX do H1 subindo e só operar quando o RSI do tempo maior concorda.",
      en: "Weak point: the pullback becomes a reversal. Handled with: rising H1 ADX and trading only when the higher-timeframe RSI agrees.",
      es: "Punto débil: el retroceso se vuelve reversión. Tratado con: ADX de H1 subiendo y operar solo cuando el RSI del tiempo mayor coincide.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "USDJPY", "EURJPY", "US30"],
    tf: "M15 + H1",
    base: { rsiZone: 3, rsiPeriod: 7, rsiTf: 15, breakout: false, pending: false, adx: true, adxTf: 60, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrMin: 0.3, atrMax: 2.5, zones: true, zonesMode: 1, zoneTfs: [240, 1440], zoneLines: [240, 1440], mesa: 0 },
    gold: { ...trail(250, 100, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 700 },
    other: AUTO_EXITS,
  },
  {
    id: "mesa-confluence",
    name: { pt: "Confluências da Mesa de Análise", en: "Analysis Desk confluences", es: "Confluencias de la Mesa de Análisis" },
    how: {
      pt: "O RSI 70/30 só avisa. A ordem só abre quando a Mesa confirma: tendência, zona, vela, força, horário, espaço até o próximo nível (2x o stop) e o viés do dia da IA.",
      en: "RSI 70/30 only alerts. The order opens only when the Desk confirms: trend, zone, candle, strength, time, room to the next level (2x the stop) and the AI daily bias.",
      es: "El RSI 70/30 solo avisa. La orden abre solo cuando la Mesa confirma: tendencia, zona, vela, fuerza, horario, espacio hasta el próximo nivel (2x el stop) y el sesgo del día de la IA.",
    },
    weak: {
      pt: "Ponto fraco: opera pouco e pode perder movimentos rápidos. Tratado com: rigor equilibrado (não o máximo) e vale nos pares mais líquidos.",
      en: "Weak point: few trades and it can miss fast moves. Handled with: balanced strictness (not the maximum) on the most liquid pairs.",
      es: "Punto débil: opera poco y puede perder movimientos rápidos. Tratado con: rigor equilibrado (no el máximo) en los pares más líquidos.",
    },
    status: "new",
    risk: "low",
    symbols: ["XAUUSD", "EURUSD", "GBPUSD"],
    tf: "M5",
    base: { rsiZone: 4, rsiPeriod: 9, rsiTf: 5, breakout: false, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrMin: 0.2, atrMax: 2, zones: true, zonesMode: 1, mesa: 1, minRR: 2 },
    gold: { ...trail(200, 80, 25), profitClose: true, profitPips: 500, lossClose: true, lossPips: 300 },
    other: AUTO_EXITS,
  },
  {
    id: "swing-h1",
    name: { pt: "Swing H1", en: "H1 swing", es: "Swing H1" },
    how: {
      pt: "Operações mais longas: RSI 14 do H1 em 70/30 com zonas do H4 e do diário. Alvo maior e stop móvel largo.",
      en: "Longer trades: H1 RSI 14 at 70/30 with H4 and daily zones. Bigger target and a wide trailing stop.",
      es: "Operaciones más largas: RSI 14 de H1 en 70/30 con zonas de H4 y diario. Objetivo mayor y stop móvil amplio.",
    },
    weak: {
      pt: "Ponto fraco: fica mais tempo exposta (noite, notícias). Tratado com: zonas grandes, filtro de notícias e saída por tempo do robô.",
      en: "Weak point: longer exposure (overnight, news). Handled with: big zones, news filter and the robot's time exit.",
      es: "Punto débil: queda más tiempo expuesta (noche, noticias). Tratado con: zonas grandes, filtro de noticias y salida por tiempo del robot.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD"],
    tf: "H1",
    base: { rsiZone: 4, rsiPeriod: 14, rsiTf: 60, breakout: false, pending: false, adx: true, adxTf: 240, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrTf: 60, atrMin: 0.2, atrMax: 2.5, zones: true, zonesMode: 2, zoneTfs: [240, 1440, 10080], zoneLines: [240, 1440, 10080], mesa: 0 },
    gold: { ...trail(500, 200, 50), profitClose: true, profitPips: 1500, lossClose: true, lossPips: 1000 },
    other: AUTO_EXITS,
  },
  {
    id: "buy-dips-index",
    name: { pt: "Só compra nos índices", en: "Buy-only on indices", es: "Solo compra en índices" },
    how: {
      pt: "Índices americanos sobem no longo prazo: só compra, nos recuos do RSI do M15 (35) dentro de tendência de alta no H1.",
      en: "US indices rise over the long run: buy-only, on M15 RSI dips (35) inside an H1 uptrend.",
      es: "Los índices americanos suben a largo plazo: solo compra, en los retrocesos del RSI de M15 (35) dentro de tendencia alcista en H1.",
    },
    weak: {
      pt: "Ponto fraco: quedas fortes do mercado. Tratado com: ADX (em baixa forte não compra) e limite de perda do dia do par.",
      en: "Weak point: strong market drops. Handled with: ADX (no buying in strong downtrends) and the pair's daily loss limit.",
      es: "Punto débil: caídas fuertes del mercado. Tratado con: ADX (en bajada fuerte no compra) y límite de pérdida del día del par.",
    },
    status: "new",
    risk: "medium",
    symbols: ["US30", "US500", "USTEC"],
    tf: "M15 + H1",
    base: { direction: 1, rsiZone: 3, rsiPeriod: 7, rsiTf: 15, breakout: false, pending: false, adx: true, adxTf: 60, adxPeriod: 14, adxLevel: 25, adxRising: false, atr: true, atrMin: 0.2, atrMax: 2.5, zones: false, mesa: 0 },
    other: AUTO_EXITS,
  },
  {
    id: "crypto-momentum",
    name: { pt: "Momento cripto", en: "Crypto momentum", es: "Momento cripto" },
    how: {
      pt: "Rompimento no M15 com ADX forte, feito pro Bitcoin e cripto (opera também no fim de semana se a conta deixar).",
      en: "M15 breakout with strong ADX, made for Bitcoin and crypto (also trades on weekends if the account allows).",
      es: "Ruptura en M15 con ADX fuerte, hecho para Bitcoin y cripto (opera también el fin de semana si la cuenta lo permite).",
    },
    weak: {
      pt: "Ponto fraco: cripto tem saltos grandes. Tratado com: volatilidade máxima 2,5x, lote pelo risco e meta do par baixa.",
      en: "Weak point: crypto has big jumps. Handled with: max volatility 2.5x, risk-based lot and a low pair goal.",
      es: "Punto débil: cripto tiene saltos grandes. Tratado con: volatilidad máxima 2,5x, lote por riesgo y meta del par baja.",
    },
    status: "new",
    risk: "high",
    symbols: ["BTCUSD", "ETHUSD"],
    tf: "M15",
    base: { rsiZone: 3, rsiPeriod: 9, rsiTf: 15, breakout: true, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 30, adxRising: true, atr: true, atrMin: 0.5, atrMax: 2.5, zones: true, zonesMode: 1, zoneTfs: [60, 240, 1440], zoneLines: [240, 1440], mesa: 0 },
    other: AUTO_EXITS,
  },
];

// Parâmetros completos da estratégia pra um par (sem o tamanho da posição, que continua o da conta).
export function bankParams(s: BankStrategy, symbol: string): PairParams {
  const exits = symbol === "XAUUSD" ? (s.gold ?? s.other ?? {}) : (s.other ?? {});
  // v7.9.8: todas com disjuntor (3 perdas seguidas = pausa de 2 h no par); a estratégia pode trocar
  return { ...DEFAULT_PAIR, zoneTfs: [...DEFAULT_PAIR.zoneTfs], zoneLines: [...DEFAULT_PAIR.zoneLines], circuitLosses: 3, circuitMinutes: 120, ...s.base, ...exits };
}

export const bankText = (l: L, locale: string) => (locale === "en" || locale === "es" || locale === "pt" ? l[locale] : l.en);
// Meta do dia de cada par pela filosofia da Ai X (0,5% a 1% por par, poucas operações mais certeiras).
export const BANK_PAIR_GOAL = 1;
export const BANK_PAIR_LOSS = 2;
