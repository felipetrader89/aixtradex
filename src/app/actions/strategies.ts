"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { getRobotConfig, getRobotPolicy, saveRobotConfig, validateConfig, type ConfigError, type ConfigInput } from "@/lib/robot-settings";
import { allowedSymbolKeys } from "@/lib/broker-symbols";
import { recordConfigHistory } from "@/lib/intelligence";
import { DEFAULT_PAIR, NEWS_DEFAULT, SLOT_KEYS, cleanNewsStrategy, enforcePolicy, type NewsStrategy, type PairParams, type SlotKey, type StrategySlots } from "@/lib/robot-options";

// Estratégias salvas do cliente (2026-11-30): a configuração inteira do robô guardada com nome ("Estratégia 1", "Estratégia 2"...),
// pra aplicar de novo nesta conta ou em outra conta dele. Até 30 por cliente.

const MAX_STRATEGIES = 30;
const BASE_NAME: Record<string, string> = { pt: "Estratégia", en: "Strategy", es: "Estrategia" };

export type StrategyItem = { id: number; name: string; symbols: string[]; sourceLogin: string | null; createdAt: string };

async function mine(userId: string) {
  return db()
    .select()
    .from(schema.robotStrategies)
    .where(and(eq(schema.robotStrategies.userId, userId), eq(schema.robotStrategies.product, PRODUCT.slug)))
    .orderBy(desc(schema.robotStrategies.updatedAt));
}

const view = (r: typeof schema.robotStrategies.$inferSelect): StrategyItem => ({
  id: r.id,
  name: r.name,
  symbols: ((r.config as ConfigInput).symbols ?? []).slice(0, 20),
  sourceLogin: r.sourceLogin,
  createdAt: r.createdAt.toISOString(),
});

export async function listStrategies(): Promise<StrategyItem[]> {
  const user = await getCurrentUser();
  return user ? (await mine(user.id)).map(view) : [];
}

const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 60);

// Salva a configuração que está na tela (mesmo sem ter clicado em Salvar na conta). Sem nome: "Estratégia N" (o próximo número livre).
export async function saveStrategyAction(
  login: string,
  values: ConfigInput,
  locale: string,
  name?: string
): Promise<{ ok: true; items: StrategyItem[] } | { ok: false; error: ConfigError | "denied" | "limit" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  const error = validateConfig(values, user.isAdmin, await allowedSymbolKeys(PRODUCT.slug, login));
  if (error) return { ok: false, error };
  const list = await mine(user.id);
  if (list.length >= MAX_STRATEGIES) return { ok: false, error: "limit" };
  const base = BASE_NAME[locale] ?? BASE_NAME.pt;
  const used = list.map((s) => new RegExp(`^${base} (\\d+)$`).exec(s.name)?.[1]).map(Number).filter(Number.isFinite);
  const finalName = cleanName(name ?? "") || `${base} ${Math.max(0, ...used) + 1}`;
  await db().insert(schema.robotStrategies).values({ userId: user.id, product: PRODUCT.slug, name: finalName, config: values, sourceLogin: login });
  return { ok: true, items: (await mine(user.id)).map(view) };
}

export async function renameStrategyAction(id: number, name: string): Promise<{ ok: boolean; items: StrategyItem[] }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, items: [] };
  const clean = cleanName(name);
  if (clean)
    await db()
      .update(schema.robotStrategies)
      .set({ name: clean, updatedAt: new Date() })
      .where(and(eq(schema.robotStrategies.id, id), eq(schema.robotStrategies.userId, user.id)));
  return { ok: Boolean(clean), items: (await mine(user.id)).map(view) };
}

export async function deleteStrategyAction(id: number): Promise<{ ok: boolean; items: StrategyItem[] }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, items: [] };
  await db().delete(schema.robotStrategies).where(and(eq(schema.robotStrategies.id, id), eq(schema.robotStrategies.userId, user.id)));
  return { ok: true, items: (await mine(user.id)).map(view) };
}

