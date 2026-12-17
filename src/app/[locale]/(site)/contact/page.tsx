import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/sections/PageHeader";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { GlowCard } from "@/components/brand/GlowCard";
import { IconChat, IconTelegram, IconUser } from "@/components/brand/icons";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { siteConfig } from "@/lib/site-config";
import { ContactForm } from "@/components/contact/ContactForm";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/contact", namespace: "Metadata.contact" });
}

const EMAIL = "support@aixtradex.com";

// Contato (15/12: antes uma caixinha no meio da tela - no computador parecia versão de celular): os 3 canais lado a lado e
// atalhos pras respostas que já estão no site.
export default async function ContactPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Contact");
  const cards = t.raw("cards") as { t: string; d: string; cta: string }[];
  const quick = t.raw("quick") as { t: string; href: string }[];
  const channels = [
    { Icon: IconTelegram, href: siteConfig.telegramBotUrl, primary: true, external: true },
    { Icon: IconUser, href: siteConfig.telegramUrl, primary: false, external: true },
    { Icon: IconChat, href: `mailto:${EMAIL}`, primary: false, external: false },
  ];

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="grid gap-4 md:grid-cols-3 md:gap-5">
          {cards.map((c, i) => {
            const ch = channels[i];
            return (
              <GlowCard key={c.t} className={`flex flex-col items-start gap-3 ${ch.primary ? "pro-ring" : ""}`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-accent/10 text-brand-accent">
                  <ch.Icon className="h-6 w-6" />
                </span>
                <h2 className="font-display text-lg font-bold text-chrome">{c.t}</h2>
                <p className="flex-1 text-sm leading-relaxed text-brand-ink-dim">{c.d}</p>
                {ch.external ? (
                  <Button href={ch.href} variant={ch.primary ? "primary" : "secondary"}>
                    {c.cta}
                  </Button>
                ) : (
                  <a href={ch.href} className="break-all text-sm font-semibold text-brand-accent hover:underline">
                    {c.cta}
                  </a>
                )}
              </GlowCard>
            );
          })}
        </div>

        {/* 16/12: formulário - cai na Central de Atendimento do admin, resposta por email */}
        <section className="mt-12 grid gap-6 rounded-3xl border border-brand-hairline bg-brand-surface/70 p-5 sm:p-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-chrome sm:text-3xl">{t("form.title")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-brand-ink-dim sm:text-base">{t("form.intro")}</p>
            <ul className="mt-5 grid gap-2.5">
              {(t.raw("form.points") as string[]).map((p) => (
                <li key={p} className="flex items-start gap-2.5 text-sm text-brand-ink">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 text-[11px] font-bold text-brand-accent">✓</span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <ContactForm />
        </section>

        <div className="mt-12 rounded-2xl border border-brand-hairline bg-brand-surface/60 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{t("quickTitle")}</p>
          <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {quick.map((q) => (
              <li key={q.href}>
                <Link
                  href={q.href}
                  className="glow-border hover-card flex h-full items-center justify-between gap-2 rounded-xl bg-brand-surface px-4 py-3 text-sm font-semibold text-brand-ink"
                >
                  {q.t} <span aria-hidden className="text-brand-accent">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
