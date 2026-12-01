"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { logEvent } from "@/lib/config";
import { SIGNAL_MULTS } from "@/lib/signal-options";

// Ai X Signals (2026-12-01): o cliente segue uma fonte de sinais numa conta MT4 dele (o Ai X Connector copia).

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

export async function followSignalAction(login: string, sourceId: number, mult: number): Promise<{ ok: boolean; error?: "denied" | "source" | "mult" }> {
  const user = await getCurrentUser();
  if (!user || !/^\d{4,12}$/.test(login) || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false, error: "denied" };
  if (!(SIGNAL_MULTS as readonly number[]).includes(Number(mult))) return { ok: false, error: "mult" };
  const [src] = await db().select().from(schema.signalSources).where(and(eq(schema.signalSources.id, Number(sourceId)), eq(schema.signalSources.active, true)));
  if (!src) return { ok: false, error: "source" };
  await db()
    .insert(schema.signalSubscriptions)
    .values({ userId: user.id, login, sourceId: src.id, mult: String(mult), active: true })
    .onConflictDoUpdate({ target: [schema.signalSubscriptions.login, schema.signalSubscriptions.sourceId], set: { mult: String(mult), active: true, userId: user.id } });
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

export async function unfollowSignalAction(login: string, sourceId: number): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || !(await ownsLogin(user.id, login, user.isAdmin))) return { ok: false };
  await db()
    .update(schema.signalSubscriptions)
    .set({ active: false })
    .where(and(eq(schema.signalSubscriptions.login, login), eq(schema.signalSubscriptions.sourceId, Number(sourceId))));
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// ---- admin
const f = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
function back(msg: string): never {
  revalidatePath("/admin", "layout");
  redirect(`/admin/signals?msg=${encodeURIComponent(msg)}`);
}

export async function createSignalSourceAction(form: FormData) {
  const admin = await requireAdmin();
  const slug = f(form, "slug").toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40);
  const login = f(form, "login");
  const slot = Number(f(form, "slot"));
  const name = { pt: f(form, "name_pt"), en: f(form, "name_en") || f(form, "name_pt"), es: f(form, "name_es") || f(form, "name_pt") };
  const description = { pt: f(form, "desc_pt"), en: f(form, "desc_en") || f(form, "desc_pt"), es: f(form, "desc_es") || f(form, "desc_pt") };
  if (!slug || !name.pt || !/^\d{4,12}$/.test(login) || ![0, 1, 2].includes(slot)) back("Preencha código, nome, conta e estratégia.");
  const [dup] = await db().select({ id: schema.signalSources.id }).from(schema.signalSources).where(eq(schema.signalSources.slug, slug));
  if (dup) back("Já existe uma fonte com esse código.");
  await db().insert(schema.signalSources).values({ slug, name, description: description.pt ? description : null, login, slot, active: true });
  await logEvent(admin.email, "signals.create", `${slug} · conta ${login} · estratégia ${slot + 1}`);
  back(`Fonte "${name.pt}" criada.`);
}

export async function toggleSignalSourceAction(form: FormData) {
  const admin = await requireAdmin();
  const id = Number(f(form, "id"));
  const [src] = await db().select().from(schema.signalSources).where(eq(schema.signalSources.id, id));
  if (!src) back("Fonte não encontrada.");
  await db().update(schema.signalSources).set({ active: !src.active }).where(eq(schema.signalSources.id, id));
  await logEvent(admin.email, "signals.toggle", `${src.slug} → ${src.active ? "pausada" : "ativa"}`);
  back(src.active ? "Fonte pausada (o Connector dos clientes fecha as cópias abertas dela)." : "Fonte ativada.");
}