// Aplica uma estratégia salva numa conta e já salva (o robô pega em até 30 s). Pares que a corretora desta conta não tem ficam de fora.
export async function applyStrategyAction(
  login: string,
  id: number
): Promise<{ ok: true; values: ConfigInput; skipped: string[]; version: string } | { ok: false; error: ConfigError | "denied" | "notFound" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  const [row] = await db()
    .select()
    .from(schema.robotStrategies)
    .where(and(eq(schema.robotStrategies.id, id), eq(schema.robotStrategies.userId, user.id)));
  if (!row) return { ok: false, error: "notFound" };
  const allowed = await allowedSymbolKeys(PRODUCT.slug, login);
  const stored = row.config as ConfigInput;
  const current = await getRobotConfig(PRODUCT.slug, login);
  const symbols = stored.symbols.filter((s) => allowed.has(s));
  const skipped = stored.symbols.filter((s) => !allowed.has(s));
  // pares que a estratégia não tem mantêm o que a conta já tinha (o formulário exige os 8 de sempre)
  const input: ConfigInput = { ...stored, symbols, pairs: { ...current.pairs, ...stored.pairs } };
  const error = validateConfig(input, user.isAdmin, allowed);
  if (error) return { ok: false, error };
  await saveRobotConfig(PRODUCT.slug, login, input, user.email, user.isAdmin, await getRobotPolicy());
  const { updatedAt, admin: _a, ...values } = await getRobotConfig(PRODUCT.slug, login);
  void _a;
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, values, skipped, version: updatedAt ? updatedAt.toISOString() : "" };
}

// Ranking → "Copiar pra minha conta e ativar": põe a configuração do ranking no par da conta escolhida, liga o par e salva.
// O tamanho da posição continua o da conta do cliente (perfil, risco, lote fixo, meta e limite do par); alvo/perda em dinheiro
// são ajustados à proporção do saldo (ex.: $5 numa conta de 5.000 viram $0,50 numa de 500).
export async function copyRankedConfigAction(
  login: string,
  symbol: string,
  fp: string
): Promise<{ ok: true } | { ok: false; error: ConfigError | "denied" | "notFound" | "pair" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  if (!/^[a-f0-9]{32}$/.test(fp)) return { ok: false, error: "notFound" };
  const { rankedParams, SIZING_KEYS } = await import("@/lib/ranking");
  const ranked = await rankedParams(symbol, fp);
  if (!ranked) return { ok: false, error: "notFound" };
  const allowed = await allowedSymbolKeys(PRODUCT.slug, login);
  // 2026-12-07: a corretora do cliente pode chamar o ativo de outro jeito (US30 x US30c, BTCUSD x BTCUSDT) - usa o equivalente
  if (!allowed.has(symbol)) {
    const { canonSymbol } = await import("@/lib/market-assets");
    const same = [...allowed].find((a) => canonSymbol(a) === canonSymbol(symbol));
    if (!same) return { ok: false, error: "pair" };
    symbol = same;
  }
  const current = await getRobotConfig(PRODUCT.slug, login);
  const [stat] = await db()
    .select({ balance: schema.accountStats.balance })
    .from(schema.accountStats)
    .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login)));
  const target = Number(stat?.balance ?? 0);
  const ratio = target > 0 && ranked.sourceBalance > 0 ? target / ranked.sourceBalance : 1;
  const mine = current.pairs[symbol] ?? current.pairs[current.symbols[0]];
  const next = { ...ranked.params } as Record<string, unknown>;
  for (const k of SIZING_KEYS) next[k] = (mine as Record<string, unknown>)[k];
  const scale = (keys: string[]) => keys.forEach((k) => (next[k] = Math.round(Number(next[k] ?? 0) * ratio * 100) / 100));
  if (next.exitUnit === "money") scale(["profitValue", "lossValue"]);
  if (next.mgmtUnit === "money") scale(["beTriggerValue", "beOffsetValue", "trailStartValue", "trailDistanceValue", "trailStepValue"]);
  const symbols = current.symbols.includes(symbol) ? current.symbols : [...current.symbols, symbol];
  const { updatedAt: _u, admin: _a, ...base } = current;
  void _u;
  void _a;
  const input: ConfigInput = { ...base, symbols, pairs: { ...current.pairs, [symbol]: next as never } };
  const error = validateConfig(input, user.isAdmin, allowed);
  if (error) return { ok: false, error };
  await saveRobotConfig(PRODUCT.slug, login, input, user.email, user.isAdmin, await getRobotPolicy());
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- v7.9.6: várias estratégias na mesma conta
// A estratégia 1 é a configuração da página; a 2 e a 3 vêm de "Minhas estratégias" e rodam juntas, cada uma com o seu
// número mágico no robô (base+1, base+2). Mudar aqui não mexe no updated_at (o formulário da página não fica "desatualizado").
export type SlotView = { key: SlotKey; name: string; strategyId: number | null; symbols: string[] };

