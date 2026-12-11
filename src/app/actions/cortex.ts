"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logEvent } from "@/lib/config";
import { CORTEX_STATUS, slugOf, type CortexStatus } from "@/lib/cortex";
import type { CortexLab } from "@/lib/db/schema";

// Ai X CORTEX: editar a ficha, mudar a situação, anotar um resultado de teste e criar ficha à mão.
const TEXT_KEYS = ["method", "timeframe", "sessions", "fundamentals", "confluences", "entry", "exits", "management", "weak", "notes"] as const;
type TextKey = (typeof TEXT_KEYS)[number];

export async function saveCortexAction(
  id: number,
  v: { name: string; assets: string; status: string; bankId?: string; signalMethod?: string } & Partial<Record<TextKey, string>>,
): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const name = String(v.name ?? "").trim().slice(0, 120);
  if (!name) return { ok: false, error: "Dê um nome pra estratégia." };
  const status = (CORTEX_STATUS as string[]).includes(v.status) ? (v.status as CortexStatus) : "study";
  const set: Record<string, unknown> = {
    name,
    status,
    assets: [...new Set(String(v.assets ?? "").toUpperCase().split(/[\s,;]+/).map((a) => a.replace(/[^A-Z0-9]/g, "")).filter(Boolean))].slice(0, 30),
    bankId: v.bankId?.trim() || null,
    signalMethod: v.signalMethod?.trim() || null,
    updatedAt: new Date(),
  };
  for (const k of TEXT_KEYS) set[k] = (v[k] ?? "").trim().slice(0, 6000) || null;
  await db().update(schema.cortexStrategies).set(set).where(eq(schema.cortexStrategies.id, id));
  await logEvent(admin.email, "cortex.save", `${id} ${name} (${status})`);
  revalidatePath("/admin/cortex", "layout");
  return { ok: true };
}

export async function setCortexStatusAction(id: number, status: string) {
  const admin = await requireAdmin();
  if (!(CORTEX_STATUS as string[]).includes(status)) return { ok: false };
  await db().update(schema.cortexStrategies).set({ status: status as CortexStatus, updatedAt: new Date() }).where(eq(schema.cortexStrategies.id, id));
  await logEvent(admin.email, "cortex.status", `${id} -> ${status}`);
  revalidatePath("/admin/cortex", "layout");
  return { ok: true };
}

export async function addCortexLabAction(id: number, lab: Omit<CortexLab, "at">) {
  const admin = await requireAdmin();
  const [row] = await db().select({ lab: schema.cortexStrategies.lab }).from(schema.cortexStrategies).where(eq(schema.cortexStrategies.id, id));
  if (!row) return { ok: false };
  const entry: CortexLab = { at: new Date().toISOString(), ...lab };
  await db().update(schema.cortexStrategies).set({ lab: [entry, ...(row.lab ?? [])].slice(0, 50), updatedAt: new Date() }).where(eq(schema.cortexStrategies.id, id));
  await logEvent(admin.email, "cortex.lab", `${id} ${lab.title}: ${lab.result}`);
  revalidatePath("/admin/cortex", "layout");
  return { ok: true };
}

export async function createCortexAction(name: string): Promise<{ ok: boolean; id?: number; error?: string }> {
  const admin = await requireAdmin();
  const n = String(name ?? "").trim().slice(0, 120);
  if (n.length < 3) return { ok: false, error: "Nome muito curto." };
  let slug = slugOf(n);
  const [dup] = await db().select({ id: schema.cortexStrategies.id }).from(schema.cortexStrategies).where(eq(schema.cortexStrategies.slug, slug));
  if (dup) slug = `${slug}-${Date.now() % 10000}`;
  const [row] = await db().insert(schema.cortexStrategies).values({ slug, name: n, status: "study" }).returning({ id: schema.cortexStrategies.id });
  await logEvent(admin.email, "cortex.create", n);
  revalidatePath("/admin/cortex", "layout");
  return { ok: true, id: row.id };
}

// 2026-12-11: Diário do mercado - admin pede agora (dia de hoje até este momento; à noite a rotina refaz com o dia inteiro)
export async function runJournalAction(symbols?: string[]): Promise<{ ok: boolean; symbols: string[]; error?: string }> {
  const admin = await requireAdmin();
  const { runCortexJournal } = await import("@/lib/cortex-journal");
  const list = await runCortexJournal({ force: true, symbols: symbols?.length ? symbols : undefined });
  if (!list.length) return { ok: false, symbols: [], error: "Nada pra ler agora (já está lendo, ou sem resumo de mercado recente)." };
  await logEvent(admin.email, "cortex.journal", `Diário do mercado pedido à mão: ${list.join(", ")}`);
  revalidatePath("/admin/cortex/diario");
  return { ok: true, symbols: list };
}
