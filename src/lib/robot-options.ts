// Opções e padrões da configuração do robô - usados no servidor e no formulário (sem nada secreto aqui).
import { ENGINE_IDS } from "@/lib/engines";

// Pares mais negociados. Nome base: o robô acha o nome da corretora (sufixo m, c, .pro...).
export const ROBOT_SYMBOLS = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD"] as const;
// v7.1: além desses, qualquer ativo que o robô listou na corretora da conta (índices, cripto, energia...), pelo nome sem prefixo/sufixo.
export const OTHER_ASSETS = "*"; // na permissão "Pares": libera os outros ativos da corretora
export const MAX_SYMBOLS = 20; // pares ligados ao mesmo tempo (o robô processa até 30, contando os que só têm ordem antiga)
export const SYMBOL_KEY = /^[A-Za-z0-9._#&+!-]{1,24}$/;
export const isStandardSymbol = (s: string) => (ROBOT_SYMBOLS as readonly string[]).includes(s);
export const ASSET_CATEGORIES = ["forex", "metals", "crypto", "indices", "energy", "stocks", "commodities", "other"] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

// % do saldo arriscado em cada entrada (até o fechamento na perda).
// 2026-11-27: perfis do modelo testado (sem recuperação): risco × 2 = meta do dia, risco × 3 = limite de perda do dia.
export const RISK_PROFILES = { conservative: 0.5, moderate: 1, aggressive: 1.5 } as const;
export type RiskProfile = keyof typeof RISK_PROFILES | "custom";
// Meta e limite de perda do dia que cada perfil liga junto (por par e na conta).
export const PROFILE_LIMITS = {
  conservative: { goal: 1, loss: 1.5 },
  moderate: { goal: 2, loss: 3 },
  aggressive: { goal: 3, loss: 4.5 },
} as const;

// Metas e limites de perda do dia (0 = desligado). 2026-11-25: de 0,5 em 0,5 até 10 (o Assistente divide a meta entre os pares).
export const PCT_OPTIONS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 12, 13, 14, 15, 20] as const;
// Opções antigas: permissão salva só com elas vira "até o maior valor liberado" (senão os valores novos ficariam bloqueados).
const PCT_OLD = [0, 1.5, 2.5, 3.5, 5.5, 10.5, 15, 20];
const PCT_KEYS = ["goalPct", "lossPct", "dailyGoalPct", "dailyLossPct"];
export const MAX_POSITIONS = 10;
export const DD_CAP_DEFAULT = 30; // teto do rebaixamento que o cliente escolhe (o admin pode mudar)
export const RSI_PERIODS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 21] as const; // v7: mais períodos (v6.9 só entende 5-14)
export const RSI_TIMEFRAMES = [1, 5, 15, 30, 60, 240] as const; // minutos (v7: + H1 e H4)
export const ADX_LEVELS = [10, 15, 20, 25, 30, 35, 40, 45, 50] as const;
export const NEWS_MINUTES = [5, 15, 30] as const;
// v7: tempos gráficos em minutos (M1 ... MN). As zonas de topo/fundo usam qualquer um deles.
export const TIMEFRAMES = [1, 5, 15, 30, 60, 240, 1440, 10080, 43200] as const;
export const ZONE_TFS_DEFAULT = [15, 30, 60, 240, 1440, 10080, 43200];
export const FILTER_TFS = [1, 5, 15, 30, 60, 240, 1440] as const; // ADX e ATR
export const ADX_PERIODS = [3, 5, 7, 10, 14, 20, 28] as const;
export const ATR_PERIODS = [3, 5, 7, 10, 14, 20] as const;
export const ATR_BARS = [20, 50, 100, 200, 500] as const; // velas da média do ATR
export const ATR_MIN_RATIOS = [0, 0.1, 0.2, 0.3, 0.5, 0.8, 1] as const;
export const ATR_MAX_RATIOS = [0.5, 0.8, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.5, 3, 5] as const;
// v7.5 Mesa de Análise: rigor (0 desligada, 1 equilibrado, 2 rigoroso, 3 muito rigoroso) e risco/retorno mínimo (espaço até a próxima zona ÷ stop)
export const MESA_LEVELS = [0, 1, 2, 3] as const;
export const MIN_RR_OPTIONS = [0, 1, 1.5, 2, 2.5, 3] as const;
// v7.8: lote fixo por par (0 = pelo risco) e unidade das saídas (pips do par, valor em dinheiro da conta ou % do saldo).
export const FIXED_LOTS = [0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 5] as const;
// v7.9.4: "per001" = valor a cada 0,01 lote (a distância no preço não muda com o tamanho da conta)
export const EXIT_UNITS = ["pips", "money", "pct", "per001"] as const;
export type ExitUnit = (typeof EXIT_UNITS)[number];
export const EXIT_UNIT_CODE: Record<ExitUnit, number> = { pips: 0, money: 1, pct: 2, per001: 3 };
// v7.9.4: confluência do RSI 14 de tempo maior (nível; 0 = desligado) e lote pelo saldo ($por 0,01; 0 = desligado)
export const HTF_RSI_LEVELS = [0, 60, 65, 70, 75, 80] as const;
// v7.9.8: disjuntor (perdas SEGUIDAS no par que pausam o par; 0 = desligado) e minutos de pausa; horário do par em UTC
export const CB_LOSSES = [0, 2, 3, 4, 5] as const;
export const CB_MINUTES = [30, 60, 120, 240, 1440] as const;
export const LOT_PER_OPTIONS = [0, 50, 100, 200, 250, 300, 500, 1000, 2000] as const;
// unidades e ajustes que só o robô v7.9.4+ entende
export const V794_UNITS: readonly ExitUnit[] = ["per001"];
export const EXIT_VALUE_MAX: Record<Exclude<ExitUnit, "pips">, number> = { money: 100000, pct: 10, per001: 1000 };
export const tfLabel = (m: number) =>
  ({ 1: "M1", 5: "M5", 15: "M15", 30: "M30", 60: "H1", 240: "H4", 1440: "D1", 10080: "W1", 43200: "MN" })[m] ?? `M${m}`;

