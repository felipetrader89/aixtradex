import { getCurrentUser } from "@/lib/auth";
import { isBot, recordVisit } from "@/lib/visits";
import { allow, ipFromRequest } from "@/lib/rate-limit";

// Registro de visita (rastreador do próprio site, src/components/analytics/VisitTracker.tsx).
// Corpo: { v: id do navegador, p: página, r: de onde veio, l: idioma, hb: 1 = só "ainda estou aqui" }.
export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return new Response(null, { status: 204 });
  // app do admin (admin.aixtradex.com) não conta como visita do site
  if (/^admin\./i.test(req.headers.get("host") ?? "")) return new Response(null, { status: 204 });
  // teto por IP (página + "ainda estou aqui" a cada 30 s dá ~25 em 10 min por aba): segura quem tentar encher o banco
  if (!allow(`visit-ip:${ipFromRequest(req)}`, 150, 10 * 60_000)) return new Response(null, { status: 204 });
  if (Number(req.headers.get("content-length") ?? 0) > 4000) return new Response(null, { status: 413 });
  let body: { v?: unknown; p?: unknown; r?: unknown; l?: unknown; hb?: unknown; a?: unknown; us?: unknown; uc?: unknown };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const id = typeof body.v === "string" && /^[a-zA-Z0-9-]{16,40}$/.test(body.v) ? body.v : null;
  const raw = typeof body.p === "string" ? body.p : "";
  const path = raw.startsWith("/") ? raw.split(/[?#]/)[0].slice(0, 200) : null; // sem parâmetros da URL
  if (!id || !path || path.startsWith("/admin") || path.startsWith("/api")) return new Response(null, { status: 204 });
  const user = await getCurrentUser().catch(() => null);
  if (user?.isAdmin) return new Response(null, { status: 204 }); // as visitas do admin não contam
  try {
    await recordVisit({
      id,
      path,
      ref: typeof body.r === "string" ? body.r.slice(0, 300) : null,
      lang: typeof body.l === "string" ? body.l.slice(0, 16) : null,
      heartbeat: body.hb === 1,
      ua: ua.slice(0, 400),
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip"),
      userId: user?.id ?? null,
      refCode: typeof body.a === "string" && /^[A-Za-z0-9]{4,16}$/.test(body.a) ? body.a.toUpperCase() : null,
      utmSource: typeof body.us === "string" ? body.us.replace(/[^\w .-]/g, "").slice(0, 40) || null : null,
      utmCampaign: typeof body.uc === "string" ? body.uc.replace(/[^\w .-]/g, "").slice(0, 60) || null : null,
    });
  } catch (error) {
    console.error("visit failed", error);
  }
  return new Response(null, { status: 204 });
}
