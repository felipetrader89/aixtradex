import { getTranslations } from "next-intl/server";
import type { SignalAudit } from "@/lib/signal-audit";

// "Nesta conta" de cada sinal (2026-12-08): entrou (lote e resultado em dinheiro) ou o motivo de não ter entrado.
export async function SignalAuditChip({ a, locale }: { a: SignalAudit | undefined; locale: string }) {
  const t = await getTranslations("Portal.audit");
  if (!a) return null;
  const money = (v: number) =>
    `${v >= 0 ? "+" : "-"}${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(v))}${a.currency ? ` ${a.currency}` : ""}`;
  const lots = (v: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  let tone = "border-brand-hairline bg-brand-bg/40 text-brand-ink-dim";
  let icon = "·";
  let text = "";
  if (a.kind === "open" || a.kind === "closed") {
    const p = a.profit ?? 0;
    tone = a.kind === "open" ? "border-sky-400/40 bg-sky-400/10 text-sky-100" : p > 0 ? "border-brand-accent/40 bg-brand-accent/10 text-brand-ink" : p < 0 ? "border-red-400/40 bg-red-500/10 text-brand-ink" : "border-brand-hairline bg-brand-bg/40 text-brand-ink";
    icon = a.kind === "open" ? "⏱" : "✓";
    const parts = [a.kind === "open" ? t("open") : t("closed")];
    if (a.lots) parts.push(t("lots", { v: lots(a.lots) }));
    if (a.profit != null) parts.push(money(a.profit));
    else if (a.detail) parts.push(a.detail);
    text = parts.join(" · ");
  } else {
    const reason = a.code ? t(`c_${a.code}`, { d: a.detail ?? "" }) : t("c_NOINFO", { d: "" });
    if (a.kind === "wait") {
      tone = "border-amber-300/40 bg-amber-300/10 text-amber-100";
      icon = "⏳";
      text = `${t("waiting")}: ${reason}`;
    } else if (a.kind === "test") {
      tone = "border-amber-300/30 bg-amber-300/5 text-amber-200/90";
      icon = "🧪";
      text = reason;
    } else {
      icon = "—";
      text = `${t("skipped")}: ${reason}${a.expired && a.code !== "LATE" ? ` (${t("expired")})` : ""}`;
    }
  }
  return (
    <p className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${tone}`}>
      <span className="shrink-0 font-bold">{t("here")}</span>
      <span aria-hidden>{icon}</span>
      <span className="min-w-0">{text}</span>
    </p>
  );
}
