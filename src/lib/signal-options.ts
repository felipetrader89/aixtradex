// Opções do gerenciamento do Ai X Connector (Ai X Signals) - UM lugar só pras listas que o servidor aceita, o padrão de
// fábrica e a validação. Usado pelo formulário do cliente, pelos padrões do admin (Configurações → Ai X Signals) e pelo
// servidor. Sem "use client" e sem nada de servidor: pode ser importado dos dois lados. (2026-12-03)

export const SIGNAL_MODE_LIST = ["tp1", "tp2", "tp3", "tp4", "tp5", "split12", "split123", "split1234", "split12345", "partial3", "partial5"] as const;
// "be2" (2026-12-04, padrão escolhido pelo Alesson): zero a zero só no TP2 e depois um alvo atrás. Precisa do Connector 3.6.
export const SIGNAL_TRAIL_MODES = ["be2", "full", "half"] as const;
export const SIGNAL_MARKETS = ["forex", "metals", "indices", "crypto", "stocks", "energy"] as const;
// 2026-12-05: métodos do motor de sinais - o cliente escolhe quais seguir (vazio = todos)
export const SIGNAL_METHODS = ["fimathe", "impulse", "turtle", "open", "sweep", "retest", "pdhl"] as const;
// 2026-12-11 (Alesson: "a estratégia do ouro passa a ficar disponível na sala de sinais também"): "pdhl" = OURO na máxima/mínima de
// ontem (motor de sinais 1.9): a favor da tendência do D1, 7-17h UTC, stop 0,15 ATR diário, alvo = metade do stop e STOP MÓVEL
// armando em meio alvo (Connector 3.9 - sem o móvel o teste 2024-26 ficou no zero a zero). Metais seguem em teste, MENOS este método.
export const MOVE_HALF_TARGET_METHODS: readonly string[] = ["pdhl"];
// 2026-12-04 (Alesson): mercados EM TESTE - o sinal aparece na sala (placar aberto), mas o Connector NÃO executa. Moedas: no teste
// dos sinais reais (02-04/12) e na pesquisa de 2 anos nenhuma forma de saída deu lucro nos pares convencionais. Sai daqui quando o
// motor provar resultado nelas.
// 2026-12-11 (Alesson: "chega de perdas"): a sala executa só o que provou no teste dos 180 sinais reais (02-11/12, M5 da FP, com custo):
// TARTARUGA com alvo único no TP1 = +7,4R, 68,6% de acerto, no máximo 3 perdas seguidas - o lucro veio das MOEDAS (+6,8R); metais
// perderam e ações têm custo de ~50% do stop -> metais e ações ficam em teste; moedas SAEM do teste.
export const CONNECTOR_TEST_MARKETS: readonly string[] = ["metals", "stocks"];
export const isTestMarket = (m: string | null | undefined) => CONNECTOR_TEST_MARKETS.includes(m ?? "");
// métodos EM TESTE (2026-12-04, Alesson): varredura de liquidez perdeu -35R em 4 meses na réplica do motor (ouro, BTC, GER40, US30)
// 2026-12-09: "retest" (rompimento + reteste, só ouro no horário de NY) entra em teste - histórico 2024-26: fator 1,10-1,45, pouco mais de 100 operações
// 2026-12-11: só a TARTARUGA é executada; os outros métodos seguem na sala como "em teste" (ninguém opera) até provarem
export const CONNECTOR_TEST_METHODS: readonly string[] = ["sweep", "retest", "impulse", "open", "fimathe"];
export const isTestSignal = (s: { market?: string | null; method?: string | null }) =>
  (isTestMarket(s.market) && !MOVE_HALF_TARGET_METHODS.includes(s.method ?? "")) || CONNECTOR_TEST_METHODS.includes(s.method ?? "");

export const SIGNAL_LISTS = {
  riskPct: [0, 0.25, 0.5, 1, 1.5, 2, 3],
  fixedLot: [0, 0.01, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1],
  maxDelayMin: [5, 10, 15, 30],
  newsBefore: [15, 30, 60],
  newsAfter: [15, 30, 60],
  maxRiskPct: [0, 1, 2, 3, 5, 8, 10],
  dailyLossPct: [0, 1, 2, 3, 5, 8, 10],
  dailyGoalPct: [0, 1, 2, 3, 5, 8, 10],
  cbLosses: [0, 2, 3, 4, 5],
  cbMinutes: [30, 60, 120, 240, 1440],
  maxSpreadPct: [0, 10, 15, 20, 30],
  maxHoldHours: [0, 4, 8, 12, 24, 48],
  partialPct: [25, 50, 75],
} as const;

export type SignalValues = {
  active: boolean;
  mode: string;
  breakEven: boolean;
  riskPct: number;
  fixedLot: number;
  markets: string[];
  maxOpen: number;
  maxDelayMin: number;
  newsFilter: boolean;
  newsMedium: boolean;
  newsBefore: number;
  newsAfter: number;
  trail: boolean;
  trailMode: string;
  maxRiskPct: number;
  currencyGuard: boolean;
  dailyLossPct: number;
  dailyGoalPct: number;
  cbLosses: number;
  cbMinutes: number;
  maxSpreadPct: number;
  weekendClose: boolean;
  avoidRollover: boolean;
  maxHoldHours: number;
  partialPct: number;
  /** 2026-12-05: só esses métodos (vazio = todos) e só esses ativos (vazio = todos / automático) */
  methods?: string[];
  symbols?: string[];
};

