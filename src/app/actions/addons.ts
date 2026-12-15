"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createAddonOrder, type AddonKind } from "@/lib/addons";
import { allow } from "@/lib/rate-limit";

// Loja dos adicionais (2026-12-05): cria o pedido pendente; o cliente paga na tela de Pedidos (valor exato, igual aos planos).
export async function buyAddonAction(licenseId: string, kind: AddonKind, qty: number, locale?: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "license" as const };
  if (!allow(`addon:${user.id}`, 10, 30 * 60_000)) return { ok: false as const, error: "server" as const };
  if (kind !== "slot" && kind !== "account" && kind !== "pro") return { ok: false as const, error: "qty" as const };
  if (kind === "slot") {
    const { slotsOnSale } = await import("@/lib/addons");
    if (!(await slotsOnSale())) return { ok: false as const, error: "plan" as const };
  }
  const r = await createAddonOrder(user.id, licenseId, kind, Math.round(Number(qty)), locale);
  revalidatePath("/[locale]/account", "layout");
  return r;
}
