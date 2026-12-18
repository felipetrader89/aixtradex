import "server-only";
import { ENGINE_IDS } from "@/lib/engines";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";
import { recordConfigHistory } from "@/lib/intelligence";
import { BANK_PAIR_GOAL, BANK_PAIR_LOSS, STRATEGY_BANK, bankParams, slotBankMatch } from "@/lib/strategy-bank";
import type { RobotSettings } from "@/lib/db/schema";
import {
  ADX_LEVELS,
  CB_LOSSES,
  CB_MINUTES,
  VOL_STOPS,
  VOL_RATIOS,
  TREND_TFS,
  ADX_MINS,
  MAX_HOLDS,
  RECIPE_KEYS,
  maxHoldOk,
  SLOT_KEYS,
  type StrategySlot,
  type StrategySlots,
  type SlotSince,
  DD_OPTIONS,
  DEFAULT_PAIR,
  MAX_POSITIONS,
  NEWS_MINUTES,
  PCT_OPTIONS,
  RISK_PROFILES,
  ROBOT_SYMBOLS,
  RSI_PERIODS,
  RSI_TIMEFRAMES,
  ADX_PERIODS,
  ATR_BARS,
  ATR_MAX_RATIOS,
  ATR_MIN_RATIOS,
  ATR_PERIODS,
  FILTER_TFS,
  MESA_LEVELS,
  MIN_RR_OPTIONS,
  FIXED_LOTS,
  EXIT_UNITS,
  EXIT_UNIT_CODE,
  EXIT_VALUE_MAX,
  HTF_RSI_LEVELS,
  LOT_PER_OPTIONS,
  EXIT_VALUE_KEYS,
  MGMT_VALUE_KEYS,
  type ExitUnit,
  TIMEFRAMES,
  MAX_SYMBOLS,
  SYMBOL_KEY,
  isStandardSymbol,
  paramDef,
  enforcePolicy,
  normalizePolicy,
  policyDefaults,
  policyPair,
  type ConfigValues,
  type NewsStrategy,
  cleanNewsStrategy,
  NEWS_FADE,
  type PairParams,
  type RiskProfile,
  type RobotConfig,
  type RobotPolicy,
} from "@/lib/robot-options";

// Configuração do robô por conta MT4 (Área do cliente → Contas MT4 → Configurar robô).
// v6.7+: o robô recebe junto com a consulta de licença (a cada 5 min).
// v6.8+: além disso, confere a cada 30 s se mudou (/api/license/check?cfgonly=1) - o que o cliente salva chega em ~30 s.
// Duas partes: GERAL da conta (pares, máx. de operações, rebaixamento, metas do dia, horário, dias, notícias)
// e POR PAR (risco, meta/perda do par, direção, recuperação, estratégia, filtros e saída). Padrões = os do robô.

// Permissões do admin (Admin → Configurações → Robô): mostrar/ocultar, padrão e opções liberadas de cada parâmetro.
export async function getRobotPolicy(): Promise<RobotPolicy> {
  const s = await getSetting("robot");
  return normalizePolicy(s?.policy, s ?? undefined);
}

// 2026-12-03 (Alesson: "não consigo definir uma estratégia como padrão pro robô"): estratégia do banco que já vem ligada
// na Estratégia 1 de quem nunca configurou (Admin → Configurações → Robô). Tamanho da posição = o padrão do admin; meta/limite
// do par = os da filosofia do banco (1% / 2%).
export type DefaultStrategy = { bankId: string; symbols: string[] } | null;
export async function getDefaultStrategy(): Promise<DefaultStrategy> {
  const s = await getSetting("robot");
  const d = s?.defaultStrategy;
  return d && STRATEGY_BANK.some((b) => b.id === d.bankId) && Array.isArray(d.symbols) && d.symbols.length ? d : null;
}
export function bankPairFor(bankId: string, symbol: string, sizing: PairParams): PairParams | null {
  const preset = STRATEGY_BANK.find((b) => b.id === bankId);
  if (!preset) return null;
  return {
    ...bankParams(preset, symbol),
    riskProfile: sizing.riskProfile,
    riskPct: sizing.riskPct,
    fixedLot: sizing.fixedLot,
    lotPer: sizing.lotPer,
    goalPct: BANK_PAIR_GOAL,
    lossPct: BANK_PAIR_LOSS,
  };
}
function withDefaultStrategy(base: ConfigValues, basePair: PairParams, def: DefaultStrategy): ConfigValues {
  if (!def) return base;
  const symbols = def.symbols.filter((s) => SYMBOL_KEY.test(s)).slice(0, MAX_SYMBOLS);
  if (!symbols.length) return base;
  const pairs = { ...base.pairs };
  for (const s of symbols) {
    const p = bankPairFor(def.bankId, s, basePair);
    if (p) pairs[s] = p;
  }
  return { ...base, symbols, pairs };
}

// Campos novos (v7) que uma configuração antiga não tem ficam com o padrão.
const pairOf = (p: Partial<PairParams> | undefined, base: PairParams): PairParams => {
  const out = { ...base, ...(p ?? {}) };
  out.zoneTfs = [...(out.zoneTfs ?? base.zoneTfs)];
  out.zoneLines = [...(out.zoneLines ?? base.zoneLines)];
  return out;
};

