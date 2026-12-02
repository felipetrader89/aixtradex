"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { logEvent } from "@/lib/config";
import { currentRobotVersion, setRobotSunset } from "@/lib/robot-update";

// Admin → Atualização do robô: prazo das versões antigas (horas a partir de agora: 24 h, 48 h, 72 h ou 7 dias no máximo)
// e a trava depois do prazo (2026-12-02, Alesson).
export async function setRobotSunsetAction(form: FormData) {
  const admin = await requireAdmin();
  const days = String(form.get("hours") ?? "");
  const enforce = form.get("enforce") === "on";
  const current = await currentRobotVersion();
  let msg: string;
  if (days === "off" || !current) {
    await setRobotSunset(null);
    msg = "Prazo removido: o aviso continua, mas sem data e sem trava.";
  } else {
    const n = Number(days);
    if (![24, 48, 72, 168].includes(n)) redirect("/admin/robot-updates?msg=" + encodeURIComponent("Escolha um prazo da lista."));
    const d = new Date(Date.now() + n * 3600_000);
    await setRobotSunset({ deadline: d.toISOString(), enforce, version: current.version });
    msg = `Prazo salvo: versões abaixo da ${current.version} ${enforce ? "deixam de funcionar" : "recebem o aviso"} em ${n === 168 ? "7 dias" : `${n} h`}.`;
  }
  await logEvent(admin.email, "robot.sunset", `${days} ${enforce ? "trava" : "sem trava"}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/[locale]/account", "layout");
  redirect("/admin/robot-updates?msg=" + encodeURIComponent(msg));
}