// v7: distâncias em pips DO PAR (0 = automático: no ouro os valores de sempre, nos outros pares acompanha a volatilidade do ouro).
// No ouro 1 pip = 0,01. Robô v7.7+: as saídas testadas (2024-2026, sem recuperação): perda 188, break-even 94 trava 19,
// stop móvel a partir de 188 a 94 de distância, passo 19 (até a v7.5: break-even 250, perda 500).
export const AUTO_PIPS = { beTrigger: 94, beOffset: 19, trailStart: 188, trailDistance: 94, trailStep: 19, profitPips: 2500, lossPips: 188, zoneTolerance: 25 } as const;

export type PairParams = {
  riskProfile: RiskProfile;
  riskPct: number; // % efetivo (do perfil ou personalizado)
  goalPct: number; // meta do dia SÓ deste par (0 = desligada)
  lossPct: number; // limite de perda do dia SÓ deste par (0 = desligado)
  direction: number; // 0 = compra e venda, 1 = só compra, 2 = só venda
  recovery: boolean;
  recoveryLevels: number;
  recoveryOpposite: boolean; // depois de perda, a próxima entrada vai na direção oposta
  rsiZone: number; // 0 = RSI 50-50 ... 9 = RSI 5-95
  rsiPeriod: number;
  rsiTf: number; // minutos (1, 5, 15, 30)
  breakout: boolean; // false = reversão (compra fundo, vende topo), true = rompimento
  pending: boolean; // true = ordem pendente, false = a mercado
  atr: boolean;
  adx: boolean;
  adxLevel: number;
  zones: boolean;
  zonesMode: number; // 0 = só com ADX, 1 = bloqueia contra a zona, 2 = só opera nas zonas
  breakEven: boolean;
  trailing: boolean;
  // v7: valores de saída (pips do par, 0 = automático)
  beTrigger: number; // lucro em pips que liga o break-even
  beOffset: number; // pips de lucro que o break-even trava
  trailStart: number; // lucro em pips que liga o stop móvel
  trailDistance: number; // distância do stop móvel ao preço
  trailStep: number; // de quanto em quanto o stop móvel anda
  profitClose: boolean; // fecha no alvo de lucro
  profitPips: number;
  lossClose: boolean; // fecha no limite de perda
  lossPips: number;
  // v7: zonas
  zoneTfs: number[]; // tempos gráficos usados (minutos)
  zoneLines: number[]; // tempos gráficos com linha no gráfico
  zoneCandles: number; // topo/fundo = máxima/mínima das últimas N velas fechadas
  zoneTolerance: number; // pips (0 = automático)
  // v7: ADX e ATR
  adxTf: number;
  adxPeriod: number;
  adxRising: boolean; // só conta tendência se o ADX estiver subindo
  atrTf: number;
  atrPeriod: number;
  atrBars: number;
  atrMin: number;
  atrMax: number;
  // v7.5 Mesa de Análise (robô v7.5+; os anteriores ignoram)
  mesa: number;
  minRR: number;
  // v7.8 (robô v7.8+; os anteriores usam o lote pelo risco e as saídas automáticas quando a unidade não é pips)
  fixedLot: number; // 0 = lote pelo risco
  lotPer: number; // v7.9.4: $de saldo por 0,01 lote (0 = desligado)
  htfRsi: number; // v7.9.4: RSI 14 do M15/M30/H1 também no extremo (nível; 0 = desligado)
  circuitLosses: number; // v7.9.8: disjuntor - N perdas seguidas no par pausam o par (0 = desligado)
  circuitMinutes: number; // v7.9.8: minutos de pausa depois da última perda
  pairStartHour: number; // v7.9.8: o par só abre ordem nova entre essas horas (UTC); 0-24 = o dia todo
  pairEndHour: number;
  engine: number; // v7.9.9: motor de entrada (0 = RSI; 2 abertura, 3 Fimathe, 4 ciclos, 5 impulso, 6 tartaruga, 7 médias, 8 Bollinger, 9 varredura, 10 retração máx/mín de ontem - v7.9.18)
  engineP1: number; // ajustes do motor (src/lib/engines.ts)
  engineP2: number;
  engineP3: number;
  exitUnit: ExitUnit; // alvo e perda de cada operação
  mgmtUnit: ExitUnit; // break-even e stop móvel
  profitValue: number; // valor (dinheiro da conta) ou % do saldo; 0 = automático
  lossValue: number;
  beTriggerValue: number;
  beOffsetValue: number;
  trailStartValue: number;
  trailDistanceValue: number;
  trailStepValue: number;
  // v7.9.19 (o v7.9.18 ignora): régua do laboratório do Ai X Cortex - saída pela volatilidade em qualquer motor, tendência, ADX e tempo
  volStop?: number; // stop = % do ATR(14) do D1 de ontem (0 = desligado: valem os pips/valores do par)
  volRatio?: number; // alvo = N vezes o stop (0,5 / 1 / 2 / 3)
  volTrail?: boolean; // stop móvel arma em meio alvo e segue a meio alvo
  trendTf?: number; // tendência a favor: 0 desligado, 60 H1, 240 H4, 1440 D1 (EMA 50x200; D1 = fechamento x EMA 50)
  adxMin?: number; // força mínima: ADX(14) do M15 (0 = desligado)
  maxHold?: number; // horas máximas aberta (0 = o da conta, 3 h)
  // v7.9.22 (= v8; o v7.9.21 ignora): RECEITA da régua dos laboratórios do Ai X Cortex (motores 14+, ea/AiXTradeX_Recipes.mqh).
  // Chaves do robô -> valor inteiro (tempo de entrada, ajustes do motor, filtros ADX/ATR/níveis/dias, stop K x ATR, alvo R, móvel, grade).
  // Vem pronta das estratégias aprovadas (lib/strategy-bank-v8.ts); o cliente não edita campo por campo.
  recipe?: Record<string, number>;
};
// chaves da receita (AIX_PC_KEYS 69-93 do robô v7.9.22) e o maior valor aceito em cada uma
export const RECIPE_KEYS: Record<string, number> = {
  et: 1440, e4: 1500, e5: 1500, e6: 100, tm: 13, aa: 1440, ap: 100, av: 100, am: 7, qa: 4, qt: 1440, qn: 300, qx: 300,
  lz: 2, lk: 31, ld: 100, dw: 127, sk: 100, tk: 200, tl: 1, hh: 100, e7: 9999, e8: 9999, gh: 2424, gc: 240,
};
export const VOL_STOPS = [0, 10, 15, 25, 40];
export const VOL_RATIOS = [0.5, 1, 2, 3];
export const TREND_TFS = [0, 5, 15, 60, 240, 1440]; // 5 e 15: tempo maior das receitas v8 (tartaruga/Fibonacci/máx-mín de ontem)
export const ADX_MINS = [0, 20, 25];
export const MAX_HOLDS = [0, 3, 6, 12, 24, 48];
// v8: as receitas usam a janela do laboratório (1 a 240 h); o formulário do cliente segue com MAX_HOLDS
export const maxHoldOk = (v: number) => Number.isInteger(v) && v >= 0 && v <= 240;

