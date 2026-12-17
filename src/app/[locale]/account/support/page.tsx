import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import NextLink from "next/link";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ContactForm } from "@/components/contact/ContactForm";
import { IconChat, IconTelegram, IconUser } from "@/components/brand/icons";
import { isPlaceholderEmail } from "@/lib/auth";
import { siteConfig } from "@/lib/site-config";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.nav" });
  return { title: t("support"), robots: { index: false, follow: false } };
}

const EMAIL = "support@aixtradex.com";

// 17/12 (Alesson): SUPORTE no painel igual à página de contato do site - Telegram (bot de atendimento: responde na hora e a
// conversa cai em Admin → Atendimento), grupo, email, o formulário (já preenchido com o cadastro) e atalhos do próprio painel.
export default async function SupportPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Contact");
  const tp = await getTranslations("Portal");
  const cards = t.raw("cards") as { t: string; d: string; cta: string }[];
  const quick = tp.raw("supportPage.quick") as { t: string; href: string }[];
  const base = `/${locale}/account`;
  const channels = [
    { Icon: IconTelegram, href: siteConfig.telegramBotUrl, primary: true, mail: false },
    { Icon: IconUser, href: siteConfig.telegramUrl, primary: false, mail: false },
    { Icon: IconChat, href: `mailto:${EMAIL}`, primary: false, mail: true },
  ];
  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="support" title={tp("nav.support")} intro={tp("supportPage.intro")} />
      <div className="grid gap-4 md:grid-cols-3">
        {cards.map((c, i) => {
          const ch = channels[i];
          return (
            <div key={c.t} className={`flex flex-col items-start gap-3 rounded-2xl border p-5 ${ch.primary ? "border-brand-accent/50 bg-brand-accent/[0.07]" : "border-brand-hairline bg-brand-surface/70"}`}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-accent/10 text-brand-accent">
                <ch.Icon className="h-6 w-6" />
              </span>
              <h2 className="font-display text-lg font-bold text-brand-ink">{c.t}</h2>
              <p className="flex-1 text-sm leading-relaxed text-brand-ink-dim">{c.d}</p>
              {ch.mail ? (
                <a href={ch.href} className="break-all text-sm font-semibold text-brand-accent hover:underline">
                  {c.cta}
                </a>
              ) : (
                <a
                  href={ch.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${ch.primary ? "bg-brand-accent text-brand-bg hover:brightness-110" : "border border-brand-hairline text-brand-ink hover:border-brand-accent/60"}`}
                >
                  {c.cta}
                </a>
              )}
            </div>
          );
        })}
      </div>

      <section className="grid gap-6 rounded-2xl border border-brand-hairline bg-brand-surface/70 p-5 sm:p-7 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
        <div>
          <h2 className="font-display text-xl font-extrabold text-brand-ink sm:text-2xl">{t("form.title")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-brand-ink-dim">{t("form.intro")}</p>
          <ul className="mt-5 grid gap-2.5">
            {(t.raw("form.points") as string[]).map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-sm text-brand-ink">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 text-[11px] font-bold text-brand-accent">✓</span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <ContactForm initial={{ name: user.name ?? "", email: isPlaceholderEmail(user.email) ? "" : user.email, phone: user.phone ?? "" }} />
      </section>

      <div className="rounded-2xl border border-brand-hairline bg-brand-surface/60 p-5">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{tp("supportPage.quickTitle")}</p>
        <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {quick.map((q) => (
            <li key={q.href}>
              <NextLink
                href={q.href.startsWith("/") ? `/${locale}${q.href}` : `${base}/${q.href}`}
                className="flex h-full items-center justify-between gap-2 rounded-xl border border-brand-hairline bg-brand-surface px-4 py-3 text-sm font-semibold text-brand-ink transition hover:border-brand-accent/60"
              >
                {q.t} <span aria-hidden className="text-brand-accent">→</span>
              </NextLink>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
