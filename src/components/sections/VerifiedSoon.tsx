import { IconVerified } from "@/components/brand/icons";
import { Link } from "@/i18n/navigation";

// Faixa de resultados verificados. 2026-12-06: virou o convite pro Ai X BOOK (/book) - resultados enviados pelo robô
// (antes "Myfxbook em breve"). Com href, o cartão inteiro leva pra lá.
export function VerifiedSoon({ badge, title, body, href, cta }: { badge: string; title: string; body: string; href?: string; cta?: string }) {
  const inner = (
    <>
      <IconVerified className="h-10 w-10 shrink-0 text-brand-accent" />
      <div className="flex-1">
        <span className="inline-block rounded-full border border-brand-accent/40 bg-brand-accent/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-brand-accent">
          {badge}
        </span>
        <p className="mt-2 font-display text-lg font-bold text-brand-ink">{title}</p>
        <p className="mt-1 text-sm leading-relaxed text-brand-ink-dim">{body}</p>
        {cta && <p className="mt-2 text-sm font-semibold text-brand-accent">{cta} →</p>}
      </div>
    </>
  );
  const cls = "glow-border flex flex-col items-start gap-4 rounded-2xl bg-gradient-to-br from-brand-surface to-brand-surface-2 p-6 sm:flex-row sm:items-center";
  return href ? (
    <Link href={href} className={`${cls} transition hover:border-brand-accent/60`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
