"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { logEvent } from "@/lib/config";
import { MARKETS, SIGNAL_MODES, TRAIL_MODES, marketOf, updateSignal } from "@/lib/signals";

// Ai X Signals (2026-12-01): gerenciamento do Ai X Connector por conta MT4 do cliente e publicação/fechamento de sinais pelo admin.

async function ownsLogin(userId: string, login: string, isAdmin: boolean) {
  if (isAdmin) return true;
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
};
// listas das proteções extras (0 = desligado)
const PROTECT = {
  maxRiskPct: [0, 1, 2, 3, 5, 8, 10],
  dailyLossPct: [0, 1, 2, 3, 5, 8, 10],
  dailyGoalPct: [0, 1, 2, 3, 5, 8, 10],
  cbLosses: [0, 2, 3, 4, 5],
  cbMinutes: [30, 60, 120, 240, 1440],
  maxSpreadPct: [0, 10, 15, 20, 30],
  maxHoldHours: [0, 4, 8, 12, 24, 48],
  partialPct: [25, 50, 75],
};
const NEWS_MIN = [15, 30, 60];
const RISKS = [0, 0.25, 0.5, 1, 1.5, 2, 3];
const LOTS = [0, 0.01, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1];

export async function saveSignalSettingsAction(login: string, v: SignalSettingsInput): Promise<{ ok: boolean; error?: "denied" | "invalid" }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false, error: "denied" };
  const markets = (Array.isArray(v.markets) ? v.markets : []).filter((m) => (MARKETS as readonly string[]).includes(m));
  if (
    !(SIGNAL_MODES as readonly string[]).includes(v.mode) ||
    !RISKS.includes(Number(v.riskPct)) ||
    !LOTS.includes(Number(v.fixedLot)) ||
    (Number(v.riskPct) === 0 && Number(v.fixedLot) === 0) ||
    !markets.length ||
    !Number.isInteger(v.maxOpen) || v.maxOpen < 1 || v.maxOpen > 20 ||
    ![5, 10, 15, 30].includes(Number(v.maxDelayMin)) ||
    !NEWS_MIN.includes(Number(v.newsBefore)) ||
    !NEWS_MIN.includes(Number(v.newsAfter)) ||
    !(TRAIL_MODES as readonly string[]).includes(v.trailMode) ||
    (Object.keys(PROTECT) as (keyof typeof PROTECT)[]).some((k) => !PROTECT[k].includes(Number(v[k])))
  )
    return { ok: false, error: "invalid" };
  const values = {
    login,
    userId: user.id,
    active: Boolean(v.active),
    mode: v.mode,
    breakEven: Boolean(v.breakEven),
    riskPct: String(v.riskPct),
    fixedLot: String(v.fixedLot),
    markets,
    maxOpen: v.maxOpen,
    maxDelayMin: Number(v.maxDelayMin),
    newsFilter: Boolean(v.newsFilter),
    newsMedium: Boolean(v.newsMedium),
    newsBefore: Number(v.newsBefore),
    newsAfter: Number(v.newsAfter),
    trail: Boolean(v.trail),
    trailMode: v.trailMode,
    maxRiskPct: String(Number(v.maxRiskPct)),
    currencyGuard: Boolean(v.currencyGuard),
    dailyLossPct: String(Number(v.dailyLossPct)),
    dailyGoalPct: String(Number(v.dailyGoalPct)),
    cbLosses: Number(v.cbLosses),
    cbMinutes: Number(v.cbMinutes),
    maxSpreadPct: Number(v.maxSpreadPct),
    weekendClose: Boolean(v.weekendClose),
    avoidRollover: Boolean(v.avoidRollover),
    maxHoldHours: Number(v.maxHoldHours),
    partialPct: Number(v.partialPct),
    updatedAt: new Date(),
  };
  await db().insert(schema.signalSettings).values(values).onConflictDoUpdate({ target: schema.signalSettings.login, set: values });
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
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
  back(`Sinal #${id} atualizado.`);
}
