"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { logEvent, setSetting } from "@/lib/config";
import { getSignalDefaults, marketOf, updateSignal } from "@/lib/signals";
import { cleanSignalValues, signalRowValues } from "@/lib/signal-options";

// Ai X Signals (2026-12-01): gerenciamento do Ai X Connector por conta MT4 do cliente e publicação/fechamento de sinais pelo admin.

async function ownsLogin(userId: string, login: string, isAdmin: boolean) {
  if (isAdmin) return true;
  // 2026-12-10: conta no plano Start não liga o Ai X Signals
  if (!(await (await import("@/lib/signals")).signalsAllowed(login))) return false;
  const [row] = await db()
    .select({ id: schema.licenseAccounts.id })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login), eq(schema.licenses.userId, userId)))
    .limit(1);
  return Boolean(row);
}

export type SignalSettingsInput = {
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
  methods?: string[];
  symbols?: string[];
};
// listas aceitas e validação: src/lib/signal-options.ts (as mesmas do formulário do cliente e dos padrões do admin)

export async function saveSignalSettingsAction(login: string, v: SignalSettingsInput): Promise<{ ok: boolean; error?: "denied" | "invalid" }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false, error: "denied" };
  // 2026-12-03: validação única (src/lib/signal-options.ts), a mesma dos padrões do admin
  const clean = cleanSignalValues(v);
  if (!clean) return { ok: false, error: "invalid" };
  const values = { login, userId: user.id, ...signalRowValues(clean), updatedAt: new Date() };
  await db().insert(schema.signalSettings).values(values).onConflictDoUpdate({ target: schema.signalSettings.login, set: values });
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// ---- admin: padrões do Ai X Signals (Configurações → Ai X Signals), 2026-12-03
// Salvar = vale pra quem ainda não configurou (formulário do cliente já abre com eles e o Connector de conta nova recebe eles).
export async function saveSignalDefaultsAction(v: SignalSettingsInput): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const clean = cleanSignalValues(v);
  if (!clean) return { ok: false, error: "Algum valor está fora das opções aceitas." };
  await setSetting("signalDefaults", clean);
  await logEvent(admin.email, "signals.defaults", `modo ${clean.mode} · risco ${clean.riskPct}% · perda do dia ${clean.dailyLossPct}% · disjuntor ${clean.cbLosses}/${clean.cbMinutes} min`);
  revalidatePath("/admin/settings/signals");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// Unidade do placar da Sala de Sinais (2026-12-09, Alesson: R padrão, com opção de Pips, Pontos ou USD).
export async function saveScoreUnitAction(unit: string): Promise<{ ok: boolean }> {
  const admin = await requireAdmin();
  const { SCORE_UNITS } = await import("@/lib/score-unit");
  if (!(SCORE_UNITS as string[]).includes(unit)) return { ok: false };
  const { setScoreUnit } = await import("@/lib/signals");
  await setScoreUnit(unit as import("@/lib/score-unit").ScoreUnit);
  await logEvent(admin.email, "signals.unit", `placar em ${unit}`);
  revalidatePath("/admin/settings/signals");
  revalidatePath("/admin/signals");
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}

// Aplicar os padrões em TODAS as contas que já têm o Ai X Signals configurado (mexe em conta de cliente: o admin confirma na tela).
// O "ligado/desligado" de cada conta NÃO muda - só o gerenciamento e as proteções.
export async function applySignalDefaultsToAllAction(confirmText: string, onlyReal = true): Promise<{ ok: boolean; n?: number; error?: string }> {
  const admin = await requireAdmin();
  if (confirmText.trim().toUpperCase() !== "APLICAR") return { ok: false, error: "Digite APLICAR pra confirmar." };
  const d = await getSignalDefaults();
  const { active: _active, ...rest } = signalRowValues(d);
  void _active;
  // só contas reais (padrão): as demo de teste da Ai X ficam como estão
  const demo = sql`exists (select 1 from account_stats s where s.login = ${schema.signalSettings.login} and coalesce(s.server, '') ~* '(demo|trial|contest)')`;
  const rows = await db()
    .update(schema.signalSettings)
    .set({ ...rest, updatedAt: new Date() })
    .where(onlyReal ? sql`not ${demo}` : undefined)
    .returning({ login: schema.signalSettings.login });
  await logEvent(admin.email, "signals.defaults.applyAll", `${rows.length} conta(s): ${rows.map((r) => r.login).join(", ").slice(0, 500)}`);
  revalidatePath("/admin/settings/signals");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true, n: rows.length };
}

// ---- admin
const f = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
function back(msg: string): never {
  revalidatePath("/admin", "layout");
  redirect(`/admin/signals?msg=${encodeURIComponent(msg)}`);
}
const num = (x: string) => Number(x.replace(",", "."));

