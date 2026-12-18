import { getCurrentUser } from "@/lib/auth";
import { POST_KINDS, previewPost, type PostKind } from "@/lib/tg-posts";
import { renderPoster } from "@/lib/tg-poster";

// 18/12: prévia da imagem de cada post do Telegram (só admin) - Admin → Telegram
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return new Response("Forbidden", { status: 403 });
  const q = new URL(req.url).searchParams;
  const kind = q.get("kind") as PostKind;
  const lang = (["pt", "en", "es"].includes(q.get("lang") ?? "") ? q.get("lang") : "pt") as "pt" | "en" | "es";
  const role = q.get("role") === "clients" ? "clients" : "open";
  if (!POST_KINDS.includes(kind)) return new Response("tipo inválido", { status: 400 });
  const b = await previewPost(kind, lang, role);
  if (!b?.poster) return new Response("sem imagem", { status: 404 });
  const png = await renderPoster(b.poster);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
