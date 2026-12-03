"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { getRobotPolicy, robotConfigVersion, saveRobotConfig, validateConfig, type ConfigError, type ConfigInput } from "@/lib/robot-settings";
import { PARAM_KEYS, normalizePolicy, type RobotPolicy } from "@/lib/robot-options";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import { allowedSymbolKeys, requestBrokerSymbols } from "@/lib/broker-symbols";

export async function saveRobotSettingsAction(
  login: string,
  input: ConfigInput,
  version?: string | null // versão que o formulário carregou (undefined = não confere)
): Promise<{ ok: true; version: string } | { ok: false; error: ConfigError | "denied" | "stale" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  const error = validateConfig(input, user.isAdmin, await allowedSymbolKeys(PRODUCT.slug, login));
  if (error) return { ok: false, error };
  if (version !== undefined && (await robotConfigVersion(PRODUCT.slug, login)) !== version) return { ok: false, error: "stale" };
  const at = await saveRobotConfig(PRODUCT.slug, login, input, user.email, user.isAdmin, await getRobotPolicy(), true);
  if (user.isAdmin) {
    const risks = input.symbols.map((s) => `${s} ${input.pairs[s].riskProfile === "custom" ? `${input.pairs[s].riskPct}%` : input.pairs[s].riskProfile}`);
    await logEvent(user.email, "robot.settings", `${login}: ${risks.join(", ")} · DD ${input.ddPct}%`);
  }
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, version: at.toISOString() };
}

// v7.1: pede pro robô da conta mandar de novo a lista de ativos da corretora (chega em até ~30 s).
export async function refreshBrokerSymbolsAction(login: string): Promise<{ ok: boolean }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false };
  await requestBrokerSymbols(PRODUCT.slug, login);
  return { ok: true };
}

// Admin → Configurações → Robô: o que o cliente vê, o padrão e as opções liberadas de cada parâmetro.
export async function saveRobotPolicyAction(input: RobotPolicy): Promise<{ ok: true; policy: RobotPolicy } | { ok: false }> {
  const admin = await requireAdmin();
  if (!input || typeof input !== "object") return { ok: false };
  const policy = normalizePolicy(input);
  const old = await getSetting("robot");
  // 2026-12-03: mantém a estratégia padrão (salva na mesma chave)
  await setSetting("robot", { policy, defaultStrategy: old?.defaultStrategy ?? null });
  const prev = normalizePolicy(old?.policy, old ?? undefined);
  const changed = PARAM_KEYS.filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(policy[k]));
  await logEvent(admin.email, "robot.admin", changed.length ? `Permissões do robô: ${changed.join(", ")}` : "Permissões do robô salvas (sem mudança)");
  revalidatePath("/admin", "layout");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, policy };
}

// ---- 2026-12-03: ESTRATÉGIA PADRÃO do robô (Configurações → Robô)
// Salvar = vale pra conta que nunca foi configurada (o robô dela já recebe a estratégia na Estratégia 1).
export async function saveDefaultStrategyAction(bankId: string | null, symbols: string[]): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const { STRATEGY_BANK } = await import("@/lib/strategy-bank");
  const old = await getSetting("robot");
  let def: { bankId: string; symbols: string[] } | null = null;
  if (bankId) {
    const preset = STRATEGY_BANK.find((s) => s.id === bankId);
    const list = [...new Set((symbols ?? []).map(String))].filter((s) => /^[A-Z0-9._]{2,16}$/.test(s)).slice(0, 12);
    if (!preset) return { ok: false, error: "Estratégia não encontrada." };
    if (!list.length) return { ok: false, error: "Escolha pelo menos um par." };
    def = { bankId, symbols: list };
  }
  await setSetting("robot", { ...(old ?? {}), defaultStrategy: def });
  await logEvent(admin.email, "robot.defaultStrategy", def ? `Estratégia padrão: ${def.bankId} em ${def.symbols.join(", ")}` : "Estratégia padrão desligada");
  revalidatePath("/admin", "layout");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// Aplicar a estratégia padrão SALVA na Estratégia 1 de TODAS as contas licenciadas (mexe em conta de cliente real: o admin
