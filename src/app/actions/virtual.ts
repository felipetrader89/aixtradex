"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { SIGNAL_MARKETS } from "@/lib/signal-options";
import { VIRTUAL_BALANCES, VIRTUAL_MAX_ACCOUNTS, VIRTUAL_MODES, VIRTUAL_RISKS, syncVirtualAccounts, virtualCount } from "@/lib/virtual-signals";

// Conta virtual do Ai X Signals (2026-12-05): criar, recomeçar com ajustes novos e apagar. Só o dono mexe.

export type VirtualInput = { name: string; balance: number; riskPct: number; mode: string; markets: string[]; maxOpen: number; partialPct: number; from: "now" | "7d" | "30d"; symbols?: string[]; methods?: string[]; trailMode?: string; newsFilter?: boolean };
export type VirtualResult = { ok: true; id: number } | { ok: false; error: "auth" | "limit" | "invalid" };

function clean(v: VirtualInput) {
  const balance = (VIRTUAL_BALANCES as readonly number[]).includes(Number(v.balance)) ? Number(v.balance) : 1000;
  const riskPct = (VIRTUAL_RISKS as readonly number[]).includes(Number(v.riskPct)) ? Number(v.riskPct) : 1;
  const mode = (VIRTUAL_MODES as readonly string[]).includes(v.mode) ? v.mode : "split12345";
  const markets = (v.markets ?? []).filter((m) => (SIGNAL_MARKETS as readonly string[]).includes(m));
  const maxOpen = Math.min(20, Math.max(1, Math.round(Number(v.maxOpen) || 5)));
  const partialPct = [25, 50, 75].includes(Number(v.partialPct)) ? Number(v.partialPct) : 50;
  const name = String(v.name ?? "").trim().slice(0, 40);
  const days = v.from === "30d" ? 30 : v.from === "7d" ? 7 : 0;
  const symbols = [...new Set((v.symbols ?? []).map(String).filter((x) => /^[A-Z0-9]{2,16}$/.test(x)))].slice(0, 40);
  const methods = [...new Set((v.methods ?? []).map(String).filter((x) => /^[a-z]{2,16}$/.test(x)))].slice(0, 12);
  const trailMode = ["half", "full", "be2"].includes(String(v.trailMode)) ? String(v.trailMode) : "half";
  const newsFilter = v.newsFilter === true;
  return { balance, riskPct, mode, markets, maxOpen, partialPct, name, symbols, methods, trailMode, newsFilter, startedAt: new Date(Date.now() - days * 86_400_000) };
}

export async function createVirtualAction(v: VirtualInput): Promise<VirtualResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };
  if ((await virtualCount(user.id)) >= VIRTUAL_MAX_ACCOUNTS) return { ok: false, error: "limit" };
  const c = clean(v);
  if (!c.markets.length || !c.name) return { ok: false, error: "invalid" };
  const [row] = await db()
    .insert(schema.virtualAccounts)
    .values({ userId: user.id, name: c.name, startBalance: String(c.balance), riskPct: String(c.riskPct), mode: c.mode, partialPct: c.partialPct, markets: c.markets, maxOpen: c.maxOpen, symbols: c.symbols, methods: c.methods, trailMode: c.trailMode, newsFilter: c.newsFilter, startedAt: c.startedAt })
    .returning({ id: schema.virtualAccounts.id });
  await syncVirtualAccounts().catch((error) => console.error("virtual sync", error));
  revalidatePath("/[locale]/account/signals/virtual", "page");
  return { ok: true, id: row.id };
}

// recomeça do zero com os ajustes novos (o histórico antigo some - senão a curva misturaria dois gerenciamentos)
export async function restartVirtualAction(id: number, v: VirtualInput): Promise<VirtualResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };
  const c = clean(v);
  if (!c.markets.length || !c.name) return { ok: false, error: "invalid" };
  const [acc] = await db().select({ id: schema.virtualAccounts.id }).from(schema.virtualAccounts).where(and(eq(schema.virtualAccounts.id, id), eq(schema.virtualAccounts.userId, user.id)));
  if (!acc) return { ok: false, error: "auth" };
  await db().delete(schema.virtualTrades).where(eq(schema.virtualTrades.accountId, id));
  await db()
    .update(schema.virtualAccounts)
    .set({ name: c.name, startBalance: String(c.balance), riskPct: String(c.riskPct), mode: c.mode, partialPct: c.partialPct, markets: c.markets, maxOpen: c.maxOpen, symbols: c.symbols, methods: c.methods, trailMode: c.trailMode, newsFilter: c.newsFilter, startedAt: c.startedAt, active: true })
    .where(eq(schema.virtualAccounts.id, id));
  await syncVirtualAccounts().catch((error) => console.error("virtual sync", error));
  revalidatePath("/[locale]/account/signals/virtual", "page");
  return { ok: true, id };
}

// 2026-12-08 (Alesson: editar a conta da casa sem perder o histórico): os ajustes novos valem pros PRÓXIMOS sinais; o que já foi
// operado fica como está (saldo inicial e data de início não mudam).
export async function updateVirtualAction(id: number, v: VirtualInput): Promise<VirtualResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };
  const c = clean(v);
  if (!c.markets.length || !c.name) return { ok: false, error: "invalid" };
  const [acc] = await db().select({ id: schema.virtualAccounts.id }).from(schema.virtualAccounts).where(and(eq(schema.virtualAccounts.id, id), eq(schema.virtualAccounts.userId, user.id)));
  if (!acc) return { ok: false, error: "auth" };
  await db()
    .update(schema.virtualAccounts)
    .set({ name: c.name, riskPct: String(c.riskPct), mode: c.mode, partialPct: c.partialPct, markets: c.markets, maxOpen: c.maxOpen, symbols: c.symbols, methods: c.methods, trailMode: c.trailMode, newsFilter: c.newsFilter, active: true })
    .where(eq(schema.virtualAccounts.id, id));
  await syncVirtualAccounts().catch((error) => console.error("virtual sync", error));
  revalidatePath("/[locale]/account/signals/virtual", "page");
  revalidatePath("/[locale]/account/signals/start", "page");
  return { ok: true, id };
}

export async function deleteVirtualAction(id: number): Promise<VirtualResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "auth" };
  const [acc] = await db().select({ id: schema.virtualAccounts.id }).from(schema.virtualAccounts).where(and(eq(schema.virtualAccounts.id, id), eq(schema.virtualAccounts.userId, user.id)));
  if (!acc) return { ok: false, error: "auth" };
  await db().delete(schema.virtualTrades).where(eq(schema.virtualTrades.accountId, id));
  await db().delete(schema.virtualAccounts).where(eq(schema.virtualAccounts.id, id));
  revalidatePath("/[locale]/account/signals/virtual", "page");
  return { ok: true, id };
}
