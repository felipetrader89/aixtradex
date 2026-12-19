"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import type { TgGroupSettings } from "@/lib/db/schema";

// 18/12: Admin → Telegram (grupos, posts com imagem, funil, links de convite, privado do Alesson)
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const on = (form: FormData, name: string) => form.get(name) === "on";
function back(msg: string, err = false, hash = ""): never {
  revalidatePath("/admin/telegram");
  redirect(`/admin/telegram?${err ? "err" : "msg"}=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`);
}

export async function tgRefreshAction() {
  const admin = await requireAdmin();
  const { refreshWebhook } = await import("@/lib/inbox");
  const { refreshGroup } = await import("@/lib/tg-groups");
  const r = await refreshWebhook();
  const groups = await db().select({ id: schema.tgGroups.chatId }).from(schema.tgGroups);
  for (const g of groups) await refreshGroup(g.id).catch(() => 0);
  await logEvent(admin.email, "tg.refresh", r.ok ? "bot atualizado" : `erro: ${r.error}`);
  back(r.ok ? `Bot atualizado: ouvindo grupos, entradas e o privado. ${groups.length} grupo(s) conferido(s).` : `Erro: ${r.error}`, !r.ok);
}

export async function tgGroupSaveAction(form: FormData) {
  const admin = await requireAdmin();
  const chatId = field(form, "chat");
  const [g] = await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.chatId, chatId));
  if (!g) back("Grupo não encontrado.", true);
  const roleIn = field(form, "role");
  const role = roleIn === "open" || roleIn === "clients" ? roleIn : null;
  if (role) {
    const [other] = await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.role, role));
    if (other && other.chatId !== chatId) await db().update(schema.tgGroups).set({ role: null }).where(eq(schema.tgGroups.chatId, other.chatId));
  }
  const lang = ["pt", "en", "es"].includes(field(form, "lang")) ? field(form, "lang") : "pt";
  const thread = Number(field(form, "thread")) || null;
  const settings: TgGroupSettings = { posts: on(form, "posts"), clean: on(form, "clean"), antiLink: on(form, "antiLink"), welcome: on(form, "welcome"), approve: on(form, "approve"), faq: on(form, "faq"), polls: on(form, "polls"), thread };
  await db().update(schema.tgGroups).set({ role, lang, settings, updatedAt: new Date() }).where(eq(schema.tgGroups.chatId, chatId));
  let extra = "";
  if (role === "clients") {
    const { ensureClientsLink } = await import("@/lib/tg-groups");
    extra = (await ensureClientsLink(chatId)) ? " Link de entrada do painel criado (com aprovação do bot)." : " Não consegui criar o link de entrada - confira se o bot pode convidar.";
  }
  await logEvent(admin.email, "tg.group", `${g!.title}: ${role ?? "sem função"} ${lang}`);
  back(`Grupo ${g!.title} salvo.${extra}`, false, `g${chatId}`);
}

export async function tgGroupRefreshAction(form: FormData) {
  await requireAdmin();
  const { refreshGroup } = await import("@/lib/tg-groups");
  const r = await refreshGroup(field(form, "chat"));
  back(r.ok ? `Grupo atualizado: ${r.members ?? "?"} membros${"joinByRequest" in r && r.joinByRequest ? ", entrada com aprovação" : ""}.` : `Erro: ${r.error}`, !r.ok);
}

export async function tgPostNowAction(form: FormData) {
  const admin = await requireAdmin();
  const { POST_KINDS, publishPost } = await import("@/lib/tg-posts");
  const kind = field(form, "kind") as (typeof POST_KINDS)[number];
  if (!POST_KINDS.includes(kind) || kind === "target") back("Escolha o tipo de post.", true);
  if (form.get("confirm") !== "on") back("Marque a caixa de confirmação antes de publicar no grupo.", true);
  const [g] = await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.chatId, field(form, "chat")));
  if (!g) back("Grupo não encontrado.", true);
  const r = await publishPost(g!, kind, `manual:${kind}:${g!.chatId}:${Date.now()}`, { pin: kind === "start" });
  await logEvent(admin.email, "tg.post", `${g!.title}: ${kind} ${r.ok ? "publicado" : r.error}`);
  back(r.ok ? `Publicado no grupo ${g!.title}${kind === "start" ? " e fixado" : ""}.` : `Não publicou: ${r.error}`, !r.ok);
}