// Padrão de cada par = os parâmetros que o Alesson deixou no robô (conta demo 74033338).
export const DEFAULT_PAIR: PairParams = {
  riskProfile: "moderate",
  riskPct: RISK_PROFILES.moderate,
  goalPct: PROFILE_LIMITS.moderate.goal,
  lossPct: PROFILE_LIMITS.moderate.loss,
  direction: 0,
  recovery: false, // 2026-11-27: a recuperação (lote maior depois de perda) causou os dias de -42% a -67% nos testes
  recoveryLevels: 10,
  recoveryOpposite: false,
  rsiZone: 0,
  rsiPeriod: 5,
  rsiTf: 5,
  breakout: false,
  pending: true,
  atr: true,
  adx: true,
  adxLevel: 20,
  zones: true,
  zonesMode: 2,
  breakEven: true,
  trailing: true,
  beTrigger: 0,
  beOffset: 0,
  trailStart: 0,
  trailDistance: 0,
  trailStep: 0,
  profitClose: true,
  profitPips: 0,
  lossClose: true,
  lossPips: 0,
  zoneTfs: [...ZONE_TFS_DEFAULT],
  zoneLines: [...ZONE_TFS_DEFAULT],
  zoneCandles: 20,
  zoneTolerance: 0,
  adxTf: 1,
  adxPeriod: 5,
  adxRising: true,
  atrTf: 1,
  atrPeriod: 5,
  atrBars: 200,
  atrMin: 0.1,
  atrMax: 1.4,
  // Mesa desligada por padrão: no backtest do ouro (27/10-25/11) ela piorou o resultado com o gatilho RSI; liga por par quando a leitura completa provar que ajuda
  mesa: 0,
  minRR: 1.5,
  fixedLot: 0,
  lotPer: 0,
  htfRsi: 0,
  circuitLosses: 0,
  circuitMinutes: 60,
  pairStartHour: 0,
  pairEndHour: 24,
  engine: 0,
  engineP1: 0,
  engineP2: 0,
  engineP3: 0,
  exitUnit: "pips",
  mgmtUnit: "pips",
  profitValue: 0,
  lossValue: 0,
  beTriggerValue: 0,
  beOffsetValue: 0,
  trailStartValue: 0,
  trailDistanceValue: 0,
  trailStepValue: 0,
};

// v7.8: campos de valor de cada unidade (pips usa os campos antigos).
export const EXIT_VALUE_KEYS = ["profitValue", "lossValue"] as const;
export const MGMT_VALUE_KEYS = ["beTriggerValue", "beOffsetValue", "trailStartValue", "trailDistanceValue", "trailStepValue"] as const;