type StoredParams = ConfigValues & { admin?: boolean };

// v7.1: pares com ajustes = os 8 de sempre + os ligados + os outros ativos que a conta já configurou (até 60).
const MAX_PAIR_KEYS = 60;
const pairKeys = (symbols: string[], stored?: Record<string, unknown>) =>
  [...new Set([...ROBOT_SYMBOLS, ...symbols, ...Object.keys(stored ?? {})])].filter((k) => SYMBOL_KEY.test(k)).slice(0, MAX_PAIR_KEYS);

// v7.9.6: estratégias 2 e 3 guardadas (só pares válidos, cada um com todos os ajustes).
function cleanSlots(raw: unknown, basePair: PairParams): StrategySlots {
  const out: StrategySlots = {};
  const src = (raw ?? {}) as Record<string, Partial<StrategySlot> | undefined>;
  for (const k of SLOT_KEYS) {
    const sl = src[k];
    if (!sl || !Array.isArray(sl.symbols)) continue;
    const symbols = sl.symbols.filter((s) => typeof s === "string" && SYMBOL_KEY.test(s)).slice(0, MAX_SYMBOLS);
    if (!symbols.length) continue;
    out[k] = {
      name: String(sl.name ?? `Estratégia ${k}`).slice(0, 40),
      strategyId: Number.isInteger(sl.strategyId) ? (sl.strategyId as number) : null,
      symbols,
      pairs: Object.fromEntries(symbols.map((s) => [s, pairOf(sl.pairs?.[s], basePair)])),
    };
  }
  return out;
}

// admin = a última vez quem salvou foi um admin (aí os limites do admin não valem pra essa conta).
function toConfig(row: RobotSettings | undefined, policy: RobotPolicy, def: DefaultStrategy = null): RobotConfig & { admin: boolean } {
  const base = policyDefaults(policy);
  const basePair = policyPair(policy);
  if (!row) return { ...withDefaultStrategy(base, basePair, def), updatedAt: null, admin: false };
  const stored = row.params as Partial<StoredParams> | null;
  let config: ConfigValues;
  if (stored) {
    // v6.8+: tudo guardado em params (campos novos que ainda não existiam ficam com o padrão).
    config = {
      ...base,
      ...stored,
      symbols: (stored.symbols ?? base.symbols).filter((s) => SYMBOL_KEY.test(s)).slice(0, MAX_SYMBOLS),
      pairs: {},
    };
    config.pairs = Object.fromEntries(pairKeys(config.symbols, stored.pairs).map((s) => [s, pairOf(stored.pairs?.[s], basePair)]));
  } else {
    // Configuração salva na v6.7 (colunas antigas): risco e recuperação valiam pra todos os pares.
    const profile = row.riskProfile as RiskProfile;
    const legacyPair = pairOf(
      {
        riskProfile: profile,
        riskPct: profile === "custom" ? Number(row.riskPct ?? RISK_PROFILES.moderate) : RISK_PROFILES[profile],
        recovery: row.recovery,
        recoveryLevels: row.recoveryLevels,
      },
      basePair
    );
    config = {
      ...base,
      symbols: row.symbols.filter((s) => (ROBOT_SYMBOLS as readonly string[]).includes(s)),
      maxPositions: row.maxPositions,
      dailyGoalPct: Number(row.dailyGoalPct),
      dailyLossPct: Number(row.dailyLossPct),
      startHour: row.startHour,
      endHour: row.endHour,
      newsFilter: row.newsFilter,
      pairs: Object.fromEntries(ROBOT_SYMBOLS.map((s) => [s, { ...legacyPair }])),
    };
  }
  delete (config as Partial<StoredParams>).admin;
  // 2026-12-02: Estratégia 1 removida pelo cliente = lista vazia salva (o robô não abre nada nela). Só volta pro padrão
  // quando a conta nunca foi configurada.
  if (!config.symbols.length && !stored) config.symbols = base.symbols;
  config.slots = cleanSlots(stored?.slots, basePair);
  // v7.9.11: estratégia de notícias pelo portal (só existe depois que o cliente mexe nela)
  if (stored?.newsStrategy) config.newsStrategy = cleanNewsStrategy(stored.newsStrategy);
  else delete config.newsStrategy;
  if (typeof stored?.name1 === "string" && stored.name1.trim()) config.name1 = stored.name1.trim().slice(0, 40);
  else delete config.name1;
  if (stored?.weekendClose === false) config.weekendClose = false;
  else delete config.weekendClose;
  const admin = stored?.admin === true;
  return { ...(admin ? config : enforcePolicy(config, policy)), updatedAt: row.updatedAt, admin };
}

export async function getRobotConfig(product: string, login: string) {
  const [[row], policy, def] = await Promise.all([
    db()
      .select()
      .from(schema.robotSettings)
      .where(and(eq(schema.robotSettings.product, product), eq(schema.robotSettings.login, login))),
    getRobotPolicy(),
    getDefaultStrategy(),
  ]);
  return toConfig(row, policy, def);
}

