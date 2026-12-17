"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { logEvent } from "@/lib/config";
import { db, schema } from "@/lib/db";
import { cloudTestOrder, connectCloud, logCloud, refreshCloud } from "@/lib/cloud";

// 17/12: Ai X Cloud no admin - ligar a conta demo de teste, atualizar, ordem de teste e remover.
function back(msg: string, error = false, extra = ""): never {
  revalidatePath("/admin/cloud");
  redirect(`/admin/cloud?${error ? "err" : "msg"}=${encodeURIComponent(msg)}${extra}`);
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function rowOf(form: FormData) {
  const id = Number(form.get("id"));
  const [row] = await db().select().from(schema.cloudAccounts).where(eq(schema.cloudAccounts.id, id));
  return row ?? null;
}

export async function connectCloudAction(form: FormData) {
  const admin = await requireAdmin();
  const gateway = str(form, "gateway");
  const apiKey = str(form, "apiKey");
  const privateKey = String(form.get("privateKey") ?? "");
  const accountId = str(form, "accountId");
  if (!gateway || !apiKey || !privateKey.trim() || !accountId) back("Preencha os 4 campos.", true);
  const r = await connectCloud({ userId: null, label: str(form, "label"), gateway, apiKey, privateKey, accountId });
  if (!r.ok) back(`A Exness não aceitou: ${r.error}. Nada foi guardado.`, true);
  await logEvent(admin.email, "cloud.connect", `Ai X Cloud: conta ${r.row.accountId} ligada (${r.row.isDemo ? "demo" : "REAL"})`);
  back(`Conta ${r.row.accountId} ligada (${r.row.isDemo ? "demo" : "real"}). Chave guardada criptografada. ✅`);
}

export async function refreshCloudAction(form: FormData) {
  await requireAdmin();
  const row = await rowOf(form);
  if (!row) back("Conta não encontrada.", true);
  const r = await refreshCloud(row);
  back(r.ok ? "Saldo e posições atualizados." : `Falhou: ${r.error}`, !r.ok);
}

export async function testOrderCloudAction(form: FormData) {
  const admin = await requireAdmin();
  const row = await rowOf(form);
  if (!row) back("Conta não encontrada.", true);
  if (row.isDemo !== true) back("Ordem de teste só em conta demo.", true);
  const instrument = (str(form, "instrument") || "XAUUSD").toUpperCase().replace(/[^A-Z0-9._-]/g, "");
  let r: Awaited<ReturnType<typeof cloudTestOrder>>;
  try {
    r = await cloudTestOrder(row, instrument);
  } catch (e) {
    await logCloud(row.id, "test", false, { error: (e as Error).message });
    back(`Ordem de teste falhou: ${(e as Error).message}`, true);
  }
  await logEvent(admin.email, "cloud.test", `Ai X Cloud: ordem de teste ${instrument} na demo ${row.accountId}: ${r.ok ? "OK" : "com falha"}`);
  back(r.ok ? `Ordem de teste em ${instrument} completa: abriu, mexeu no stop e fechou. ✅` : `Ordem de teste em ${instrument} com falha - veja o diário abaixo.`, !r.ok);
}

export async function removeCloudAction(form: FormData) {
  const admin = await requireAdmin();
  const row = await rowOf(form);
  if (!row) back("Conta não encontrada.", true);
  await db().delete(schema.cloudAccounts).where(eq(schema.cloudAccounts.id, row.id));
  await logEvent(admin.email, "cloud.remove", `Ai X Cloud: conta ${row.accountId} removida (chave apagada do portal)`);
  back(`Conta ${row.accountId} removida e a chave apagada do portal. Apague a chave também no Gerenciamento da API da Exness.`);
}
