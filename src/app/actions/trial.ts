"use server";

import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { EMAIL_RE, findOrCreateUser, isPlaceholderEmail, normalizeEmail, startSession, verifyLoginCode } from "@/lib/auth";
import { cleanName, isValidFullName } from "@/lib/names";
import { normalizePhone } from "@/lib/phone";
import { allow, clientIp } from "@/lib/rate-limit";
import { MT4_LOGIN } from "@/lib/plans";
import { createFreeTrial, trialBlockedBy, type TrialBlock } from "@/lib/trial";
import { recordActivity } from "@/lib/activity";
import { REF_COOKIE, attachReferral } from "@/lib/affiliates";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc } from "@/lib/email-layout";
import { SITE_URL } from "@/lib/notify";
import { requestCodeAction } from "@/app/actions/auth";

// TESTE GRÁTIS (2026-12-06): passo 1 confere tudo e manda o código no email; passo 2 confere o código, cria a licença de teste
// (só demo, 72 h a partir da 1ª conexão do robô) e já entra no painel.
export type TrialInput = { name: string; email: string; country: string; phone: string; login: string; locale: string };
export type TrialResult = { ok: true } | { ok: false; error: "fields" | "phone" | "login" | "limit" | "code" | "server" | "email" | "phoneUsed" | "loginUsed" };
const blockErr = (b: TrialBlock) => (b === "phone" ? "phoneUsed" : b === "login" ? "loginUsed" : "email") as "email" | "phoneUsed" | "loginUsed";

const LOCALES = ["pt", "en", "es"] as const;
const lang = (l: string) => ((LOCALES as readonly string[]).includes(l) ? (l as (typeof LOCALES)[number]) : "pt");

async function clean(input: TrialInput) {
  const email = normalizeEmail(input.email ?? "");
  const name = cleanName(input.name ?? "");
  const country = (input.country ?? "").trim().slice(0, 80);
  const phone = normalizePhone(input.phone ?? "");
  const login = (input.login ?? "").trim();
  if (!EMAIL_RE.test(email) || isPlaceholderEmail(email) || !isValidFullName(name) || !country) return { error: "fields" as const };
  if (!phone) return { error: "phone" as const };
  if (!MT4_LOGIN.test(login)) return { error: "login" as const };
  return { email, name, country, phone, login, locale: lang(input.locale) };
}

export async function startTrialAction(input: TrialInput): Promise<TrialResult> {
  const c = await clean(input);
  if ("error" in c) return { ok: false, error: c.error! };
  const ip = await clientIp();
  if (!allow(`trial-ip:${ip}`, 4, 24 * 3_600_000) || !allow(`trial-email:${c.email}`, 4, 24 * 3_600_000)) return { ok: false, error: "limit" };
  try {
    const block = await trialBlockedBy(c);
    if (block) return { ok: false, error: blockErr(block) };
    await findOrCreateUser(c.email, { name: c.name, country: c.country, phone: c.phone, fillOnly: true, track: true });
    const sent = await requestCodeAction(c.email, c.locale);
    return sent.ok ? { ok: true } : { ok: false, error: sent.error === "limit" || sent.error === "wait" ? "limit" : "server" };
  } catch (e) {
    console.error("startTrialAction", e);
    return { ok: false, error: "server" };
  }
}

export async function confirmTrialAction(input: TrialInput, code: string): Promise<TrialResult> {
  const c = await clean(input);
  if ("error" in c) return { ok: false, error: c.error! };
  if (!/^\d{6}$/.test((code ?? "").trim())) return { ok: false, error: "code" };
  if (!allow(`trial-verify:${await clientIp()}`, 20, 15 * 60_000)) return { ok: false, error: "limit" };
  try {
    if (!(await verifyLoginCode(c.email, code.trim()))) return { ok: false, error: "code" };
    const block = await trialBlockedBy(c);
    if (block) return { ok: false, error: blockErr(block) };
    const user = await findOrCreateUser(c.email, { name: c.name, country: c.country, phone: c.phone, fillOnly: true });
    const lic = await createFreeTrial(user.id, c.login);
    await recordActivity("trial", user, `Teste grátis 3 dias · conta ${c.login}${c.country ? ` · ${c.country}` : ""}`);
    try {
      const ref = (await cookies()).get(REF_COOKIE)?.value;
      if (ref) await attachReferral(user.id, ref);
    } catch {}
    await startSession(user.id);
    // email de boas-vindas do teste (modelo da marca)
    try {
      const t = await getTranslations({ locale: c.locale, namespace: "Trial.email" });
      const site = SITE_URL.replace(/\/$/, "");
      const first = c.name.split(/\s+/)[0];
      await sendEmail({
        to: c.email,
        subject: t("subject"),
        text: `${t("hello", { name: first })}\n\n${t("intro")}\n\n1. ${t("s1")}\n2. ${t("s2")}\n3. ${t("s3")}\n\n${t("rules")}\n\n${site}/${c.locale}/account\n\n${t("key", { key: lic.key })}`,
        html: brandEmail({
          lang: c.locale,
          preheader: t("intro"),
          eyebrow: t("eyebrow"),
          title: t("hello", { name: first }),
          blocks: [
            { kind: "p", html: esc(t("intro")) },
            { kind: "steps", items: [esc(t("s1")), esc(t("s2")), esc(t("s3"))] },
            { kind: "button", href: `${site}/${c.locale}/account`, label: t("button") },
            { kind: "note", html: `${esc(t("rules"))}<br>${esc(t("key", { key: lic.key }))}` },
          ],
        }),
      });
    } catch (e) {
      console.error("trial email", e);
    }
    return { ok: true };
  } catch (e) {
    console.error("confirmTrialAction", e);
    return { ok: false, error: "server" };
  }
}
