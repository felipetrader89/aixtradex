import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

// 2026-12-05 PROGRAMA DE INDICAÇÃO: qualquer página com ?ref=CODIGO guarda o código por 30 dias.
// Vale o PRIMEIRO link (quem trouxe a pessoa primeiro não perde a indicação).
export default function proxy(req: NextRequest) {
  const res = intl(req);
  const ref = req.nextUrl.searchParams.get("ref");
  if (ref && /^[A-Za-z0-9]{4,16}$/.test(ref) && !req.cookies.get("aix_ref")) {
    res.cookies.set("aix_ref", ref.toUpperCase(), { maxAge: 30 * 86_400, path: "/", sameSite: "lax", secure: true, httpOnly: true });
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|admin|_next|_vercel|.*\\..*).*)"],
};