export async function slotViews(login: string): Promise<SlotView[]> {
  const cfg = await getRobotConfig(PRODUCT.slug, login);
  return SLOT_KEYS.flatMap((k) => {
    const s = cfg.slots?.[k];
    return s ? [{ key: k, name: s.name, strategyId: s.strategyId, symbols: s.symbols }] : [];
  });
}

export async function setSlotAction(
  login: string,
  key: SlotKey,
  strategyId: number | null
): Promise<{ ok: true; slots: SlotView[]; skipped: string[] } | { ok: false; error: "denied" | "notFound" | "symbols" | "noConfig" }> {
  const user = await canConfigure(login);
  if (!user || !(SLOT_KEYS as readonly string[]).includes(key)) return { ok: false, error: "denied" };
  const [row] = await db()
    .select({ params: schema.robotSettings.params })
    .from(schema.robotSettings)
    .where(and(eq(schema.robotSettings.product, PRODUCT.slug), eq(schema.robotSettings.login, login)));
  if (!row?.params) return { ok: false, error: "noConfig" };
  const params = { ...(row.params as Record<string, unknown>) };
  const slots = { ...((params.slots as StrategySlots | undefined) ?? {}) };
  let skipped: string[] = [];
  if (strategyId == null) delete slots[key];
  else {
    const [st] = await db()
      .select()
      .from(schema.robotStrategies)
      .where(and(eq(schema.robotStrategies.id, Number(strategyId)), eq(schema.robotStrategies.userId, user.id)));
    if (!st) return { ok: false, error: "notFound" };
    const stored = st.config as ConfigInput;
    const allowed = await allowedSymbolKeys(PRODUCT.slug, login);
    const symbols = (stored.symbols ?? []).filter((s) => allowed.has(s));
    skipped = (stored.symbols ?? []).filter((s) => !allowed.has(s));
    if (!symbols.length) return { ok: false, error: "symbols" };
    const pairs = Object.fromEntries(symbols.map((s) => [s, { ...DEFAULT_PAIR, ...(stored.pairs?.[s] ?? {}) }]));
    // cliente: passa pelas permissões do admin (o admin escolhe tudo)
    const safePairs = user.isAdmin ? pairs : enforcePolicy({ ...(await getRobotConfig(PRODUCT.slug, login)), symbols, pairs, slots: undefined }, await getRobotPolicy()).pairs;
    slots[key] = { name: st.name, strategyId: st.id, symbols, pairs: safePairs };
  }
  params.slots = slots;
  // 2026-12-03: outra estratégia nesse lugar = começa do zero no painel
  const since = { ...((params.slotSince as Record<string, string> | undefined) ?? {}) };
  if (strategyId == null) delete since[key];
  else since[key] = new Date().toISOString();
  params.slotSince = since;
  await db()
    .update(schema.robotSettings)
    .set({ params })
    .where(and(eq(schema.robotSettings.product, PRODUCT.slug), eq(schema.robotSettings.login, login)));
  await recordConfigHistory(PRODUCT.slug, login, params);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, slots: await slotViews(login), skipped };
}

