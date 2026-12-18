import "server-only";
import { planLabelPt } from "@/lib/plans";
import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { db, schema } from "@/lib/db";
import { isPlaceholderEmail } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { licenseServerUrl } from "@/lib/site-config";
import { getAdminEmails } from "@/lib/config";
import { brandEmail, esc, type EmailBlock, type EmailLang } from "@/lib/email-layout";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://app.aixtradex.com";

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function pickLocale(locale: string | null | undefined) {
  return (routing.locales as readonly string[]).includes(locale ?? "") ? locale! : "en";
}

// Email pro cliente no MODELO DA MARCA (2026-12-04): título, parágrafos, linhas "1. ..." viram passos numerados, linha que
// termina em ":" vira o título dos passos, e o botão. Linha com o Telegram (ajuda) sai, porque o rodapé já tem o contato.
export const asLang = (locale: string): EmailLang => (["pt", "en", "es"].includes(locale) ? (locale as EmailLang) : "en");
export function customerEmailHtml(lines: string[], cta?: { href: string; label: string }, opts: { lang?: string; title?: string; eyebrow?: string } = {}) {
  const lang = asLang(opts.lang ?? "en");
  const blocks: EmailBlock[] = [];
  let steps: string[] = [];
  let stepsTitle: string | undefined;
  const flush = () => {
    if (steps.length) blocks.push({ kind: "steps", title: stepsTitle, items: steps });
    steps = [];
    stepsTitle = undefined;
  };
  for (const l of lines) {
    if (!l) continue;
    if (/@AlessonFelipe89|@AiXTradeXBot/.test(l)) continue; // o rodapé do modelo já tem o Telegram
    const m = /^\d+\.\s+(.*)$/.exec(l);
    if (m) steps.push(esc(m[1]));
    else if (l.trim().endsWith(":")) {
      flush();
      stepsTitle = l.trim().replace(/:$/, "");
    } else {
      flush();
      blocks.push({ kind: "p", html: esc(l) });
    }
  }
  flush();
  if (cta) blocks.push({ kind: "button", href: cta.href, label: cta.label });
  return brandEmail({ lang, preheader: lines.find(Boolean) ?? "", eyebrow: opts.eyebrow, title: opts.title ?? "Ai X TradeX", blocks });
}

export async function notifyAdmins(subject: string, lines: string[]) {
  const admins = (await getAdminEmails()).all;
  if (!admins.length) return;
  await sendEmail({
    to: admins.join(","),
    subject,
    text: lines.join("\n"),
    html: lines.map((l) => `<p style="margin:0 0 6px;font-family:Arial,sans-serif">${l ? escapeHtml(l) : "&nbsp;"}</p>`).join(""),
  });
}

// Email pro cliente quando o pedido é pago (automático pela Binance ou aprovado no admin).
// Nunca derruba quem chamou: se o email falhar, só registra no log.
export async function notifyOrderPaid(orderId: string, via: string) {
  try {
    const [row] = await db()
      .select({ order: schema.orders, user: schema.users })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(eq(schema.orders.id, orderId));
    if (!row) return;
    const { order, user } = row;
    const [license] = order.licenseId
      ? await db().select().from(schema.licenses).where(eq(schema.licenses.id, order.licenseId))
      : [];
    const accounts = license
      ? await db()
          .select({ login: schema.licenseAccounts.login })
          .from(schema.licenseAccounts)
          .where(eq(schema.licenseAccounts.licenseId, license.id))
      : [];

    const locale = pickLocale(order.locale);
    const t = await getTranslations({ locale, namespace: "Emails.paid" });
    const accountUrl = `${SITE_URL}/${locale}/account`;
    const expires = license?.expiresAt
      ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(license.expiresAt)
      : t("lifetime");
    const lines = [
      t("intro", { code: order.code }),
      "",
      `${t("plan")}: ${order.plan === "lifetime" ? t("planLifetime") : order.plan === "trial" ? t("planTrial", { days: order.passDays ?? 1 }) : t("planMonthly")}`,
      `${t("expires")}: ${expires}`,
      `${t("accounts")}: ${accounts.map((a) => a.login).join(", ") || "-"}`,
      "",
      t("stepsTitle"),
      `1. ${t("step1", { url: accountUrl, email: user.email })}`,
      `2. ${t("step2")}`,
      `3. ${t("step3", { url: licenseServerUrl })}`,
      "",
      t("help"),
    ];

    if (!isPlaceholderEmail(user.email)) {
      await sendEmail({
        to: user.email,
        subject: t("subject", { code: order.code }),
        text: lines.join("\n"),
        html: brandEmail({
          lang: asLang(locale),
          preheader: t("intro", { code: order.code }),
          eyebrow: "✓ " + t("subject", { code: order.code }).split(" - ")[0],
          title: t("subject", { code: order.code }),
          blocks: [
            { kind: "p", html: esc(t("intro", { code: order.code })) },
            {
              kind: "facts",
              rows: [
                [t("plan"), order.plan === "lifetime" ? t("planLifetime") : order.plan === "trial" ? t("planTrial", { days: order.passDays ?? 1 }) : t("planMonthly")],
                [t("expires"), expires],
                [t("accounts"), accounts.map((a) => a.login).join(", ") || "-"],
              ],
            },
            {
              kind: "steps",
              title: t("stepsTitle").replace(/:$/, ""),
              items: [esc(t("step1", { url: accountUrl, email: user.email })), esc(t("step2")), esc(t("step3", { url: licenseServerUrl }))],
            },
            { kind: "button", href: accountUrl, label: t("cta") },
          ],
        }),
      });
    }

    const admins = (await getAdminEmails()).all;
    if (admins.length) {
      const adminLines = [
        `Pedido ${order.code} pago via ${via}.`,
        `Cliente: ${user.name ?? "-"} <${user.email}>`,
        `Plano: ${planLabelPt(order.plan, order.passDays, order.tier)}${order.licenseId && order.mt4Logins.length === 0 ? " (renovação)" : ""}${Number(order.creditUsd) > 0 ? ` · crédito de passe $${order.creditUsd}` : ""}`,
        `Valor: ${order.payAmount ?? order.amountUsd} USD`,
        `Licença: ${license?.key ?? "-"} · contas ${accounts.map((a) => a.login).join(", ") || "-"}`,
        "",
        `${SITE_URL}/admin/orders`,
      ];
      await sendEmail({
        to: admins.join(","),
        subject: `✅ Pedido ${order.code} pago (${via})`,
        text: adminLines.join("\n"),
        html: adminLines
          .map((l) => `<p style="margin:0 0 6px;font-family:Arial,sans-serif">${l ? escapeHtml(l) : "&nbsp;"}</p>`)
          .join(""),
      });
    }
  } catch (error) {
    console.error("notifyOrderPaid", orderId, error);
  }
}
