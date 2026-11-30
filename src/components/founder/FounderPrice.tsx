"use client";

import { useTranslations } from "next-intl";
import { useFounder } from "@/components/founder/useFounder";

// Preço nos cartões de licença: com a oferta de fundador valendo, mostra o preço de fundador com o normal riscado;
// sem oferta, mostra o que veio (children = preço normal).
export function FounderPrice({ plan, regular, period, children }: { plan: "monthly" | "lifetime"; regular: string; period?: string; children: React.ReactNode }) {
  const t = useTranslations("Founder");
  const f = useFounder();
  if (!f?.active) return <>{children}</>;
  const value = plan === "lifetime" ? f.lifetime : f.monthly;
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <span>
        <span className="mr-2 text-lg font-medium text-brand-ink-dim line-through">{regular}</span>
        US${value}
        {period && <span className="text-base font-medium text-brand-ink-dim">{period}</span>}
      </span>
      <span className="rounded-full bg-amber-300/15 px-2.5 py-0.5 font-sans text-[11px] font-bold uppercase tracking-wide text-amber-200">
        🔥 {t(plan === "monthly" ? "badgeMonthly" : "badge")}
      </span>
    </span>
  );
}
