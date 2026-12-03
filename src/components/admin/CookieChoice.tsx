"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

// Escolha que fica salva (cookie lido no servidor) e recarrega os dados da página - filtro Contas reais/demo/tudo e os
// períodos dos gráficos do Centro de Comando (2026-12-03).
function saveCookie(name: string, v: string) {
  document.cookie = `${name}=${v}; path=/; max-age=31536000; samesite=lax`;
}

export function CookieChoice({ name, value, options, size = "sm" }: { name: string; value: string; options: { v: string; label: string }[]; size?: "sm" | "md" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (v: string) => {
    saveCookie(name, v);
    start(() => router.refresh());
  };
  return (
    <div className={`inline-flex flex-wrap gap-1 rounded-xl border border-brand-hairline bg-brand-bg/50 p-1 ${pending ? "opacity-60" : ""}`} role="group">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => pick(o.v)}
          aria-pressed={value === o.v}
          className={`rounded-lg font-semibold transition ${size === "md" ? "px-3.5 py-1.5 text-sm" : "px-2.5 py-1 text-xs"} ${
            value === o.v ? "bg-brand-accent text-brand-bg" : "text-brand-ink-dim hover:text-brand-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
