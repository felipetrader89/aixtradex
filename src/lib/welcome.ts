import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { langOf, welcomeEmail, type EmailLang } from "@/lib/email-layout";
import { PRODUCT } from "@/lib/plans";

// EMAIL DE BOAS-VINDAS no modelo da marca (2026-12-04; 2026-12-05 virou função - usada pela rota, pela página Admin → Emails e
// pela troca de dono da licença). test = manda tudo pra esse endereço (prévia), sem anotar nada no cliente.
export type WelcomeResult = { email: string; ok: boolean; lang?: string; plan?: string; error?: string };
export async function sendWelcome(emails: string[], opts: { test?: string | null; forceLang?: EmailLang | null; greet?: Record<string, unknown> } = {}): Promise<WelcomeResult[]> {
  const test = opts.test ?? null;
  const forceLang = opts.forceLang ?? null;
  const greet = opts.greet ?? {};
  const users = await db().select().from(schema.users).where(inArray(schema.users.email, emails));
  const out: WelcomeResult[] = [];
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
          .set({ notes: sql`coalesce(${schema.licenses.notes}, '') || ${` · boas-vindas (${lang}) enviado em ${new Date().toISOString().slice(0, 10)}`}`, onboardMailAt: new Date() })
          .where(inArray(schema.licenses.id, lics.map((l) => l.id)));
      out.push({ email, ok: true, lang, plan });
    } catch (e) {
      out.push({ email, ok: false, error: String(e).slice(0, 160) });
    }
  }
  return out;
}
