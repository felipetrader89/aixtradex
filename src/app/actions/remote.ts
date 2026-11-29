"use server";

import { revalidatePath } from "next/cache";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { logEvent } from "@/lib/config";
import { queueCommand, type RemoteAction } from "@/lib/remote";

// Botões do painel: pausar / retomar o robô, fechar uma ordem ou todas (o robô executa em até ~30 s).
export async function robotCommandAction(login: string, action: RemoteAction, ticket = 0): Promise<{ ok: true } | { ok: false; error: "denied" | "invalid" }> {
  const user = await canConfigure(login);
  if (!user) return { ok: false, error: "denied" };
  if (!["pause", "resume", "close", "closeall"].includes(action)) return { ok: false, error: "invalid" };
  const t = action === "close" ? Number(ticket) : 0;
  if (action === "close" && !(Number.isSafeInteger(t) && t > 0)) return { ok: false, error: "invalid" };
  await queueCommand(PRODUCT.slug, login, action, t, user.email);
  if (user.isAdmin) await logEvent(user.email, "robot.command", `${login}: ${action}${t ? ` #${t}` : ""}`);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}
