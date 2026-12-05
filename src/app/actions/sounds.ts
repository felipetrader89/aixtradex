"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { logEvent, setSetting } from "@/lib/config";
import { mergeSoundConfig, type SoundConfig } from "@/lib/sound-catalog";

// 2026-12-05: Admin → Configurações → Sons e avisos
export async function saveSoundsAction(json: string): Promise<{ ok: boolean }> {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) return { ok: false };
  let raw: Partial<SoundConfig> = {};
  try {
    raw = JSON.parse(json) as Partial<SoundConfig>;
  } catch {
    return { ok: false };
  }
  const cfg = mergeSoundConfig(raw);
  await setSetting("sounds", cfg);
  const off = Object.entries(cfg.clientOn).filter(([, v]) => !v).map(([k]) => k);
  await logEvent(admin.email, "sounds.config", `volume ${cfg.volume} · lucro ${cfg.client.win} · perda ${cfg.client.loss} · pagamento ${cfg.admin.paid}${off.length ? ` · desligados: ${off.join(", ")}` : ""}`);
  revalidatePath("/admin/settings/sounds");
  return { ok: true };
}