export type RobotConfig = {
  symbols: string[];
  maxPositions: number;
  ddPct: number; // rebaixamento máximo (% do saldo) - 0 = desligado
  dailyGoalPct: number; // meta do dia somando todos os pares
  dailyLossPct: number;
  startHour: number;
  endHour: number;
  days: number[]; // 0 = domingo ... 6 = sábado
  newsFilter: boolean;
  newsMedium: boolean;
  newsBefore: number;
  newsAfter: number;
  newsClose: number; // 0 = nada, 1 = posições, 2 = pendentes, 3 = tudo
  pairs: Record<string, PairParams>;
  slots?: StrategySlots; // v7.9.6: estratégias 2 e 3 da conta (a 1ª é a configuração de sempre)
  // 2026-12-03 (Alesson): quando cada estratégia começou nesta conta (ISO). Removeu e ativou outra no mesmo lugar = começa do
  // zero: o painel só conta as operações daquele lugar fechadas depois dessa data. Sem data = conta todo o histórico.
  slotSince?: SlotSince;
  // v7.9.11: estratégia de notícias controlada pelo portal (sem = o robô segue o gráfico)
  newsStrategy?: NewsStrategy;
  name1?: string; // 2026-12-05: nome da Estratégia 1 (a 2 e a 3 guardam em slots[k].name)
  // 2026-12-11 (Alesson): fechar as ordens sexta 20h UTC antes do fim de semana. Sem o campo = sim (como sempre foi).
  // false = as ordens passam o fim de semana com o stop real (robô v7.9.20+, chave wk=0). Ordem nova na sexta 20h+ nunca abre.
  weekendClose?: boolean;
  updatedAt: Date | null;
};

// v7.9.6 VÁRIAS ESTRATÉGIAS NA CONTA: a 2ª e a 3ª vêm de "Minhas estratégias" (nome, pares e ajustes de cada par).
// O robô usa o número mágico base+1 e base+2; meta e limite do dia continuam da conta toda.
export type StrategySlot = { name: string; strategyId: number | null; symbols: string[]; pairs: Record<string, PairParams> };
// 2026-12-05 (adicionais): até 10 estratégias por conta - robô v7.9.12. Quantas cada conta usa = lib/addons.ts (allowedSlotsForLogin).
// 2026-12-14 (v8, robô v7.9.22): até 50 estratégias por conta (as contas do admin ficam ilimitadas = 50; clientes pelo plano).
export const SLOT_KEYS = [
  "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26",
  "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50",
] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];
export type SlotSince = Partial<Record<"1" | SlotKey, string>>;
export const ALL_SLOT_KEYS = ["1", ...SLOT_KEYS] as const;
// número no robô: estratégias 1 a 9 = base+0..+8; a 10ª = base+10 (base+9 é a estratégia de notícias); 11ª a 50ª = base+12..+51
// (base+11 é o Price Action) - robô v7.9.22
export const slotOffsetOfKey = (k: string) => {
  const n = Number(k);
  return n === 10 ? 10 : n >= 11 ? n + 1 : n - 1;
};
// 2026-12-07: estratégia de cada ordem que o robô manda (Magic - base): 0-8 = estratégias 1-9, 9 = notícias, 10 = estratégia 10,
// 11 = Price Action (v7.9.13). Antes só 1, 2 e 9 eram lidos e as estratégias 4-10 caíam na 1.
export const NEWS_SLOT = 9;
export const PA_SLOT = 11;
export const slotFromField = (v: string | undefined) => {
  const n = v === undefined || v === "" ? NaN : Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 51 ? n : 0;
};
export const slotKeyOfOffset = (off: number): "1" | SlotKey | null =>
  off >= 0 && off <= 8 ? (String(off + 1) as "1" | SlotKey) : off === 10 ? "10" : off >= 12 && off <= 51 ? (String(off - 1) as SlotKey) : null;
/** corta as estratégias além de n (licença sem o adicional ou robô antigo) */
export function limitSlots<T extends { slots?: StrategySlots }>(c: T, n: number): T {
  if (!c.slots) return c;
  const slots: StrategySlots = {};
  for (const k of SLOT_KEYS) if (Number(k) <= n && c.slots[k]) slots[k] = c.slots[k];
  return { ...c, slots };
}
export type StrategySlots = Partial<Record<SlotKey, StrategySlot>>;

export const SYMBOL_LABEL: Record<string, string> = {
  XAUUSD: "XAU/USD",
  EURUSD: "EUR/USD",
  GBPUSD: "GBP/USD",
  USDJPY: "USD/JPY",
  AUDUSD: "AUD/USD",
  USDCAD: "USD/CAD",
  USDCHF: "USD/CHF",
  NZDUSD: "NZD/USD",
};
export const symbolLabel = (s: string) => SYMBOL_LABEL[s] ?? s;

// ======================= PERMISSÕES DO ADMIN (Admin → Configurações → Robô) =======================
// Pra cada parâmetro o admin escolhe: mostrar ou ocultar pro cliente, o padrão e quais opções o cliente pode escolher
// (nos números isso também dá o "valor máximo"). Oculto = o cliente não vê e o robô usa o padrão.
// Contas salvas por um admin ignoram esses limites (o admin vê e escolhe tudo).