// Sinal publicado pelo admin (análise própria). O motor de sinais acompanha o preço e marca TP1/TP2/TP3/stop.
export async function publishSignalAction(form: FormData) {
  const admin = await requireAdmin();
  const symbol = f(form, "symbol").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const side = f(form, "side") === "1" ? 1 : 0;
  const [entry, sl, tp1, tp2, tp3] = ["entry", "sl", "tp1", "tp2", "tp3"].map((k) => num(f(form, k)));
  // TP4 e TP5 são opcionais (escada do stop); TP5 só vale com TP4
  const tp4 = f(form, "tp4") ? num(f(form, "tp4")) : null;
  const tp5 = tp4 && f(form, "tp5") ? num(f(form, "tp5")) : null;
  if ((tp4 !== null && !(Number.isFinite(tp4) && tp4 > 0)) || (tp5 !== null && !(Number.isFinite(tp5) && tp5 > 0))) back("TP4/TP5 inválido.");
  const far = [tp3, ...(tp4 ? [tp4] : []), ...(tp5 ? [tp5] : [])];
  const okFar = far.every((x, i) => i === 0 || (side === 0 ? x >= far[i - 1] : x <= far[i - 1]));
  if (!symbol || ![entry, sl, tp1, tp2, tp3].every((x) => Number.isFinite(x) && x > 0)) back("Preencha ativo, entrada, stop e os 3 alvos.");
  const okDir = okFar && (side === 0 ? sl < entry && entry < tp1 && tp1 <= tp2 && tp2 <= tp3 : sl > entry && entry > tp1 && tp1 >= tp2 && tp2 >= tp3);
  if (!okDir) back(side === 0 ? "Compra: stop abaixo da entrada e alvos acima, em ordem." : "Venda: stop acima da entrada e alvos abaixo, em ordem.");
  const decimals = Math.max(...[entry, sl, tp1, tp2, tp3].map((x) => (String(x).split(".")[1] ?? "").length));
  const market = marketOf(symbol);
  const pip = market === "forex" ? (/JPY$/.test(symbol) ? 0.01 : 0.0001) : market === "metals" ? (symbol.startsWith("XAU") ? 0.1 : 0.01) : 1;
  const pt = f(form, "analysis_pt");
  await db().insert(schema.signals).values({
    symbol,
    market,
    side,
    entry: String(entry),
    sl: String(sl),
    tp1: String(tp1),
    tp2: String(tp2),
    tp3: String(tp3),
    tp4: tp4 ? String(tp4) : null,
    tp5: tp5 ? String(tp5) : null,
    digits: Math.min(8, decimals),
    pip: String(pip),
    method: "manual",
    timeframe: f(form, "tf").slice(0, 10) || null,
    analysis: pt ? { pt, en: f(form, "analysis_en") || pt, es: f(form, "analysis_es") || pt } : null,
    source: "admin",
  });
  await logEvent(admin.email, "signals.publish", `${symbol} ${side ? "venda" : "compra"} ${entry} SL ${sl} TP ${tp1}/${tp2}/${tp3}`);
  void import("@/lib/cloud-signals").then((m) => m.kickCloudSignals()).catch(() => {});
  back(`Sinal ${symbol} publicado.`);
}

export async function adminCloseSignalAction(form: FormData) {
  const admin = await requireAdmin();
  const id = Number(f(form, "id"));
  const status = f(form, "status");
  const price = num(f(form, "price"));
  if (!["closed", "cancelled", "tp1", "tp2", "tp3", "tp4", "tp5", "sl"].includes(status) || (status !== "cancelled" && !(price > 0))) back("Informe o preço.");
  await updateSignal(id, status, status === "cancelled" ? 0 : price);
  await logEvent(admin.email, "signals.update", `#${id} → ${status}${price > 0 ? ` @ ${price}` : ""}`);
  void import("@/lib/cloud-signals").then((m) => m.kickCloudSignals()).catch(() => {});
  back(`Sinal #${id} atualizado.`);
}

// 2026-12-05 (Alesson): passo a passo do fim de semana - liga os sinais de cripto na conta com 1 toque.
// 2026-12-06: virou um controle completo (o passo a passo mostra "ligado" e só oferece ajustar/desligar):
//   add     = liga os sinais e soma cripto aos mercados da conta
//   only    = liga os sinais só em cripto (os outros mercados ficam desligados)
//   restore = estava só cripto -> devolve os mercados padrão + cripto
//   remove  = tira cripto (se não sobrar mercado, volta pros mercados padrão sem cripto)
// Se a conta filtrou ativos e nenhum é cripto, cripto entra no filtro (senão o feed bloquearia todo sinal de cripto).
export type CryptoSignalMode = "add" | "only" | "restore" | "remove";
const CRYPTO_SIGNAL_SYMBOLS = ["BTCUSD", "ETHUSD"];
const isCryptoSym = (s: string) => /^(BTC|ETH|LTC|XRP|SOL)/.test(s);

