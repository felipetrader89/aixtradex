"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { EMAIL_RE, requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import { allow, clientIp } from "@/lib/rate-limit";
import { normalizePhone } from "@/lib/phone";
import { applyBotProfile, botSettings, botToken, ingestSiteContact, replyConversation, saveBot, setConversationStatus } from "@/lib/inbox";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
function back(msg: string, err = false, conv?: number): never {
  revalidatePath("/admin/inbox");
  redirect(`/admin/inbox?${conv ? `c=${conv}&` : ""}${err ? "err" : "msg"}=${encodeURIComponent(msg)}`);
}

export async function saveBotAction(form: FormData) {
  const admin = await requireAdmin();
  const token = field(form, "token");
  if (!/^\d{6,12}:[A-Za-z0-9_-]{30,60}$/.test(token)) back("Token inválido - copie o token inteiro que o BotFather mandou (números:letras).", true);
  const r = await saveBot(token, admin.email);
  if (!r.ok) back(`O Telegram recusou: ${r.error}`, true);
  await logEvent(admin.email, "inbox.bot", `Bot @${(r as { username: string }).username} conectado`);
  back(`Bot @${(r as { username: string }).username} conectado. Mande uma mensagem pra ele no Telegram pra testar.`);
}

export async function botOptionsAction(form: FormData) {
  const admin = await requireAdmin();
  const welcome = { pt: field(form, "pt").slice(0, 900), en: field(form, "en").slice(0, 900), es: field(form, "es").slice(0, 900) };
  await setSetting("telegram_bot", { ...(await botSettings()), autoReply: form.get("autoReply") === "on", welcome });
  // reaplica a descrição e o menu de comandos no Telegram (idempotente)
  const token = await botToken();
  const prof = token ? await applyBotProfile(token).catch(() => null) : null;
  await logEvent(admin.email, "inbox.botopts", `Atendimento automático do bot salvo${prof ? ` (perfil: ${prof.join(" ")})` : ""}`);
  back(prof && prof.every((x) => x.split(":")[1].split("/").every((y) => y === "ok")) ? "Boas-vindas salvas e perfil do bot atualizado no Telegram." : "Boas-vindas salvas.");
}

export async function removeBotAction() {
  const admin = await requireAdmin();
  await setSetting("telegram_bot", {});
  await logEvent(admin.email, "inbox.bot", "Bot removido");
  back("Bot removido do portal (ele continua existindo no Telegram).");
}

export async function replyAction(form: FormData) {
  const admin = await requireAdmin();
  const id = Number(field(form, "id"));
  const text = field(form, "text").slice(0, 4000);
  if (!id || !text) back("Escreva a resposta.", true, id || undefined);
  const r = await replyConversation(id, text, admin.email);
  if (!r.ok) back(r.error ?? "Não enviou.", true, id);
  back("Resposta enviada.", false, id);
}

export async function statusAction(form: FormData) {
  await requireAdmin();
  const id = Number(field(form, "id"));
  const status = field(form, "status") as "new" | "pending" | "answered" | "done";
  if (!id || !["new", "pending", "answered", "done"].includes(status)) back("Situação inválida.", true);
  await setConversationStatus(id, status);
  back(status === "done" ? "Conversa marcada como resolvida." : "Situação atualizada.", false, status === "done" ? undefined : id);
}

export async function markReadAction(id: number) {
  await requireAdmin();
  await db().update(schema.conversations).set({ unread: 0 }).where(eq(schema.conversations.id, id));
  return { ok: true };
}

// FORMULÁRIO DE CONTATO DO SITE (público) - vai pra Central de Atendimento
export async function contactFormAction(input: { name: string; email: string; phone?: string; text: string; lang: string; website?: string }): Promise<{ ok: boolean; error?: "fields" | "limit" | "server" }> {
  if (input.website) return { ok: true }; // campo escondido: robô de spam preenche
  const name = input.name.trim().slice(0, 80);
  const email = input.email.trim().toLowerCase().slice(0, 120);
  const text = input.text.trim().slice(0, 3000);
  if (name.length < 2 || !EMAIL_RE.test(email) || text.length < 5) return { ok: false, error: "fields" };
  const ip = await clientIp();
  if (!allow(`contact-ip:${ip}`, 5, 60 * 60_000) || !allow(`contact-email:${email}`, 5, 24 * 3_600_000)) return { ok: false, error: "limit" };
  try {
    const lang = (["pt", "en", "es"].includes(input.lang) ? input.lang : "en") as "pt" | "en" | "es";
    await ingestSiteContact({ name, email, phone: input.phone ? normalizePhone(input.phone) : null, text, lang });
    return { ok: true };
  } catch (e) {
    console.error("contact form", e);
    return { ok: false, error: "server" };
  }
}

