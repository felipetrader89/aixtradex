"use client";

import { Children, useState } from "react";

// Lista de sinais com os primeiros N e o botão "Mostrar mais" (2026-12-05, pedido do Alesson: a lista deixava a página
// enorme e a configuração do Connector ficava lá no fundo).
export function SignalList({ first, more, children }: { first: number; more: string; children: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const items = Children.toArray(children);
  return (
    <>
      <ul className="grid gap-3 lg:grid-cols-2">{all ? items : items.slice(0, first)}</ul>
      {!all && items.length > first && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mx-auto rounded-full border border-brand-accent/50 px-5 py-2 text-sm font-semibold text-brand-accent hover:bg-brand-accent/10"
        >
          {more} ↓
        </button>
      )}
    </>
  );
}