export async function cryptoSignalsAction(login: string, mode: CryptoSignalMode): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !["add", "only", "restore", "remove"].includes(mode) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false };
  const [row] = await db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  const base = signalRowValues(await getSignalDefaults());
  const defMarkets = (base.markets ?? []).filter((m) => m !== "crypto");
  const current = row?.markets ?? base.markets ?? [];
  const markets =
    mode === "only"
      ? ["crypto"]
      : mode === "restore"
        ? [...new Set([...defMarkets, "crypto"])]
        : mode === "remove"
          ? (() => {
              const left = current.filter((m) => m !== "crypto");
              return left.length ? left : defMarkets;
            })()
          : [...new Set([...current, "crypto"])];
  const symbols0 = row?.symbols ?? [];
  const symbols = mode !== "remove" && symbols0.length && !symbols0.some(isCryptoSym) ? [...symbols0, ...CRYPTO_SIGNAL_SYMBOLS] : symbols0;
  const active = mode === "remove" ? (row?.active ?? false) : true;
  if (row) await db().update(schema.signalSettings).set({ active, markets, symbols, updatedAt: new Date() }).where(eq(schema.signalSettings.login, login));
  else await db().insert(schema.signalSettings).values({ login, userId: user.id, ...base, markets, active });
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

/** compatibilidade: o botão antigo */
export async function enableCryptoSignalsAction(login: string, only: boolean): Promise<{ ok: boolean }> {
  return cryptoSignalsAction(login, only ? "only" : "add");
}

// 2026-12-07 (Alesson: "simplificar a sala de sinais"): passo a passo /account/signals/start e "Seguir esta conta" da conta virtual.
// Liga a sala na conta MT4 copiando o que a conta virtual escolhida simula: gerenciamento dos alvos, risco %, mercados, máximo
// aberto e a parcial - todos os métodos e ativos (como a virtual). A escada do stop e as proteções da conta não mudam (a virtual
// não tem esses ajustes). "rec" = padrão recomendado do admin inteiro (Configurações → Ai X Signals).
export type FollowSource = "house" | "rec" | number;
const nearest = (list: readonly number[], v: number) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