export type ConfigInput = ConfigValues;
export type ConfigError = "symbols" | "risk" | "goal" | "loss" | "levels" | "positions" | "hours" | "days" | "dd" | "news" | "strategy";

const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const inList = (v: unknown, list: readonly number[]) => list.includes(v as number);
const isBool = (v: unknown) => typeof v === "boolean";

function validatePair(p: PairParams, isAdmin: boolean): ConfigError | null {
  if (p.riskProfile === "custom") {
    if (!isAdmin || !(Number(p.riskPct) >= 0.01 && Number(p.riskPct) <= 10)) return "risk"; // 0,01% = lote mínimo da corretora (o robô nunca abre abaixo dele)
  } else if (!(p.riskProfile in RISK_PROFILES)) return "risk";
  if (!inList(p.goalPct, PCT_OPTIONS)) return "goal";
  if (!inList(p.lossPct, PCT_OPTIONS)) return "loss";
  if (!isInt(p.recoveryLevels, 1, 10)) return "levels";
  if (
    !isInt(p.direction, 0, 2) ||
    !isInt(p.rsiZone, 0, 9) ||
    !inList(p.rsiPeriod, RSI_PERIODS) ||
    !inList(p.rsiTf, RSI_TIMEFRAMES) ||
    !inList(p.adxLevel, ADX_LEVELS) ||
    !isInt(p.zonesMode, 0, 2) ||
    ![p.recovery, p.recoveryOpposite, p.breakout, p.pending, p.atr, p.adx, p.zones, p.breakEven, p.trailing].every(isBool)
  )
    return "strategy";
  // v7
  const range = (k: "beTrigger" | "beOffset" | "trailStart" | "trailDistance" | "trailStep" | "profitPips" | "lossPips" | "zoneCandles" | "zoneTolerance") => {
    const r = paramDef(k).range!;
    return (r.auto && p[k] === 0) || isInt(p[k], r.min, r.max);
  };
  const tfList = (list: unknown, allowEmpty: boolean) =>
    Array.isArray(list) && (allowEmpty || list.length > 0) && list.every((x) => inList(x, TIMEFRAMES));
  if (
    !(["beTrigger", "beOffset", "trailStart", "trailDistance", "trailStep", "profitPips", "lossPips", "zoneCandles", "zoneTolerance"] as const).every(range) ||
    ![p.profitClose, p.lossClose, p.adxRising].every(isBool) ||
    !tfList(p.zoneTfs, false) ||
    !tfList(p.zoneLines, true) ||
    !inList(p.adxTf, FILTER_TFS) ||
    !inList(p.adxPeriod, ADX_PERIODS) ||
    !inList(p.atrTf, FILTER_TFS) ||
    !inList(p.atrPeriod, ATR_PERIODS) ||
    !inList(p.atrBars, ATR_BARS) ||
    !inList(p.atrMin, ATR_MIN_RATIOS) ||
    !inList(p.atrMax, ATR_MAX_RATIOS) ||
    p.atrMin >= p.atrMax ||
    !inList(p.mesa, MESA_LEVELS) ||
    !inList(p.minRR, MIN_RR_OPTIONS)
  )
    return "strategy";
  // v7.8: lote fixo e saídas por valor/% (valores com até 2 casas; 0 = automático)
  if (!inList(p.fixedLot, FIXED_LOTS) || !EXIT_UNITS.includes(p.exitUnit) || !EXIT_UNITS.includes(p.mgmtUnit)) return "strategy";
  if (!inList(p.lotPer ?? 0, LOT_PER_OPTIONS) || !inList(p.htfRsi ?? 0, HTF_RSI_LEVELS)) return "strategy";
  // v7.9.8: disjuntor e horário do par (UTC)
  if (!inList(p.circuitLosses ?? 0, CB_LOSSES) || !inList(p.circuitMinutes ?? 60, CB_MINUTES)) return "strategy";
  // v7.9.9: motor de entrada
  if (!ENGINE_IDS.includes(p.engine ?? 0) || ![p.engineP1 ?? 0, p.engineP2 ?? 0, p.engineP3 ?? 0].every((v) => isInt(v, 0, 1000))) return "strategy";
  if (!isInt(p.pairStartHour ?? 0, 0, 23) || !isInt(p.pairEndHour ?? 24, 1, 24) || (p.pairStartHour ?? 0) === (p.pairEndHour ?? 24)) return "hours";
  // v7.9.19
  if (!inList(p.volStop ?? 0, VOL_STOPS) || !inList(p.volRatio ?? 1, VOL_RATIOS) || !inList(p.trendTf ?? 0, TREND_TFS) || !inList(p.adxMin ?? 0, ADX_MINS)) return "strategy";
  // v7.9.22 (v8): receita da régua dos laboratórios - só chaves conhecidas, inteiros dentro do limite; com receita o tempo máximo vai de 1 a 240 h
  if (p.recipe !== undefined) {
    if (!p.recipe || typeof p.recipe !== "object" || Array.isArray(p.recipe)) return "strategy";
    for (const [k, v] of Object.entries(p.recipe)) if (!(k in RECIPE_KEYS) || !isInt(v, 0, RECIPE_KEYS[k])) return "strategy";
    if (!maxHoldOk(p.maxHold ?? 0)) return "strategy";
  } else if (!inList(p.maxHold ?? 0, MAX_HOLDS)) return "strategy";
  const valueOk = (unit: ExitUnit, keys: readonly (keyof PairParams)[]) =>
    keys.every((k) => {
      const v = p[k] as unknown;
      return typeof v === "number" && Number.isFinite(v) && v >= 0 && (unit === "pips" || v <= EXIT_VALUE_MAX[unit]);
    });
  if (!valueOk(p.exitUnit, EXIT_VALUE_KEYS) || !valueOk(p.mgmtUnit, MGMT_VALUE_KEYS)) return "strategy";
  return null;
}

