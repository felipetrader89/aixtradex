import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortalHeader } from "@/components/portal/ui";
import { Week1Clock } from "@/components/account/Week1Clock";
import { requireCustomer } from "@/lib/portal";
import { userTier } from "@/lib/entitlements";
import { week1Until } from "@/lib/offers";
import { lifetimeProOf } from "@/lib/lifetime-pro";
import { LIFETIME_PRO_PRICE, partnerSaving, planPrice, PLAN_PRICE_USD, PRO_PRICE_USD, START_PRICE_USD, TIERS, TIER_RANK, TIER_PLAN_KEY, WEEK1_PRICE, type TierKey } from "@/lib/plans";
import { ACCOUNT_MONTHLY_PRICE, ADDON_PRICE } from "@/lib/addons";

// 2026-12-14 PLANOS (aprovados pelo Alesson): o preço só aparece aqui dentro do painel (o site de fora leva pro "Comece grátis").
// Grátis -> Start $29 -> Pro $49 -> VIP $99 -> Vitalícia $499; na 1ª SEMANA do grátis (7 dias da 1ª conexão do robô na demo)
// 1º mês Start $19 / Pro $29 / VIP $69 e Vitalícia $399, com relógio. Os limites vêm de TIERS (lib/plans.ts).
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.plansPage" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const PAID: Exclude<TierKey, "free" | "pass" | "lifebase">[] = ["start", "pro", "vip", "lifetime"];
const REGULAR: Record<(typeof PAID)[number], number> = { start: START_PRICE_USD, pro: PRO_PRICE_USD, vip: PLAN_PRICE_USD.monthly, lifetime: PLAN_PRICE_USD.lifetime };