export async function followSignalsAction(login: string, source: FollowSource): Promise<{ ok: boolean; error?: "denied" | "notFound" }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false, error: "denied" };
  const { SIGNAL_LISTS, SIGNAL_MARKETS, SIGNAL_MODE_LIST } = await import("@/lib/signal-options");
  const defaults = signalRowValues(await getSignalDefaults());
  const [row] = await db().select({ login: schema.signalSettings.login }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  let set: Partial<typeof defaults> & { methods: string[]; symbols: string[] };
  let label: string;
  if (source === "rec") {
    set = { ...defaults, active: true, methods: [], symbols: [] };
    label = "padrão recomendado";
  } else {
    const { publicVirtual } = await import("@/lib/virtual-signals");
    const acc =
      source === "house"
        ? await publicVirtual()
        : typeof source === "number" && Number.isInteger(source)
          ? (await db().select().from(schema.virtualAccounts).where(and(eq(schema.virtualAccounts.id, source), eq(schema.virtualAccounts.userId, user.id))))[0]
          : undefined;
    if (!acc) return { ok: false, error: "notFound" };
    const markets = SIGNAL_MARKETS.filter((m) => acc.markets.includes(m));
    set = {
      active: true,
      mode: (SIGNAL_MODE_LIST as readonly string[]).includes(acc.mode) ? acc.mode : defaults.mode,
      riskPct: String(nearest(SIGNAL_LISTS.riskPct.filter((x) => x > 0), Number(acc.riskPct))),
      fixedLot: "0",
      markets: markets.length ? markets : defaults.markets,
      maxOpen: Math.min(20, Math.max(1, acc.maxOpen)),
      partialPct: nearest(SIGNAL_LISTS.partialPct, acc.partialPct),
      // 2026-12-08: ativos e métodos escolhidos na conta virtual (vazio = todos)
      methods: acc.methods ?? [],
      symbols: acc.symbols ?? [],
      trail: true,
      trailMode: acc.trailMode ?? "half",
      newsFilter: acc.newsFilter ?? true,
    };
    label = source === "house" ? "conta da casa" : `conta virtual #${acc.id}`;
  }
  if (row) await db().update(schema.signalSettings).set({ ...set, updatedAt: new Date() }).where(eq(schema.signalSettings.login, login));
  else await db().insert(schema.signalSettings).values({ login, userId: user.id, ...defaults, ...set });
  await logEvent(user.email, "signals.follow", `${login}: sala ligada seguindo ${label} (${set.mode ?? defaults.mode}, risco ${set.riskPct ?? defaults.riskPct}%)`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// 2026-12-08 (Ranking, Alesson: "opção de copiar pra conta e mostrar Seguindo"): seguir uma combinação ativo + método do
// Ai X Signals na conta escolhida. Liga a sala (com o padrão se for a 1ª vez), liga o mercado do ativo e, se a conta escolheu
// métodos/ativos (listas não vazias), acrescenta este método e este ativo. Lista vazia = já segue todos.
export async function followSignalComboAction(login: string, symbol: string, method: string): Promise<{ ok: boolean; error?: "denied" | "test" }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !/^[A-Z0-9]{2,16}$/.test(symbol) || !/^[a-z]{2,16}$/.test(method) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false, error: "denied" };
  const { isTestSignal } = await import("@/lib/signal-options");
  const market = marketOf(symbol);
  if (isTestSignal({ market, method })) return { ok: false, error: "test" };
  const defaults = signalRowValues(await getSignalDefaults());
  const [row] = await db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  if (!row) {
    await db().insert(schema.signalSettings).values({ login, userId: user.id, ...defaults, active: true, markets: [...new Set([...defaults.markets, market])] });
  } else {
    await db()
      .update(schema.signalSettings)
      .set({
        active: true,
        markets: row.markets.includes(market) ? row.markets : [...row.markets, market],
        methods: row.methods.length && !row.methods.includes(method) ? [...row.methods, method] : row.methods,
        symbols: row.symbols.length && !row.symbols.includes(symbol) ? [...row.symbols, symbol] : row.symbols,
        updatedAt: new Date(),
      })
      .where(eq(schema.signalSettings.login, login));
  }
  await logEvent(user.email, "signals.follow", `${login}: seguir ${symbol} · ${method} (Ranking)`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// 2026-12-08 (Alesson: "Personalizar tudo" tem que continuar no passo a passo): liga a sala nesta conta com os ativos x métodos
// que o cliente marcou (os de maior acerto dos últimos 30 dias), o gerenciamento dos alvos e o risco por sinal. Proteções = as do
// admin (ou as que a conta já tinha). Combinação "em teste" (moedas / varredura) não entra.
const START_MODES = ["tp1", "tp2", "tp3", "split12", "split123", "split12345", "partial3", "partial5"] as const;
export async function followCustomSignalsAction(
  login: string,
  input: { combos: { symbol: string; method: string }[]; mode: string; riskPct: number; fixedLot: number },
): Promise<{ ok: boolean; error?: "denied" | "invalid" }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false, error: "denied" };
  const { isTestSignal, SIGNAL_LISTS } = await import("@/lib/signal-options");
  const combos = (Array.isArray(input?.combos) ? input.combos : [])
    .filter((c) => /^[A-Z0-9]{2,16}$/.test(c?.symbol ?? "") && /^[a-z]{2,16}$/.test(c?.method ?? ""))
    .filter((c) => !isTestSignal({ market: marketOf(c.symbol), method: c.method }))
    .slice(0, 30);
  if (!combos.length || !(START_MODES as readonly string[]).includes(input.mode)) return { ok: false, error: "invalid" };
  const riskPct = (SIGNAL_LISTS.riskPct as readonly number[]).includes(Number(input.riskPct)) ? Number(input.riskPct) : 0;
  const fixedLot = (SIGNAL_LISTS.fixedLot as readonly number[]).includes(Number(input.fixedLot)) ? Number(input.fixedLot) : 0;
  if (!riskPct && !fixedLot) return { ok: false, error: "invalid" };
  const symbols = [...new Set(combos.map((c) => c.symbol))];
  const methods = [...new Set(combos.map((c) => c.method))];
  const markets = [...new Set(symbols.map(marketOf))];
  const set = { active: true, mode: input.mode, riskPct: riskPct.toFixed(2), fixedLot: fixedLot.toFixed(2), markets, symbols, methods, updatedAt: new Date() };
  const [row] = await db().select({ login: schema.signalSettings.login }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login));
  if (row) await db().update(schema.signalSettings).set(set).where(eq(schema.signalSettings.login, login));
  else await db().insert(schema.signalSettings).values({ login, userId: user.id, ...signalRowValues(await getSignalDefaults()), ...set });
  await logEvent(user.email, "signals.follow", `${login}: personalizado - ${combos.map((c) => `${c.symbol}·${c.method}`).join(", ")} · ${input.mode} · ${fixedLot ? `lote ${fixedLot}` : `${riskPct}%`}`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}
