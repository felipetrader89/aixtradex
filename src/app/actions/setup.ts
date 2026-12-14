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
// - robô: a estratégia pronta entra na VAGA escolhida (vaga vazia; ocupada só trocando de propósito), com o risco do perfil.
//   As outras estratégias não mudam (2026-12-10). Meta e limite de perda do dia pelo perfil só na 1ª estratégia da conta.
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
  replace?: boolean; // 2026-12-10: o cliente escolheu TROCAR a estratégia desta vaga (sem isso, vaga ocupada = erro)
};
export type SetupError = "denied" | "invalid" | "notFound" | "symbols" | "robot" | "profile" | "config" | "occupied" | "duplicate";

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
    const symbols = [...new Set((input.symbols ?? []).map(String))].filter((s) => allowed.has(s)).slice(0, 20);   // v8: até 20 ativos (máximo do portal)
    if (!symbols.length) return { ok: false, error: "symbols" };

    // 2026-12-10 (Alesson: "o coração do negócio, nem uma vírgula de falha"): REGRAS DA VAGA
    // 1) a vaga é obrigatória (antes, sem vaga, caía na Estratégia 1 e a substituía);
    // 2) vaga ocupada só é trocada com escolha explícita (replace) - e só ELA muda;
    // 3) a mesma estratégia não entra em duas vagas;
    // 4) as OUTRAS estratégias não mudam em nada: nem pares, nem ajustes, nem nome (antes a Estratégia 1 perdia os pares que a
    //    nova também usava e podia ficar vazia = removida);
    // 5) meta/limite de perda do dia de cada estratégia (perfil) só são definidos na 1ª estratégia da conta - depois ficam os de agora.
    const slot = input.slot && (input.slot === "1" || (SLOT_KEYS as readonly string[]).includes(input.slot)) ? input.slot : null;
    if (!slot) return { ok: false, error: "invalid" };
    const { allowedSlotsForLogin } = await import("@/lib/addons");
    if (Number(slot) > (await allowedSlotsForLogin(login))) return { ok: false, error: "invalid" };
    const { bankText, bankSlotsOf } = await import("@/lib/strategy-bank");
    const name = bankText(preset.name, "pt").slice(0, 40);
    const cfg = await getRobotConfig(PRODUCT.slug, login);
    const occupied = slot === "1" ? cfg.symbols.length > 0 : Boolean(cfg.slots?.[slot as (typeof SLOT_KEYS)[number]]?.symbols?.length);
    if (occupied && !input.replace) return { ok: false, error: "occupied" };
    const inSlot = bankSlotsOf(cfg)[preset.id];
    if (inSlot && inSlot !== slot) return { ok: false, error: "duplicate" };
    // 1ª estratégia da conta = nenhuma OUTRA vaga tem estratégia
    const otherActive = (slot !== "1" && cfg.symbols.length > 0) || SLOT_KEYS.some((k) => k !== slot && Boolean(cfg.slots?.[k]?.symbols?.length));
    const firstStrategy = !otherActive;
    const slots: StrategySlots = { ...(cfg.slots ?? {}) };
    const parOf = (s: string): PairParams => ({ ...bankParams(preset, s), riskProfile: input.profile, riskPct: risk, fixedLot: 0, goalPct: limits.goal, lossPct: 0 });
    const pairs: Record<string, PairParams> = { ...cfg.pairs };
    let mainSymbols = cfg.symbols; // as outras estratégias ficam exatamente como estão
    let name1 = cfg.name1;
    if (slot === "1") {
      for (const s of symbols) pairs[s] = parOf(s);
      mainSymbols = symbols;
      name1 = name;
    } else {
      slots[slot as (typeof SLOT_KEYS)[number]] = { name, strategyId: null, symbols, pairs: Object.fromEntries(symbols.map((s) => [s, parOf(s)])) };
    }
    const next: ConfigInput = {
      ...cfg,
      name1,
      symbols: mainSymbols,
      pairs,
      slots,
      ...(firstStrategy ? { dailyGoalPct: limits.goal, dailyLossPct: limits.loss } : {}),
    };
    if (validateConfig(next, user.isAdmin, allowed)) return { ok: false, error: "config" };
    // configuração gravada ANTES (como está no banco) - se a conferência abaixo falhar, volta exatamente pra ela
    const where = and(eq(schema.robotSettings.product, PRODUCT.slug), eq(schema.robotSettings.login, login));
    const [before] = await db().select({ params: schema.robotSettings.params, updatedBy: schema.robotSettings.updatedBy }).from(schema.robotSettings).where(where);
    await saveRobotConfig(PRODUCT.slug, login, next, user.email, user.isAdmin, policy, true, false, undefined, occupied ? [slot] : []);
    // conferência: a vaga escolhida ficou com a estratégia nova e as OUTRAS continuam iguais
    // 2026-12-14: antes só ia pro log - numa conta v8 o teto de 10 vagas do admin apagou as estratégias 11-13 e o passo a passo
    // terminou em "Pronto!". Agora qualquer diferença desfaz a gravação e devolve erro.
    const after = await getRobotConfig(PRODUCT.slug, login);
    const got = slot === "1" ? after.symbols : (after.slots?.[slot as (typeof SLOT_KEYS)[number]]?.symbols ?? []);
    // conjunto de ativos (a gravação põe os 8 pares padrão na frente - a ordem muda, o conteúdo não)
    const same = (a: string[] = [], b: string[] = []) => [...a].sort().join(",") === [...b].sort().join(",");
    const lost = [
      ...(!same(got, symbols) ? [`${slot} (nova)`] : []),
      ...(slot !== "1" && !same(cfg.symbols, after.symbols) ? ["1"] : []),
      ...SLOT_KEYS.filter((k) => k !== slot && !same(cfg.slots?.[k]?.symbols, after.slots?.[k]?.symbols)),
    ];
    if (lost.length) {
      console.error("setupAccountAction: conferência falhou - desfeito", login, slot, lost);
      if (before) {
        await db().update(schema.robotSettings).set({ params: before.params, updatedBy: before.updatedBy, updatedAt: new Date() }).where(where);
        const { recordConfigHistory } = await import("@/lib/intelligence");
        await recordConfigHistory(PRODUCT.slug, login, before.params);
      }
      return { ok: false, error: "config" };
    }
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
