"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logEvent } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailBlock } from "@/lib/email-layout";
import { PRODUCT } from "@/lib/plans";
import { sendWelcome, type WelcomeResult } from "@/lib/welcome";

// ADMIN → EMAILS (2026-12-05, pedido do Alesson: "mandar email pros clientes sem ter que pedir"). Tudo no modelo da marca.

export async function sendWelcomeAction(emails: string[], test: boolean): Promise<WelcomeResult[]> {
  const admin = await requireAdmin();
  const list = emails.map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")).slice(0, 60);
  if (!list.length) return [];
  const out = await sendWelcome(list, { test: test ? admin.email : null });
  if (!test) await logEvent(admin.email, "email.welcome", `Boas-vindas: ${out.filter((x) => x.ok).map((x) => x.email).join(", ") || "nenhum"}${out.some((x) => !x.ok) ? ` · falhou: ${out.filter((x) => !x.ok).map((x) => `${x.email} (${x.error})`).join(", ")}` : ""}`);
  return out;
}

export type EmailGroup = "active" | "monthly" | "lifetime" | "trial" | "expired" | "all";
export type CustomEmail = {
  to: { kind: "users"; ids: string[] } | { kind: "group"; group: EmailGroup };
  subject: string;
  eyebrow?: string;
  title: string;
  body: string; // parágrafos separados por linha em branco; {nome} = primeiro nome do cliente
  note?: string;
  button?: { label: string; href: string } | null;
};

// quem recebe (sempre só email de verdade - os importados sem email ficam de fora)
async function recipients(to: CustomEmail["to"]) {
  const real = sql`${schema.users.email} not like '%@sem-email.invalid'`;
  if (to.kind === "users") {
    const ids = to.ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 500);
    if (!ids.length) return [];
    return db().select().from(schema.users).where(and(inArray(schema.users.id, ids), real));
  }
  const active = sql`${schema.licenses.status} = 'active' and (${schema.licenses.expiresAt} is null or ${schema.licenses.expiresAt} > now())`;
  const where =
    to.group === "all"
      ? sql`true`
      : to.group === "expired"
        ? sql`${schema.licenses.expiresAt} <= now() and not exists (select 1 from licenses l2 where l2.user_id = ${schema.users.id} and l2.status = 'active' and (l2.expires_at is null or l2.expires_at > now()))`
        : to.group === "active"
          ? active
          : sql`${active} and ${schema.licenses.plan} = ${to.group}`;
  const rows = await db()
    .selectDistinct({ u: schema.users })
    .from(schema.users)
    .innerJoin(schema.licenses, and(eq(schema.licenses.userId, schema.users.id), eq(schema.licenses.product, PRODUCT.slug)))
    .where(and(real, where));
  return rows.map((r) => r.u);
}

export async function countRecipientsAction(to: CustomEmail["to"]) {
  await requireAdmin();
  return (await recipients(to)).length;
}

function build(m: CustomEmail, name: string | null, lang: "pt" | "en" | "es") {
  const first = (name ?? "").trim().split(/\s+/)[0] || "";
  const fill = (t: string) => t.replace(/\{nome\}/gi, first).replace(/\s+([,!.?])/g, "$1");
  const blocks: EmailBlock[] = fill(m.body)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ kind: "p" as const, html: esc(p).replace(/\n/g, "<br>") }));
  if (m.note?.trim()) blocks.push({ kind: "note", html: esc(fill(m.note.trim())).replace(/\n/g, "<br>") });
  if (m.button?.label?.trim() && /^https?:\/\//.test(m.button.href ?? "")) blocks.push({ kind: "button", label: m.button.label.trim(), href: m.button.href.trim() });
  const title = fill(m.title.trim());
  const html = brandEmail({ lang, preheader: title, eyebrow: m.eyebrow?.trim() || undefined, title, blocks });
  const text = `${title}\n\n${fill(m.body)}${m.note ? `\n\n${fill(m.note)}` : ""}${m.button?.href ? `\n\n${m.button.label}: ${m.button.href}` : ""}\n\nAi X TradeX · app.aixtradex.com`;
  return { subject: fill(m.subject.trim()), html, text };
}

export async function sendCustomEmailAction(m: CustomEmail, test: boolean): Promise<{ ok: boolean; sent: number; failed: string[]; error?: string }> {
  const admin = await requireAdmin();
  if (!m.subject?.trim() || !m.title?.trim() || !m.body?.trim()) return { ok: false, sent: 0, failed: [], error: "Preencha assunto, título e mensagem." };
  const list = await recipients(m.to);
  if (!list.length) return { ok: false, sent: 0, failed: [], error: "Ninguém nesse grupo." };
  if (test) {
    const u = list[0];
    const mail = build(m, u.name, langOf(u.phone, u.country));
    await sendEmail({ to: admin.email, subject: `[TESTE · ${list.length} destinatário(s)] ${mail.subject}`, html: mail.html, text: mail.text });
    return { ok: true, sent: 1, failed: [] };
  }
  let sent = 0;
  const failed: string[] = [];
  for (const u of list.slice(0, 500)) {
    const mail = build(m, u.name, langOf(u.phone, u.country));
    try {
      await sendEmail({ to: u.email, subject: mail.subject, html: mail.html, text: mail.text });
      sent++;
    } catch (e) {
      failed.push(`${u.email} (${String(e).slice(0, 60)})`);
    }
  }
  await logEvent(admin.email, "email.send", `"${m.subject.slice(0, 80)}" · ${sent} enviado(s)${failed.length ? ` · falhou: ${failed.join(", ")}` : ""} · ${m.to.kind === "group" ? `grupo ${m.to.group}` : list.map((u) => u.email).join(", ")}`);
  return { ok: true, sent, failed };
}