export const DD_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 50, 75, 100] as const; // rebaixamento máximo (0 = desligado)
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export type PolicyValue = number | boolean | string;
// Nos parâmetros de faixa (range) allow = [mínimo, máximo] que o cliente pode digitar; 0 = automático quando o parâmetro aceita.
export type ParamPolicy = { show: boolean; def: PolicyValue | PolicyValue[]; allow: PolicyValue[] };
type ParamDef = {
  scope: "account" | "pair";
  options: readonly PolicyValue[];
  multi?: boolean;
  ordered?: boolean;
  allowEmpty?: boolean; // multi: pode ficar sem nenhum
  range?: { min: number; max: number; auto?: boolean };
};
const pips = (max = 20000): ParamDef => ({ scope: "pair", options: [], range: { min: 1, max, auto: true } });

export const PARAM_DEFS = {
  // conta
  symbols: { scope: "account", options: [...ROBOT_SYMBOLS, OTHER_ASSETS], multi: true },
  maxPositions: { scope: "account", options: range(1, MAX_POSITIONS), ordered: true },
  ddPct: { scope: "account", options: DD_OPTIONS, ordered: true },
  dailyGoalPct: { scope: "account", options: PCT_OPTIONS, ordered: true },
  dailyLossPct: { scope: "account", options: PCT_OPTIONS, ordered: true },
  startHour: { scope: "account", options: range(0, 23) },
  endHour: { scope: "account", options: range(1, 24) },
  days: { scope: "account", options: [1, 2, 3, 4, 5, 6, 0], multi: true },
  newsFilter: { scope: "account", options: [true, false] },
  newsMedium: { scope: "account", options: [true, false] },
  newsBefore: { scope: "account", options: NEWS_MINUTES, ordered: true },
  newsAfter: { scope: "account", options: NEWS_MINUTES, ordered: true },
  newsClose: { scope: "account", options: [3, 1, 2, 0] },
  // cada par
  riskProfile: { scope: "pair", options: ["conservative", "moderate", "aggressive"] },
  goalPct: { scope: "pair", options: PCT_OPTIONS, ordered: true },
  lossPct: { scope: "pair", options: PCT_OPTIONS, ordered: true },
  direction: { scope: "pair", options: [0, 1, 2] },
  recovery: { scope: "pair", options: [true, false] },
  recoveryLevels: { scope: "pair", options: range(1, 10), ordered: true },
  recoveryOpposite: { scope: "pair", options: [false, true] },
  rsiZone: { scope: "pair", options: range(0, 9) },
  rsiPeriod: { scope: "pair", options: RSI_PERIODS },
  rsiTf: { scope: "pair", options: RSI_TIMEFRAMES },
  breakout: { scope: "pair", options: [false, true] },
  pending: { scope: "pair", options: [true, false] },
  atr: { scope: "pair", options: [true, false] },
  adx: { scope: "pair", options: [true, false] },
  adxLevel: { scope: "pair", options: ADX_LEVELS, ordered: true },
  zones: { scope: "pair", options: [true, false] },
  zonesMode: { scope: "pair", options: [2, 1, 0] },
  breakEven: { scope: "pair", options: [true, false] },
  trailing: { scope: "pair", options: [true, false] },
  // v7
  beTrigger: pips(),
  beOffset: pips(),
  trailStart: pips(),
  trailDistance: pips(),
  trailStep: pips(),
  profitClose: { scope: "pair", options: [true, false] },
  profitPips: pips(),
  lossClose: { scope: "pair", options: [true, false] },
  lossPips: pips(),
  zoneTfs: { scope: "pair", options: TIMEFRAMES, multi: true },
  zoneLines: { scope: "pair", options: TIMEFRAMES, multi: true, allowEmpty: true },
  zoneCandles: { scope: "pair", options: [], range: { min: 1, max: 1000 } },
  zoneTolerance: { scope: "pair", options: [], range: { min: 5, max: 500, auto: true } },
  adxTf: { scope: "pair", options: FILTER_TFS, ordered: true },
  adxPeriod: { scope: "pair", options: ADX_PERIODS, ordered: true },
  adxRising: { scope: "pair", options: [true, false] },
  atrTf: { scope: "pair", options: FILTER_TFS, ordered: true },
  atrPeriod: { scope: "pair", options: ATR_PERIODS, ordered: true },
  atrBars: { scope: "pair", options: ATR_BARS, ordered: true },
  atrMin: { scope: "pair", options: ATR_MIN_RATIOS, ordered: true },
  atrMax: { scope: "pair", options: ATR_MAX_RATIOS, ordered: true },
  // v7.5
  mesa: { scope: "pair", options: MESA_LEVELS, ordered: true },
  minRR: { scope: "pair", options: MIN_RR_OPTIONS, ordered: true },
  // v7.8
  fixedLot: { scope: "pair", options: FIXED_LOTS, ordered: true },
  // v7.9.4
  lotPer: { scope: "pair", options: LOT_PER_OPTIONS, ordered: true },
  htfRsi: { scope: "pair", options: HTF_RSI_LEVELS, ordered: true },
  // v7.9.8
  circuitLosses: { scope: "pair", options: CB_LOSSES, ordered: true },
  circuitMinutes: { scope: "pair", options: CB_MINUTES, ordered: true },
  pairStartHour: { scope: "pair", options: range(0, 23) },
  pairEndHour: { scope: "pair", options: range(1, 24) },
  exitUnit: { scope: "pair", options: EXIT_UNITS },
  mgmtUnit: { scope: "pair", options: EXIT_UNITS },
  // v7.9.9 (no admin desde 2026-12-03): motor de entrada (0 = RSI de sempre; os outros precisam do robô v7.9.9+)
  engine: { scope: "pair", options: ENGINE_IDS },
} satisfies Record<string, ParamDef>;

