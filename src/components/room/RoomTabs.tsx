"use client";

import NextLink from "next/link";
import { PANEL_SLOT_COOKIE, saveChoice, slotFromRoomKey } from "@/lib/ui-prefs";

// Quadrados da Sala de Operações (Todas / Estratégia N / Ai X Signals). A escolha fica salva no MESMO cookie do cartão do
// Dashboard: escolheu Sinais aqui, o Dashboard também abre em Sinais (e vice-versa). 2026-12-03, pedido do Alesson.
export function RoomTabs({
  tabs,
  active,
  base,
  label,
}: {
  tabs: { key: string; label: string; icon: string }[];
  active: string;
  base: string;
  label: string;
}) {
  return (
    <nav className="mb-4 grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6" aria-label={label}>
      {tabs.map((x) => {
        const on = active === x.key;
        return (
          <NextLink
            key={x.key}
            href={`${base}${x.key === "all" ? "" : `?sala=${x.key}`}`}
            scroll={false}
            onClick={() => saveChoice(PANEL_SLOT_COOKIE, String(slotFromRoomKey(x.key)))}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center transition ${
              on
                ? x.key === "sig"
                  ? "border-sky-400 bg-sky-400/15 text-brand-ink shadow-[0_0_16px_rgba(56,189,248,0.25)]"
                  : "border-brand-accent bg-brand-accent/15 text-brand-ink shadow-[0_0_16px_rgba(51,214,160,0.25)]"
                : "border-brand-hairline bg-brand-surface text-brand-ink-dim hover:text-brand-ink"
            }`}
          >
            <span className="text-lg leading-none" aria-hidden>
              {x.icon}
            </span>
            <span className="line-clamp-2 break-words text-[11px] font-semibold leading-tight">{typeof x.label === "string" ? x.label.replace(/\//g, "/" + String.fromCharCode(8203)) : x.label}</span>
          </NextLink>
        );
      })}
    </nav>
  );
}
