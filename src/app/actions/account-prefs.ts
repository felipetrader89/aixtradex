"use server";

import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { canConfigure } from "@/lib/robot-access";
import { logEvent } from "@/lib/config";

// META DO DIA DA CONTA (2026-12-08, Alesson): 1% a 10% do saldo do começo do dia, somando tudo que a conta faz (robô, sinais,
// notícias). O robô (v7.9.14+) e o Connector (3.8+) recebem na próxima checagem (até 30 s) e param no dia quando bater.
export async function saveAccountGoalAction(login: string, pct: number): Promise<{ ok: boolean }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false };
  const v = Math.round(Number(pct));
  if (!Number.isInteger(v) || v < 1 || v > 10) return { ok: false };
  await db()
    .insert(schema.accountPrefs)
    .values({ login, userId: user.id, dayGoalPct: String(v), updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.accountPrefs.login, set: { dayGoalPct: String(v), updatedAt: new Date() } });
  await logEvent(user.email, "account.goal", `${login} ${v}%`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

// LIMITE DE PERDA DO DIA DA CONTA (2026-12-10, Alesson): 1% a 10% do saldo do começo do dia, somando tudo (robô, sinais, notícias).
// O robô v7.9.16+ fecha as ordens dele e as do Connector e para até amanhã; o portal manda o Connector parar de abrir.
export async function saveAccountLossAction(login: string, pct: number): Promise<{ ok: boolean }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false };
  const v = Math.round(Number(pct));
  if (!Number.isInteger(v) || v < 1 || v > 10) return { ok: false };
  await db()
    .insert(schema.accountPrefs)
    .values({ login, userId: user.id, dayLossPct: String(v), updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.accountPrefs.login, set: { dayLossPct: String(v), updatedAt: new Date() } });
  await logEvent(user.email, "account.loss", `${login} -${v}%`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}
