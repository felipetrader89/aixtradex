"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { recordActivity } from "@/lib/activity";
import { cleanName, isValidFullName } from "@/lib/names";
import { normalizePhone } from "@/lib/phone";

export type ProfileResult = { ok: true } | { ok: false; error: "denied" | "name" | "country" | "phone" };

// "Complete seu cadastro" (2026-11-30): o painel só abre depois de nome e sobrenome válidos + país.
// O aviso de "cadastro novo" no sininho do admin sai aqui (com o nome), não mais no primeiro login só com o email.
export async function saveProfileAction(rawName: string, rawCountry: string, rawPhone: string): Promise<ProfileResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "denied" };
  const name = cleanName(rawName);
  const country = String(rawCountry ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!isValidFullName(name)) return { ok: false, error: "name" };
  if (country.length < 2) return { ok: false, error: "country" };
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: "phone" };
  const firstTime = !isValidFullName(user.name);
  await db().update(schema.users).set({ name, country, phone }).where(eq(schema.users.id, user.id));
  if (firstTime && !user.isAdmin) await recordActivity("signup", user, `${name} · ${country} · ${phone}`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// Perfil (2026-12-02): avatar escolhido pelo cliente (lista fixa de robozinhos).
export async function saveAvatarAction(avatar: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  const { AVATARS } = await import("@/components/brand/RobotAvatar");
  if (!user || !AVATARS.includes(avatar)) return { ok: false };
  await db().update(schema.users).set({ avatar }).where(eq(schema.users.id, user.id));
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// 17/12: Telegram ligado ao cadastro - avisos pelo bot liga/desliga e desconectar
export async function tgNotifyAction(on: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  await db().update(schema.users).set({ tgNotify: Boolean(on) }).where(eq(schema.users.id, user.id));
  return { ok: true };
}
export async function tgUnlinkAction(): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  await db().update(schema.users).set({ tgChat: null }).where(eq(schema.users.id, user.id));
  revalidatePath("/[locale]/account/profile", "page");
  return { ok: true };
}
