"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { getRobotConfig, getRobotPolicy, saveRobotConfig, validateConfig, type ConfigError, type ConfigInput } from "@/lib/robot-settings";
import { allowedSymbolKeys } from "@/lib/broker-symbols";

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
// são ajustados à proporção do saldo (ex.: US$5 numa conta de 5.000 viram US$0,50 numa de 500).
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
  if (!allowed.has(symbol)) return { ok: false, error: "pair" };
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
