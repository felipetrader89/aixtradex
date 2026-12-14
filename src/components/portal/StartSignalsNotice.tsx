import NextLink from "next/link";

// 2026-12-10: conta no plano Start não tem o Ai X Signals - convite pra passar pra Mensal
// 2026-12-14 planos novos: todo plano tem sinais com limite por dia (Grátis 1, Start 2, Pro 5) - convite pros planos com mais sinais
export function StartSignalsNotice({ locale, title, body, cta }: { locale: string; title: string; body: string; cta: string }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-sky-400/40 bg-gradient-to-br from-sky-400/15 via-brand-surface to-brand-bg p-5 sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-sky-400/20 blur-3xl" />
      <p className="text-3xl" aria-hidden>
        📡
      </p>
      <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{title}</h2>
      <p className="mt-1 max-w-xl text-sm text-brand-ink-dim">{body}</p>
      <NextLink
        href={`/${locale}/account/plans?from=signals`}
        className="mt-4 inline-flex rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-extrabold text-brand-bg shadow-[0_0_24px_rgba(56,189,248,0.35)] transition hover:brightness-110"
      >
        {cta} →
      </NextLink>
    </section>
  );
}