// 2026-12-01: "Configurar robô" → aba da Estratégia 2 ou 3 → "Usar uma estratégia salva": devolve os pares e ajustes dela
// (só os pares que a corretora desta conta tem; cliente passa pelas permissões do admin). Não salva nada: o cliente revisa e salva.
export async function loadStrategyPairsAction(
  login: string,
  id: number
): Promise<{ ok: true; name: string; symbols: string[]; pairs: Record<string, PairParams> } | { ok: false; error: "denied" | "notFound" | "symbols" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  const [st] = await db()
    .select()
    .from(schema.robotStrategies)
    .where(and(eq(schema.robotStrategies.id, Number(id)), eq(schema.robotStrategies.userId, user.id)));
  if (!st) return { ok: false, error: "notFound" };
  const stored = st.config as ConfigInput;
  const allowed = await allowedSymbolKeys(PRODUCT.slug, login);
  const symbols = (stored.symbols ?? []).filter((s) => allowed.has(s));
  if (!symbols.length) return { ok: false, error: "symbols" };
  const pairs = Object.fromEntries(symbols.map((s) => [s, { ...DEFAULT_PAIR, ...(stored.pairs?.[s] ?? {}) }]));
  const safe = user.isAdmin ? pairs : enforcePolicy({ ...(await getRobotConfig(PRODUCT.slug, login)), symbols, pairs, slots: undefined }, await getRobotPolicy()).pairs;
  return { ok: true, name: st.name, symbols, pairs: safe };
}

// 2026-12-01 BANCO DE ESTRATÉGIAS: aplica uma estratégia do banco nos pares escolhidos, na Estratégia 1, 2 ou 3 da conta, e já salva
// (o robô pega em até 30 s). O tamanho da posição (perfil/risco/lote) continua o do par na conta; a meta do dia do par vira 1% e o limite
// 2% (filosofia da Ai X: 0,5-1% por par). Os pares escolhidos saem das OUTRAS estratégias da conta (um par roda uma estratégia só),
// menos quando isso deixaria a Estratégia 1 sem nenhum par.
export async function applyBankStrategyAction(
  login: string,
  bankId: string,
  slot: "1" | SlotKey,
  chosen: string[]
): Promise<{ ok: true; applied: string[]; skipped: string[] } | { ok: false; error: ConfigError | "denied" | "notFound" | "symbols" | "robot" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  const { STRATEGY_BANK, bankParams, bankText, BANK_PAIR_GOAL, BANK_PAIR_LOSS } = await import("@/lib/strategy-bank");
  const preset = STRATEGY_BANK.find((s) => s.id === bankId);
  if (!preset || !(slot === "1" || (SLOT_KEYS as readonly string[]).includes(slot))) return { ok: false, error: "notFound" };
  // 2026-12-05 (adicionais): só até o número de estratégias que a conta pode usar
  if (Number(slot) > (await (await import("@/lib/addons")).allowedSlotsForLogin(login))) return { ok: false, error: "notFound" };
  // motores de entrada (v7.9.9): conta com robô mais velho rodaria o RSI no lugar - não aplica
  if (preset.minRobot) {
    const { robotAtLeast } = await import("@/lib/robot-version");
    const [st] = await db()
      .select({ v: schema.accountStats.eaVersion })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login)));
    if (!robotAtLeast(st?.v, preset.minRobot)) return { ok: false, error: "robot" };
  }
  const allowed = await allowedSymbolKeys(PRODUCT.slug, login);
  const { toBrokerKey } = await import("@/lib/strategy-bank");
  const list = [...new Set(chosen.map(String).map((x) => toBrokerKey(x, allowed) ?? x))].slice(0, 20);   // v8: NAS100 -> USTEC etc.
  const symbols = list.filter((s) => allowed.has(s));
  const skipped = list.filter((s) => !allowed.has(s));
  if (!symbols.length) return { ok: false, error: "symbols" };

  const current = await getRobotConfig(PRODUCT.slug, login);
  const { updatedAt: _u, admin: _a, ...cfg } = current;
  void _u;
  void _a;
  const sizing = (p?: PairParams) => {
    const src = p ?? cfg.pairs[cfg.symbols[0]] ?? DEFAULT_PAIR;
    return { riskProfile: src.riskProfile, riskPct: src.riskPct, fixedLot: src.fixedLot, lotPer: src.lotPer, goalPct: BANK_PAIR_GOAL, lossPct: BANK_PAIR_LOSS };
  };
  const pairFor = (s: string, prev?: PairParams): PairParams => ({ ...bankParams(preset, s), ...sizing(prev ?? cfg.pairs[s]) });
  const slots: StrategySlots = { ...(cfg.slots ?? {}) };
  let main = { symbols: [...cfg.symbols], pairs: { ...cfg.pairs } };

  // 2026-12-10 (Alesson): o mesmo par pode rodar em várias estratégias (robô v7.9.16) - não tira mais das outras
  if (slot !== "1") {
    const sl = slots[slot as SlotKey];
    const name = bankText(preset.name, "pt").slice(0, 40);
    slots[slot as SlotKey] = {
      name: sl?.name && sl.strategyId == null && sl.name !== name ? sl.name : name,
      strategyId: null,
      symbols: [...new Set([...(sl?.symbols ?? []), ...symbols])],
      pairs: { ...(sl?.pairs ?? {}), ...Object.fromEntries(symbols.map((s) => [s, pairFor(s, sl?.pairs?.[s])])) },
    };
  } else {
    // nome da Estratégia 1 = o da estratégia pronta (menos quando o cliente deu um nome próprio)
    const bankName = bankText(preset.name, "pt").slice(0, 40);
    const own = cfg.name1 && !STRATEGY_BANK.some((b) => bankText(b.name, "pt").slice(0, 40) === cfg.name1);
    cfg.name1 = own ? cfg.name1 : bankName;
    main = {
      symbols: [...new Set([...main.symbols, ...symbols])],
      pairs: { ...main.pairs, ...Object.fromEntries(symbols.map((s) => [s, pairFor(s)])) },
    };
  }
  const input: ConfigInput = { ...cfg, symbols: main.symbols, pairs: main.pairs, slots };
  const error = validateConfig(input, user.isAdmin, allowed);
  if (error) return { ok: false, error };
  await saveRobotConfig(PRODUCT.slug, login, input, user.email, user.isAdmin, await getRobotPolicy(), true);
  // estratégia pronta na Estratégia 1 = o plano do Assistente IA sai (a reanálise automática apagaria os pares novos)
  if (slot === "1") {
    const { detachPlan } = await import("@/lib/plan");
    await detachPlan(PRODUCT.slug, login);
  }
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, applied: symbols, skipped };
}