export async function reengageToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const enabled = field(form, "enabled") === "1";
  await setSetting("reengage", { ...((await getSetting("reengage")) ?? {}), enabled, at: new Date().toISOString(), by: admin.email });
  await logEvent(admin.email, "reengage.toggle", enabled ? "ligado" : "desligado");
  back(enabled ? "Email automático de retorno LIGADO." : "Email automático de retorno desligado.");
}

// 17/12: funil da Exness e email semanal - ligar/desligar e teste pro admin
export async function exnessNudgeToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const enabled = field(form, "enabled") === "1";
  await setSetting("exness_nudge", { enabled, at: new Date().toISOString(), by: admin.email });
  await logEvent(admin.email, "exness.nudge.toggle", enabled ? "ligado" : "desligado");
  back(enabled ? "Funil da Exness LIGADO (dias 3, 5 e 7)." : "Funil da Exness desligado.");
}
export async function weeklyDigestToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const enabled = field(form, "enabled") === "1";
  await setSetting("weekly_digest", { ...((await getSetting("weekly_digest")) ?? {}), enabled, at: new Date().toISOString(), by: admin.email });
  await logEvent(admin.email, "weekly.toggle", enabled ? "ligado" : "desligado");
  back(enabled ? "Email semanal LIGADO (toda segunda a partir das 12h UTC)." : "Email semanal desligado.");
}
export async function mailTestAction(form: FormData) {
  const admin = await requireAdmin();
  const what = field(form, "what");
  try {
    if (what === "weekly") {
      const { sendDigestTest } = await import("@/lib/weekly-digest");
      await sendDigestTest(admin.email);
    } else {
      const { sendExnessTest } = await import("@/lib/exness-ib-nudge");
      await sendExnessTest(admin.email, "pt");
    }
  } catch (e) {
    back(`Não deu pra enviar o teste: ${e instanceof Error ? e.message : String(e)}`, true);
  }
  back(what === "weekly" ? `Resumo semanal de teste enviado pra ${admin.email} (PT, EN e ES).` : `Os 3 emails do funil da Exness foram enviados pra ${admin.email}.`);
}

// 17/12: funil do quadro (recebi / conseguiu resolver? / fecha sozinha) - liga/desliga
export async function tgFunnelToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const funnel = field(form, "enabled") === "1";
  await setSetting("telegram_bot", { ...(await botSettings()), funnel });
  await logEvent(admin.email, "tg.funnel", funnel ? "ligado" : "desligado");
  back(funnel ? "Funil do quadro LIGADO." : "Funil do quadro desligado.");
}

// 17/12: mensagem em massa pelo bot (por idioma e por grupo de clientes)
export async function broadcastAction(form: FormData) {
  const admin = await requireAdmin();
  const { AUDIENCE_LABEL, sendBroadcast } = await import("@/lib/tg-bot");
  const aud = field(form, "audience") as keyof typeof AUDIENCE_LABEL;
  if (!(aud in AUDIENCE_LABEL)) back("Escolha pra quem vai.", true);
  const text = { pt: field(form, "pt").slice(0, 3500), en: field(form, "en").slice(0, 3500), es: field(form, "es").slice(0, 3500) };
  if (!text.pt && !text.en && !text.es) back("Escreva a mensagem em pelo menos um idioma.", true);
  if (form.get("confirm") !== "on") back("Marque a caixa de confirmação antes de enviar.", true);
  const r = await sendBroadcast(aud, text, admin.email);
  back(`Mensagem em massa: ${r.sent} enviada(s)${r.failed ? `, ${r.failed} não chegaram (bloquearam o bot)` : ""}${r.skipped ? `, ${r.skipped} sem texto no idioma` : ""}.`);
}
