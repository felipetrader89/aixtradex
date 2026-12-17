"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { logEvent } from "@/lib/config";
import { db, schema } from "@/lib/db";
import { CLOUD_ROLES, cloudTestOrder, connectCloud, logCloud, refreshCloud } from "@/lib/cloud";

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
  const roleIn = str(form, "role");
  const role = (["test", "signals", "strategies", "approved"] as const).find((r) => r === roleIn) ?? "test";
  const r = await connectCloud({ userId: null, label: str(form, "label"), gateway, apiKey, privateKey, accountId, role });
  if (!r.ok) back(`A Exness não aceitou: ${r.error}. Nada foi guardado.`, true);
  await logEvent(admin.email, "cloud.connect", `Ai X Cloud: conta ${r.row.accountId} ligada (${r.row.isDemo ? "demo" : "REAL"})`);
  back(`Conta ${r.row.accountId} ligada como ${CLOUD_ROLES.find((x) => x.key === r.row.role)?.title ?? "conta"} (${r.row.isDemo ? "demo" : "real"}). Chave guardada criptografada. ✅`);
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

// Ai X Signals na nuvem: liga/desliga e o gerenciamento da conta (o que não vier aqui segue o padrão de Configurações → Ai X Signals)
export async function saveCloudSignalsAction(form: FormData) {
  const admin = await requireAdmin();
  const row = await rowOf(form);
  if (!row) back("Conta não encontrada.", true);
  const { setCloudSignals, kickCloudSignals } = await import("@/lib/cloud-signals");
  const { SIGNAL_MODES, TRAIL_MODES } = await import("@/lib/signals");
  const num = (k: string, min: number, max: number, def: number) => {
    const v = Number(str(form, k).replace(",", "."));
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
  };
  const mode = str(form, "mode");
  const trailMode = str(form, "trailMode");
  const active = form.get("active") === "on";
  const next = await setCloudSignals(row, {
    active,
    riskPct: num("riskPct", 0.1, 5, 0.5),
    mode: (SIGNAL_MODES as readonly string[]).includes(mode) ? mode : "split123",
    trailMode: (TRAIL_MODES as readonly string[]).includes(trailMode) ? trailMode : "be2",
    trail: trailMode !== "off",
    maxOpen: Math.round(num("maxOpen", 1, 10, 5)),
    dailyLossPct: num("dailyLossPct", 0, 20, 3),
    ...(active ? {} : { pausedUntil: undefined }),
  });
  await logEvent(admin.email, "cloud.signals", `Ai X Cloud: sinais ${active ? "LIGADOS" : "desligados"} na conta ${row.accountId} (risco ${next.riskPct}%, ${next.mode}, escada ${next.trail ? next.trailMode : "desligada"})`);
  void kickCloudSignals();
  back(active ? `Ai X Signals ligado na conta ${row.accountId}: entra só nos sinais publicados daqui pra frente. ✅` : `Ai X Signals desligado na conta ${row.accountId}. As posições abertas seguem cuidadas até fechar.`);
}

// 17/12: muda a função da conta (Testes, Motor da Sala de Sinais, Motor das Estratégias, Motor das Aprovadas)
export async function setCloudRoleAction(form: FormData) {
  const admin = await requireAdmin();
  const row = await rowOf(form);
  if (!row) back("Conta não encontrada.", true);
  const role = CLOUD_ROLES.find((x) => x.key === str(form, "role"));
  if (!role) back("Escolha a função.", true);
  await db().update(schema.cloudAccounts).set({ role: role.key }).where(eq(schema.cloudAccounts.id, row.id));
  await logEvent(admin.email, "cloud.role", `Ai X Cloud: conta ${row.accountId} agora é ${role.title}`);
  back(`Conta ${row.accountId} agora é ${role.title}.`);
}
