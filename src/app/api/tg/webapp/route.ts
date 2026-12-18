import { NextResponse } from "next/server";
import { startSession } from "@/lib/auth";
import { webAppUser } from "@/lib/tg-login";
import { allow, clientIp } from "@/lib/rate-limit";

// 18/12: MINI APP do Telegram - o botão "Abrir aqui no Telegram" abre esta página dentro do Telegram. Ela lê a assinatura que o
// Telegram põe no endereço (#tgWebAppData), manda pro POST, e o servidor confere com o token do bot e abre a sessão.
export const dynamic = "force-dynamic";
const SITE = "https://app.aixtradex.com";
const MSG: Record<string, { wait: string; none: string; email: string }> = {
  pt: { wait: "Entrando no painel...", none: "Não achei um cadastro ligado a este Telegram. Entre com o email e, no Perfil, toque em Conectar Telegram.", email: "Entrar com o email" },
  en: { wait: "Signing you in...", none: "No account is linked to this Telegram. Sign in with your email and, in Profile, tap Connect Telegram.", email: "Sign in with email" },
  es: { wait: "Entrando al panel...", none: "No hay un registro vinculado a este Telegram. Entra con el email y, en Perfil, toca Conectar Telegram.", email: "Entrar con el email" },
};

export async function GET(req: Request) {
  const l = new URL(req.url).searchParams.get("l") ?? "pt";
  const lang = ["pt", "en", "es"].includes(l) ? l : "pt";
  const m = MSG[lang];
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ai X TradeX</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1929;color:#f3f7fb;font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
.s{width:42px;height:42px;border:4px solid rgba(51,214,160,.25);border-top-color:#33d6a0;border-radius:50%;margin:0 auto 18px;animation:r 1s linear infinite}@keyframes r{to{transform:rotate(360deg)}}
a{display:inline-block;margin-top:18px;padding:12px 22px;border-radius:999px;background:#33d6a0;color:#0b1929;font-weight:700;text-decoration:none}p{max-width:340px;line-height:1.5}</style></head>
<body><div id="b"><div class="s"></div><p>${m.wait}</p></div>
<script>(function(){var h=new URLSearchParams(location.hash.slice(1));var d=h.get("tgWebAppData")||"";
fetch(location.pathname+"?l=${lang}",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({initData:d}),credentials:"same-origin"}).then(function(r){return r.json()}).then(function(j){
if(j.url){location.replace(j.url);return}document.getElementById("b").innerHTML='<p>${m.none.replace(/'/g, "\'")}</p><a href="${SITE}/${lang}/login">${m.email}</a>'}).catch(function(){location.replace("${SITE}/${lang}/login")})})();</script></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!allow(`tg-webapp:${await clientIp()}`, 30, 10 * 60_000)) return NextResponse.json({ ok: false }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { initData?: string };
  const r = await webAppUser(String(body.initData ?? "").slice(0, 4096));
  if (!r.userId) return NextResponse.json({ ok: false });
  await startSession(r.userId);
  return NextResponse.json({ ok: true, url: `${SITE}/${r.lang}/account` });
}
