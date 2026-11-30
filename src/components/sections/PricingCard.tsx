import { GlowCard } from "@/components/brand/GlowCard";
import { FounderPrice } from "@/components/founder/FounderPrice";

export function PricingCard({
  label,
  price,
  period,
  originalPrice,
  badge,
  note,
  discountNote,
  className = "",
  plan,
}: {
  label: string;
  price: string;
  period: string;
  originalPrice?: string;
  badge?: string;
  note?: string;
  discountNote?: string;
  className?: string;
  plan?: "monthly" | "lifetime";
}) {
  return (
    <GlowCard
      className={`relative flex flex-1 flex-col items-center gap-2 overflow-hidden text-center ${className}`}
    >
      {badge && (
        <span className="absolute right-[-38px] top-[18px] w-[150px] rotate-45 bg-brand-accent py-1 text-center text-xs font-bold text-brand-bg">
          {badge}
        </span>
      )}
      <p className="font-display text-lg font-bold text-brand-accent">{label}</p>
      <p className="font-display text-3xl font-extrabold text-chrome">
        {plan ? (
          <FounderPrice plan={plan} regular={originalPrice ?? price} period={period}>
            {originalPrice && <span className="mr-2 text-lg font-medium text-brand-ink-dim line-through">{originalPrice}</span>}
            {price}
            <span className="text-base font-medium text-brand-ink-dim">{period}</span>
          </FounderPrice>
        ) : (
          <>
            {originalPrice && (
              <span className="mr-2 text-lg font-medium text-brand-ink-dim line-through">
                {originalPrice}
              </span>
            )}
            {price}
            <span className="text-base font-medium text-brand-ink-dim">{period}</span>
          </>
        )}
      </p>
      {note && <p className="text-xs text-brand-ink-dim">{note}</p>}
      {discountNote && (
        <p className="rounded-full bg-brand-accent/10 px-3 py-1 text-xs font-semibold text-brand-accent">
          {discountNote}
        </p>
      )}
    </GlowCard>
  );
}
