import NextLink from "next/link";
import { and, gte, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db, schema } from "@/lib/db";
import { isTestSignal } from "@/lib/signal-options";
import { TIERS, type TierKey } from "@/lib/plans";

// 2026-12-14 PLANOS NOVOS - gatilhos da 1ª semana no Dashboard (aprovados pelo Alesson):
//  • RESULTADO: a demo do plano grátis fechou o dia no positivo -> "numa conta real de $500 isso seria +$X" -> ligar na real (Start);
//  • SINAIS: "hoje a sala deu N sinais, você recebeu M" pros planos com limite (Grátis 1, Start 2, Pro 5) -> plano com mais sinais.
export async function UpsellCards({
  locale,
  tier,
  login,
  stats,
  userId,
}: {
  userId?: string;
  locale: string;
  tier: TierKey | null;
  login: string | null;
  stats: { balance: number; resultToday: number; currency: string | null } | null;
}) {
  if (!tier || !login) return null;
  const t = await getTranslations("Portal.upsell");
  const plans = `/${locale}/account/plans`;
  const cards: React.ReactNode[] = [];

  // 2026-12-14 VITALÍCIA: ferramentas Pro vencendo (14 dias) ou vencidas -> renovar por US$29/mês
  if (userId && (tier === "lifetime" || tier === "lifebase")) {
    const { lifetimeProOf } = await import("@/lib/lifetime-pro");
    const lp = await lifetimeProOf(userId).catch(() => null);
    if (lp?.until && lp.daysLeft != null && lp.daysLeft <= 14) {
      const { LIFETIME_PRO_PRICE } = await import("@/lib/plans");
      cards.push(
        <NextLink key="life" href={`/${locale}/account/addons#pro`} className="spot group flex items-center gap-3 rounded-2xl border border-violet-300/50 bg-gradient-to-r from-violet-300/[0.14] via-brand-surface to-brand-surface px-4 py-3 transition hover:border-violet-300 sm:gap-4 sm:px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-300/15 text-xl" aria-hidden>♾️</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-violet-200">{t("lifeTag")}</span>
            <span className="block text-sm font-bold leading-snug text-brand-ink">{lp.active ? t("lifeSoon", { n: Math.max(1, lp.daysLeft) }) : t("lifeOff")}</span>
            <span className="hidden text-xs text-brand-ink-dim sm:block">{t("lifeBody")}</span>
          </span>
          <span className="shrink-0 rounded-full bg-violet-300 px-3 py-1.5 text-xs font-extrabold text-brand-bg transition group-hover:translate-x-0.5 sm:px-4">{t("lifeCta", { price: LIFETIME_PRO_PRICE })} →</span>
        </NextLink>
      );
    }
  }

  // resultado do dia na demo grátis
  if (tier === "free" && stats && stats.resultToday > 0) {
    const base = stats.balance - stats.resultToday;
    const pct = base > 0 ? (stats.resultToday / base) * 100 : 0;
    if (pct >= 0.05) {
      const real = (500 * pct) / 100;
      const nf = (v: number, d = 2) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
      cards.push(
        <NextLink key="res" href={`${plans}?from=result`} className="spot group flex items-center gap-3 rounded-2xl border border-brand-accent/50 bg-gradient-to-r from-brand-accent/[0.14] via-brand-surface to-brand-surface px-4 py-3 transition hover:border-brand-accent sm:gap-4 sm:px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-accent/15 text-xl" aria-hidden>📈</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("resTag", { pct: nf(pct) })}</span>
            <span className="block text-sm font-bold leading-snug text-brand-ink">{t("resTitle", { value: `+$${nf(real)}` })}</span>
            <span className="hidden text-xs text-brand-ink-dim sm:block">{t("resBody")}</span>
          </span>
          <span className="shrink-0 rounded-full bg-brand-accent px-3 py-1.5 text-xs font-extrabold text-brand-bg transition group-hover:translate-x-0.5 sm:px-4">{t("resCta")} →</span>
        </NextLink>
      );
    }
  }

  // sinais do dia x limite do plano
  const cap = TIERS[tier].signalsDay;
  if (cap >= 0) {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    const rows = await db()
      .select({ method: schema.signals.method, market: schema.signals.market })
      .from(schema.signals)
      .where(and(gte(schema.signals.createdAt, day), sql`${schema.signals.status} <> 'cancelled'`));
    const total = rows.filter((s) => !isTestSignal(s)).length;
    const { allowedSignalIds } = await import("@/lib/signals");
    const got = Math.min(cap, (await allowedSignalIds(login).catch(() => null))?.size ?? 0);
    if (total > got) {
      cards.push(
        <NextLink key="sig" href={`${plans}?from=signals`} className="spot group flex items-center gap-3 rounded-2xl border border-sky-300/40 bg-gradient-to-r from-sky-300/[0.12] via-brand-surface to-brand-surface px-4 py-3 transition hover:border-sky-300/70 sm:gap-4 sm:px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-300/15 text-xl" aria-hidden>📡</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">{t("sigTag")}</span>
            <span className="block text-sm font-bold leading-snug text-brand-ink">{t("sigTitle", { total, got })}</span>
            <span className="hidden text-xs text-brand-ink-dim sm:block">{t(tier === "pro" ? "sigBodyPro" : tier === "lifebase" ? "sigBodyLife" : "sigBody")}</span>
          </span>
          <span className="shrink-0 rounded-full bg-sky-300 px-3 py-1.5 text-xs font-extrabold text-brand-bg transition group-hover:translate-x-0.5 sm:px-4">{t("sigCta")} →</span>
        </NextLink>
      );
    }
  }
  if (!cards.length) return null;
  return <div className="flex flex-col gap-2.5">{cards}</div>;
}
