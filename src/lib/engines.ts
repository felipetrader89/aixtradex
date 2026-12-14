// MOTORES DE ENTRADA (robô v7.9.9, 2026-12-01): o método que decide a direção da entrada em cada par. 0 = gatilho RSI de sempre.
// Os outros substituem o RSI e o ADX; zonas, Mesa, RSI do tempo maior, saídas, disjuntor, horário e risco continuam valendo.
// engineP1..3 = os ajustes do motor (chaves ep1..ep3 no robô). Ver ea/make_v799.py.

type L = { pt: string; en: string; es: string };
export type EngineOption = { v: number; label: L | string };
export type EngineParam = { key: "engineP1" | "engineP2" | "engineP3"; label: L; options: EngineOption[]; def: number };
// adminOnly (2026-12-11): motor em teste nas demos - o cliente não vê no Configurar robô até ser aprovado (robô v7.9.19+)
export type EngineDef = { id: number; name: L; desc: L; params: EngineParam[]; adminOnly?: boolean };

const tf = (list: number[]): EngineOption[] => list.map((m) => ({ v: m, label: m >= 60 ? `H${m / 60}` : `M${m}` }));
const TF_L: L = { pt: "Tempo gráfico", en: "Timeframe", es: "Temporalidad" };

export const ENGINES: EngineDef[] = [
  {
    id: 0,
    name: { pt: "RSI (gatilho de sempre)", en: "RSI (classic trigger)", es: "RSI (gatillo de siempre)" },
    desc: { pt: "Entrada pela zona do RSI, com ADX e zonas.", en: "Entry by the RSI zone, with ADX and zones.", es: "Entrada por la zona del RSI, con ADX y zonas." },
    params: [],
  },
  {
    id: 2,
    name: { pt: "Abertura das bolsas", en: "Market open breakout", es: "Apertura de las bolsas" },
    desc: {
      pt: "Marca a faixa dos primeiros minutos depois da abertura da bolsa e entra no rompimento dela (até 4 h depois).",
      en: "Marks the range of the first minutes after the exchange opens and trades its breakout (up to 4 h later).",
      es: "Marca el rango de los primeros minutos tras la apertura de la bolsa y entra en su ruptura (hasta 4 h después).",
    },
    params: [
      {
        key: "engineP1",
        label: { pt: "Bolsa (hora UTC)", en: "Exchange (UTC hour)", es: "Bolsa (hora UTC)" },
        options: [
          { v: 0, label: { pt: "Tóquio (00h UTC)", en: "Tokyo (00h UTC)", es: "Tokio (00h UTC)" } },
          { v: 7, label: { pt: "Londres (07h UTC)", en: "London (07h UTC)", es: "Londres (07h UTC)" } },
          { v: 8, label: { pt: "Frankfurt/Londres inverno (08h UTC)", en: "Frankfurt/London winter (08h UTC)", es: "Fráncfort/Londres invierno (08h UTC)" } },
          { v: 13, label: { pt: "Nova York (13h UTC)", en: "New York (13h UTC)", es: "Nueva York (13h UTC)" } },
          { v: 14, label: { pt: "Nova York inverno dos EUA (14h UTC)", en: "New York, US winter (14h UTC)", es: "Nueva York, invierno de EE. UU. (14h UTC)" } },
        ],
        def: 7,
      },
      { key: "engineP2", label: { pt: "Faixa dos primeiros", en: "Range of the first", es: "Rango de los primeros" }, options: [15, 30, 60].map((m) => ({ v: m, label: `${m} min` })), def: 30 },
      {
        key: "engineP3",
        label: { pt: "Só a favor da tendência (EMA 200 do H1)", en: "Only with the trend (H1 EMA 200)", es: "Solo a favor de la tendencia (EMA 200 de H1)" },
        options: [
          { v: 0, label: { pt: "Não", en: "No", es: "No" } },
          { v: 1, label: { pt: "Sim", en: "Yes", es: "Sí" } },
        ],
        def: 1,
      },
    ],
  },
  {
    id: 3,
    name: { pt: "Fimathe (canal de referência)", en: "Fimathe (reference channel)", es: "Fimathe (canal de referencia)" },
    desc: {
      pt: "Canal de referência = máxima e mínima das últimas velas. Entra quando o preço projeta além do canal, a favor da tendência do H1.",
      en: "Reference channel = high and low of the last candles. Enters when price projects beyond the channel, with the H1 trend.",
      es: "Canal de referencia = máximo y mínimo de las últimas velas. Entra cuando el precio proyecta fuera del canal, a favor de la tendencia de H1.",
    },
    params: [
      { key: "engineP1", label: { pt: "Velas do canal", en: "Channel candles", es: "Velas del canal" }, options: [10, 20, 30, 50].map((n) => ({ v: n, label: String(n) })), def: 20 },
      { key: "engineP2", label: TF_L, options: tf([5, 15, 30, 60]), def: 15 },
      { key: "engineP3", label: { pt: "Projeção de entrada", en: "Entry projection", es: "Proyección de entrada" }, options: [50, 100].map((n) => ({ v: n, label: `${n}%` })), def: 50 },
    ],
  },
  {
    id: 4,
    name: { pt: "Ciclos (compressão e expansão)", en: "Cycles (squeeze and expansion)", es: "Ciclos (compresión y expansión)" },
    desc: {
      pt: "O mercado alterna calmaria e explosão. Espera a volatilidade ficar bem abaixo da média por várias velas e entra no rompimento da caixa.",
      en: "Markets alternate calm and bursts. Waits for volatility to stay well below average for several candles and trades the box breakout.",
      es: "El mercado alterna calma y explosión. Espera que la volatilidad quede bien por debajo de la media varias velas y entra en la ruptura de la caja.",
    },
    params: [
      { key: "engineP1", label: { pt: "Velas comprimidas", en: "Squeezed candles", es: "Velas comprimidas" }, options: [5, 8, 12, 20].map((n) => ({ v: n, label: String(n) })), def: 8 },
      { key: "engineP2", label: TF_L, options: tf([5, 15, 30, 60]), def: 15 },
      { key: "engineP3", label: { pt: "Volatilidade abaixo de", en: "Volatility below", es: "Volatilidad bajo" }, options: [5, 6, 7, 8].map((n) => ({ v: n, label: `${n / 10}x` })), def: 6 },
    ],
  },
  {
    id: 5,
    name: { pt: "Impulso a favor da tendência", en: "Trend impulse", es: "Impulso a favor de la tendencia" },
    desc: {
      pt: "Tendência das médias 50/200 do M15 + vela forte do M5 que fecha na ponta e rompe as últimas velas (método aprovado na pesquisa 2024-2026).",
      en: "M15 50/200 EMA trend + a strong M5 candle closing at its end and breaking the last candles (method approved in the 2024-2026 research).",
      es: "Tendencia de las medias 50/200 de M15 + vela fuerte de M5 que cierra en el extremo y rompe las últimas velas (método aprobado en la investigación 2024-2026).",
    },
    params: [
      { key: "engineP1", label: { pt: "Força da vela (x ATR)", en: "Candle strength (x ATR)", es: "Fuerza de la vela (x ATR)" }, options: [8, 10, 15, 20].map((n) => ({ v: n, label: `${n / 10}x` })), def: 10 },
      { key: "engineP2", label: { pt: "Rompe as últimas", en: "Breaks the last", es: "Rompe las últimas" }, options: [3, 6, 12].map((n) => ({ v: n, label: String(n) })), def: 6 },
    ],
  },
  {
    id: 6,
    name: { pt: "Tartaruga (Donchian)", en: "Turtle (Donchian)", es: "Tortuga (Donchian)" },
    desc: {
      pt: "O clássico dos Turtle Traders: compra quando fecha acima da máxima das últimas N velas e vende abaixo da mínima.",
      en: "The Turtle Traders classic: buys when it closes above the last N candles' high and sells below the low.",
      es: "El clásico de los Turtle Traders: compra cuando cierra sobre el máximo de las últimas N velas y vende bajo el mínimo.",
    },
    params: [
      { key: "engineP1", label: { pt: "Velas", en: "Candles", es: "Velas" }, options: [20, 55].map((n) => ({ v: n, label: String(n) })), def: 20 },
      { key: "engineP2", label: TF_L, options: tf([15, 60, 240]), def: 60 },
    ],
  },
  {
    id: 7,
    name: { pt: "Cruzamento de médias", en: "Moving average cross", es: "Cruce de medias" },
    desc: {
      pt: "A média rápida cruza a lenta, só a favor da média de 200 do mesmo tempo gráfico.",
      en: "The fast average crosses the slow one, only in the direction of the 200 average on the same timeframe.",
      es: "La media rápida cruza la lenta, solo a favor de la media de 200 del mismo tiempo.",
    },
    params: [
      { key: "engineP1", label: { pt: "Média rápida", en: "Fast EMA", es: "Media rápida" }, options: [5, 9, 12, 20].map((n) => ({ v: n, label: `EMA ${n}` })), def: 9 },
      { key: "engineP2", label: { pt: "Média lenta", en: "Slow EMA", es: "Media lenta" }, options: [21, 26, 50].map((n) => ({ v: n, label: `EMA ${n}` })), def: 21 },
      { key: "engineP3", label: TF_L, options: tf([5, 15, 60]), def: 15 },
    ],
  },
  {
    id: 8,
    name: { pt: "Bandas de Bollinger", en: "Bollinger Bands", es: "Bandas de Bollinger" },
    desc: {
      pt: "Uma vela fecha fora da banda e a seguinte volta pra dentro: entra na volta pra média.",
      en: "A candle closes outside the band and the next one comes back inside: trades the move back to the mean.",
      es: "Una vela cierra fuera de la banda y la siguiente vuelve adentro: entra en la vuelta a la media.",
    },
    params: [
      { key: "engineP1", label: { pt: "Período", en: "Period", es: "Período" }, options: [20].map((n) => ({ v: n, label: String(n) })), def: 20 },
      { key: "engineP2", label: { pt: "Desvio", en: "Deviation", es: "Desviación" }, options: [20, 25, 30].map((n) => ({ v: n, label: `${n / 10}` })), def: 20 },
      { key: "engineP3", label: TF_L, options: tf([5, 15, 60]), def: 15 },
    ],
  },
  {
    id: 9,
    name: { pt: "Varredura de liquidez", en: "Liquidity sweep", es: "Barrido de liquidez" },
    desc: {
      pt: "O preço passa da máxima ou mínima do dia anterior (onde ficam os stops) e volta: entra na reversão.",
      en: "Price runs past the previous day's high or low (where stops sit) and comes back: trades the reversal.",
      es: "El precio supera el máximo o mínimo del día anterior (donde están los stops) y vuelve: entra en la reversión.",
    },
    params: [{ key: "engineP2", label: TF_L, options: tf([5, 15, 60]), def: 15 }],
  },
  // 2026-12-11 (robô v7.9.18): ouro - retração na máxima/mínima de ontem a favor da tendência do D1 (aix-lab/research/pdhl_lab3.py)
  {
    id: 10,
    name: { pt: "Retração na máxima/mínima de ontem", en: "Pullback at yesterday's high/low", es: "Retroceso en el máximo/mínimo de ayer" },
    desc: {
      pt: "Com o D1 em baixa, vende quando o preço toca a máxima de ontem; em alta, compra quando toca a mínima de ontem. Um sinal por dia, só perto do nível.",
      en: "With D1 in a downtrend it sells when price touches yesterday's high; in an uptrend it buys when price touches yesterday's low. One signal a day, only near the level.",
      es: "Con el D1 bajista vende cuando el precio toca el máximo de ayer; alcista, compra cuando toca el mínimo de ayer. Una señal por día, solo cerca del nivel.",
    },
    params: [
      { key: "engineP1", label: { pt: "Média da tendência (D1)", en: "Trend average (D1)", es: "Media de la tendencia (D1)" }, options: [50, 100, 200].map((n) => ({ v: n, label: `EMA ${n}` })), def: 50 },
      // 2026-12-11 (robô v7.9.18): stop = % do ATR diário, alvo = metade, móvel em meio alvo. 0 = usa o stop/alvo em pips do par.
      {
        key: "engineP2",
        label: { pt: "Stop pela volatilidade do dia (ATR D1)", en: "Stop by daily volatility (D1 ATR)", es: "Stop por la volatilidad del día (ATR D1)" },
        options: [
          { v: 0, label: { pt: "Desligado (stop/alvo do par)", en: "Off (pair stop/target)", es: "Apagado (stop/objetivo del par)" } },
          ...[10, 15, 20, 25].map((n) => ({ v: n, label: `${n}% ATR` })),
        ],
        def: 15,
      },
    ],
  },
  // 2026-12-11 robô v7.9.19 - estratégias robustas do acelerador do Ai X Cortex (no ouro), em teste nas demos
  {
    id: 11,
    adminOnly: true,
    name: { pt: "London Breakout (faixa asiática)", en: "London Breakout (Asian range)", es: "London Breakout (rango asiático)" },
    desc: {
      pt: "Marca a faixa da sessão asiática (00h até o fim escolhido, UTC) e entra no 1º fechamento de vela de 15 min fora dela, até o horário limite. Um sinal por lado por dia.",
      en: "Marks the Asian session range (00:00 to the chosen end, UTC) and enters on the first 15-min close outside it, until the cut-off hour. One signal per side per day.",
      es: "Marca el rango de la sesión asiática (00h hasta el fin elegido, UTC) y entra en el 1er cierre de vela de 15 min fuera de él, hasta la hora límite. Una señal por lado por día.",
    },
    params: [
      { key: "engineP1", label: { pt: "Fim da faixa (UTC)", en: "Range end (UTC)", es: "Fin del rango (UTC)" }, options: [6, 7, 8].map((n) => ({ v: n, label: `${n}h` })), def: 7 },
      { key: "engineP2", label: { pt: "Entra até (UTC)", en: "Enter until (UTC)", es: "Entra hasta (UTC)" }, options: [10, 11, 12, 13].map((n) => ({ v: n, label: `${n}h` })), def: 12 },
    ],
  },
  {
    id: 12,
    adminOnly: true,
    name: { pt: "Ichimoku (rompimento da nuvem)", en: "Ichimoku (cloud breakout)", es: "Ichimoku (ruptura de la nube)" },
    desc: {
      pt: "Entra quando a vela fecha atravessando a nuvem do Ichimoku (9/26/52) com a Tenkan a favor da Kijun.",
      en: "Enters when the candle closes through the Ichimoku cloud (9/26/52) with Tenkan on the right side of Kijun.",
      es: "Entra cuando la vela cierra atravesando la nube del Ichimoku (9/26/52) con la Tenkan a favor de la Kijun.",
    },
    params: [{ key: "engineP1", label: { pt: "Tempo gráfico", en: "Timeframe", es: "Temporalidad" }, options: [{ v: 60, label: "H1" }, { v: 240, label: "H4" }], def: 60 }],
  },
  {
    id: 13,
    adminOnly: true,
    name: { pt: "Bollinger Squeeze (compressão → rompimento)", en: "Bollinger Squeeze (compression → breakout)", es: "Bollinger Squeeze (compresión → ruptura)" },
    desc: {
      pt: "Depois de as bandas de Bollinger (20, 2) ficarem estreitas, entra quando a vela fecha fora da banda.",
      en: "After the Bollinger bands (20, 2) get narrow, enters when the candle closes outside the band.",
      es: "Después de que las bandas de Bollinger (20, 2) se estrechan, entra cuando la vela cierra fuera de la banda.",
    },
    params: [{ key: "engineP1", label: { pt: "Tempo gráfico", en: "Timeframe", es: "Temporalidad" }, options: [{ v: 60, label: "H1" }, { v: 240, label: "H4" }], def: 60 }],
  },
  // v7.9.22 (= v8, 2026-12-14): motores da régua dos laboratórios do Ai X Cortex (ea/AiXTradeX_Recipes.mqh). Vêm prontos nas estratégias
  // aprovadas (receita por ativo em lib/strategy-bank-v8.ts) - não se ajustam campo por campo, por isso só o admin vê no formulário.
  { id: 14, adminOnly: true, name: { pt: "Fibonacci com confirmação", en: "Fibonacci with confirmation", es: "Fibonacci con confirmación" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 15, adminOnly: true, name: { pt: "Grade a favor da tendência", en: "Trend-following grid", es: "Rejilla a favor de la tendencia" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 16, adminOnly: true, name: { pt: "LTA / LTB", en: "Trendlines", es: "Líneas de tendencia" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 17, adminOnly: true, name: { pt: "Ímã de topos e fundos", en: "Highs/lows magnet", es: "Imán de máximos y mínimos" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 18, adminOnly: true, name: { pt: "Estocástico", en: "Stochastic", es: "Estocástico" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 19, adminOnly: true, name: { pt: "MACD", en: "MACD", es: "MACD" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 20, adminOnly: true, name: { pt: "RSI cruza o nível (régua v8)", en: "RSI level cross (v8)", es: "RSI cruza el nivel (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 21, adminOnly: true, name: { pt: "Fractais", en: "Fractals", es: "Fractales" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 22, adminOnly: true, name: { pt: "Parabólico SAR", en: "Parabolic SAR", es: "Parabólico SAR" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 23, adminOnly: true, name: { pt: "Um puxa o outro (correlação)", en: "Lead-lag (correlation)", es: "Uno arrastra al otro (correlación)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 24, adminOnly: true, name: { pt: "Oferta e demanda", en: "Supply and demand", es: "Oferta y demanda" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 25, adminOnly: true, name: { pt: "Range da Ásia", en: "Asian range", es: "Rango de Asia" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 26, adminOnly: true, name: { pt: "Abertura das bolsas (régua v8)", en: "Opening range (v8)", es: "Apertura de las bolsas (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 28, adminOnly: true, name: { pt: "Máxima/mínima de ontem (régua v8)", en: "Yesterday's high/low (v8)", es: "Máximo/mínimo de ayer (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 29, adminOnly: true, name: { pt: "Smart Money (ICT)", en: "Smart Money (ICT)", es: "Smart Money (ICT)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 30, adminOnly: true, name: { pt: "Impulso (régua v8)", en: "Impulse (v8)", es: "Impulso (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 31, adminOnly: true, name: { pt: "Ciclos (régua v8)", en: "Cycles (v8)", es: "Ciclos (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 32, adminOnly: true, name: { pt: "Bollinger espremido (régua v8)", en: "Bollinger squeeze (v8)", es: "Bollinger comprimido (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 33, adminOnly: true, name: { pt: "Cruzamento de médias (régua v8)", en: "Moving average cross (v8)", es: "Cruce de medias (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 34, adminOnly: true, name: { pt: "Bollinger volta pra média (régua v8)", en: "Bollinger mean reversion (v8)", es: "Bollinger vuelta a la media (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 35, adminOnly: true, name: { pt: "Varredura de liquidez (régua v8)", en: "Liquidity sweep (v8)", es: "Barrido de liquidez (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 36, adminOnly: true, name: { pt: "Ichimoku (régua v8)", en: "Ichimoku (v8)", es: "Ichimoku (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 37, adminOnly: true, name: { pt: "Fimathe (régua v8)", en: "Fimathe (v8)", es: "Fimathe (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
  { id: 38, adminOnly: true, name: { pt: "Tartaruga (régua v8)", en: "Turtle (v8)", es: "Tortuga (v8)" }, desc: { pt: "Receita aprovada no laboratório (v8).", en: "Lab-approved recipe (v8).", es: "Receta aprobada en el laboratorio (v8)." }, params: [] },
];

export const ENGINE_IDS = ENGINES.map((e) => e.id);
export const engineDef = (id: number | undefined) => ENGINES.find((e) => e.id === (id ?? 0)) ?? ENGINES[0];
export const engText = (l: L | string, locale: string) => (typeof l === "string" ? l : locale === "en" || locale === "es" || locale === "pt" ? l[locale] : l.en);
// valores padrão dos ajustes ao trocar de motor
export function engineDefaults(id: number) {
  const d = engineDef(id);
  const out = { engine: id, engineP1: 0, engineP2: 0, engineP3: 0 };
  for (const p of d.params) out[p.key] = p.def;
  return out;
}
