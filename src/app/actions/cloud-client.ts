"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logEvent } from "@/lib/config";
import { connectCloud } from "@/lib/cloud";
import { exnessAffiliation, getExnessCreds } from "@/lib/exness-partner";
import { kickCloudSignals, setCloudSignals } from "@/lib/cloud-signals";
import { SIGNAL_MODES, TRAIL_MODES } from "@/lib/signals";

// 17/12 (Alesson): Ai X CLOUD PRO CLIENTE - grátis, uma regra só: a conta Exness precisa estar no código de parceiro (IB) do Alesson.
// Passo a passo em /account/cloud. As respostas voltam com o código do erro (o texto sai traduzido na tela).
type R = { ok: true; note?: string } | { ok: false; error: string; detail?: string; fields?: string[] };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function me() {
  const u = await getCurrentUser();
  if (!u) throw new Error("login");
  return u;
}

// confere se o cliente está no IB (pelo email que ele usa na Exness) e guarda o resultado no cadastro
export async function checkCloudIbAction(exnessEmail: string): Promise<R & { affiliated?: boolean }> {
  const u = await me();
  const email = (exnessEmail || u.email).trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "email", fields: ["exEmail"] };
  if (!(await getExnessCreds())) return { ok: false, error: "ibOff" };
  const r = await exnessAffiliation(email, true);
  if (!r.ok) return { ok: false, error: "ibError", detail: r.error.slice(0, 120) };
  await db().update(schema.users).set({ exnessIb: r.affiliated ? "ok" : "no", exnessAccounts: r.affiliated ? r.accounts : [], exnessCheckedAt: new Date() }).where(eq(schema.users.id, u.id));
  revalidatePath(`/[locale]/account/cloud`, "page");
  return r.affiliated ? { ok: true, affiliated: true } : { ok: false, error: "notIb", affiliated: false };
}

export async function connectClientCloudAction(input: { exEmail: string; gateway: string; apiKey: string; privateKey: string; accountId: string }): Promise<R> {
  const u = await me();
  const bad: string[] = [];
  if (!input.gateway.trim()) bad.push("gateway");
  if (!/^exnsk-/i.test(input.apiKey.trim())) bad.push("apiKey");
  if (input.privateKey.trim().length < 60) bad.push("privateKey");
  if (!/^\d{5,20}$/.test(input.accountId.trim())) bad.push("accountId");
  if (bad.length) return { ok: false, error: "fields", fields: bad };
  // REGRA: só conta no IB do Alesson
  const ib = await checkCloudIbAction(input.exEmail);
  if (!ib.ok) return ib;
  const accountId = input.accountId.trim();
  const [other] = await db().select({ userId: schema.cloudAccounts.userId }).from(schema.cloudAccounts).where(eq(schema.cloudAccounts.accountId, accountId));
  if (other && other.userId !== u.id) return { ok: false, error: "taken", fields: ["accountId"] };
  const r = await connectCloud({ userId: u.id, gateway: input.gateway, apiKey: input.apiKey, privateKey: input.privateKey, accountId, role: "client" });
  if (!r.ok) return { ok: false, error: "exness", detail: r.error.slice(0, 200) };
  await logEvent(u.email, "cloud.client.connect", `Ai X Cloud: cliente ligou a conta Exness ${accountId} (${r.row.isDemo ? "demo" : "real"})`);
  revalidatePath(`/[locale]/account/cloud`, "page");
  return { ok: true };
}

export async function saveClientCloudSignalsAction(input: { id: number; active: boolean; riskPct: number; mode: string; trailMode: string; dailyLossPct: number }): Promise<R> {
  const u = await me();
  const [row] = await db().select().from(schema.cloudAccounts).where(and(eq(schema.cloudAccounts.id, input.id), eq(schema.cloudAccounts.userId, u.id)));
  if (!row) return { ok: false, error: "notFound" };
  const clamp = (v: number, a: number, b: number, d: number) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
  await setCloudSignals(row, {
    active: input.active,
    riskPct: clamp(input.riskPct, 0.1, 5, 1),
    mode: (SIGNAL_MODES as readonly string[]).includes(input.mode) ? input.mode : "tp3",
    trailMode: (TRAIL_MODES as readonly string[]).includes(input.trailMode) ? input.trailMode : "be2",
    trail: input.trailMode !== "off",
    dailyLossPct: clamp(input.dailyLossPct, 0, 20, 3),
  });
  await logEvent(u.email, "cloud.client.signals", `Ai X Cloud ${row.accountId}: sinais ${input.active ? "ligados" : "desligados"} (risco ${input.riskPct}%, ${input.mode})`);
  void kickCloudSignals();
  revalidatePath(`/[locale]/account/cloud`, "page");
  return { ok: true };
}

export async function removeClientCloudAction(id: number): Promise<R> {
  const u = await me();
  const [row] = await db().delete(schema.cloudAccounts).where(and(eq(schema.cloudAccounts.id, id), eq(schema.cloudAccounts.userId, u.id))).returning();
  if (!row) return { ok: false, error: "notFound" };
  await logEvent(u.email, "cloud.client.remove", `Ai X Cloud: cliente removeu a conta ${row.accountId} (chave apagada)`);
  revalidatePath(`/[locale]/account/cloud`, "page");
  return { ok: true };
}
