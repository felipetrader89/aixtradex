import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { optOutOk } from "@/lib/mail-optout";
import { logEvent } from "@/lib/config";

// 17/12: "não quero mais receber" (emails de divulgação). Página simples nos 3 idiomas; nada de login.
const TXT = {
  pt: { ok: "Pronto, você não vai mais receber os emails semanais e de novidades.", info: "Avisos da sua conta (código de acesso, pagamento, robô desligado) continuam chegando.", bad: "Link inválido ou incompleto.", back: "Voltar ao site" },
  en: { ok: "Done, you won't receive the weekly and news emails anymore.", info: "Account notices (access code, payment, robot offline) still reach you.", bad: "Invalid or incomplete link.", back: "Back to the site" },
  es: { ok: "Listo, ya no recibirás los emails semanales y de novedades.", info: "Los avisos de tu cuenta (código de acceso, pago, robot apagado) siguen llegando.", bad: "Enlace inválido o incompleto.", back: "Volver al sitio" },
} as const;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const u = url.searchParams.get("u") ?? "";
  const s = url.searchParams.get("s") ?? "";
  const l = (["pt", "en", "es"].includes(url.searchParams.get("l") ?? "") ? url.searchParams.get("l") : "en") as keyof typeof TXT;
  const t = TXT[l];
  let ok = false;
  if (/^[0-9a-f-]{36}$/.test(u) && optOutOk(u, s)) {
    const [row] = await db().update(schema.users).set({ mailOptOutAt: new Date() }).where(eq(schema.users.id, u)).returning({ email: schema.users.email });
    if (row) {
      ok = true;
      await logEvent("sistema", "mail.optout", row.email);
    }
  }
  const html = `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ai X TradeX</title>
<style>body{margin:0;background:#0b1220;color:#e6edf3;font:16px/1.5 system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
.c{max-width:460px;border:1px solid #1f2a3a;border-radius:18px;padding:28px;background:#0f1a2b;text-align:center}a{color:#2ee6a6;font-weight:600}</style></head>
<body><div class="c"><p style="font-size:34px;margin:0">${ok ? "✅" : "⚠️"}</p><p style="font-weight:700">${ok ? t.ok : t.bad}</p>${ok ? `<p style="color:#9aa7b8;font-size:14px">${t.info}</p>` : ""}<p><a href="https://app.aixtradex.com/${l}">${t.back}</a></p></div></body></html>`;
  return new Response(html, { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