export type ParamKey = keyof typeof PARAM_DEFS;
export const PARAM_KEYS = Object.keys(PARAM_DEFS) as ParamKey[];
export type RobotPolicy = Record<ParamKey, ParamPolicy>;
export type ConfigValues = Omit<RobotConfig, "updatedAt">;
export const paramDef = (k: ParamKey) => PARAM_DEFS[k] as ParamDef;

// Padrões da conta = os parâmetros que o Alesson deixou no robô.
export const ACCOUNT_DEFAULTS = {
  symbols: ["XAUUSD"],
  maxPositions: MAX_POSITIONS,
  ddPct: DD_CAP_DEFAULT,
  dailyGoalPct: PROFILE_LIMITS.moderate.goal,
  dailyLossPct: PROFILE_LIMITS.moderate.loss,
  startHour: 0,
  endHour: 22,
  days: [0, 1, 2, 3, 4, 5, 6],
  newsFilter: true,
  newsMedium: false,
  newsBefore: 30,
  newsAfter: 30,
  newsClose: 3,
};

const builtInDefault = (k: ParamKey): PolicyValue | PolicyValue[] =>
  paramDef(k).scope === "pair" ? (DEFAULT_PAIR[k as keyof PairParams] as PolicyValue | PolicyValue[]) : ACCOUNT_DEFAULTS[k as keyof typeof ACCOUNT_DEFAULTS];

const sameValue = (a: PolicyValue, b: PolicyValue) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-9);
export const hasValue = (list: readonly PolicyValue[], v: PolicyValue) => list.some((x) => sameValue(x, v));

type StoredPolicy = Partial<Record<string, Partial<ParamPolicy>>>;

// Junta o que o admin salvou com os padrões e conserta o que não fizer sentido (padrão fora das opções liberadas etc.).
// legacy = {ddCap, ddDefault} da primeira versão desta tela.
export function normalizePolicy(stored?: StoredPolicy | null, legacy?: { ddCap?: number; ddDefault?: number }): RobotPolicy {
  const out = {} as RobotPolicy;
  for (const k of PARAM_KEYS) {
    const d = paramDef(k);
    const s = stored?.[k] ?? {};
    if (d.range) {
      out[k] = normalizeRange(d.range, s, builtInDefault(k) as number);
      continue;
    }
    let allow = Array.isArray(s.allow) ? d.options.filter((o) => hasValue(s.allow!, o)) : [...d.options];
    if (PCT_KEYS.includes(k) && Array.isArray(s.allow) && s.allow.length && s.allow.every((x) => hasValue(PCT_OLD, x))) {
      const max = Math.max(...s.allow.map(Number));
      const zero = hasValue(s.allow, 0);
      allow = d.options.filter((o) => (o as number) <= max && ((o as number) > 0 || zero));
    }
    if (k === "ddPct" && !stored?.ddPct && legacy?.ddCap != null) allow = d.options.filter((o) => (o as number) <= legacy.ddCap!);
    if (!allow.length) allow = [...d.options];
    let def: PolicyValue | PolicyValue[] = s.def ?? (k === "ddPct" && legacy?.ddDefault != null ? legacy.ddDefault : builtInDefault(k));
    if (k === "symbols" && !allow.some((o) => o !== OTHER_ASSETS)) allow = [...d.options];
    if (d.multi) {
      const list = (Array.isArray(def) ? def : [def]).filter((x) => hasValue(allow, x) && !(k === "symbols" && x === OTHER_ASSETS));
      def = d.options.filter((o) => hasValue(list, o));
      if (!def.length && !d.allowEmpty) def = [allow.find((o) => o !== OTHER_ASSETS) ?? allow[0]];
    } else if (Array.isArray(def) || !hasValue(allow, def)) {
      const fallback = builtInDefault(k) as PolicyValue;
      def = hasValue(allow, fallback) ? fallback : d.ordered ? allow[allow.length - 1] : allow[0];
    }
    out[k] = { show: s.show !== false, def, allow };
  }
  if ((out.endHour.def as number) <= (out.startHour.def as number)) {
    out.startHour.def = out.startHour.allow[0];
    out.endHour.def = out.endHour.allow[out.endHour.allow.length - 1];
  }
  return out;
}

function normalizeRange(r: NonNullable<ParamDef["range"]>, s: Partial<ParamPolicy>, builtIn: number): ParamPolicy {
  const clampInt = (v: number) => Math.min(r.max, Math.max(r.min, Math.round(v)));
  let lo = r.min;
  let hi = r.max;
  if (Array.isArray(s.allow) && s.allow.length === 2 && s.allow.every((x) => Number.isFinite(Number(x)))) {
    lo = clampInt(Number(s.allow[0]));
    hi = clampInt(Number(s.allow[1]));
    if (hi < lo) [lo, hi] = [hi, lo];
  }
  const want = Number(s.def ?? builtIn);
  const def = r.auto && want === 0 ? 0 : Number.isFinite(want) ? Math.min(hi, Math.max(lo, Math.round(want))) : r.auto ? 0 : lo;
  return { show: s.show !== false, def, allow: [lo, hi] };
}

