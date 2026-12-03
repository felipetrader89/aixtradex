import NextLink from "next/link";
import { getTranslations } from "next-intl/server";
import type { RobotUpdate } from "@/lib/robot-update";

// Aviso de versão nova do robô no topo do painel do cliente (ver lib/robot-update.ts). Não tem "fechar":
// some sozinho quando o cliente baixa o arquivo e a conta dele aparece rodando a versão nova.
export async function RobotUpdateBanner({ update, locale, signals = false }: { update: RobotUpdate; locale: string; signals?: boolean }) {
  // 2026-12-03: o mesmo aviso serve pro Ai X Signals (Connector), com os textos de Portal.updateSig
  const t = await getTranslations(signals ? "Portal.updateSig" : "Portal.update");
  const lang = ["pt", "en", "es"].includes(locale) ? locale : "en";
  const href = `/api/download/${update.versionId}?lang=${lang}`;
  const install = update.kind === "install";
  const accounts = update.outdated.map((o) => `${o.login} (${o.version})`).join(", ");
  // prazo das versões antigas (Admin → Atualização do robô): só pra quem ainda roda versão velha
  const deadline = update.deadline && update.kind !== "first" ? new Date(update.deadline) : null;
  const daysLeft = deadline ? Math.max(0, Math.ceil((deadline.getTime() - new Date().getTime()) / 86_400_000)) : 0;
  const when = deadline ? new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" }).format(deadline) : "";

  return (
    <section
      aria-live="polite"
      className="mb-5 overflow-hidden rounded-2xl border border-brand-accent/50 bg-gradient-to-r from-brand-accent/15 via-brand-surface-2 to-brand-surface-2 shadow-[0_0_24px_rgba(51,214,160,0.15)]"
    >
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-accent/20 text-xl" aria-hidden>
            {install ? "🛠️" : "🚀"}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-accent">
              {t(install ? "badgeInstall" : update.kind === "first" ? "badgeFirst" : "badge")} · {update.version}
            </p>
            <p className="mt-0.5 font-display text-base font-bold text-brand-ink sm:text-lg">
              {t(install ? "titleInstall" : update.kind === "first" ? "titleFirst" : "title")}
            </p>
            {update.outdated.length > 0 && (
              <p className="mt-1 text-xs text-amber-200">{t("outdated", { accounts })}</p>
            )}
            {deadline && (
              <p className="mt-1.5 rounded-lg border border-amber-300/40 bg-amber-300/10 px-2.5 py-1.5 text-xs font-semibold text-amber-100">
                ⚠️ {daysLeft > 0 ? t("deadline", { days: daysLeft, date: when, version: update.version }) : t("deadlineToday", { version: update.version })}
              </p>
            )}
            <p className="mt-1 text-xs text-brand-ink-dim">{t("why", { version: update.version })}</p>
            {!install && update.notes && <p className="mt-1 text-xs text-brand-ink-dim">{update.notes}</p>}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <a
            href={href}
            className="inline-flex items-center justify-center rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110"
          >
            <svg viewBox="0 0 24 24" className="mr-1.5 h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
            {t(install ? "downloadAgain" : update.kind === "first" ? "downloadFirst" : "download")}
          </a>
          <NextLink
            href={`/${locale}/account/${signals ? "signals" : "guide"}`}
            className="inline-flex items-center justify-center rounded-full border border-brand-accent/40 px-4 py-2.5 text-sm font-semibold text-brand-ink hover:border-brand-accent hover:text-brand-accent"
          >
            {t("guide")}
          </NextLink>
        </div>
      </div>
      <details className="group border-t border-brand-hairline/70 px-4 py-3 sm:px-5" open={install}>
        <summary className="cursor-pointer list-none text-xs font-semibold text-brand-accent">
          <span className="group-open:hidden">▸ </span>
          <span className="hidden group-open:inline">▾ </span>
          {t("howTitle")}
        </summary>
        <ol className="mt-2 grid gap-1.5 text-xs text-brand-ink sm:grid-cols-2">
          <li>1. {t("step1")}</li>
          <li>2. {t("step2")}</li>
          <li>3. {t("step3")}</li>
          <li>4. {t("step4")}</li>
        </ol>
        <p className="mt-2 text-[11px] text-brand-ink-dim">{t("footer")}</p>
      </details>
    </section>
  );
}