// Confere tudo que vem do formulário (nunca confiar no navegador). Personalizado só pra admin.
// Os limites do admin (opções ocultas/bloqueadas) não dão erro: no salvar, o que não é permitido volta pro padrão.
// allowedKeys = os 8 pares + os ativos que a corretora da conta tem (src/lib/broker-symbols.ts allowedSymbolKeys).
export function validateConfig(input: ConfigInput, isAdmin: boolean, allowedKeys: Set<string>): ConfigError | null {
  if (
    !Array.isArray(input.symbols) ||
    input.symbols.length > MAX_SYMBOLS ||
    new Set(input.symbols).size !== input.symbols.length ||
    input.symbols.some((s) => typeof s !== "string" || !SYMBOL_KEY.test(s) || !(isStandardSymbol(s) || allowedKeys.has(s)))
  )
    return "symbols";
  if (!input.pairs || typeof input.pairs !== "object" || Object.keys(input.pairs).length > MAX_PAIR_KEYS) return "strategy";
  if (!inList(input.dailyGoalPct, PCT_OPTIONS)) return "goal";
  if (!inList(input.dailyLossPct, PCT_OPTIONS)) return "loss";
  if (!isInt(input.maxPositions, 1, isAdmin ? MAX_POSITIONS_ADMIN : MAX_POSITIONS)) return "positions";   // v8: admin até 300 (robô v7.9.22)
  if (!inList(input.ddPct, DD_OPTIONS)) return "dd";
  if (!isInt(input.startHour, 0, 23) || !isInt(input.endHour, 1, 24) || input.endHour <= input.startHour) return "hours";
  if (!Array.isArray(input.days) || !input.days.length || input.days.some((d) => !isInt(d, 0, 6))) return "days";
  if (
    !isBool(input.newsFilter) ||
    !isBool(input.newsMedium) ||
    !inList(input.newsBefore, NEWS_MINUTES) ||
    !inList(input.newsAfter, NEWS_MINUTES) ||
    !isInt(input.newsClose, 0, 3)
  )
    return "news";
  for (const s of new Set([...ROBOT_SYMBOLS, ...input.symbols])) if (!input.pairs[s]) return "strategy";
  // 2026-12-01: estratégias 2 e 3 editadas na mesma tela (pares e ajustes de cada par; o resto da conta é o da estratégia 1)
  for (const k of SLOT_KEYS) {
    const sl = input.slots?.[k];
    if (!sl) continue;
    if (
      !Array.isArray(sl.symbols) ||
      !sl.symbols.length ||
      sl.symbols.length > MAX_SYMBOLS ||
      new Set(sl.symbols).size !== sl.symbols.length ||
      sl.symbols.some((s) => typeof s !== "string" || !SYMBOL_KEY.test(s) || !(isStandardSymbol(s) || allowedKeys.has(s)))
    )
      return "symbols";
    if (!sl.pairs || typeof sl.pairs !== "object") return "strategy";
    for (const s of sl.symbols) {
      if (!sl.pairs[s]) return "strategy";
      const error = validatePair(sl.pairs[s], isAdmin);
      if (error) return error;
    }
  }
  for (const [s, p] of Object.entries(input.pairs)) {
    if (!SYMBOL_KEY.test(s) || !p || typeof p !== "object") return "strategy";
    const error = validatePair(p, isAdmin);
    if (error) return error;
  }
  return null;
}

