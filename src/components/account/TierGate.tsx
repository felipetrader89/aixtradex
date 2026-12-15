import NextLink from "next/link";
import { getTranslations } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { userTier } from "@/lib/entitlements";
import { LIFETIME_PRO_PRICE, TIERS, tierFor } from "@/lib/plans";

// 2026-12-14 PLANOS NOVOS (aprovado pelo Alesson): recurso fora do plano aparece com CADEADO e uma PRÉVIA da tela (desfocada,
// sem clicar) + o plano que libera. Mesa Pro e Price Action = Pro; estratégia de notícias = VIP. A trava de verdade fica no servidor
// (ações e /api/license/check) - isto aqui é a vitrine.
export async function TierGate({ feature, locale, children }: { feature: "mesa" | "pa" | "news"; locale: string; children: React.ReactNode }) {
  const user = await requireCustomer(locale);
  const tier = await userTier(user);
  if (tier && TIERS[tier][feature]) return <>{children}</>;
  const t = await getTranslations("Portal.tierLock");
  const need = tierFor(feature);
  // 2026-12-14: Vitalícia com as ferramentas Pro vencidas (3 meses incluídos) = renovar por US$29/mês, não mudar de plano
  const life = tier === "lifebase";
  const items = t.raw(`items_${feature}`) as string[];
  return (
    <div className="relative">
      <div aria-hidden inert className="pointer-events-none max-h-[78vh] select-none overflow-hidden opacity-50 blur-[3px] [mask-image:linear-gradient(180deg,#000_55%,transparent)]">
        {children}
      </div>
      <div className="absolute inset-x-0 top-6 z-10 flex justify-center px-2 sm:top-16">
        <section className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-amber-300/50 bg-brand-surface/95 p-5 text-center shadow-[0_0_60px_rgba(0,0,0,0.6)] backdrop-blur sm:p-7">
          <div className="pointer-events-none absolute inset-x-0 -top-20 mx-auto h-40 w-2/3 rounded-full bg-amber-300/15 blur-3xl" aria-hidden />
          <span className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-300/10 text-2xl" aria-hidden>
            🔒
          </span>
          <p className="relative mt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">{life ? t("lifeBadge") : t("badge", { plan: t(`plan_${need}`) })}</p>
          <h2 className="relative mt-1.5 font-display text-xl font-extrabold text-brand-ink">{life ? t(`lifeTitle_${feature}`) : t(`title_${feature}`)}</h2>
          <p className="relative mt-1.5 text-sm text-brand-ink-dim">{life ? t("lifeBody", { price: LIFETIME_PRO_PRICE }) : t(`body_${feature}`)}</p>
          <ul className="relative mx-auto mt-4 grid max-w-sm gap-1.5 text-left">
            {items.map((it) => (
              <li key={it} className="flex items-start gap-2 text-sm text-brand-ink">
                <span className="mt-0.5 text-brand-accent">✓</span>
                <span>{it}</span>
              </li>
            ))}
          </ul>
          <NextLink
            href={life ? `/${locale}/account/addons#pro` : `/${locale}/account/plans?f=${feature}`}
            className="relative mt-5 inline-flex rounded-xl bg-amber-300 px-5 py-2.5 text-sm font-extrabold text-brand-bg shadow-[0_0_24px_rgba(252,211,77,0.3)] hover:brightness-110"
          >
            {life ? t("lifeCta", { price: LIFETIME_PRO_PRICE }) : t("cta", { plan: t(`plan_${need}`) })} →
          </NextLink>
        </section>
      </div>
    </div>
  );
}
