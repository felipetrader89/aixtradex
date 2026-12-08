"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { getRobotConfig, getRobotPolicy, saveRobotConfig, validateConfig, type ConfigInput } from "@/lib/robot-settings";
import { allowedSymbolKeys } from "@/lib/broker-symbols";
import { PROFILE_LIMITS, RISK_PROFILES, SLOT_KEYS, hasValue, type PairParams, type StrategySlots } from "@/lib/robot-options";

// ASSISTENTE IA (refeito em 2026-12-03, pedido do Alesson): o cliente ativa a conta em 5 passos - conta, o que usar
// (robô, sinais ou os dois), perfil de risco, estratégia pronta e revisar. Esta ação aplica tudo de uma vez:
// - robô: a estratégia pronta vira a Estratégia 1 (substitui os pares dela), com o risco do perfil; os pares escolhidos saem
//   das Estratégias 2/3; meta e limite de perda do dia da conta pelo perfil.
// - sinais: liga o Ai X Signals com os padrões do admin e o risco por sinal do perfil.
// Não desliga nada que o cliente não escolheu (sinais escolhidos sem robô = a Estratégia 1 continua como está).

export type SetupInput = {
  robot: boolean;
  signals: boolean;
  profile: keyof typeof RISK_PROFILES;
  bankId?: string | null;
  symbols?: string[];
  // 2026-12-08 (Alesson: "o Assistente sempre substitui a Estratégia 1"): em qual lugar a estratégia entra ("1".."10").
  // A tela sugere o primeiro lugar vago; substituir um lugar ocupado só com escolha explícita.
  slot?: string;
};
export type SetupError = "denied" | "invalid" | "notFound" | "symbols" | "robot" | "profile" | "config";

export async function setupAccountAction(login: string, input: SetupInput): Promise<{ ok: true } | { ok: false; error: SetupError }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  if (!input || (!input.robot && !input.signals) || !(input.profile in RISK_PROFILES)) return { ok: false, error: "invalid" };
  const policy = await getRobotPolicy();
  if (!user.isAdmin && !hasValue(policy.riskProfile.allow, input.profile)) return { ok: false, error: "profile" };
  const risk = RISK_PROFILES[input.profile];
  const limits = PROFILE_LIMITS[input.profile];

  if (input.robot) {
    const { STRATEGY_BANK, bankParams } = await import("@/lib/strategy-bank");
    const preset = STRATEGY_BANK.find((s) => s.id === input.bankId);
    if (!preset) return { ok: false, error: "notFound" };
    if (preset.minRobot) {
      const { robotAtLeast } = await import("@/lib/robot-version");
      const [st] = await db()
        .select({ v: schema.accountStats.eaVersion })
        .from(schema.accountStats)
        .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login)));
      if (!robotAtLeast(st?.v, preset.minRobot)) return { ok: false, error: "robot" };
    }
    const allowed = await allowedSymbolKeys(PRODUCT.slug, login);
    const symbols = [...new Set((input.symbols ?? []).map(String))].filter((s) => allowed.has(s)).slice(0, 12);
    if (!symbols.length) return { ok: false, error: "symbols" };

    const slot = input.slot && (input.slot === "1" || (SLOT_KEYS as readonly string[]).includes(input.slot)) ? input.slot : "1";
    const { allowedSlotsForLogin } = await import("@/lib/addons");
    if (Number(slot) > (await allowedSlotsForLogin(login))) return { ok: false, error: "invalid" };
    const { bankText } = await import("@/lib/strategy-bank");
    const name = bankText(preset.name, "pt").slice(0, 40);
    const cfg = await getRobotConfig(PRODUCT.slug, login);
    const slots: StrategySlots = { ...(cfg.slots ?? {}) };
    // os pares escolhidos saem das outras estratégias (um par roda uma estratégia só)
    for (const k of SLOT_KEYS) {
      if (!slots[k] || k === slot) continue;
      const left = slots[k]!.symbols.filter((s) => !symbols.includes(s));
      if (left.length) slots[k] = { ...slots[k]!, symbols: left };
      else delete slots[k];
    }
    const parOf = (s: string): PairParams => ({ ...bankParams(preset, s), riskProfile: input.profile, riskPct: risk, fixedLot: 0, goalPct: limits.goal, lossPct: 0 });
    const pairs: Record<string, PairParams> = { ...cfg.pairs };
    let mainSymbols = cfg.symbols;
    let name1 = cfg.name1;
    if (slot === "1") {
      for (const s of symbols) pairs[s] = parOf(s);
      mainSymbols = symbols;
      name1 = name; // antes ficava sem nome e aparecia "Estratégia 1"
    } else {
      mainSymbols = cfg.symbols.filter((s) => !symbols.includes(s));
      slots[slot as (typeof SLOT_KEYS)[number]] = { name, strategyId: null, symbols, pairs: Object.fromEntries(symbols.map((s) => [s, parOf(s)])) };
    }
    const next: ConfigInput = { ...cfg, name1, symbols: mainSymbols, pairs, slots, dailyGoalPct: limits.goal, dailyLossPct: limits.loss };
    if (validateConfig(next, user.isAdmin, allowed)) return { ok: false, error: "config" };
    await saveRobotConfig(PRODUCT.slug, login, next, user.email, user.isAdmin, policy, true);
    // o plano antigo do Assistente (leitura de velas) não vale mais
    if (slot === "1") {
      const { detachPlan } = await import("@/lib/plan");
      await detachPlan(PRODUCT.slug, login);
    }
  }

  if (input.signals) {
    const [row] = await db().select({ login: schema.signalSettings.login }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
    if (row) {
      await db()
        .update(schema.signalSettings)
        .set({ active: true, riskPct: risk.toFixed(2), fixedLot: "0", updatedAt: new Date() })
        .where(eq(schema.signalSettings.login, login));
    } else {
      const { getSignalDefaults } = await import("@/lib/signals");
      const { signalRowValues } = await import("@/lib/signal-options");
      await db()
        .insert(schema.signalSettings)
        .values({ login, userId: user.id, ...signalRowValues(await getSignalDefaults()), active: true, riskPct: risk.toFixed(2), fixedLot: "0" });
    }
  }
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}