// manda a prévia pro Telegram do próprio admin (precisa ter o Telegram ligado no Perfil)
export async function tgPreviewToMeAction(form: FormData) {
  const admin = await requireAdmin();
  const [me] = await db().select({ chat: schema.users.tgChat }).from(schema.users).where(eq(schema.users.email, admin.email));
  if (!me?.chat) back("Ligue o seu Telegram primeiro: painel do cliente → Perfil → Conectar Telegram.", true);
  const { POST_KINDS, previewPost, sendBuilt } = await import("@/lib/tg-posts");
  const kind = field(form, "kind") as (typeof POST_KINDS)[number];
  const lang = (["pt", "en", "es"].includes(field(form, "lang")) ? field(form, "lang") : "pt") as "pt" | "en" | "es";
  const role = field(form, "role") === "clients" ? "clients" : "open";
  if (!POST_KINDS.includes(kind)) back("Tipo de post inválido.", true);
  const b = await previewPost(kind, lang, role);
  if (!b) back("Sem dados pra esse post agora.", true);
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) back("Bot desligado.", true);
  const r = await sendBuilt(token!, me!.chat!, b!);
  back(r.ok ? "Prévia enviada pro seu Telegram." : `O Telegram recusou: ${r.description}`, !r.ok, "posts");
}

export async function tgPostingSaveAction(form: FormData) {
  const admin = await requireAdmin();
  const cur = (await getSetting("tg_posting")) ?? {};
  const next = {
    ...cur,
    enabled: on(form, "enabled"),
    slots: { s08: on(form, "s08"), s14: on(form, "s14"), s21: on(form, "s21"), poll: on(form, "poll") },
    targets: on(form, "targets"),
    targetsMax: Math.max(0, Math.min(6, Number(field(form, "targetsMax")) || 2)),
    drip: on(form, "drip"),
    challenge: on(form, "challenge"),
    at: new Date().toISOString(),
    by: admin.email,
  };
  await setSetting("tg_posting", next);
  await logEvent(admin.email, "tg.posting", `posts ${next.enabled ? "LIGADOS" : "desligados"} · sequência ${next.drip ? "ligada" : "desligada"}`);
  back(`Salvo. Posts automáticos ${next.enabled ? "LIGADOS" : "desligados"} · sequência do privado ${next.drip ? "LIGADA" : "desligada"}.`, false, "posts");
}

export async function tgLinkCreateAction(form: FormData) {
  const admin = await requireAdmin();
  const chat = field(form, "chat");
  const name = field(form, "name").slice(0, 32);
  if (!name) back("Dê um nome pro link (ex.: Instagram, YouTube, Indicação João).", true, "links");
  const { createNamedLink } = await import("@/lib/tg-groups");
  const r = await createNamedLink(chat, name, on(form, "approval"));
  if (!r.ok) back(`O Telegram recusou: ${r.error}`, true, "links");
  const list = (await getSetting("tg_links")) ?? [];
  await setSetting("tg_links", [...list, { chat, name, link: (r as { link: string }).link, approval: on(form, "approval"), at: new Date().toISOString() }].slice(-100));
  await logEvent(admin.email, "tg.link", `${name}`);
  back(`Link "${name}" criado.`, false, "links");
}

// 18/12: resumo da semana da conta no Telegram (sábado) - liga/desliga
export async function tgWeeklyToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const cur = (await getSetting("tg_weekly")) ?? {};
  const enabled = field(form, "on") === "1";
  await setSetting("tg_weekly", { ...cur, enabled });
  await logEvent(admin.email, "tg.weekly", enabled ? "resumo da semana no Telegram LIGADO" : "desligado");
  back(enabled ? "O resumo da semana volta a sair todo sábado." : "O resumo da semana no Telegram foi desligado.", false, "business");
}

// 18/12: atendimento com IA (privado do Alesson e bot) - liga/desliga
export async function tgAiToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const cur = (await getSetting("tg_business")) ?? {};
  const ai = field(form, "ai") === "1";
  await setSetting("tg_business", { ...cur, ai });
  await logEvent(admin.email, "tg.ai", ai ? "atendimento com IA LIGADO" : "atendimento com IA desligado");
  back(ai ? "A IA voltou a responder no Telegram." : "A IA parou de responder (o bot volta às respostas prontas).", false, "business");
}

export async function tgBusinessToggleAction(form: FormData) {
  const admin = await requireAdmin();
  const cur = (await getSetting("tg_business")) ?? {};
  const auto = field(form, "auto") === "1";
  await setSetting("tg_business", { ...cur, auto });
  await logEvent(admin.email, "tg.business", auto ? "respostas automáticas no privado LIGADAS" : "desligadas");
  back(auto ? "O bot volta a responder no seu privado." : "O bot parou de responder no seu privado (as mensagens seguem chegando no Atendimento).", false, "business");
}