// editSlots = a tela "Configurar robô" manda as estratégias 2 e 3 junto (as que não vierem ficam desligadas).
// Sem editSlots (aplicar estratégia salva, copiar do ranking) as estratégias 2 e 3 da conta ficam como estão.
export async function saveRobotConfig(
  product: string,
  login: string,
  raw: ConfigInput,
  updatedBy: string,
  isAdmin: boolean,
  policy: RobotPolicy,
  editSlots = false,
  fromPlan = false,
  news?: NewsStrategy, // v7.9.11: só a tela da estratégia de notícias manda; sem = fica a que estava salva
  resetSince: string[] = [], // 2026-12-10: vagas cuja estratégia foi TROCADA (Assistente) - o painel conta do zero
) {
  const input = isAdmin ? raw : enforcePolicy(raw, policy);
  const [prev] = await db()
    .select({ params: schema.robotSettings.params })
    .from(schema.robotSettings)
    .where(and(eq(schema.robotSettings.product, product), eq(schema.robotSettings.login, login)));
  const keepSlots = (prev?.params as { slots?: StrategySlots } | null)?.slots;
  const symbols = [...ROBOT_SYMBOLS.filter((s) => input.symbols.includes(s)), ...input.symbols.filter((s) => !isStandardSymbol(s))];
  const norm = (p: PairParams): PairParams => ({
    ...p,
    riskPct: p.riskProfile === "custom" ? Number(p.riskPct) : RISK_PROFILES[p.riskProfile],
    zoneTfs: TIMEFRAMES.filter((t) => p.zoneTfs.includes(t)),
    zoneLines: TIMEFRAMES.filter((t) => p.zoneLines.includes(t)),
  });
  const pairs = Object.fromEntries(pairKeys(symbols, input.pairs).map((s) => [s, norm(input.pairs[s])])) as Record<string, PairParams>;
  let slots: StrategySlots | undefined = keepSlots;
  const { allowedSlotsForLogin } = await import("@/lib/addons");
  // 2026-12-14 (v8): o admin tinha teto fixo de 10 - salvar (Configurar robô ou Assistente) APAGAVA as estratégias 11+ das contas
  // com até 50 vagas. Agora vale o limite da conta (licença do admin = 50 com robô v8), e o admin nunca fica abaixo de 10.
  const allowed = Math.max(isAdmin ? 10 : 0, await allowedSlotsForLogin(login));
  if (editSlots) {
    slots = {};
    for (const k of SLOT_KEYS) {
      const sl = input.slots?.[k];
      if (!sl?.symbols?.length || Number(k) > allowed) continue;
      const syms = [...ROBOT_SYMBOLS.filter((s) => sl.symbols.includes(s)), ...sl.symbols.filter((s) => !isStandardSymbol(s))];
      slots[k] = {
        name: String(sl.name ?? "").trim().slice(0, 40) || keepSlots?.[k]?.name || `Estratégia ${k}`,
        strategyId: keepSlots?.[k]?.strategyId ?? null,
        symbols: syms,
        pairs: Object.fromEntries(syms.map((s) => [s, norm(sl.pairs[s])])),
      };
    }
  }
  // 2026-12-03: lugar que estava vazio e ganhou estratégia = começa do zero no painel (removeu a antiga e pôs outra)
  const at = new Date();
  const prevParams = prev?.params as Partial<StoredParams> | null | undefined;
  const slotSince: SlotSince = { ...(prevParams?.slotSince ?? {}) };
  for (const k of ["1", ...SLOT_KEYS] as const) {
    const now = k === "1" ? symbols : (slots?.[k]?.symbols ?? []);
    const before = k === "1" ? (prevParams?.symbols ?? []) : (prevParams?.slots?.[k]?.symbols ?? []);
    if (!now.length) delete slotSince[k];
    else if ((prevParams && !before.length) || resetSince.includes(k)) slotSince[k] = at.toISOString();
  }
  const params: StoredParams = {
    symbols,
    maxPositions: input.maxPositions,
    ddPct: input.ddPct,
    dailyGoalPct: input.dailyGoalPct,
    dailyLossPct: input.dailyLossPct,
    startHour: input.startHour,
    endHour: input.endHour,
    days: [...new Set(input.days)].sort(),
    newsFilter: input.newsFilter,
    newsMedium: input.newsMedium,
    newsBefore: input.newsBefore,
    newsAfter: input.newsAfter,
    newsClose: input.newsClose,
    pairs,
    ...(slots && Object.keys(slots).length ? { slots } : {}),
    ...(Object.keys(slotSince).length ? { slotSince } : {}),
    ...(symbols.length && typeof input.name1 === "string" && input.name1.trim() ? { name1: input.name1.trim().slice(0, 40) } : {}),
    ...(news ? { newsStrategy: cleanNewsStrategy(news) } : prevParams?.newsStrategy ? { newsStrategy: cleanNewsStrategy(prevParams.newsStrategy) } : {}),
    ...(input.weekendClose === false ? { weekendClose: false } : {}),
    admin: isAdmin,
  };
  const first = pairs[symbols[0]] ?? DEFAULT_PAIR; // Estratégia 1 vazia (removida): campos antigos com o padrão
  // Colunas antigas continuam preenchidas (resumo; o robô v6.7 lê só esses campos).
  const values = {
    symbols,
    riskProfile: first.riskProfile,
    riskPct: first.riskProfile === "custom" ? first.riskPct.toFixed(2) : null,
    dailyGoalPct: input.dailyGoalPct.toFixed(2),
    dailyLossPct: input.dailyLossPct.toFixed(2),
    recovery: first.recovery,
    recoveryLevels: first.recoveryLevels,
    newsFilter: input.newsFilter,
    maxPositions: input.maxPositions,
    startHour: input.startHour,
    endHour: input.endHour,
    params,
    updatedBy,
    updatedAt: at,
  };
  await db()
    .insert(schema.robotSettings)
    .values({ product, login, ...values })
    .onConflictDoUpdate({ target: [schema.robotSettings.product, schema.robotSettings.login], set: values });
  // v7: cada configuração salva fica no histórico (a Ai X Intelligence liga cada operação aos ajustes que ela usou).
  await recordConfigHistory(product, login, params);
  // 2026-12-03: Estratégia 1 sem nenhum par do plano do Assistente IA (removida ou trocada) = o plano deixa de valer
  // (antes o Assistente seguia com "Parabéns" e o automático religava os pares no dia útil seguinte)
  // (quem salva pelo próprio Assistente - ativar ou reanálise automática - não conta)
  if (!fromPlan) {
    const { dropStalePlan } = await import("@/lib/plan");
    await dropStalePlan(product, login, symbols);
  }
  return at;
}

