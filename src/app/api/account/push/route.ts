import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { pushPublicKey } from "@/lib/push";

// Aviso no aparelho com o app fechado (Web Push). Só cliente logado.
//  GET    → chave pública pro navegador criar a inscrição
//  POST   → guarda a inscrição deste aparelho { endpoint, keys: { p256dh, auth }, locale }
//  DELETE → apaga a inscrição deste aparelho { endpoint }
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const LOCALES = ["pt", "en", "es"];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  return json({ key: await pushPublicKey() });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  const b = (await req.json().catch(() => null)) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown }; locale?: unknown } | null;
  const endpoint = typeof b?.endpoint === "string" ? b.endpoint : "";
  const p256dh = typeof b?.keys?.p256dh === "string" ? b.keys.p256dh : "";
  const auth = typeof b?.keys?.auth === "string" ? b.keys.auth : "";
  const locale = typeof b?.locale === "string" && LOCALES.includes(b.locale) ? b.locale : "pt";
  if (!/^https:\/\/[^\s]{10,1500}$/.test(endpoint) || !/^[\w-]{20,200}$/.test(p256dh) || !/^[\w-]{8,100}$/.test(auth)) return json({ error: "invalid" }, 400);
  await db()
    .insert(schema.pushSubscriptions)
    .values({ userId: user.id, endpoint, p256dh, auth, locale, scope: "client" })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: user.id, p256dh, auth, locale, scope: "client" } });
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  const b = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof b?.endpoint !== "string") return json({ error: "invalid" }, 400);
  await db()
    .delete(schema.pushSubscriptions)
    .where(and(eq(schema.pushSubscriptions.endpoint, b.endpoint), eq(schema.pushSubscriptions.userId, user.id)));
  return json({ ok: true });
}
