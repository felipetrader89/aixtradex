"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logEvent } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { langOf } from "@/lib/email-layout";
import { awayStep, reengageEmail } from "@/lib/reengage";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/;

function backTo(form: FormData, msg: string, err = false): never {
  const target = field(form, "back") || "/admin/customers";
  const url = new URL(target.startsWith("/admin") ? target : "/admin/customers", "http://x");
  url.searchParams.set(err ? "err" : "msg", msg);
  revalidatePath("/admin", "layout");
  redirect(url.pathname + url.search);
}

// 16/12: clique no WhatsApp/Telegram da ficha = anota a tentativa de contato
export async function logContactAction(userId: string, channel: "whatsapp" | "telegram") {
  const admin = await requireAdmin();
  if (!UUID.test(userId) || !["whatsapp", "telegram"].includes(channel)) return { ok: false };
  await db().insert(schema.contactLog).values({ userId, channel, kind: "manual", by: admin.email, note: "mensagem pronta aberta" });
  revalidatePath("/admin/customers");
  return { ok: true };
}

export async function addContactNoteAction(form: FormData) {
  const admin = await requireAdmin();
  const userId = field(form, "userId");
  const note = field(form, "note").slice(0, 500);
  const channel = field(form, "channel");
  if (!UUID.test(userId) || !note) backTo(form, "Escreva a anotação.", true);
  await db()
    .insert(schema.contactLog)
    .values({ userId, channel: (["email", "whatsapp", "telegram"].includes(channel) ? channel : "note") as "email" | "whatsapp" | "telegram" | "note", kind: "manual", by: admin.email, note });
  backTo(form, "Anotação salva.");
}

// Email de retorno na hora (o mesmo do automático, no idioma do cliente)
export async function sendReengageNowAction(form: FormData) {
  const admin = await requireAdmin();
  const userId = field(form, "userId");
  const [u] = UUID.test(userId) ? await db().select().from(schema.users).where(eq(schema.users.id, userId)) : [];
  if (!u || u.email.endsWith(".invalid")) backTo(form, "Cliente sem email válido.", true);
  const away = awayStep(u!.lastSeenAt, u!.createdAt);
  const mail = reengageEmail(langOf(u!.phone, u!.country), !u!.lastSeenAt ? "never" : (away?.step ?? 3), u!.name);
  await db().insert(schema.contactLog).values({ userId, channel: "email", kind: "manual", by: admin.email, note: `email de retorno: ${mail.subject}` });
  try {
    await sendEmail({ to: u!.email, subject: mail.subject, html: mail.html, text: mail.text });
  } catch (e) {
    backTo(form, `Não enviou: ${e instanceof Error ? e.message : String(e)}`, true);
  }
  await logEvent(admin.email, "reengage.manual", u!.email);
  backTo(form, `Email de retorno enviado pra ${u!.email}.`);
}
