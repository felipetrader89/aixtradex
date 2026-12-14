import { DEFAULT_PAIR, type PairParams } from "@/lib/robot-options";
import { V8_BANK } from "@/lib/strategy-bank-v8";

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
  minRobot?: [number, number, number]; // robô mínimo (motores de entrada = v7.9.9); conta com robô mais velho não aplica
  featured?: boolean; // 2026-12-11: DESTAQUE (aprovada no teste com dados que o ajuste não viu) - aparece primeiro e com selo
  // v8 (2026-12-14, robô v7.9.22): configuração aprovada no laboratório POR ATIVO (receita da régua); substitui a estratégia antigas "replaces"
  perSymbol?: Record<string, Partial<PairParams>>;
  v8?: boolean;
  replaces?: string | null;
  room?: boolean; // regras da Sala de Sinais rodando no robô (demos)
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

// 2026-12-11 MESA DE ANÁLISE POR PADRÃO (pedido do Alesson + teste no laboratório, ouro 06/10-27/11, robô v7.9.16, RR mínimo 1,5):
// liga onde melhorou (rigoroso na maioria, equilibrado no Impulso) e fica desligada onde piorou (Fimathe e aberturas de Londres/NY).
// Resultado somado das 13 que operaram: desligada -12.547 / equilibrado -8.358 / rigoroso -5.951 (aix-lab/mesa/mesa_results.jsonl).
export const STRATEGY_BANK: BankStrategy[] = [
  {
    id: "impulse-trend",
    name: { pt: "Impulso a favor da tendência", en: "Trend impulse", es: "Impulso a favor de la tendencia" },
    how: {
      pt: "Só opera a favor da tendência forte (médias 50/200 e ADX do M15 acima de 25 e subindo) e entra quando uma vela forte do M5 (corpo de pelo menos 1 ATR, fechando na ponta) rompe as últimas 6 velas. Volatilidade acima da média obrigatória e só na sessão de Nova York (9h-15h de Brasília). Sai pelo stop móvel: garante o custo e um pouco mais e vai seguindo o preço.",
      en: "Trades only with a strong trend (M15 50/200 averages and ADX above 25 and rising) and enters when a strong M5 candle (body of at least 1 ATR, closing at the extreme) breaks the last 6 candles. Above-average volatility required and only in the New York session (12-18 UTC). Exits with the trailing stop: covers the cost plus a little and follows the price.",
      es: "Opera solo a favor de la tendencia fuerte (medias 50/200 y ADX de M15 sobre 25 y subiendo) y entra cuando una vela fuerte de M5 (cuerpo de al menos 1 ATR, cerrando en el extremo) rompe las últimas 6 velas. Volatilidad sobre la media obligatoria y solo en la sesión de Nueva York (12-18 UTC). Sale con el stop móvil: cubre el costo y un poco más y va siguiendo el precio.",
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
    base: { rsiZone: 2, rsiPeriod: 7, rsiTf: 5, breakout: true, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrTf: 5, atrPeriod: 14, atrBars: 200, atrMin: 1, atrMax: 3, zones: false, mesa: 1, htfRsi: 0, pairStartHour: 12, pairEndHour: 18, engine: 5, engineP1: 10, engineP2: 6 },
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
    base: { rsiZone: 7, rsiPeriod: 5, rsiTf: 5, breakout: false, pending: false, adx: true, adxTf: 5, adxPeriod: 14, adxLevel: 30, adxRising: true, atr: true, atrTf: 5, atrPeriod: 14, atrBars: 200, atrMin: 0.3, atrMax: 2, zones: false, mesa: 2 },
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
    base: { rsiZone: 4, rsiPeriod: 14, rsiTf: 5, breakout: false, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrMin: 0.2, atrMax: 2, zones: true, zonesMode: 2, zoneTfs: [15, 60, 240, 1440, 10080], zoneLines: [60, 240, 1440], zoneCandles: 20, mesa: 2 },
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
    base: { rsiZone: 3, rsiPeriod: 9, rsiTf: 15, breakout: true, pending: false, adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 30, adxRising: true, atr: true, atrMin: 0.5, atrMax: 3, zones: true, zonesMode: 1, zoneTfs: [60, 240, 1440], zoneLines: [240, 1440], mesa: 2 },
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
    base: { rsiZone: 3, rsiPeriod: 7, rsiTf: 15, breakout: false, pending: false, adx: true, adxTf: 60, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrMin: 0.3, atrMax: 2.5, zones: true, zonesMode: 1, zoneTfs: [240, 1440], zoneLines: [240, 1440], mesa: 2 },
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
    base: { rsiZone: 4, rsiPeriod: 14, rsiTf: 60, breakout: false, pending: false, adx: true, adxTf: 240, adxPeriod: 14, adxLevel: 25, adxRising: true, atr: true, atrTf: 60, atrMin: 0.2, atrMax: 2.5, zones: true, zonesMode: 2, zoneTfs: [240, 1440, 10080], zoneLines: [240, 1440, 10080], mesa: 2 },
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

const V799: [number, number, number] = [7, 9, 9];
const ENGINE_BASE: Partial<PairParams> = { adx: false, zones: false, mesa: 0, htfRsi: 0, pending: false, atr: true, atrMin: 0.1, atrMax: 3, breakout: false, rsiZone: 0 };
// 2026-12-02 (Alesson: estratégias usam os nossos filtros): motores de TENDÊNCIA só entram com força de tendência (ADX 14 do M15 >= 20).
// Reversão e compressão (Bollinger, ciclos, varredura) ficam sem ADX - o ADX baixo é justamente o momento delas - e com o ATR.
const TREND_ADX: Partial<PairParams> = { adx: true, adxTf: 15, adxPeriod: 14, adxLevel: 20, adxRising: false };

export const ENGINE_BANK: BankStrategy[] = [
  {
    id: "fimathe",
    name: { pt: "Fimathe - canal de referência", en: "Fimathe - reference channel", es: "Fimathe - canal de referencia" },
    how: {
      pt: "Método brasileiro de Marcelo Ferreira: o canal de referência é a máxima e a mínima das últimas 20 velas do M15. Quando o preço projeta 50% além do canal a favor da tendência do H1, entra. Sai pelo stop móvel.",
      en: "Brazilian method by Marcelo Ferreira: the reference channel is the high and low of the last 20 M15 candles. When price projects 50% beyond it with the H1 trend, it enters. Exits by trailing stop.",
      es: "Método brasileño de Marcelo Ferreira: el canal de referencia es el máximo y mínimo de las últimas 20 velas de M15. Cuando el precio proyecta 50% fuera del canal a favor de la tendencia de H1, entra. Sale por stop móvil.",
    },
    weak: {
      pt: "Ponto fraco: canal que rompe e volta (falso rompimento). Tratado com: entrada só na projeção de 50% (não no toque), tendência maior obrigatória e disjuntor.",
      en: "Weak point: channels that break and come back (false breakout). Handled with: entry only at the 50% projection (not the touch), mandatory higher trend and circuit breaker.",
      es: "Punto débil: canal que rompe y vuelve (falsa ruptura). Tratado con: entrada solo en la proyección de 50% (no en el toque), tendencia mayor obligatoria y disyuntor.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "US30", "EURUSD", "GBPUSD"],
    tf: "M15 + H1",
    base: { ...ENGINE_BASE, ...TREND_ADX, engine: 3, engineP1: 20, engineP2: 15, engineP3: 50 , mesa: 0},
    gold: { ...trail(200, 100, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 600 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "open-london",
    name: { pt: "Abertura de Londres", en: "London open breakout", es: "Apertura de Londres" },
    how: {
      pt: "Marca a faixa dos primeiros 30 minutos depois das 07h UTC (4h de Brasília) e entra no rompimento, só a favor da média de 200 do H1. Vale até 4 h depois da abertura.",
      en: "Marks the range of the first 30 minutes after 07:00 UTC and trades the breakout, only with the H1 200 EMA. Valid up to 4 h after the open.",
      es: "Marca el rango de los primeros 30 minutos después de las 07h UTC y entra en la ruptura, solo a favor de la media de 200 de H1. Vale hasta 4 h después de la apertura.",
    },
    weak: {
      pt: "Ponto fraco: dia sem direção, a faixa rompe dos dois lados. Tratado com: tendência do H1 obrigatória, um par só uma posição e disjuntor.",
      en: "Weak point: directionless days, the range breaks both ways. Handled with: mandatory H1 trend, one position per pair and circuit breaker.",
      es: "Punto débil: día sin dirección, el rango rompe a los dos lados. Tratado con: tendencia de H1 obligatoria, una posición por par y disyuntor.",
    },
    status: "new",
    risk: "medium",
    symbols: ["GBPUSD", "EURUSD", "XAUUSD", "EURJPY"],
    tf: "M5",
    base: { ...ENGINE_BASE, ...TREND_ADX, engine: 2, engineP1: 7, engineP2: 30, engineP3: 1 , mesa: 0},
    gold: { ...trail(150, 100, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 500 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "open-newyork",
    name: { pt: "Abertura de Nova York", en: "New York open breakout", es: "Apertura de Nueva York" },
    how: {
      pt: "Faixa dos primeiros 30 minutos depois das 13h UTC (10h de Brasília; em horário de inverno dos EUA, escolha 14h) e rompimento a favor da tendência. Feito pra índices americanos e ouro.",
      en: "Range of the first 30 minutes after 13:00 UTC (pick 14:00 in US winter time) and breakout with the trend. Made for US indices and gold.",
      es: "Rango de los primeros 30 minutos después de las 13h UTC (en horario de invierno de EE. UU., elige 14h) y ruptura a favor de la tendencia. Hecho para índices americanos y oro.",
    },
    weak: {
      pt: "Ponto fraco: notícia forte na abertura. Tratado com: filtro de notícias da conta, tendência do H1 e perda limitada.",
      en: "Weak point: strong news at the open. Handled with: the account news filter, H1 trend and a limited loss.",
      es: "Punto débil: noticia fuerte en la apertura. Tratado con: filtro de noticias de la cuenta, tendencia de H1 y pérdida limitada.",
    },
    status: "new",
    risk: "medium",
    symbols: ["US30", "US500", "USTEC", "XAUUSD"],
    tf: "M5",
    base: { ...ENGINE_BASE, ...TREND_ADX, engine: 2, engineP1: 13, engineP2: 30, engineP3: 1 , mesa: 0},
    gold: { ...trail(200, 100, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 600 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "cycles-squeeze",
    name: { pt: "Ciclos - compressão e expansão", en: "Cycles - squeeze and expansion", es: "Ciclos - compresión y expansión" },
    how: {
      pt: "O mercado vive em ciclos de calmaria e explosão. Quando a volatilidade do M15 fica abaixo de 60% da média por 8 velas, marca a caixa e entra no lado que romper.",
      en: "Markets live in cycles of calm and bursts. When M15 volatility stays below 60% of average for 8 candles, it marks the box and trades whichever side breaks.",
      es: "El mercado vive en ciclos de calma y explosión. Cuando la volatilidad de M15 queda bajo el 60% de la media por 8 velas, marca la caja y entra al lado que rompa.",
    },
    weak: {
      pt: "Ponto fraco: a primeira saída da caixa às vezes é falsa. Tratado com: precisa de várias velas comprimidas, stop móvel curto e disjuntor.",
      en: "Weak point: the first move out of the box is sometimes fake. Handled with: several squeezed candles required, a short trailing stop and circuit breaker.",
      es: "Punto débil: la primera salida de la caja a veces es falsa. Tratado con: varias velas comprimidas, stop móvil corto y disyuntor.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "GBPUSD", "USDJPY", "BTCUSD"],
    tf: "M15",
    base: { ...ENGINE_BASE, engine: 4, engineP1: 8, engineP2: 15, engineP3: 6 , mesa: 2},
    gold: { ...trail(150, 80, 25), profitClose: false, profitPips: 0, lossClose: true, lossPips: 400 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "turtle",
    name: { pt: "Tartaruga (Turtle Traders)", en: "Turtle Traders", es: "Tortuga (Turtle Traders)" },
    how: {
      pt: "O método dos Turtle Traders dos anos 80: compra quando o H1 fecha acima da máxima das últimas 20 velas e vende abaixo da mínima. Deixa o lucro correr com stop móvel largo.",
      en: "The 1980s Turtle Traders method: buys when H1 closes above the last 20 candles' high and sells below the low. Lets profit run with a wide trailing stop.",
      es: "El método de los Turtle Traders de los años 80: compra cuando H1 cierra sobre el máximo de las últimas 20 velas y vende bajo el mínimo. Deja correr la ganancia con stop móvil amplio.",
    },
    weak: {
      pt: "Ponto fraco: muitas perdas pequenas em mercado lateral. Tratado com: perda curta, disjuntor e ganhos grandes nas tendências que pagam as perdas.",
      en: "Weak point: many small losses in sideways markets. Handled with: short losses, circuit breaker and big trend wins that pay for them.",
      es: "Punto débil: muchas pérdidas pequeñas en mercado lateral. Tratado con: pérdida corta, disyuntor y grandes ganancias en tendencia que las pagan.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "US30", "BTCUSD", "USDJPY"],
    tf: "H1",
    base: { ...ENGINE_BASE, ...TREND_ADX, engine: 6, engineP1: 20, engineP2: 60 , mesa: 2},
    gold: { ...trail(400, 250, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 900 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "ma-cross",
    name: { pt: "Cruzamento de médias 9/21", en: "9/21 moving average cross", es: "Cruce de medias 9/21" },
    how: {
      pt: "A média de 9 cruza a de 21 no M15, só a favor da média de 200. Um dos métodos mais usados no mundo.",
      en: "The 9 EMA crosses the 21 on M15, only in the direction of the 200 EMA. One of the most used methods in the world.",
      es: "La media de 9 cruza la de 21 en M15, solo a favor de la media de 200. Uno de los métodos más usados del mundo.",
    },
    weak: {
      pt: "Ponto fraco: cruzamentos falsos em lateral. Tratado com: média de 200 como filtro, volatilidade mínima e disjuntor.",
      en: "Weak point: false crosses in ranges. Handled with: 200 EMA filter, minimum volatility and circuit breaker.",
      es: "Punto débil: cruces falsos en lateral. Tratado con: media de 200 como filtro, volatilidad mínima y disyuntor.",
    },
    status: "new",
    risk: "low",
    symbols: ["EURUSD", "GBPUSD", "XAUUSD", "AUDUSD"],
    tf: "M15",
    base: { ...ENGINE_BASE, ...TREND_ADX, engine: 7, engineP1: 9, engineP2: 21, engineP3: 15, atrMin: 0.5 , mesa: 2},
    gold: { ...trail(200, 100, 50), profitClose: false, profitPips: 0, lossClose: true, lossPips: 500 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "bollinger",
    name: { pt: "Bollinger - volta pra média", en: "Bollinger - back to the mean", es: "Bollinger - vuelta a la media" },
    how: {
      pt: "Quando uma vela do M15 fecha fora da banda de Bollinger e a seguinte volta pra dentro, entra na volta pra média. Melhor em mercado calmo.",
      en: "When an M15 candle closes outside the Bollinger band and the next one comes back inside, it trades the return to the mean. Best in calm markets.",
      es: "Cuando una vela de M15 cierra fuera de la banda de Bollinger y la siguiente vuelve adentro, entra en la vuelta a la media. Mejor en mercado tranquilo.",
    },
    weak: {
      pt: "Ponto fraco: tendência forte que caminha na banda. Tratado com: volatilidade máxima 1,3x (não opera em explosão), alvo curto e disjuntor.",
      en: "Weak point: strong trends that walk the band. Handled with: max volatility 1.3x (no trading in bursts), short target and circuit breaker.",
      es: "Punto débil: tendencia fuerte que camina sobre la banda. Tratado con: volatilidad máxima 1,3x, objetivo corto y disyuntor.",
    },
    status: "new",
    risk: "low",
    symbols: ["EURUSD", "AUDUSD", "USDCHF", "NZDUSD", "EURJPY"],
    tf: "M15",
    base: { ...ENGINE_BASE, engine: 8, engineP1: 20, engineP2: 20, engineP3: 15, atrMax: 1.3 },
    gold: { ...trail(150, 60, 25), profitClose: true, profitPips: 300, lossClose: true, lossPips: 400 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
  {
    id: "liquidity-sweep",
    name: { pt: "Varredura de liquidez (máxima/mínima de ontem)", en: "Liquidity sweep (yesterday's high/low)", es: "Barrido de liquidez (máximo/mínimo de ayer)" },
    how: {
      pt: "Conceito dos grandes players (Smart Money): o preço passa da máxima ou mínima de ontem pra pegar os stops e volta. Quando a vela do M15 fecha de volta, entra na reversão.",
      en: "Smart Money concept: price runs past yesterday's high or low to take the stops and comes back. When the M15 candle closes back inside, it trades the reversal.",
      es: "Concepto Smart Money: el precio supera el máximo o mínimo de ayer para tomar los stops y vuelve. Cuando la vela de M15 cierra de vuelta, entra en la reversión.",
    },
    weak: {
      pt: "Ponto fraco: às vezes não é varredura, é rompimento de verdade. Tratado com: confirmação pelo fechamento da vela, perda curta e disjuntor.",
      en: "Weak point: sometimes it is not a sweep but a real breakout. Handled with: candle-close confirmation, short loss and circuit breaker.",
      es: "Punto débil: a veces no es barrido sino ruptura real. Tratado con: confirmación por cierre de vela, pérdida corta y disyuntor.",
    },
    status: "new",
    risk: "medium",
    symbols: ["XAUUSD", "EURUSD", "GBPUSD", "US30"],
    tf: "M15 + D1",
    base: { ...ENGINE_BASE, engine: 9, engineP2: 15 , mesa: 2},
    gold: { ...trail(200, 100, 50), profitClose: true, profitPips: 800, lossClose: true, lossPips: 400 },
    other: AUTO_EXITS,
    minRobot: V799,
  },
];
STRATEGY_BANK.push(...ENGINE_BANK);
// 2026-12-11 (Alesson: "a estratégia do topo tem que estar rodando, já com o ativo em que deu resultado"): DESTAQUE no ouro.
// 2026-12-11 tarde: o teste preciso no MT4 (ago-set/2026) mostrou o stop fixo de US$12 sendo pego em recuos de 13-14 que depois
// iam ao alvo (ATR diário ~100). Agora o stop é 15% do ATR do D1 (engineP2 = 15, robô v7.9.18), alvo = metade, móvel em meio alvo:
// laboratório M1 com custo 2024 53 op 67,9% +4,8R | 2025 37 op 81,1% +3,0R | 2026 44 op 84,1% +5,9R (pdhl_signal.py).
// Teste no laboratório (M1 do ouro, com custo, 7-17 UTC, a favor da tendência do D1, stop fixo US$12 / alvo US$6, stop móvel em
// meio alvo): 2024 57 op 75,4% +2,2R | 2025 37 op 81,1% +1,6R | 2026 44 op 77,3% +5,9R; no máximo 3 perdas seguidas.
// Stop fixo calibrado pro ouro de 2026 (ATR diário ~US$100) - revisar todo mês junto com a volatilidade.
STRATEGY_BANK.unshift({
  id: "gold-pdhl",
  name: { pt: "Ouro: retração na máxima/mínima de ontem", en: "Gold: pullback at yesterday's high/low", es: "Oro: retroceso en el máximo/mínimo de ayer" },
  how: {
    pt: "Com o dia (D1) em baixa, vende quando o ouro toca a máxima de ontem; em alta, compra quando toca a mínima de ontem. Só das 7h às 17h UTC (Londres e Nova York), um sinal por dia. Stop = 15% da volatilidade do dia (ATR diário; em 2026 cerca de US$15 por 0,01), alvo = metade do stop e stop móvel que arma em meio alvo (vai pra entrada e segue o preço).",
    en: "With the day (D1) in a downtrend it sells when gold touches yesterday's high; in an uptrend it buys when it touches yesterday's low. Only 7-17 UTC (London and New York), one signal a day. Stop = 15% of the daily volatility (daily ATR; about US$15 per 0.01 in 2026), target = half the stop and a trailing stop that arms at half target (moves to entry and follows price).",
    es: "Con el día (D1) bajista vende cuando el oro toca el máximo de ayer; alcista, compra cuando toca el mínimo de ayer. Solo de 7 a 17 UTC (Londres y Nueva York), una señal por día. Stop = 15% de la volatilidad del día (ATR diario; unos US$15 por 0,01 en 2026), objetivo = mitad del stop y stop móvil que se arma a mitad del objetivo (va a la entrada y sigue el precio).",
  },
  weak: {
    pt: "Ponto fraco: opera pouco (cerca de 4 vezes por mês) e um rompimento forte da máxima/mínima vira stop. Tratado com: só a favor da tendência, horário de liquidez, stop móvel em meio alvo e disjuntor.",
    en: "Weak point: it trades little (about 4 times a month) and a strong breakout of the high/low becomes a stop. Handled with: only with the trend, liquid hours, trailing at half target and circuit breaker.",
    es: "Punto débil: opera poco (unas 4 veces al mes) y una ruptura fuerte del máximo/mínimo se vuelve stop. Tratado con: solo a favor de la tendencia, horario de liquidez, stop móvil a mitad del objetivo y disyuntor.",
  },
  proof: {
    pt: "Teste 2024-2026 no ouro (velas de 1 minuto, com custo): 68% a 84% de acerto em cada ano, positivo nos 3 anos.",
    en: "2024-2026 gold test (1-minute candles, with costs): 68% to 84% win rate each year, positive in all 3 years.",
    es: "Prueba 2024-2026 en el oro (velas de 1 minuto, con costos): 68% a 84% de acierto cada año, positivo en los 3 años.",
  },
  status: "research",
  risk: "low",
  symbols: ["XAUUSD"],
  tf: "D1 + horário 7-17 UTC",
  base: { ...ENGINE_BASE, atr: false, engine: 10, engineP1: 50, engineP2: 15, pairStartHour: 7, pairEndHour: 17, mesa: 0 },
  gold: { ...trail(300, 300, 30), profitClose: true, profitPips: 600, lossClose: true, lossPips: 1200 },
  minRobot: [7, 9, 18],
  featured: true,
});

// v8: as estratégias aprovadas do Ai X Cortex (lib/strategy-bank-v8.ts, gerado do laboratório) entram no banco. Só aparecem pra conta
// com robô v7.9.22+ (minRobot); nessa conta as antigas que elas substituem (e o Extremo 90, reprovado) saem da lista.
const V8_MIN: [number, number, number] = [7, 9, 22];
// tudo que a régua não usa fica desligado: só o motor, os filtros e a saída da receita decidem (igual ao laboratório)
const V8_BASE: Partial<PairParams> = {
  adx: false, zones: false, mesa: 0, htfRsi: 0, pending: false, atr: false, breakEven: false, trailing: false, profitClose: false, lossClose: false,
  recovery: false, breakout: false, rsiZone: 0, circuitLosses: 0, volStop: 0, adxMin: 0, engineP1: 0, engineP2: 0, engineP3: 0,
};
for (const v of V8_BANK)
  STRATEGY_BANK.push({
    id: v.id,
    name: v.name,
    how: v.how,
    weak: v.weak,
    proof: v.proof,
    status: "research",
    risk: "medium",
    symbols: Object.keys(v.perSymbol),
    tf: "M1-H1",
    base: {},
    perSymbol: v.perSymbol,
    minRobot: V8_MIN,
    v8: true,
    replaces: v.replaces,
    room: v.room,
  });
const REPLACED = new Set([...V8_BANK.map((v) => v.replaces).filter(Boolean), "extreme-90"] as string[]);
/** lista do banco pra uma conta: robô v8 vê as v8 (e não as antigas substituídas); robô antigo vê só as antigas */
export function bankForRobot(isV8: boolean) {
  return STRATEGY_BANK.filter((s) => (s.v8 ? isV8 : !(isV8 && REPLACED.has(s.id))));
}
// v8: os ativos do laboratório têm nomes diferentes em cada corretora (Nasdaq = NAS100/US100/USTEC, DAX = GER40/DE40/DE30...).
// Listar: nome do laboratório -> o nome que a corretora da conta usa; aplicar: nome da corretora -> a configuração aprovada.
const LAB_ALIASES: Record<string, string[]> = {
  NAS100: ["NAS100", "US100", "USTEC", "NDX100", "USTECH", "NQ100"],
  GER40: ["GER40", "DE40", "DE30", "GER30", "DAX40"],
  XTIUSD: ["XTIUSD", "USOIL", "WTI", "USOUSD", "CL-OIL"],
  US500: ["US500", "SPX500", "SP500"],
  US30: ["US30", "DJ30", "WS30"],
  BTCUSD: ["BTCUSD"],
  ETHUSD: ["ETHUSD"],
};
export const labSymOf = (key: string) => {
  for (const [lab, al] of Object.entries(LAB_ALIASES)) if (al.includes(key)) return lab;
  return key;
};
/** nome do ativo na corretora da conta (null = a corretora não tem) */
export const toBrokerKey = (sym: string, allowed: Set<string>) => {
  const lab = labSymOf(sym);
  return [sym, lab, ...(LAB_ALIASES[lab] ?? [])].find((k) => allowed.has(k)) ?? null;
};
/** ativos da estratégia que a corretora da conta tem, já com o nome dela */
export function bankBrokerSymbols(s: BankStrategy, allowed: Set<string>) {
  return [...new Set(s.symbols.map((x) => toBrokerKey(x, allowed)).filter((x): x is string => !!x))];
}
const sortRecipe = (r: Record<string, number> | undefined) => JSON.stringify(Object.keys(r ?? {}).sort().map((k) => [k, r![k]]));

// Parâmetros completos da estratégia pra um par (sem o tamanho da posição, que continua o da conta).
export function bankParams(s: BankStrategy, symbol: string): PairParams {
  if (s.perSymbol) {
    const one = s.perSymbol[symbol] ?? s.perSymbol[labSymOf(symbol)];
    // ativo sem configuração aprovada: motor v8 sem receita = o robô não abre nada nele (nunca cai no RSI padrão)
    if (!one) return { ...DEFAULT_PAIR, zoneTfs: [...DEFAULT_PAIR.zoneTfs], zoneLines: [...DEFAULT_PAIR.zoneLines], ...V8_BASE, engine: 20, recipe: {} };
    return { ...DEFAULT_PAIR, zoneTfs: [...DEFAULT_PAIR.zoneTfs], zoneLines: [...DEFAULT_PAIR.zoneLines], ...V8_BASE, ...one, recipe: { ...(one.recipe ?? {}) } };
  }
  const exits = symbol === "XAUUSD" ? (s.gold ?? s.other ?? {}) : (s.other ?? {});
  // v7.9.8: todas com disjuntor (3 perdas seguidas = pausa de 2 h no par); a estratégia pode trocar
  return { ...DEFAULT_PAIR, zoneTfs: [...DEFAULT_PAIR.zoneTfs], zoneLines: [...DEFAULT_PAIR.zoneLines], circuitLosses: 3, circuitMinutes: 120, ...s.base, ...exits };
}

// 2026-12-03: o par roda a estratégia pronta quando os ajustes dele são os dela (o tamanho da posição e a meta/limite do par
// não entram na comparação). Usado no Ai X Estratégias ("ativa agora") e no nome da estratégia que vai pro painel do robô.
export function bankMatchesPair(s: BankStrategy, symbol: string, mine: PairParams | undefined) {
  if (!mine) return false;
  if (s.perSymbol) {
    const want = s.perSymbol[symbol] ?? s.perSymbol[labSymOf(symbol)];
    return !!want && mine.engine === want.engine && sortRecipe(mine.recipe) === sortRecipe(want.recipe);
  }
  const want = bankParams(s, symbol) as unknown as Record<string, unknown>;
  // 2026-12-11: Mesa e risco/retorno mínimo não entram na comparação (o padrão mudou pelo teste da Mesa e o cliente pode ajustar)
  const keys = Object.keys({ ...s.base, ...(symbol === "XAUUSD" ? (s.gold ?? s.other ?? {}) : (s.other ?? {})) }).filter((k) => k !== "mesa" && k !== "minRR");
  const m = mine as unknown as Record<string, unknown>;
  return keys.length > 0 && keys.every((k) => JSON.stringify(m[k]) === JSON.stringify(want[k]));
}
// 2026-12-10 (Alesson: "isso é o coração do negócio"): estratégia do Ai X Estratégias -> vaga onde ela já está ativa na conta
// (pelo nome salvo da vaga, em qualquer idioma, ou pelos ajustes dos pares). Usado no Assistente (marca "Já adicionada") e no
// servidor (não deixa ativar a mesma estratégia em duas vagas).
export function bankSlotsOf(cfg: {
  symbols: string[];
  pairs: Record<string, PairParams>;
  name1?: string | null;
  slots?: Partial<Record<string, { name?: string | null; symbols: string[]; pairs: Record<string, PairParams> }>>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  const tabs = [
    { slot: "1", symbols: cfg.symbols, pairs: cfg.pairs, name: cfg.name1 },
    ...Object.entries(cfg.slots ?? {}).map(([k, v]) => ({ slot: k, symbols: v?.symbols ?? [], pairs: v?.pairs ?? {}, name: v?.name })),
  ];
  for (const tb of tabs) {
    if (!tb.symbols.length) continue;
    const nm = (tb.name ?? "").trim().toLowerCase();
    const preset = STRATEGY_BANK.find((b) => nm && [b.name.pt, b.name.en, b.name.es].some((x) => x.toLowerCase() === nm)) ?? slotBankMatch(tb.symbols, tb.pairs);
    if (preset && !out[preset.id]) out[preset.id] = tb.slot;
  }
  return out;
}

export function slotBankMatch(symbols: string[], pairs: Record<string, PairParams>) {
  return STRATEGY_BANK.find((s) => symbols.some((sym) => bankMatchesPair(s, sym, pairs[sym]))) ?? null;
}

export const bankText = (l: L, locale: string) => (locale === "en" || locale === "es" || locale === "pt" ? l[locale] : l.en);
// Meta do dia de cada par pela filosofia da Ai X (0,5% a 1% por par, poucas operações mais certeiras).
export const BANK_PAIR_GOAL = 1;
export const BANK_PAIR_LOSS = 2;
