import { getTranslations } from "next-intl/server";
import { signalPlans } from "@/lib/signals";
import { symbolLabel } from "@/lib/robot-options";

// PLANOS ARMADOS na Sala de Sinais (2026-12-09): "se perder o suporte e confirmar no pullback, vendemos" - publicados ANTES pelo
// motor 1.8. Vivos em cima (nível, lado, alvos estimados, validade); embaixo os últimos que viraram sinal, cancelaram ou expiraram.
export async function SignalPlans({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Portal.plans" });
  const { live, done } = await signalPlans(6);
  // 2026-12-08 (Alesson não achou): o quadro aparece SEMPRE - sem plano, mostra o que é e quando aparece
  const lang = (locale === "en" || locale === "es" ? locale : "pt") as "pt" | "en" | "es";
  const px = (v: string | null, d: number) => (v == null ? "-" : Number(v).toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d }));
  const hhmm = (d: Date) => new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(d) + " UTC";
  const chip: Record<string, string> = {
    triggered: "bg-brand-accent/15 text-brand-accent",
    cancelled: "bg-red-400/15 text-red-300",
    expired: "bg-brand-surface-2 text-brand-ink-dim",
  };
  return (
    <section id="planos" className="scroll-mt-32 rounded-2xl border border-violet-400/40 bg-gradient-to-br from-violet-400/10 via-brand-surface to-brand-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-display text-base font-bold text-brand-ink">📋 {t("title")}</p>
        <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200">{t("test")}</span>
      </div>
      <p className="mt-1 text-xs text-brand-ink-dim">{t("intro")}</p>
      {live.length ? (
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {live.map((p) => (
            <li key={p.id} className="min-w-0 rounded-xl border border-violet-400/40 bg-brand-bg/50 p-3">
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-brand-ink">
                <span className="h-2 w-2 animate-pulse rounded-full bg-violet-300" />
                {symbolLabel(p.symbol)} · <span className={p.side === 0 ? "text-brand-accent" : "text-red-300"}>{p.side === 0 ? t("buy") : t("sell")}</span>
                <span className="font-mono text-xs text-brand-ink-dim">{t("level", { v: px(p.level, p.digits) })}</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-brand-ink">{p.text[lang] ?? p.text.pt}</p>
              <p className="mt-1.5 font-mono text-[11px] text-brand-ink-dim">
                {t("targets")}: {[p.tp1, p.tp2, p.tp3].map((x) => px(x, p.digits)).join(" · ")} · {t("until", { t: hhmm(p.expiresAt) })}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-brand-bg/40 px-3 py-2 text-xs text-brand-ink-dim">{t("none")}</p>
      )}
      {done.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">{t("recent")}</p>
          <ul className="mt-1.5 grid gap-1.5 text-xs">
            {done.map((p) => (
              <li key={p.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-bg/40 px-3 py-1.5">
                <span className="min-w-0 truncate text-brand-ink">
                  {symbolLabel(p.symbol)} · {p.side === 0 ? t("buy") : t("sell")} · {px(p.level, p.digits)}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${chip[p.status] ?? chip.expired}`}>
                  {p.status === "triggered" ? t("triggered", { id: p.signalId ?? "" }) : t(p.status === "cancelled" ? "cancelled" : "expired")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
