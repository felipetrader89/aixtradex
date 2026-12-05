"use server";

import { revalidatePath } from "next/cache";
import { eq, inArray, and } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { PAYOUT_NETWORKS, attachReferral, ensureAffiliate, requestPayout } from "@/lib/affiliates";

// PROGRAMA DE INDICAÇÃO (2026-12-05): ações do afiliado (carteira, saque) e do admin (pagar saque, ligar indicação).
const ADDR: Record<(typeof PAYOUT_NETWORKS)[number], RegExp> = {
  TRC20: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
  BEP20: /^0x[0-9a-fA-F]{40}$/,
};

export async function saveWalletAction(network: string, address: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "denied" };
  const net = PAYOUT_NETWORKS.find((n) => n === network);
  const addr = address.trim();
  if (!net || !ADDR[net].test(addr)) return { ok: false, error: "address" };
  await ensureAffiliate(user.id);
  await db().update(schema.affiliates).set({ payoutNetwork: net, payoutAddress: addr }).where(eq(schema.affiliates.userId, user.id));
  revalidatePath("/[locale]/account/affiliate", "page");
  return { ok: true };
}

export async function requestPayoutAction(): Promise<{ ok: boolean; error?: string; amount?: number }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "denied" };
  const r = await requestPayout(user.id);
  revalidatePath("/[locale]/account/affiliate", "page");
  return r.ok ? { ok: true, amount: r.amount } : { ok: false, error: r.error };
}

// ---------- admin ----------
export async function payPayoutAction(form: FormData) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) throw new Error("Acesso negado");
  const id = Number(form.get("id"));
  const txid = String(form.get("txid") ?? "").trim().slice(0, 120);
  if (!Number.isInteger(id) || !txid) return;
  await db().transaction(async (tx) => {
    await tx.update(schema.payouts).set({ status: "paid", txid, paidAt: new Date() }).where(and(eq(schema.payouts.id, id), eq(schema.payouts.status, "requested")));
    await tx.update(schema.commissions).set({ status: "paid" }).where(and(eq(schema.commissions.payoutId, id), eq(schema.commissions.status, "requested")));
  });
  revalidatePath("/admin/affiliates");
}

export async function rejectPayoutAction(form: FormData) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) throw new Error("Acesso negado");
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  await db().transaction(async (tx) => {
    await tx.update(schema.payouts).set({ status: "rejected" }).where(and(eq(schema.payouts.id, id), eq(schema.payouts.status, "requested")));
    // comissões voltam pro saldo liberado do afiliado
    await tx.update(schema.commissions).set({ status: "pending", payoutId: null }).where(and(eq(schema.commissions.payoutId, id), eq(schema.commissions.status, "requested")));
  });
  revalidatePath("/admin/affiliates");
}

// admin liga um cliente a quem indicou (clientes antigos que vieram por indicação)
export async function setReferrerAction(form: FormData) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) throw new Error("Acesso negado");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const code = String(form.get("code") ?? "").trim();
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  if (!u) return;
  await attachReferral(u.id, code, true);
  revalidatePath("/admin/affiliates");
}

export async function blockAffiliateAction(form: FormData) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) throw new Error("Acesso negado");
  const ids = [String(form.get("userId") ?? "")].filter(Boolean);
  const status = form.get("status") === "blocked" ? "blocked" : "active";
  if (ids.length) await db().update(schema.affiliates).set({ status }).where(inArray(schema.affiliates.userId, ids));
  revalidatePath("/admin/affiliates");
}

// 2026-12-05: regras do programa (Admin → Configurações → Indique e ganhe)
export async function saveAffiliateConfigAction(form: FormData) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) throw new Error("Acesso negado");
  const n = (k: string) => Number(String(form.get(k) ?? "").replace(",", "."));
  const { setSetting, logEvent } = await import("@/lib/config");
  const { getAffiliateConfig } = await import("@/lib/affiliates");
  const tiers = [1, 2, 3].map((i) => ({ min: n(`tierMin${i}`), extra: n(`tierExtra${i}`) })).filter((t) => t.min > 0 && t.extra > 0);
  await setSetting("affiliate", {
    enabled: form.get("enabled") === "on",
    levels: [n("l1"), n("l2"), n("l3")],
    tiers,
    holdDays: n("holdDays"),
    minPayout: n("minPayout"),
  });
  const cfg = await getAffiliateConfig();
  await logEvent(admin.email, "affiliate.config", `níveis ${cfg.levels.join("/")}% · bônus ${cfg.tiers.map((t) => `${t.min}=+${t.extra}%`).join(", ")} · ${cfg.holdDays} dias · mínimo $${cfg.minPayout} · ${cfg.enabled ? "ligado" : "pausado"}`);
  revalidatePath("/admin/settings/affiliates");
  const { redirect } = await import("next/navigation");
  redirect("/admin/settings/affiliates?msg=Regras salvas. Valem pras próximas vendas (comissão já gerada não muda).");
}