// Valor digitado num parâmetro de faixa → dentro do que o admin liberou (0 = automático quando aceita).
export function fitRange(k: ParamKey, value: unknown, pol: ParamPolicy): number {
  const r = paramDef(k).range!;
  const v = Number(value);
  if (r.auto && v === 0) return 0;
  if (!Number.isFinite(v)) return pol.def as number;
  return Math.min(Number(pol.allow[1]), Math.max(Number(pol.allow[0]), Math.round(v)));
}

// Maior opção liberada (pros números: "o cliente escolhe até X").
export const policyMax = (p: ParamPolicy) => Math.max(...p.allow.map(Number));

export function policyPair(policy: RobotPolicy): PairParams {
  const pair = { ...DEFAULT_PAIR } as Record<string, unknown>;
  for (const k of PARAM_KEYS) if (paramDef(k).scope === "pair") pair[k] = Array.isArray(policy[k].def) ? [...(policy[k].def as PolicyValue[])] : policy[k].def;
  const p = pair as PairParams;
  p.riskPct = RISK_PROFILES[p.riskProfile as keyof typeof RISK_PROFILES] ?? RISK_PROFILES.moderate;
  return p;
}

// Configuração de quem ainda não mexeu = padrões do admin.
export function policyDefaults(policy: RobotPolicy): ConfigValues {
  const acc = {} as Record<string, unknown>;
  for (const k of PARAM_KEYS)
    if (paramDef(k).scope === "account") acc[k] = Array.isArray(policy[k].def) ? [...(policy[k].def as PolicyValue[])] : policy[k].def;
  const pair = policyPair(policy);
  return { ...(acc as Omit<ConfigValues, "pairs">), pairs: Object.fromEntries(ROBOT_SYMBOLS.map((s) => [s, { ...pair }])) };
}

function fit(k: ParamKey, value: unknown, policy: RobotPolicy): unknown {
  const pol = policy[k];
  if (!pol.show) return Array.isArray(pol.def) ? [...pol.def] : pol.def;
  const d = paramDef(k);
  if (d.range) return fitRange(k, value, pol);
  if (k === "symbols") {
    // os 8 pares: cada um liberado ou não; os outros ativos da corretora: liberados juntos (opção "*")
    const others = hasValue(pol.allow, OTHER_ASSETS);
    const list = Array.isArray(value) ? (value as string[]).filter((s) => (isStandardSymbol(s) ? hasValue(pol.allow, s) : others)) : [];
    return list.length ? list : [...(pol.def as PolicyValue[])];
  }
  if (d.multi) {
    const list = Array.isArray(value) ? value.filter((x) => hasValue(pol.allow, x)) : [];
    return list.length || (d.allowEmpty && Array.isArray(value)) ? list : [...(pol.def as PolicyValue[])];
  }
  return hasValue(pol.allow, value as PolicyValue) ? value : pol.def;
}

// Aplica as permissões numa configuração: oculto → padrão; opção bloqueada → padrão.
export function enforcePolicy(c: ConfigValues, policy: RobotPolicy): ConfigValues {
  const out = { ...c } as Record<string, unknown>;
  for (const k of PARAM_KEYS) if (paramDef(k).scope === "account") out[k] = fit(k, c[k as keyof ConfigValues], policy);
  if ((out.endHour as number) <= (out.startHour as number)) {
    out.startHour = policy.startHour.def;
    out.endHour = policy.endHour.def;
  }
  const pairs: Record<string, PairParams> = {};
  for (const [s, p] of Object.entries(c.pairs)) {
    const q = { ...p } as Record<string, unknown>;
    for (const k of PARAM_KEYS) if (paramDef(k).scope === "pair") q[k] = fit(k, p[k as keyof PairParams], policy);
    q.riskPct = RISK_PROFILES[q.riskProfile as keyof typeof RISK_PROFILES] ?? RISK_PROFILES.moderate;
    pairs[s] = q as PairParams;
  }
  // v7.9.6: as estratégias 2 e 3 passam pelas mesmas permissões do admin
  const slots: StrategySlots = {};
  for (const k of SLOT_KEYS) {
    const sl = c.slots?.[k];
    if (!sl) continue;
    slots[k] = { ...sl, pairs: enforcePolicy({ ...c, slots: undefined, symbols: sl.symbols, pairs: sl.pairs }, policy).pairs };
  }
  return { ...(out as ConfigValues), pairs, slots };
}

