import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { exnessClient, fitVolume, fmtPrice, loadPrivateKey, normHost, waitOperation, type Position } from "@/lib/exness-api";

// 17/12: Ai X Cloud - contas da plataforma Exness operadas pelo nosso servidor (sem MT4, sem VPS, sem PC ligado).
// Fase 1: ligar a conta (chave criptografada), ler saldo/posições e uma ordem de teste SÓ em conta demo.

export type CloudRow = typeof schema.cloudAccounts.$inferSelect;
export type CloudRole = CloudRow["role"];
// 17/12 (Alesson): cada conta tem uma função - tudo separado por motor no admin
export const CLOUD_ROLES: { key: Exclude<CloudRole, "client">; icon: string; title: string; text: string }[] = [
  { key: "signals", icon: "📡", title: "Motor da Sala de Sinais", text: "Gera os sinais da sala (troca o MT4 do notebook) e executa cada sinal nesta conta - o resultado real da sala." },
  { key: "strategies", icon: "🧪", title: "Motor das Estratégias", text: "Roda TODAS as estratégias que estão em teste, pra medir cada uma." },
  { key: "approved", icon: "🏆", title: "Motor das Estratégias Aprovadas", text: "Só as comprovadas: acerto real de 70% ou mais (contando as abertas), 10+ operações e resultado positivo." },
  { key: "test", icon: "🔧", title: "Conta de Testes", text: "Testes de ordens, recursos novos e estratégias novas, sem misturar com os motores." },
];

export async function logCloud(cloudAccountId: number, kind: string, ok: boolean, detail: Record<string, unknown> = {}) {
  await db().insert(schema.cloudEvents).values({ cloudAccountId, kind, ok, detail });
}

export function clientOf(row: CloudRow) {
  const privateKey = decryptSecret(row.keyBox);
  if (!privateKey) throw new Error("Não deu pra abrir a chave guardada (SETTINGS_KEY mudou?) - cole a chave de novo");
  return exnessClient({ gateway: row.gateway, apiKey: row.apiKey, privateKey, accountId: row.accountId, accessPoint: row.accessPoint });
}

