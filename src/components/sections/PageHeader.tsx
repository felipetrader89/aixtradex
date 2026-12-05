import { Eyebrow } from "@/components/brand/Eyebrow";
import { HeroCanvas } from "@/components/home/HeroCanvas";

// Topo das páginas internas. 2026-12-05 (Alesson: "deixar cada página impactante como o Como funciona"): fundo de velas
// animado + brilho + grade, título grande e, quando a página manda `facts`, uma faixa de 3-4 números/provas logo abaixo.
export function PageHeader({
  eyebrow,
  title,
  intro,
  facts,
  children,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
  facts?: { value: string; label: string }[];
  children?: React.ReactNode;
}) {
  return (
    <header className="hero-glow page-header relative overflow-hidden border-b border-brand-hairline px-4 pb-10 pt-12 sm:px-6 sm:pb-14 sm:pt-16">
      <div className="hero-glow-layer pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      <HeroCanvas />
      <div className="relative mx-auto flex max-w-5xl flex-col items-center text-center">
        {eyebrow && <Eyebrow className="mb-4 justify-center">{eyebrow}</Eyebrow>}
        <h1 className="text-balance font-display text-[2rem] font-extrabold uppercase leading-[1.04] tracking-tight text-chrome sm:text-5xl lg:text-6xl">{title}</h1>
        {intro && <p className="mx-auto mt-4 max-w-2xl text-pretty text-base leading-relaxed text-brand-ink-dim sm:text-lg">{intro}</p>}
        {facts && facts.length > 0 && (
          <div className={`mt-7 grid w-full max-w-4xl gap-px overflow-hidden rounded-2xl border border-brand-hairline bg-brand-hairline ${facts.length >= 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
            {facts.map((f) => (
              <div key={f.label} className="flex flex-col items-center justify-center bg-brand-surface/95 px-2 py-4 text-center">
                <span className="font-display text-xl font-extrabold text-brand-accent sm:text-3xl">{f.value}</span>
                <span className="mt-1 text-[11px] leading-snug text-brand-ink-dim sm:text-sm">{f.label}</span>
              </div>
            ))}
          </div>
        )}
        {children && <div className="mt-6 flex flex-col gap-3 sm:flex-row">{children}</div>}
      </div>
    </header>
  );
}
