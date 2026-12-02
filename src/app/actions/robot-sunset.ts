"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { logEvent } from "@/lib/config";
import { currentRobotVersion, setRobotSunset } from "@/lib/robot-update";

// Admin → Atualização do robô: prazo das versões antigas (dias a partir de hoje) e a trava depois do prazo.
export async function setRobotSunsetAction(form: FormData) {
  const admin = await requireAdmin();
  const days = String(form.get("days") ?? "");
  const enforce = form.get("enforce") === "on";
  const current = await currentRobotVersion();
  let msg: string;
  if (days === "off" || !current) {
    await setRobotSunset(null);
    msg = "Prazo removido: o aviso continua, mas sem data e sem trava.";
  } else {
    const n = Number(days);
    if (![1, 3, 5, 7, 10, 14, 30].includes(n)) redirect("/admin/robot-updates?msg=" + encodeURIComponent("Escolha um prazo da lista."));
    // fim do dia (UTC) do último dia do prazo
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + n);
    d.setUTCHours(23, 59, 0, 0);
    await setRobotSunset({ deadline: d.toISOString(), enforce, version: current.version });
    msg = `Prazo salvo: versões abaixo da ${current.version} ${enforce ? "deixam de funcionar" : "recebem o aviso"} em ${n} dia(s).`;
  }
  await logEvent(admin.email, "robot.sunset", `${days} ${enforce ? "trava" : "sem trava"}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/[locale]/account", "layout");
  redirect("/admin/robot-updates?msg=" + encodeURIComponent(msg));
}