// 2026-11-30: versão da configuração salva (hora da última gravação). O formulário manda a versão que carregou; se a do banco
// for outra, alguém salvou depois (outra aba, outro aparelho, o admin) e o salvamento é recusado em vez de apagar a mais nova.
export async function robotConfigVersion(product: string, login: string): Promise<string | null> {
  const [row] = await db()
    .select({ at: schema.robotSettings.updatedAt })
    .from(schema.robotSettings)
    .where(and(eq(schema.robotSettings.product, product), eq(schema.robotSettings.login, login)));
  return row ? row.at.toISOString() : null;
}

const n = (v: number) => String(Math.round(v * 100) / 100);
const b = (v: boolean) => (v ? 1 : 0);

// v7.5: viés do dia do trader sênior (IA) por par: 0 nenhum, 1 compra, 2 venda, 3 os dois, 4 não operar.
export function pairPayload(p: PairParams, bias = 0) {
  // v7.8: com a unidade em valor ou %, as chaves de pips vão 0 (automático): robô antigo nunca lê dinheiro como pip.
  const ue = EXIT_UNIT_CODE[p.exitUnit ?? "pips"] ?? 0;
  const um = EXIT_UNIT_CODE[p.mgmtUnit ?? "pips"] ?? 0;
  const pip = (on: number, v: number) => (on ? 0 : v);
  const val = (v: number | undefined) => n(Number(v ?? 0));
  return [
    `r:${n(p.riskPct)}`,
    `g:${n(p.goalPct)}`,
    `l:${n(p.lossPct)}`,
    `d:${p.direction}`,
    `rc:${b(p.recovery)}`,
    `lv:${p.recoveryLevels}`,
    `rd:${b(p.recoveryOpposite)}`,
    `rz:${p.rsiZone}`,
    `rp:${p.rsiPeriod}`,
    `rt:${p.rsiTf}`,
    `iv:${b(p.breakout)}`,
    `em:${b(p.pending)}`,
    `at:${b(p.atr)}`,
    `ax:${b(p.adx)}`,
    `al:${p.adxLevel}`,
    `zn:${b(p.zones)}`,
    `zm:${p.zonesMode}`,
    `be:${b(p.breakEven)}`,
    `tr:${b(p.trailing)}`,
    // v7 (o v6.9 ignora chaves que não conhece). Pips do par, 0 = automático. Zonas: bits na ordem M1,M5,M15,M30,H1,H4,D1,W1,MN.
    `bt:${pip(um, p.beTrigger)}`,
    `bo:${pip(um, p.beOffset)}`,
    `ts:${pip(um, p.trailStart)}`,
    `td:${pip(um, p.trailDistance)}`,
    `tt:${pip(um, p.trailStep)}`,
    `pe:${b(p.profitClose)}`,
    `pp:${pip(ue, p.profitPips)}`,
    `le:${b(p.lossClose)}`,
    `lp:${pip(ue, p.lossPips)}`,
    `zu:${tfMask(p.zoneTfs)}`,
    `zs:${tfMask(p.zoneLines)}`,
    `zc:${p.zoneCandles}`,
    `zt:${p.zoneTolerance}`,
    `xt:${p.adxTf}`,
    `xp:${p.adxPeriod}`,
    `xr:${b(p.adxRising)}`,
    `yt:${p.atrTf}`,
    `yp:${p.atrPeriod}`,
    `yb:${p.atrBars}`,
    `yn:${n(p.atrMin)}`,
    `yx:${n(p.atrMax)}`,
    // v7.5 Mesa de Análise (o v7.4 ignora): rigor, risco/retorno mínimo × 10 e o viés do dia da IA
    `ms:${p.mesa ?? DEFAULT_PAIR.mesa}`,
    `rr:${Math.round((p.minRR ?? DEFAULT_PAIR.minRR) * 10)}`,
    `ai:${bias}`,
    // v7.8 (o v7.7 ignora): lote fixo, unidades e valores
    `fl:${n(p.fixedLot ?? 0)}`,
    `ue:${ue}`,
    `um:${um}`,
    ...(ue ? [`vp:${val(p.profitValue)}`, `vl:${val(p.lossValue)}`] : []),
    ...(um
      ? [`vbt:${val(p.beTriggerValue)}`, `vbo:${val(p.beOffsetValue)}`, `vts:${val(p.trailStartValue)}`, `vtd:${val(p.trailDistanceValue)}`, `vtt:${val(p.trailStepValue)}`]
      : []),
    // v7.9.4 (o v7.9.3 ignora): RSI 14 do tempo maior e lote pelo saldo
    `hr:${p.htfRsi ?? 0}`,
    `lb:${n(p.lotPer ?? 0)}`,
    // v7.9.8 (o v7.9.7 ignora): disjuntor e horário do par em UTC
    `cb:${p.circuitLosses ?? 0}`,
    `cbm:${p.circuitMinutes ?? 60}`,
    `ph1:${p.pairStartHour ?? 0}`,
    `ph2:${p.pairEndHour ?? 24}`,
    // v7.9.9 (o v7.9.8 ignora): motor de entrada e os ajustes dele
    `en:${p.engine ?? 0}`,
    `ep1:${p.engineP1 ?? 0}`,
    `ep2:${p.engineP2 ?? 0}`,
    `ep3:${p.engineP3 ?? 0}`,
    // v7.9.19 (o v7.9.18 ignora): saída pela volatilidade, tendência, ADX mínimo e horas máximas do par
    `vs:${p.volStop ?? 0}`,
    `vr:${Math.round((p.volRatio ?? 1) * 10)}`,
    `vm:${p.volTrail ? 1 : 0}`,
    `tg:${p.trendTf ?? 0}`,
    `ad:${p.adxMin ?? 0}`,
    `mh:${p.maxHold ?? 0}`,
    // v7.9.22 (o v7.9.21 ignora): receita da régua dos laboratórios (motores 14+)
    ...Object.entries(p.recipe ?? {}).filter(([k, v]) => k in RECIPE_KEYS && Number.isInteger(v)).map(([k, v]) => `${k}:${v}`),
  ].join(",");
}