// 2026-12-02 (Alesson: "como removo uma estratégia? quero só os sinais"): remover a Estratégia 1, 2 ou 3 da conta.
// Estratégia 1 removida = lista de pares vazia (o robô não abre nada nela; ordens abertas seguem com stop/alvo e a gestão dele).
// Estratégia 2/3 removida = sai da conta. As outras estratégias e os sinais não mudam.
export async function removeStrategySlotAction(login: string, slot: "1" | SlotKey): Promise<{ ok: boolean; error?: string }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  if (!(slot === "1" || (SLOT_KEYS as readonly string[]).includes(slot))) return { ok: false, error: "notFound" };
  const policy = await getRobotPolicy();
  const cfg = await getRobotConfig(PRODUCT.slug, login);
  const slots: StrategySlots = { ...(cfg.slots ?? {}) };
  let symbols = cfg.symbols;
  if (slot === "1") {
    symbols = [];
    delete cfg.name1;
  }
  else delete slots[slot as SlotKey];
  const input: ConfigInput = { ...cfg, symbols, pairs: cfg.pairs, slots };
  await saveRobotConfig(PRODUCT.slug, login, input, user.email, user.isAdmin, policy, true);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// Ligar/desligar o Ai X Signals (Connector) nesta conta. Sem configuração ainda = cria com os padrões (proteções ligadas).
