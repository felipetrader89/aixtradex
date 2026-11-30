import NextLink from "next/link";
import { getTranslations } from "next-intl/server";
import { PortalHeader } from "@/components/portal/ui";
import type { PanelIcon } from "@/components/panel/PanelShell";

// Mesa Pro e Ranking sem licença ativa (2026-11-30): em vez das ferramentas, mostra o que tem dentro e o caminho pra liberar.
export async function ProLocked({ locale, feature, hadLicense }: { locale: string; feature: "tools" | "ranking"; hadLicense: boolean }) {
  const t = await getTranslations("Portal.locked");
  const icon: PanelIcon = feature === "tools" ? "tools" : "ranking";
  const items = t.raw(`${feature}.items`) as string[];
  return (
    <div className="flex flex-col">
      <PortalHeader icon={icon} title={t(`${feature}.title`)} intro={t(`${feature}.intro`)} />
      <section className="panel-card relative overflow-hidden rounded-2xl border border-brand-accent/30 bg-brand-surface/90 p-6 text-center backdrop-blur-sm sm:p-10">
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-2/3 rounded-full bg-brand-accent/15 blur-3xl" aria-hidden />
        <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-accent/40 bg-brand-accent/10 text-brand-accent shadow-[0_0_28px_rgba(51,214,160,0.25)]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden>
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        </span>
        <p className="relative mt-4 text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("badge")}</p>
        <h2 className="relative mx-auto mt-2 max-w-xl font-display text-xl font-extrabold text-brand-ink sm:text-2xl">{hadLicense ? t("expiredTitle") : t("title")}</h2>
        <p className="relative mx-auto mt-2 max-w-xl text-sm text-brand-ink-dim">{hadLicense ? t("expiredBody") : t("body")}</p>
        <ul className="relative mx-auto mt-6 grid max-w-2xl gap-2 text-left sm:grid-cols-2">
          {items.map((it) => (
            <li key={it} className="flex items-start gap-2 rounded-xl border border-brand-hairline bg-brand-bg/50 px-3 py-2.5 text-sm text-brand-ink">
              <span className="mt-0.5 text-brand-accent">✓</span>
              <span>{it}</span>
            </li>
          ))}
        </ul>
        <div className="relative mt-7 flex flex-wrap items-center justify-center gap-3">
          {hadLicense ? (
            <NextLink href={`/${locale}/account/licenses`} className="rounded-xl bg-brand-accent px-5 py-3 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] transition hover:brightness-110">
              {t("renew")}
            </NextLink>
          ) : (
            <NextLink href={`/${locale}/products`} className="rounded-xl bg-brand-accent px-5 py-3 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] transition hover:brightness-110">
              {t("plans")}
            </NextLink>
          )}
          <NextLink href={`/${locale}/payment?plan=pass1`} className="rounded-xl border border-brand-accent/50 px-5 py-3 text-sm font-semibold text-brand-accent transition hover:bg-brand-accent/10">
            {t("trial")}
          </NextLink>
        </div>
        <p className="relative mt-5 text-xs text-brand-ink-dim">
          {t("free")}{" "}
          <NextLink href={`/${locale}/tools`} className="font-semibold text-brand-accent hover:underline">
            {t("freeLink")}
          </NextLink>
        </p>
      </section>
    </div>
  );
}
