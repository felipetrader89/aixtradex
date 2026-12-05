import { getSetting } from "@/lib/config";
import { mergeSoundConfig } from "@/lib/sound-catalog";
import { SoundsForm } from "@/components/admin/SoundsForm";

export const dynamic = "force-dynamic";

// SONS E AVISOS (2026-12-05, pedido do Alesson): escolher o som de cada aviso do cliente e do admin.
export default async function SoundsSettings() {
  const cfg = mergeSoundConfig(await getSetting("sounds"));
  return <SoundsForm initial={cfg} />;
}