export async function toggleSignalsAction(login: string, on: boolean): Promise<{ ok: boolean }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false };
  if (on && !user.isAdmin && !(await (await import("@/lib/signals")).signalsAllowed(login))) return { ok: false };   // 2026-12-10: Start sem sinais
  const [row] = await db().select({ login: schema.signalSettings.login }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  if (row) await db().update(schema.signalSettings).set({ active: on, updatedAt: new Date() }).where(eq(schema.signalSettings.login, login));
  else {
    // 2026-12-03: conta nova nos sinais = os padrões do admin (Configurações → Ai X Signals)
    const { getSignalDefaults } = await import("@/lib/signals");
    const { signalRowValues } = await import("@/lib/signal-options");
    await db().insert(schema.signalSettings).values({ login, userId: user.id, ...signalRowValues(await getSignalDefaults()), active: on });
  }
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// v7.9.11 (2026-12-05, pedido do Alesson): ESTRATÉGIA DE NOTÍCIAS controlada pelo portal - salvar os ajustes e ligar/desligar.
// O resto da configuração da conta fica como está (estratégias 1-3, pares, limites).
async function storeNews(login: string, make: (prev: NewsStrategy | undefined) => NewsStrategy): Promise<{ ok: boolean; error?: string }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  const cfg = await getRobotConfig(PRODUCT.slug, login);
  const prev = cfg.newsStrategy;
  const next = cleanNewsStrategy(make(prev));
  if (next.on && !Object.keys(next.pairs).length) return { ok: false, error: "noPairs" };
  // 2026-12-14 planos: a estratégia de notícias é do VIP e da Vitalícia (desligar sempre pode)
  if (next.on && !user.isAdmin) {
    const { loginTier } = await import("@/lib/signals");
    const { TIERS } = await import("@/lib/plans");
    if (!TIERS[await loginTier(login)].news) return { ok: false, error: "plan" };
  }
  if (next.on && !prev?.on) next.since = new Date().toISOString();
  else if (next.on && prev?.since) next.since = prev.since;
  else delete next.since;
  const { updatedAt: _u, admin: _a, ...values } = cfg;
  await saveRobotConfig(PRODUCT.slug, login, values, user.email, user.isAdmin, await getRobotPolicy(), false, false, next);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

export async function saveNewsStrategyAction(login: string, raw: unknown) {
  return storeNews(login, () => cleanNewsStrategy(raw));
}

// 2026-12-06 (Central de Notícias, "operar esta notícia"): liga a estratégia de notícias e inclui a moeda da notícia com o par
// padrão dela. O robô arma as pendentes em TODA notícia forte das moedas ligadas (antes desta e das próximas) e a estratégia
// roda antes do filtro de notícias (o filtro continua pausando só as estratégias normais).
export async function operateNewsAction(login: string, currency: string) {
  const { NEWS_CURRENCIES, NEWS_PAIR_CHOICES } = await import("@/lib/robot-options");
  if (!(NEWS_CURRENCIES as readonly string[]).includes(currency)) return { ok: false, error: "currency" };
  const c = currency as (typeof NEWS_CURRENCIES)[number];
  return storeNews(login, (prev) => {
    const base = prev ?? NEWS_DEFAULT;
    return { ...base, on: true, pairs: { ...base.pairs, [c]: base.pairs[c] ?? NEWS_PAIR_CHOICES[c][0] } };
  });
}

export async function toggleNewsStrategyAction(login: string, on: boolean) {
  return storeNews(login, (prev) => ({ ...(prev ?? NEWS_DEFAULT), on }));
}

// 2026-12-06 (passo a passo de cripto): o filtro de dias do robô vale pra todos os pares - sem sábado e domingo a
// estratégia de cripto não abre nada no fim de semana. Liga os dois dias (forex e ouro seguem parados pelo fechamento
// de sexta 20h UTC do robô, que não vale pra cripto).
export async function enableWeekendDaysAction(login: string): Promise<{ ok: boolean }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false };
  const cfg = await getRobotConfig(PRODUCT.slug, login); // saveRobotConfig monta os params campo a campo (admin/updatedAt ficam de fora)
  const days = [...new Set([...cfg.days, 0, 6])].sort();
  if (days.length === cfg.days.length) return { ok: true };
  await saveRobotConfig(PRODUCT.slug, login, { ...cfg, days } as ConfigInput, user.email, user.isAdmin, await getRobotPolicy());
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}
