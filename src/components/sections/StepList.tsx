export type Step = { title: string; body: string };

// Lista numerada de etapas (01, 02...) em cartões, com linha guia no desktop.
export function StepList({ steps, columns = 2 }: { steps: Step[]; columns?: 2 | 4 }) {
  const grid = columns === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2";
  return (
    <ol className={`grid gap-2.5 sm:gap-4 ${columns === 4 ? "grid-cols-2" : "grid-cols-1"} ${grid}`}>
      {steps.map((step, i) => (
        <li
          key={step.title}
          className={`glow-border hover-card flex rounded-2xl bg-brand-surface sm:gap-4 sm:p-6 ${columns === 4 ? "flex-col gap-1.5 p-3 sm:flex-row" : "gap-4 p-4"}`}
        >
          <span
            aria-hidden="true"
            className="font-display text-2xl font-extrabold leading-none text-brand-accent"
          >
            {String(i + 1).padStart(2, "0")}
          </span>
          <div>
            <h3 className={`font-bold text-brand-ink sm:text-base ${columns === 4 ? "text-sm leading-tight" : "text-base"}`}>{step.title}</h3>
            <p className={`mt-1.5 text-brand-ink-dim sm:text-sm sm:leading-relaxed ${columns === 4 ? "text-[12px] leading-snug" : "text-sm leading-relaxed"}`}>{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
