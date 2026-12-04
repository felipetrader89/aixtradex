import { and, desc, eq, inArray } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { langOf, welcomeEmail, type EmailLang } from "@/lib/email-layout";
import { PRODUCT } from "@/lib/plans";
import { sql } from "drizzle-orm";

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

  const users = await db().select().from(schema.users).where(inArray(schema.users.email, emails));
  const out: { email: string; ok: boolean; lang?: string; plan?: string; error?: string }[] = [];
  for (const email of emails) {
    const u = users.find((x) => x.email === email);
    if (!u) {
      out.push({ email, ok: false, error: "cadastro não encontrado" });
      continue;
    }
    // todas as licenças ativas do PULSE RS do cliente (cliente antigo pode ter várias): vitalícia ganha; senão a validade mais curta
    const lics = await db()
      .select()
      .from(schema.licenses)
      .where(and(eq(schema.licenses.userId, u.id), eq(schema.licenses.product, PRODUCT.slug), eq(schema.licenses.status, "active")))
      .orderBy(desc(schema.licenses.createdAt));
    const lic = lics[0];
    if (!lic) {
      out.push({ email, ok: false, error: "sem licença ativa" });
      continue;
    }
    const accts = await db().select({ login: schema.licenseAccounts.login }).from(schema.licenseAccounts).where(inArray(schema.licenseAccounts.licenseId, lics.map((l) => l.id)));
    const life = lics.find((l) => l.plan === "lifetime");
    const plan = (life ?? lic).plan as "monthly" | "lifetime" | "trial";
    const dated = lics.filter((l) => l.expiresAt).map((l) => l.expiresAt!.getTime());
    const expiresAt = life ? null : dated.length ? new Date(Math.min(...dated)) : null;
    const maxAccounts = lics.reduce((n, l) => n + l.maxAccounts, 0);
    const lang = forceLang ?? langOf(u.phone, u.country);
    const mail = welcomeEmail({
      lang,
      name: typeof greet[email] === "string" ? String(greet[email]) : u.name,
      greetFull: typeof greet[email] === "string",
      email: u.email,
      plan,
      expiresAt,
      maxAccounts,
      accounts: accts.map((a) => a.login).sort(),
    });
    try {
      await sendEmail({ to: test ?? u.email, subject: test ? `[TESTE] ${mail.subject}` : mail.subject, html: mail.html, text: mail.text });
      if (!test)
        await db()
          .update(schema.licenses)
          .set({ notes: sql`coalesce(${schema.licenses.notes}, '') || ${` · boas-vindas (${lang}) enviado em ${new Date().toISOString().slice(0, 10)}`}` })
          .where(inArray(schema.licenses.id, lics.map((l) => l.id)));
      out.push({ email, ok: true, lang, plan });
    } catch (e) {
      out.push({ email, ok: false, error: String(e).slice(0, 160) });
    }
  }
  return Response.json({ sent: out });
}
