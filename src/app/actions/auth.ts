"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  EMAIL_RE,
  createLoginCode,
  endSession,
  findOrCreateUser,
  isPlaceholderEmail,
  normalizeEmail,
  startSession,
  verifyLoginCode,
} from "@/lib/auth";
import { eq } from "drizzle-orm";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc } from "@/lib/email-layout";
import { asLang } from "@/lib/notify";
import { routing } from "@/i18n/routing";
import { db, schema } from "@/lib/db";
import { isAdmin } from "@/lib/config";
import { allow, clientIp } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/notify";

export type AuthResult = { ok: true } | { ok: false; error: "email" | "wait" | "code" | "server" | "limit" };

// 2026-11-30 (revisão antes do lançamento): só entra quem tem cadastro - feito pela compra (checkout), pelo pedido de acesso
// aprovado ou pelo admin. Email sem cadastro recebe um aviso "não achamos compra com este email" no lugar do código (a tela
// responde igual nos dois casos, pra ninguém descobrir quais emails são clientes).
async function hasAccount(email: string) {
  if (await isAdmin(email)) return true;
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  return Boolean(u);
}

function safeLocale(locale: string) {
  return routing.locales.includes(locale as (typeof routing.locales)[number]) ? locale : routing.defaultLocale;
}

export async function requestCodeAction(rawEmail: string, rawLocale: string): Promise<AuthResult> {
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_RE.test(email) || isPlaceholderEmail(email)) return { ok: false, error: "email" };
  const locale = safeLocale(rawLocale);
  const ip = await clientIp();
  if (!allow(`code-ip:${ip}`, 6, 15 * 60_000) || !allow(`code-email:${email}`, 8, 24 * 3_600_000)) return { ok: false, error: "limit" };
  try {
    if (!(await hasAccount(email))) {
      const t = await getTranslations({ locale, namespace: "Auth.noAccount" });
      const site = SITE_URL.replace(/\/$/, "");
      await sendEmail({
        to: email,
        subject: t("subject"),
        text: `${t("intro")}

${t("plans")}: ${site}/${locale}/products
${t("claim")}: ${site}/${locale}/claim

${t("ignore")}`,
        html: brandEmail({
          lang: asLang(locale),
          preheader: t("intro"),
          title: t("subject"),
          blocks: [
            { kind: "p", html: esc(t("intro")) },
            { kind: "button", href: `${site}/${locale}/products`, label: t("plans") },
            { kind: "p", html: `${esc(t("claim"))}: <a href="${site}/${locale}/claim" style="color:#33D6A0">${site}/${locale}/claim</a>` },
            { kind: "note", html: esc(t("ignore")) },
          ],
        }),
      });
      return { ok: true };
    }
    const code = await createLoginCode(email);
    if (!code) return { ok: false, error: "wait" };
    const t = await getTranslations({ locale, namespace: "Auth.email" });
    await sendEmail({
      to: email,
      subject: t("subject", { code }),
      text: `${t("intro")}\n\n${code}\n\n${t("expires")}\n${t("ignore")}`,
      html: brandEmail({
        lang: asLang(locale),
        preheader: `${code} - ${t("expires")}`,
        title: t("subject", { code: "" }).replace(/[:\s]+$/, ""),
        blocks: [
          { kind: "p", html: esc(t("intro")) },
          { kind: "code", code },
          { kind: "note", html: `${esc(t("expires"))}<br>${esc(t("ignore"))}` },
        ],
      }),
    });
    return { ok: true };
  } catch (error) {
    console.error("requestCodeAction", error);
    return { ok: false, error: "server" };
  }
}

function safeNext(next: string | undefined, locale: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : `/${locale}/account`;
}

export async function verifyCodeAction(rawEmail: string, code: string, rawLocale: string, next?: string): Promise<AuthResult> {
  const email = normalizeEmail(rawEmail);
  const locale = safeLocale(rawLocale);
  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code.trim())) return { ok: false, error: "code" };
  if (!allow(`verify-ip:${await clientIp()}`, 20, 15 * 60_000)) return { ok: false, error: "limit" };
  try {
    if (!(await verifyLoginCode(email, code))) return { ok: false, error: "code" };
    if (!(await hasAccount(email))) return { ok: false, error: "code" };
    const user = await findOrCreateUser(email);
    await startSession(user.id);
  } catch (error) {
    console.error("verifyCodeAction", error);
    return { ok: false, error: "server" };
  }
  redirect(safeNext(next, locale));
}

export async function logoutAction(formData: FormData) {
  await endSession();
  redirect(`/${safeLocale(String(formData.get("locale") ?? ""))}/login`);
}