// digita APLICAR). Os pares dela saem da Estratégia 2/3 (um par roda uma estratégia só); o tamanho da posição de cada par
// continua o da conta. Conta com robô antigo demais pra estratégia de motor (v7.9.9) fica de fora.
export async function applyDefaultStrategyToAllAction(
  confirmText: string,
  onlyReal = true // padrão: não mexe nas contas demo (as de teste da Ai X)
): Promise<{ ok: boolean; applied?: number; skipped?: string[]; error?: string }> {
  const admin = await requireAdmin();
  if (confirmText.trim().toUpperCase() !== "APLICAR") return { ok: false, error: "Digite APLICAR pra confirmar." };
  const { getDefaultStrategy, getRobotConfig, bankPairFor } = await import("@/lib/robot-settings");
  const { STRATEGY_BANK } = await import("@/lib/strategy-bank");
  const { robotAtLeast } = await import("@/lib/robot-version");
  const { SLOT_KEYS, DEFAULT_PAIR } = await import("@/lib/robot-options");
  const { db, schema } = await import("@/lib/db");
  const { eq } = await import("drizzle-orm");
  const def = await getDefaultStrategy();
  if (!def) return { ok: false, error: "Salve uma estratégia padrão primeiro." };
  const preset = STRATEGY_BANK.find((s) => s.id === def.bankId)!;
  const accounts = await db()
    .select({ login: schema.licenseAccounts.login, v: schema.accountStats.eaVersion, server: schema.accountStats.server })
    .from(schema.licenseAccounts)
    .leftJoin(schema.accountStats, eq(schema.accountStats.login, schema.licenseAccounts.login))
    .where(eq(schema.licenseAccounts.product, PRODUCT.slug));
  const policy = await getRobotPolicy();
  const skipped: string[] = [];
  let applied = 0;
  for (const a of accounts) {
    if (onlyReal && /demo|trial|contest/i.test(a.server ?? "")) continue;
    if (preset.minRobot && !robotAtLeast(a.v, preset.minRobot)) {
      skipped.push(`${a.login} (robô antigo)`);
      continue;
    }
    const allowed = await allowedSymbolKeys(PRODUCT.slug, a.login);
    const symbols = def.symbols.filter((s) => allowed.has(s));
    if (!symbols.length) {
      skipped.push(`${a.login} (pares não existem na corretora)`);
      continue;
    }
    const { updatedAt: _u, admin: _a, ...cfg } = await getRobotConfig(PRODUCT.slug, a.login);
    void _u;
    void _a;
    const sizingOf = (s: string) => cfg.pairs[s] ?? cfg.pairs[cfg.symbols[0]] ?? DEFAULT_PAIR;
    const pairs = { ...cfg.pairs };
    for (const s of symbols) pairs[s] = bankPairFor(def.bankId, s, sizingOf(s))!;
    const slots = { ...(cfg.slots ?? {}) };
    for (const k of SLOT_KEYS) {
      if (!slots[k]) continue;
      const left = slots[k]!.symbols.filter((s) => !symbols.includes(s));
      if (left.length) slots[k] = { ...slots[k]!, symbols: left };
      else delete slots[k];
    }
    const input = { ...cfg, symbols, pairs, slots };
    if (validateConfig(input, false, allowed)) {
      skipped.push(`${a.login} (configuração inválida)`);
      continue;
    }
    await saveRobotConfig(PRODUCT.slug, a.login, input, admin.email, false, policy, true);
    applied++;
  }
  await logEvent(admin.email, "robot.defaultStrategy.applyAll", `${def.bankId} em ${applied} conta(s)${skipped.length ? ` · fora: ${skipped.join(", ").slice(0, 400)}` : ""}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, applied, skipped };
}