// Padrão de fábrica (o mesmo que valia antes de existir esta tela)
export const SIGNAL_FACTORY: SignalValues = {
  active: true,
  mode: "split123",
  breakEven: true,
  riskPct: 1,
  fixedLot: 0,
  markets: [...SIGNAL_MARKETS],
  maxOpen: 5,
  maxDelayMin: 10,
  newsFilter: true,
  newsMedium: false,
  newsBefore: 30,
  newsAfter: 30,
  trail: true,
  trailMode: "half",
  maxRiskPct: 3,
  currencyGuard: true,
  dailyLossPct: 3,
  dailyGoalPct: 0,
  cbLosses: 3,
  cbMinutes: 120,
  maxSpreadPct: 15,
  weekendClose: true,
  avoidRollover: true,
  maxHoldHours: 12,
  partialPct: 50,
};

const inList = (list: readonly number[], v: unknown) => list.some((x) => Math.abs(x - Number(v)) < 1e-9);

// Valida tudo; null = algum valor fora do que o servidor aceita.
export function cleanSignalValues(v: Partial<SignalValues> | null | undefined): SignalValues | null {
  if (!v) return null;
  const markets = (Array.isArray(v.markets) ? v.markets : []).filter((m) => (SIGNAL_MARKETS as readonly string[]).includes(m));
  const out: SignalValues = {
    active: Boolean(v.active),
    mode: String(v.mode),
    breakEven: Boolean(v.breakEven),
    riskPct: Number(v.riskPct),
    fixedLot: Number(v.fixedLot),
    markets: SIGNAL_MARKETS.filter((m) => markets.includes(m)),
    maxOpen: Number(v.maxOpen),
    maxDelayMin: Number(v.maxDelayMin),
    newsFilter: Boolean(v.newsFilter),
    newsMedium: Boolean(v.newsMedium),
    newsBefore: Number(v.newsBefore),
    newsAfter: Number(v.newsAfter),
    trail: Boolean(v.trail),
    trailMode: String(v.trailMode),
    maxRiskPct: Number(v.maxRiskPct),
    currencyGuard: Boolean(v.currencyGuard),
    dailyLossPct: Number(v.dailyLossPct),
    dailyGoalPct: Number(v.dailyGoalPct),
    cbLosses: Number(v.cbLosses),
    cbMinutes: Number(v.cbMinutes),
    maxSpreadPct: Number(v.maxSpreadPct),
    weekendClose: Boolean(v.weekendClose),
    avoidRollover: Boolean(v.avoidRollover),
    maxHoldHours: Number(v.maxHoldHours),
    partialPct: Number(v.partialPct),
    methods: (Array.isArray(v.methods) ? v.methods : []).filter((m) => (SIGNAL_METHODS as readonly string[]).includes(m)),
    symbols: [...new Set((Array.isArray(v.symbols) ? v.symbols : []).map((x) => String(x).toUpperCase()).filter((x) => /^[A-Z0-9._#-]{2,20}$/.test(x)))].slice(0, 60),
  };
  if (!(SIGNAL_MODE_LIST as readonly string[]).includes(out.mode)) return null;
  if (!(SIGNAL_TRAIL_MODES as readonly string[]).includes(out.trailMode)) return null;
  if (!out.markets.length) return null;
  if (!Number.isInteger(out.maxOpen) || out.maxOpen < 1 || out.maxOpen > 20) return null;
  if (out.riskPct === 0 && out.fixedLot === 0) return null;
  for (const k of Object.keys(SIGNAL_LISTS) as (keyof typeof SIGNAL_LISTS)[]) if (!inList(SIGNAL_LISTS[k], out[k])) return null;
  return out;
}

// Padrão salvo pelo admin por cima do de fábrica (campo inválido = o de fábrica)
export function mergeSignalDefaults(stored: Partial<SignalValues> | null | undefined): SignalValues {
  return cleanSignalValues({ ...SIGNAL_FACTORY, ...(stored ?? {}) }) ?? { ...SIGNAL_FACTORY };
}

// Valores pra gravar na tabela signal_settings (numéricos como texto)
export function signalRowValues(v: SignalValues) {
  return {
    active: v.active,
    mode: v.mode,
    breakEven: v.breakEven,
    riskPct: String(v.riskPct),
    fixedLot: String(v.fixedLot),
    markets: v.markets,
    maxOpen: v.maxOpen,
    maxDelayMin: v.maxDelayMin,
    newsFilter: v.newsFilter,
    newsMedium: v.newsMedium,
    newsBefore: v.newsBefore,
    newsAfter: v.newsAfter,
    trail: v.trail,
    trailMode: v.trailMode,
    maxRiskPct: String(v.maxRiskPct),
    currencyGuard: v.currencyGuard,
    dailyLossPct: String(v.dailyLossPct),
    dailyGoalPct: String(v.dailyGoalPct),
    cbLosses: v.cbLosses,
    cbMinutes: v.cbMinutes,
    maxSpreadPct: v.maxSpreadPct,
    weekendClose: v.weekendClose,
    avoidRollover: v.avoidRollover,
    maxHoldHours: v.maxHoldHours,
    partialPct: v.partialPct,
    methods: v.methods ?? [],
    symbols: v.symbols ?? [],
  };
}
