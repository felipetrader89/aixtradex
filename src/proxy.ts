import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

// 2026-12-05 PROGRAMA DE INDICAÇÃO: qualquer página com ?ref=CODIGO guarda o código por 30 dias.
// Vale o PRIMEIRO link (quem trouxe a pessoa primeiro não perde a indicação).
// 2026-12-05 APP DO ADMIN num endereço só dele (admin.aixtradex.com): no mesmo endereço do app do cliente o celular achava que
// o app "já estava instalado". Lá só abre o /admin (e o login); qualquer outra página volta pro app.aixtradex.com.
const ADMIN_HOST = /^admin\./i;
const LOGIN = /^\/(?:(?:pt|en|es)\/)?login\/?$/;

export default function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  if (req.nextUrl.pathname === "/manifest.webmanifest") {
    // no endereço do admin, o manifesto do site (página de login) também é o do app do admin - só esse app se instala lá
    if (!ADMIN_HOST.test(host)) return NextResponse.next();
    const u = req.nextUrl.clone();
    u.pathname = "/admin-app.webmanifest";
    return NextResponse.rewrite(u);
  }
  if (ADMIN_HOST.test(host)) {
    const p = req.nextUrl.pathname;
    if (p === "/") return NextResponse.redirect(`https://${host}/admin`);
    if (!LOGIN.test(p)) return NextResponse.redirect(`https://app.aixtradex.com${p}${req.nextUrl.search}`);
  }
  const res = intl(req);
  const ref = req.nextUrl.searchParams.get("ref");
  if (ref && /^[A-Za-z0-9]{4,16}$/.test(ref) && !req.cookies.get("aix_ref")) {
    res.cookies.set("aix_ref", ref.toUpperCase(), { maxAge: 30 * 86_400, path: "/", sameSite: "lax", secure: true, httpOnly: true });
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|admin|_next|_vercel|.*\\..*).*)", "/manifest.webmanifest"],
};