// confere tudo ANTES de guardar: chave abre, descoberta responde, conta existe e o estado lê
export async function connectCloud(input: { userId: string | null; label?: string; gateway: string; apiKey: string; privateKey: string; accountId: string; role?: CloudRole }) {
  const gateway = normHost(input.gateway);
  const apiKey = input.apiKey.trim();
  const accountId = input.accountId.trim().replace(/\D/g, "");
  if (!/^exnsk-/i.test(apiKey)) return { ok: false as const, error: "A chave da API começa com exnsk- (copie o identificador da chave no Gerenciamento da API)" };
  if (!accountId) return { ok: false as const, error: "Informe o número da conta de negociação" };
  try {
    loadPrivateKey(input.privateKey);
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
  const cl = exnessClient({ gateway, apiKey, privateKey: input.privateKey, accountId });
  const d = await cl.discover();
  if (!d.ok) return { ok: false as const, error: `Descoberta da conta: ${d.error}` };
  const a = await cl.account();
  if (!a.ok) return { ok: false as const, error: `Dados da conta: ${a.error}` };
  const s = await cl.snapshot();
  if (!s.ok) return { ok: false as const, error: `Saldo e posições: ${s.error}` };
  const st = s.data.account_state ?? {};
  const values = {
    userId: input.userId,
    role: input.role ?? (input.userId ? "client" : "test"),
    label: input.label?.trim() || null,
    gateway,
    apiKey,
    keyBox: encryptSecret(input.privateKey.trim()),
    accessPoint: cl.accessPoint,
    isDemo: a.data.is_demo ?? null,
    currency: a.data.settings?.currency ?? null,
    leverage: a.data.settings?.leverage != null ? String(a.data.settings.leverage) : null,
    status: "ok" as const,
    lastError: null,
    lastCheckAt: new Date(),
    state: { balance: st.balance, equity: st.equity, usedMargin: st.used_margin, positions: s.data.positions?.length ?? 0, orders: s.data.orders?.length ?? 0, at: new Date().toISOString() },
  };
  const [row] = await db()
    .insert(schema.cloudAccounts)
    .values({ accountId, ...values })
    .onConflictDoUpdate({ target: schema.cloudAccounts.accountId, set: values })
    .returning();
  await logCloud(row.id, "connect", true, { isDemo: row.isDemo, type: a.data.account_type, currency: row.currency, balance: st.balance });
  return { ok: true as const, row, details: a.data };
}

export async function refreshCloud(row: CloudRow) {
  try {
    const cl = clientOf(row);
    const s = await cl.snapshot();
    if (!s.ok) {
      await db().update(schema.cloudAccounts).set({ status: "error", lastError: s.error, lastCheckAt: new Date(), accessPoint: cl.accessPoint }).where(eq(schema.cloudAccounts.id, row.id));
      await logCloud(row.id, "check", false, { error: s.error });
      return { ok: false as const, error: s.error };
    }
    const st = s.data.account_state ?? {};
    const state = { balance: st.balance, equity: st.equity, usedMargin: st.used_margin, positions: s.data.positions?.length ?? 0, orders: s.data.orders?.length ?? 0, at: new Date().toISOString() };
    await db().update(schema.cloudAccounts).set({ status: "ok", lastError: null, lastCheckAt: new Date(), state, accessPoint: cl.accessPoint }).where(eq(schema.cloudAccounts.id, row.id));
    return { ok: true as const, snapshot: s.data };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
}

// Ordem de teste: só conta DEMO. Abre o lote mínimo com stop e alvo largos, confere que entrou, e fecha.
// Cada passo vai pro diário (cloud_events) - é o que prova que a API faz tudo que o Ai X Cloud precisa.
export async function cloudTestOrder(row: CloudRow, instrument: string) {
  if (row.isDemo !== true) return { ok: false as const, steps: ["Ordem de teste só em conta DEMO."] };
  const steps: string[] = [];
  const say = (t: string) => steps.push(t);
  const cl = clientOf(row);
  const c = await cl.conditions(instrument);
  if (!c.ok) {
    say(`❌ Regras do ativo ${instrument}: ${c.error}`);
    await logCloud(row.id, "test", false, { steps });
    return { ok: false as const, steps };
  }
  const digits = Number(c.data.point_digits ?? 2);
  const vol = fitVolume(Number(c.data.volume_min ?? "0.01"), c.data);
  say(`✓ Regras do ${instrument}: ${digits} casas, lote mín ${c.data.volume_min}, passo ${c.data.volume_step}, contrato ${c.data.contract_size}`);
  // "from" + "count" conta a partir do início: janela curta pra última vela ser a de agora
  const k = await cl.candles(instrument, "M1", new Date(Date.now() - 10 * 60_000).toISOString(), 10);
  const last = k.ok ? k.data.candles?.at(-1)?.close : undefined;
  if (!last || !vol) {
    say(`❌ Preço atual: ${k.ok ? "sem velas (mercado fechado?)" : k.error}`);
    await logCloud(row.id, "test", false, { steps });
    return { ok: false as const, steps };
  }
  say(`✓ Preço pelas velas M1: ${last}`);
  const sl = fmtPrice(last * 0.99, digits);
  const tp = fmtPrice(last * 1.01, digits);
  const s0 = await cl.snapshot();
  const before = new Set((s0.ok ? s0.data.positions ?? [] : []).map((p: Position) => p.position_id));
  const o = await cl.openPosition({ instrument, side: "buy", volume: vol, stop_loss_price: sl, take_profit_price: tp });
  if (!o.ok) {
    say(`❌ Abrir compra ${vol} com stop ${sl} e alvo ${tp}: ${o.error}`);
    await logCloud(row.id, "test", false, { steps });
    return { ok: false as const, steps };
  }
  say(`✓ Pedido aceito (202), operação ${o.data.operation_id ?? "?"}`);
  const w = o.data.operation_id ? await waitOperation(cl, o.data.operation_id) : null;
  say(w?.ok ? `${w.data.status === "confirmed" ? "✓" : "❌"} Resultado da operação: ${w.data.status}${w.data.error_message ? ` (${w.data.error_message})` : ""}` : `⚠ Não confirmou a operação: ${w && !w.ok ? w.error : "sem id"}`);
  const s = await cl.snapshot();
  const pos = s.ok ? (s.data.positions ?? []).find((p) => !before.has(p.position_id) && p.instrument === instrument) : undefined;
  if (!pos) {
    say(`❌ Posição nova não apareceu ${s.ok ? "na lista" : `(${s.error})`}`);
    await logCloud(row.id, "test", false, { steps });
    return { ok: false as const, steps };
  }
  const sltp = (s.ok ? s.data.orders ?? [] : []).find((x) => x.position_id === pos.position_id || x.order_type === "sltp");
  say(`✓ Posição ${pos.position_id} aberta: ${pos.direction} ${pos.volume} a ${pos.open_price}${sltp ? ` · stop ${sltp.stop_loss_price ?? "-"} alvo ${sltp.take_profit_price ?? "-"}` : " · stop/alvo não apareceram nas ordens"}`);
  if (sltp?.order_id) {
    const nsl = fmtPrice(Number(pos.open_price) * 0.985, digits);
    const m = await cl.modifyOrder(sltp.order_id, { stop_loss_price: nsl });
    const mw = m.ok && m.data.operation_id ? await waitOperation(cl, m.data.operation_id) : null;
    say(m.ok ? `${mw?.ok && mw.data.status === "confirmed" ? "✓" : "⚠"} Mover o stop pra ${nsl}: ${mw?.ok ? mw.data.status : "sem confirmação"}` : `❌ Mover o stop: ${m.error}`);
  }
  const cz = await cl.closePosition(pos.position_id);
  const cw = cz.ok && cz.data.operation_id ? await waitOperation(cl, cz.data.operation_id) : null;
  say(cz.ok ? `${cw?.ok && cw.data.status === "confirmed" ? "✓" : "⚠"} Fechar a posição: ${cw?.ok ? cw.data.status : "sem confirmação"}` : `❌ Fechar a posição: ${cz.error}`);
  const ok = steps.every((t) => !t.startsWith("❌"));
  await logCloud(row.id, "test", ok, { steps, instrument });
  await refreshCloud(row);
  return { ok, steps };
}

export async function cloudAdminList() {
  return db().select().from(schema.cloudAccounts).orderBy(desc(schema.cloudAccounts.createdAt));
}

export async function cloudEventsOf(id: number, limit = 15) {
  return db().select().from(schema.cloudEvents).where(eq(schema.cloudEvents.cloudAccountId, id)).orderBy(desc(schema.cloudEvents.createdAt)).limit(limit);
}