const tfMask = (list: number[]) => TIMEFRAMES.reduce((m, t, i) => (list.includes(t) ? m | (1 << i) : m), 0);

// Texto que o robô recebe (sem "|", que separa os campos da resposta). Ex.:
// sym=XAUUSD,EURUSD;risk=2;goal=10.5;loss=5.5;rec=1;lv=10;news=1;max=10;h1=0;h2=22;dd=30;days=0123456;nm=0;nb=30;na=30;nc=3;
// p.XAUUSD=r:2,g:0,...;p.EURUSD=...;ver=3f9a1c2b7d10
// risk/rec/lv = do 1º par (o robô v6.7 só entende esses); v6.8+ usa os "p.PAR". ver = muda sempre que algo muda.
// v6.9: manda os ajustes de TODOS os pares (os desligados também) - o backtest usa os do par testado.
// "sn1=Impulso a favor da tendência^Trend impulse^Impulso a favor de la tendencia" - a estratégia pronta reconhecida no lugar,
// senão o nome dado pelo cliente (2 e 3). Sem os separadores da configuração.
function slotNames(c: ConfigValues) {
  const clean = (t: string) => t.replace(/[;|=,~^\s]+/g, " ").trim().slice(0, 40);
  const groups: [string, string[], Record<string, PairParams>, string][] = [
    ["1", c.symbols, c.pairs, c.name1 ?? ""],
    ...SLOT_KEYS.map((k) => [k, c.slots?.[k]?.symbols ?? [], c.slots?.[k]?.pairs ?? {}, c.slots?.[k]?.name ?? ""] as [string, string[], Record<string, PairParams>, string]),
  ];
  return groups.flatMap(([k, symbols, pairs, custom]) => {
    if (!symbols.length) return [];
    const st = slotBankMatch(symbols, pairs);
    if (st) return [`sn${k}=${clean(st.name.pt)}^${clean(st.name.en)}^${clean(st.name.es)}`];
    const own = clean(custom);
    return own && !/^Estrat[ée]gia \d+$/i.test(own) ? [`sn${k}=${own}`] : [];
  });
}

// ns=1;nsp=USD:USDJPY,EUR:EURUSD;nsd=120;nss=240;nsa=120;nst=90;nsm=5;nsc=15;nsh=60;nsl=0.01;nsi=1
function newsPayload(ns: NewsStrategy | undefined) {
  if (!ns) return [];
  const pairs = Object.entries(ns.pairs).map(([c, p]) => `${c}:${p}`);
  return [
    `ns=${b(ns.on && pairs.length > 0)}`,
    `nsp=${pairs.join(",") || "-"}`,
    `nsd=${ns.dist}`,
    `nss=${ns.stop}`,
    `nsa=${ns.trailArm}`,
    `nst=${ns.trailDist}`,
    `nsm=${ns.armMin}`,
    `nsc=${ns.cancelMin}`,
    `nsh=${ns.holdMin}`,
    `nsl=${n(ns.lots)}`,
    `nsi=${b(ns.medium)}`,
    // 2026-12-15 robô v7.9.23: modo CONTRA O EXAGERO (robô antigo ignora - e o /api/license/check manda a estratégia desligada pra ele)
    `nsx=1`,
    `nsw=${NEWS_FADE.waitSec}`,
    `nsk=${NEWS_FADE.spike}`,
    `nsr=${NEWS_FADE.tpR10}`,
  ];
}

