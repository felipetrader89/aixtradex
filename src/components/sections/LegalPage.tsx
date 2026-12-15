import { PageHeader } from "@/components/sections/PageHeader";
import { Link } from "@/i18n/navigation";
import {
  LEGAL,
  LEGAL_HREF,
  LEGAL_KEYS,
  LEGAL_UI,
  LEGAL_UPDATED_ISO,
  type LegalKey,
  type LegalLocale,
} from "@/content/legal";

const asLegalLocale = (locale: string): LegalLocale => (locale === "pt" || locale === "es" ? locale : "en");

// Termos de uso, Política de privacidade e Aviso de risco: mesmo layout, texto vem de src/content/legal.ts.
// 15/12 (Alesson: no computador parecia versão de celular): no computador o índice do documento fica fixo à esquerda e o texto
// ocupa o resto (linha confortável de ler); no celular é uma coluna só, como antes.
export function LegalPage({ locale, doc: key }: { locale: string; doc: LegalKey }) {
  const loc = asLegalLocale(locale);
  const doc = LEGAL[loc][key];
  const ui = LEGAL_UI[loc];
  const anchor = (i: number) => `s${i + 1}`;
  return (
    <>
      <PageHeader eyebrow={doc.eyebrow} title={doc.title} intro={doc.intro} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-2xl border border-brand-hairline bg-brand-surface/70 p-5">
            <p className="text-xs text-brand-ink-dim">
              {ui.updated} <time dateTime={LEGAL_UPDATED_ISO}>{ui.date}</time>
            </p>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{ui.toc}</p>
            <ol className="mt-3 space-y-1.5 text-sm">
              {doc.sections.map((s, i) => (
                <li key={s.h}>
                  <a href={`#${anchor(i)}`} className="block rounded-lg px-2 py-1 leading-snug text-brand-ink-dim transition-colors hover:bg-brand-accent/10 hover:text-brand-accent">
                    {s.h}
                  </a>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-brand-accent">{ui.others}</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {LEGAL_KEYS.filter((k) => k !== key).map((k) => (
                <li key={k}>
                  <Link href={LEGAL_HREF[k]} className="block rounded-lg px-2 py-1 text-brand-ink-dim transition-colors hover:bg-brand-accent/10 hover:text-brand-accent">
                    {LEGAL[loc][k].title} →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <div className="min-w-0">
          <p className="mb-10 text-xs text-brand-ink-dim lg:hidden">
            {ui.updated} <time dateTime={LEGAL_UPDATED_ISO}>{ui.date}</time>
          </p>
          <div className="space-y-9">
            {doc.sections.map((s, i) => (
              <section key={s.h} id={anchor(i)} className="scroll-mt-24">
                <h2 className="mb-3 font-display text-lg font-bold text-chrome lg:text-xl">{s.h}</h2>
                <div className="space-y-3">
                  {s.p.map((para, j) => (
                    <p key={j} className="leading-relaxed text-brand-ink-dim lg:text-[17px]">
                      {para}
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="mt-12 border-t border-brand-hairline pt-6 text-sm text-brand-ink-dim">{ui.contact}</p>
          <nav aria-label={ui.others} className="mt-4 flex flex-wrap items-center gap-2 text-sm lg:hidden">
            <span className="text-brand-ink-dim">{ui.others}:</span>
            {LEGAL_KEYS.filter((k) => k !== key).map((k) => (
              <Link
                key={k}
                href={LEGAL_HREF[k]}
                className="rounded-full border border-brand-hairline px-3.5 py-1.5 text-brand-ink-dim transition-colors hover:border-brand-accent hover:text-brand-accent"
              >
                {LEGAL[loc][k].title}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </>
  );
}
