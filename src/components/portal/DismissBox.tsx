"use client";

import { useState, useSyncExternalStore } from "react";

const noSub = () => () => {};
const read = (id: string) => {
  try {
    return localStorage.getItem(`aix_dismiss_${id}`) === "1";
  } catch {
    return false;
  }
};

// Aviso que o cliente pode fechar (fica fechado neste aparelho). Só aparece depois de montar, pra não piscar.
export function DismissBox({ id, closeLabel, children }: { id: string; closeLabel: string; children: React.ReactNode }) {
  const stored = useSyncExternalStore(noSub, () => read(id), () => true);
  const [closed, setClosed] = useState(false);
  if (stored || closed) return null;
  return (
    <section className="relative rounded-2xl border border-brand-accent/40 bg-gradient-to-br from-brand-accent/10 to-brand-surface p-5 pr-12">
      <button
        type="button"
        aria-label={closeLabel}
        title={closeLabel}
        onClick={() => {
          setClosed(true);
          try {
            localStorage.setItem(`aix_dismiss_${id}`, "1");
          } catch {}
        }}
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg border border-brand-hairline text-lg leading-none text-brand-ink-dim hover:text-brand-ink"
      >
        ×
      </button>
      {children}
    </section>
  );
}
