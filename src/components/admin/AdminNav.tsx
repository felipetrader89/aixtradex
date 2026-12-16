"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelIconSvg, type PanelIcon } from "@/components/panel/PanelShell";

// Menu das Configurações (2026-12-03, pedido do Alesson): grade de cartões com ícone + nome + o que tem dentro, no lugar das
// abas que arrastavam pros lados. A bolinha mostra se está tudo certo (verde), falta algo (amarelo) ou deu erro (vermelho).
export type SettingsTab = { href: string; label: string; icon: PanelIcon; desc?: string; dot?: "ok" | "warn" | "bad"; exact?: boolean };

export function SettingsTabs({ tabs }: { tabs: SettingsTab[] }) {
  const pathname = usePathname();
  return (
    <nav className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Configurações">
      {tabs.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex min-h-[5.5rem] flex-col gap-1.5 rounded-2xl border p-3 transition ${
              active
                ? "border-brand-accent bg-brand-accent/15 shadow-[0_0_18px_rgba(51,214,160,0.22)]"
                : "border-brand-hairline bg-brand-surface/90 hover:border-brand-accent/50"
            }`}
          >
            <span className="flex items-center gap-2">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  active ? "bg-brand-accent text-brand-bg" : "bg-brand-accent/15 text-brand-accent"
                }`}
                aria-hidden
              >
                <PanelIconSvg name={tab.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className={`text-sm font-semibold leading-tight ${active ? "text-brand-ink" : "text-brand-ink group-hover:text-brand-ink"}`}>{tab.label}</span>
            </span>
            {tab.desc && <span className="text-[11px] leading-snug text-brand-ink-dim">{tab.desc}</span>}
            {tab.dot && (
              <span
                className={`absolute right-2.5 top-2.5 h-2 w-2 rounded-full ${tab.dot === "ok" ? "bg-brand-accent" : tab.dot === "warn" ? "bg-amber-400" : "bg-red-400"}`}
                title={tab.dot === "ok" ? "Tudo certo" : tab.dot === "warn" ? "Falta configurar" : "Com erro"}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
