import "server-only";
import { getTranslations } from "next-intl/server";
import { createLoginCode } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc } from "@/lib/email-layout";

type Lang = "pt" | "en" | "es";
const asLang = (l: string): Lang => (l === "en" || l === "es" ? l : "pt");
export type CodeResult = { ok: true } | { ok: false; error: "wait" };

// Manda o código de login (sem conferir se tem cadastro). requestCodeAction confere antes; o teste grátis chama direto
// (o cadastro do teste ainda não tem licença quando o código sai - a licença nasce ao confirmar o código).
export async function sendLoginCode(email: string, locale: string): Promise<CodeResult> {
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
}