// ===== ESTRATÉGIA DE NOTÍCIAS NO PORTAL (robô v7.9.11, 2026-12-05; decidido pelo Alesson em 30/11) =====
// Antes só ligava pelo gráfico do MT4 (NS_Enable). Agora o cliente liga, ajusta e remove em Ai X Estratégias.
// ~X min antes da notícia arma duas pendentes no par da moeda (compra acima, venda abaixo); a primeira que abre apaga a outra.
// Número mágico próprio (Magic + 9): as outras estratégias e o filtro de notícias delas não mexem nessas ordens.
// Sem nada salvo aqui o robô segue o que está no gráfico (quem não mexer não muda nada).
export const NEWS_CURRENCIES = ["USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD"] as const;
export type NewsCurrency = (typeof NEWS_CURRENCIES)[number];
// par de cada moeda (ouro fora: perdeu no teste de 30/11)
// 2026-12-15 (laboratório com ticks reais + aprovação do Alesson): CONTRA O EXAGERO - só notícia de ALTO impacto do DÓLAR.
// Aprovado pros clientes: GBPUSD. Em teste só nas contas da casa: ouro, euro, AUDUSD e USDCAD. As outras moedas saíram (não passaram).
export const NEWS_APPROVED_PAIR = "GBPUSD";
export const NEWS_TEST_PAIRS = ["XAUUSD", "EURUSD", "AUDUSD", "USDCAD"] as const;
export const NEWS_MIN_ROBOT = [7, 9, 23];   // robô que tem o modo contra o exagero (mais velho recebe a estratégia desligada)
// parâmetros aprovados (fixos): espera 15 s, disparo 15 pips, stop 15 pips, alvo 3R, até 30 min (ouro x3 no robô)
export const NEWS_FADE = { waitSec: 15, spike: 150, tpR10: 30 } as const;
export const NEWS_PAIR_CHOICES: Record<NewsCurrency, readonly string[]> = {
  USD: [NEWS_APPROVED_PAIR, ...NEWS_TEST_PAIRS],
  EUR: ["EURUSD", "EURJPY", "EURGBP"],
  GBP: ["GBPUSD", "GBPJPY", "EURGBP"],
  JPY: ["USDJPY", "EURJPY", "GBPJPY"],
  AUD: ["AUDUSD", "AUDJPY"],
  CAD: ["USDCAD"],
  CHF: ["USDCHF"],
  NZD: ["NZDUSD"],
};
export type NewsStrategy = {
  on: boolean;
  pairs: Partial<Record<NewsCurrency, string>>; // moeda da notícia -> par (sem a moeda = não opera)
  dist: number; // distância das pendentes (pontos; 10 pontos = 1 pip nos pares de 5/3 casas)
  stop: number; // stop de perda (pontos)
  trailArm: number; // lucro que liga o trailing (pontos)
  trailDist: number; // distância do trailing (pontos)
  armMin: number; // minutos antes da notícia pra armar
  cancelMin: number; // minutos depois da notícia pra apagar a que não abriu
  holdMin: number; // tempo máximo aberta (minutos)
  lots: number; // lote de cada ordem
  medium: boolean; // também impacto médio (alto sempre)
  since?: string; // quando foi ligada pelo portal (ISO) - o painel conta as operações a partir daí
};
export const NEWS_OPTIONS = {
  dist: [60, 80, 100, 120, 150, 200, 250, 300],
  stop: [120, 150, 160, 200, 240, 300, 400, 500],
  trailArm: [60, 80, 100, 120, 150, 200, 300],
  trailDist: [40, 60, 90, 120, 150, 200],
  armMin: [2, 3, 5, 10],
  cancelMin: [5, 10, 15, 30],
  holdMin: [15, 30, 60, 120, 240],
  lots: [0.01, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1],
} as const;
// padrões = os do teste de 30/11 (ea/research/brain/news.py: só notícias dos EUA, distância ~120, stop 2x, trailing 120/90)
// 2026-12-15: o perfil aprovado "contra o exagero" (dist/trail/arm/cancel só valiam no modo antigo - ficam por compatibilidade)
export const NEWS_DEFAULT: NewsStrategy = {
  on: false,
  pairs: { USD: NEWS_APPROVED_PAIR },
  dist: 120,
  stop: 150,
  trailArm: 120,
  trailDist: 90,
  armMin: 5,
  cancelMin: 15,
  holdMin: 30,
  lots: 0.01,
  medium: false,
};
// valida o que veio da tela (valor fora da lista = padrão)
export function cleanNewsStrategy(raw: unknown): NewsStrategy {
  const r = (raw ?? {}) as Partial<NewsStrategy>;
  const pick = <K extends keyof typeof NEWS_OPTIONS>(k: K) => {
    const v = Number(r[k as keyof NewsStrategy]);
    return (NEWS_OPTIONS[k] as readonly number[]).includes(v) ? v : (NEWS_DEFAULT[k] as number);
  };
  const pairs: Partial<Record<NewsCurrency, string>> = {};
  // 2026-12-15: só a notícia do dólar; par fora da lista (ou de outra moeda, do modo antigo) = o aprovado (libra)
  const usd = (r.pairs as Record<string, unknown> | undefined)?.USD;
  pairs.USD = typeof usd === "string" && NEWS_PAIR_CHOICES.USD.includes(usd) ? usd : NEWS_APPROVED_PAIR;
  return {
    on: r.on === true,
    pairs,
    dist: NEWS_DEFAULT.dist,
    stop: NEWS_DEFAULT.stop,
    trailArm: NEWS_DEFAULT.trailArm,
    trailDist: NEWS_DEFAULT.trailDist,
    armMin: NEWS_DEFAULT.armMin,
    cancelMin: NEWS_DEFAULT.cancelMin,
    holdMin: NEWS_DEFAULT.holdMin,
    lots: pick("lots"),
    medium: false,
    ...(typeof r.since === "string" && !Number.isNaN(Date.parse(r.since)) ? { since: r.since } : {}),
  };
}
