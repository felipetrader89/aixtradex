import { count } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSignalDefaults } from "@/lib/signals";
import { SignalDefaultsForm } from "@/components/admin/SignalDefaultsForm";

export const dynamic = "force-dynamic";

// Configurações → Ai X Signals (2026-12-03, Alesson: "não consigo definir um padrão pros sinais como faço no robô").
export default async function SignalDefaultsAdmin() {
  const [defaults, [n]] = await Promise.all([getSignalDefaults(), db().select({ n: count() }).from(schema.signalSettings)]);
  return <SignalDefaultsForm initial={defaults} accounts={n.n} />;
}
