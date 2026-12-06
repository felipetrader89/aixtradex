import { getCurrentUser } from "@/lib/auth";
import type { EmailLang } from "@/lib/email-layout";
import { sendWelcome } from "@/lib/welcome";

// EMAIL DE BOAS-VINDAS (2026-12-04, pedido do Alesson): pra cliente antigo / licença criada pelo admin.
// POST { emails: string[], test?: string, lang?: "pt"|"en"|"es" } - só admin.
//   test = manda TODOS pra esse endereço (prévia), sem anotar nada no cliente.
//   sem test = manda pra cada cliente e anota o envio nas notas da licença.
// Monta com os dados reais: nome, plano, validade, contas MT4 da licença ativa mais nova do PULSE RS.
export async function POST(req: Request) {
  const admin = await getCurrentUser();
  if (!admin?.isAdmin) return new Response("Forbidden", { status: 403 });
  let body: { emails?: unknown; test?: unknown; lang?: unknown; greet?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "json" }, { status: 400 });
  }
  const emails = Array.isArray(body.emails) ? body.emails.filter((e): e is string => typeof e === "string").map((e) => e.trim().toLowerCase()).slice(0, 50) : [];
  const test = typeof body.test === "string" && body.test.includes("@") ? body.test.trim() : null;
  const forceLang = ["pt", "en", "es"].includes(String(body.lang)) ? (body.lang as EmailLang) : null;
  // greet = { email: "Silent Wolf" } - nome da saudação quando o primeiro nome não serve (apelido)
  const greet = body.greet && typeof body.greet === "object" ? (body.greet as Record<string, unknown>) : {};
  if (!emails.length) return Response.json({ error: "emails" }, { status: 400 });

  const out = await sendWelcome(emails, { test, forceLang, greet });
  return Response.json({ sent: out });
}