export function configPayload(c: ConfigValues, bias: Record<string, number> = {}, accountGoalPct?: number, accountLossPct?: number, maxRiskPct?: number) {
  const first = c.pairs[c.symbols[0]] ?? DEFAULT_PAIR;
  const body = [
    `sym=${[...c.symbols, ...SLOT_KEYS.flatMap((k) => (c.slots?.[k]?.symbols ?? []).map((s) => `${s}~${k}`))].join(",")}`,
    `risk=${n(first.riskPct)}`,
    `goal=${n(c.dailyGoalPct)}`,
    `loss=${n(c.dailyLossPct)}`,
    `rec=${b(first.recovery)}`,
    `lv=${first.recoveryLevels}`,
    `news=${b(c.newsFilter)}`,
    `max=${c.maxPositions}`,
    `h1=${c.startHour}`,
    `h2=${c.endHour}`,
    `dd=${n(c.ddPct)}`,
    `days=${c.days.join("")}`,
    `nm=${b(c.newsMedium)}`,
    `nb=${c.newsBefore}`,
    `na=${c.newsAfter}`,
    `nc=${c.newsClose}`,
    // 2026-12-11: só vai quando a conta DESLIGOU o fechamento de sexta (robô v7.9.20+; o antigo ignora e segue fechando)
    ...(c.weekendClose === false ? ["wk=0"] : []),
    ...[...new Set([...ROBOT_SYMBOLS, ...c.symbols])].map((s) => `p.${s}=${pairPayload(c.pairs[s] ?? DEFAULT_PAIR, bias[s] ?? 0)}`),
    // v7.9.6: pares das estratégias 2 e 3 ("XAUUSD~2"); robô antigo não acha esse nome na corretora e ignora
    ...SLOT_KEYS.flatMap((k) => (c.slots?.[k]?.symbols ?? []).map((s) => `p.${s}~${k}=${pairPayload(c.slots![k]!.pairs[s] ?? DEFAULT_PAIR, bias[s] ?? 0)}`)),
    // v7.9.10: nome de cada estratégia pro painel do robô (pt^en^es); robô antigo ignora a chave
    ...slotNames(c),
    // v7.9.11: estratégia de notícias (robô antigo ignora; sem as chaves o robô segue o gráfico)
    ...newsPayload(c.newsStrategy),
    // v7.9.14 (2026-12-08): META DO DIA DA CONTA inteira (robô + sinais + notícias); robô antigo ignora a chave
    ...(accountGoalPct != null ? [`ag=${n(accountGoalPct)}`] : []),
    // 2026-12-10: limite de perda do dia da conta (robô v7.9.16+; o antigo ignora a chave)
    ...(accountLossPct != null ? [`aloss=${n(accountLossPct)}`] : []),
    // 2026-12-18: proteção de banca pequena, ligada pelo cliente (robô v7.9.24+; sem a chave = desligada; o antigo ignora)
    ...(maxRiskPct != null && maxRiskPct > 0 ? [`mrk=${n(maxRiskPct)}`] : []),
  ].join(";");
  return `${body};ver=${createHash("sha256").update(body).digest("hex").slice(0, 12)}`;
}

// 2026-12-11 (ERRO REAL, 2 perdas no ouro nas demos): o robô v7.9.18 recebeu estratégias com motores 11/12 (que só existem no
// v7.9.19), não reconheceu o motor, caiu no padrão e abriu 2 vendas na hora. Regra: o robô SÓ recebe o par de uma estratégia
// se a versão dele tiver o motor e os filtros que ela usa; senão o par não vai (o robô não abre nada nele e segue cuidando
// das ordens que já estão abertas). Versão desconhecida = manda tudo (1ª conexão).
export function robotNeeds(p: PairParams | undefined): [number, number, number] | null {
  if (!p) return null;
  const en = p.engine ?? 0;
  if (en >= 14 || (p.recipe && Object.keys(p.recipe).length > 0)) return [7, 9, 22];   // v8: motores e receita da régua dos laboratórios
  if (en >= 11 || (p.volStop ?? 0) > 0 || (p.trendTf ?? 0) > 0 || (p.adxMin ?? 0) > 0 || (p.maxHold ?? 0) > 0) return [7, 9, 19];
  if (en === 10) return [7, 9, 18];
  if (en >= 1) return [7, 9, 9];
  return null;
}

export function fitToRobot(c: ConfigValues, version: string | null | undefined, atLeast: (v: string, min: number[]) => boolean): ConfigValues {
  if (!version || !/v\d+\.\d+/.test(version)) return c;
  const ok = (p: PairParams | undefined) => {
    const need = robotNeeds(p);
    return !need || atLeast(version, need);
  };
  const slots = c.slots
    ? Object.fromEntries(Object.entries(c.slots).map(([k, sl]) => [k, sl ? { ...sl, symbols: sl.symbols.filter((s) => ok(sl.pairs[s])) } : sl]))
    : c.slots;
  return { ...c, symbols: c.symbols.filter((s) => ok(c.pairs[s])), slots: slots as ConfigValues["slots"] };
}

export const MAX_POSITIONS_ADMIN = 300;
export { ROBOT_SYMBOLS, RISK_PROFILES, PCT_OPTIONS, MAX_POSITIONS };