export default async function PlansPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { f } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.plansPage");
  const [tierRaw, w1, lp] = await Promise.all([userTier(user), week1Until(user.id).catch(() => null), user.isAdmin ? null : lifetimeProOf(user.id).catch(() => null)]);
  const focus = f === "mesa" || f === "pa" || f === "news" ? f : null;
  // Vitalícia sem a mensalidade das ferramentas Pro continua sendo a Vitalícia nos cartões
  const tier = tierRaw === "lifebase" ? "lifetime" : tierRaw;
  const rank = tier ? TIER_RANK[tier] : -1;
  const fmtDate = (d: Date) => d.toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

  const rows = (k: TierKey) => {
    const L = TIERS[k];
    return [
      { ok: true, text: k === "free" ? t("accDemo") : t("accounts", { n: L.accounts }) },
      { ok: true, text: t("slots", { n: L.slots }) },
      { ok: true, text: L.signalsDay < 0 ? t("signalsAll") : k === "free" ? t("signalsFree") : t("signalsDay", { n: L.signalsDay }) },
      { ok: L.mesa, text: t("mesa"), hl: focus === "mesa" },
      { ok: L.pa, text: t("pa"), hl: focus === "pa" },
      { ok: L.news, text: t("news"), hl: focus === "news" },
    ];
  };

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="licenses" title={t("title")} intro={t("intro")} />

      {w1 && (
        <section className="relative overflow-hidden rounded-2xl border border-amber-300/60 bg-gradient-to-r from-amber-300/[0.16] via-brand-surface to-brand-surface p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">⏳ {t("w1Tag")}</p>
              <p className="mt-1 font-display text-lg font-extrabold text-brand-ink">{t("w1Title")}</p>
              <p className="mt-0.5 text-xs text-brand-ink-dim">{t("w1Body")}</p>
            </div>
            <div className="shrink-0 rounded-xl border border-amber-300/40 bg-brand-bg/60 px-4 py-2 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-brand-ink-dim">{t("w1Ends")}</p>
              <Week1Clock until={w1.toISOString()} className="text-xl font-extrabold text-amber-200" />
            </div>
          </div>
        </section>
      )}

      {/* 2026-12-14: Vitalícia - ferramentas Pro (3 meses incluídos, depois US$29/mês) */}
      {lp && lp.until && (
        <section
          id="lifepro"
          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${lp.active ? "border-violet-300/40 bg-violet-300/[0.06]" : "border-amber-300/60 bg-amber-300/[0.08]"}`}
        >
          <div className="min-w-0">
            <p className={`text-[11px] font-bold uppercase tracking-[0.2em] ${lp.active ? "text-violet-200" : "text-amber-300"}`}>♾️ {t("lifeProTag")}</p>
            <p className="mt-1 font-display text-lg font-extrabold text-brand-ink">
              {lp.active ? t("lifeProActive", { date: fmtDate(lp.until) }) : t("lifeProOff", { date: fmtDate(lp.until) })}
            </p>
            <p className="mt-0.5 text-xs text-brand-ink-dim">{t("lifeProBody", { price: lp.price })}</p>
          </div>
          <NextLink
            href={`/${locale}/account/addons#pro`}
            className={`shrink-0 rounded-xl px-5 py-2.5 text-center text-sm font-extrabold text-brand-bg hover:brightness-110 ${lp.active ? "bg-violet-300" : "bg-amber-300"}`}
          >
            {lp.active ? t("lifeProExtend") : t("lifeProRenew", { price: lp.price })} →
          </NextLink>
        </section>
      )}

      {/* plano grátis (onde a maioria começa) */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${tier === "free" ? "border-brand-accent/60 bg-brand-accent/[0.06]" : "border-brand-hairline bg-brand-surface/80"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-base font-extrabold text-brand-ink">🎁 {t("free")}</p>
          {tier === "free" ? (
            <span className="rounded-full bg-brand-accent px-3 py-1 text-[11px] font-bold text-brand-bg">{t("yourPlan")}</span>
          ) : (
            <span className="font-display text-lg font-extrabold text-brand-ink">$0</span>
          )}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand-ink-dim">
          {rows("free")
            .filter((r) => r.ok)
            .map((r) => (
              <li key={r.text}>✓ {r.text}</li>
            ))}
        </ul>
      </section>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PAID.map((k) => {
          const regular = REGULAR[k];
          const price = w1 ? WEEK1_PRICE[k] : regular;
          const mine = tier === k;
          const below = rank >= TIER_RANK[k] && !mine;
          const star = k === "pro";
          const planKey = TIER_PLAN_KEY[k]!;
          return (
            <li
              key={k}
              className={`spot relative flex flex-col rounded-2xl border p-5 ${
                mine
                  ? "border-brand-accent/70 bg-brand-accent/[0.07]"
                  : star
                    ? "border-amber-300/60 bg-brand-surface shadow-[0_0_34px_rgba(252,211,77,0.12)]"
                    : "border-brand-hairline bg-brand-surface/90"
              }`}
            >
              {star && !mine && <span className="absolute -top-2.5 left-5 rounded-full bg-amber-300 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-brand-bg">⭐ {t("popular")}</span>}
              {mine && <span className="absolute -top-2.5 left-5 rounded-full bg-brand-accent px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-brand-bg">{t("yourPlan")}</span>}
              <p className="font-display text-lg font-extrabold text-brand-ink">{t(`name_${k}`)}</p>
              <p className="mt-0.5 text-xs text-brand-ink-dim">{t(`pitch_${k}`)}</p>
              <p className="mt-3 flex items-baseline gap-2">
                {w1 && <span className="text-base font-semibold text-brand-ink-dim line-through">${regular}</span>}
                <span className={`font-display text-4xl font-extrabold ${w1 ? "text-amber-200" : "text-brand-ink"}`}>${price}</span>
                <span className="text-xs text-brand-ink-dim">{k === "lifetime" ? t("once") : t("perMonth")}</span>
              </p>
              {w1 && k !== "lifetime" && <p className="text-[11px] font-semibold text-amber-200">{t("w1FirstMonth", { price: regular })}</p>}
              {k === "lifetime" && <p className="mt-1 text-[11px] font-semibold text-violet-200">♾️ {t("lifeProNote", { price: LIFETIME_PRO_PRICE })}</p>}
              {/* 15/12: preço com corretora parceira em TODOS os planos (planPrice, lib/plans.ts) - só quando sai mais barato */}
              {partnerSaving(k, Boolean(w1)) > 0 && (
                <p className="text-[11px] font-semibold text-brand-accent">
                  🤝 {t("ib", { price: planPrice(k, { partner: true, week1: Boolean(w1) }).price, every: k === "lifetime" ? "" : w1 ? t("ibFirst", { next: planPrice(k, { partner: true, week1: false }).price }) : t("ibEvery") })}
                </p>
              )}
              <ul className="mt-4 flex flex-1 flex-col gap-1.5">
                {rows(k).map((r) => (
                  <li
                    key={r.text}
                    className={`flex items-start gap-2 rounded-md text-sm ${r.ok ? "text-brand-ink" : "text-brand-ink-dim/60 line-through"} ${r.hl && r.ok ? "bg-amber-300/10 px-1.5 py-0.5 font-bold" : ""}`}
                  >
                    <span className={r.ok ? "text-brand-accent" : "text-brand-ink-dim/60"}>{r.ok ? "✓" : "–"}</span>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
              {mine || below ? (
                <span className="mt-5 rounded-xl border border-brand-hairline px-4 py-2.5 text-center text-sm font-semibold text-brand-ink-dim">{mine ? t("current") : t("included")}</span>
              ) : (
                <NextLink
                  href={`/${locale}/payment?plan=${planKey}`}
                  className={`mt-5 rounded-xl px-4 py-2.5 text-center text-sm font-extrabold transition hover:brightness-110 ${star || w1 ? "bg-amber-300 text-brand-bg" : "bg-brand-accent text-brand-bg"}`}
                >
                  {t(tier && tier !== "free" ? "upgrade" : "choose", { plan: t(`name_${k}`) })} →
                </NextLink>
              )}
            </li>
          );
        })}
      </ul>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4 sm:p-5">
        <p className="font-display text-base font-bold text-brand-ink">➕ {t("addonsTitle")}</p>
        <ul className="mt-2 grid gap-1.5 text-sm text-brand-ink sm:grid-cols-2">
          <li>🧩 {t("addonSlot", { price: ADDON_PRICE.slot })}</li>
          <li>💻 {t("addonAccount", { price: ACCOUNT_MONTHLY_PRICE, life: ADDON_PRICE.account })}</li>
        </ul>
        <p className="mt-2 text-xs text-brand-ink-dim">{t("addonsNote")}</p>
      </section>
      <p className="text-center text-[11px] text-brand-ink-dim">{t("footer")}</p>
    </div>
  );
}
