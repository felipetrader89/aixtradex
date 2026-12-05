import { and, count, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { pushAdmin, pushPublicKey } from "@/lib/push";

// App do admin no celular (2026-12-05). Só admin.
//  GET    → chave pública + quantos aparelhos do admin recebem
//  POST   → guarda a inscrição deste aparelho (scope 'admin')  · POST { test: true } → manda um aviso de teste
//  DELETE → apaga a inscrição deste aparelho
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return json({ error: "forbidden" }, 403);
  const [n] = await db().select({ n: count() }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.scope, "admin"));
  return json({ key: await pushPublicKey(), devices: n.n });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return json({ error: "forbidden" }, 403);
  const b = (await req.json().catch(() => null)) as { test?: unknown; endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (b?.test === true) {
    await pushAdmin("test", { title: "✅ App do admin ligado", body: "Os avisos de vendas, clientes, visitas e operações vão chegar aqui.", tag: `adm-test-${Date.now()}`, url: "/admin" });
    return json({ ok: true });
  }
  const endpoint = typeof b?.endpoint === "string" ? b.endpoint : "";
  const p256dh = typeof b?.keys?.p256dh === "string" ? b.keys.p256dh : "";
  const auth = typeof b?.keys?.auth === "string" ? b.keys.auth : "";
  if (!/^https:\/\/[^\s]{10,1500}$/.test(endpoint) || !/^[\w-]{20,200}$/.test(p256dh) || !/^[\w-]{8,100}$/.test(auth)) return json({ error: "invalid" }, 400);
  await db()
    .insert(schema.pushSubscriptions)
    .values({ userId: user.id, endpoint, p256dh, auth, locale: "pt", scope: "admin" })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: user.id, p256dh, auth, locale: "pt", scope: "admin" } });
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return json({ error: "forbidden" }, 403);
  const b = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof b?.endpoint !== "string") return json({ error: "invalid" }, 400);
  await db()
    .delete(schema.pushSubscriptions)
    .where(and(eq(schema.pushSubscriptions.endpoint, b.endpoint), eq(schema.pushSubscriptions.scope, "admin")));
  return json({ ok: true });
}
