"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// 2026-12-05 (pedido do Alesson): busca que puxa os dados ENQUANTO digita, sem precisar de Enter.
// Troca o ?q= da página (mantém os outros filtros) 300 ms depois da última tecla; a página monta de novo no servidor.
export function LiveSearch({ placeholder, className = "", param = "q", initial = "" }: { placeholder: string; className?: string; param?: string; initial?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [value, setValue] = useState(initial);
  const [pending, start] = useTransition();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const next = new URLSearchParams(sp.toString());
      const v = value.trim();
      if ((next.get(param) ?? "") === v) return;
      if (v) next.set(param, v);
      else next.delete(param);
      const qs = next.toString();
      start(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className={`relative min-w-0 ${className}`}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm opacity-70" aria-hidden>
        🔍
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        className="w-full rounded-xl border border-brand-hairline bg-brand-bg/60 py-2 pl-9 pr-9 text-sm text-brand-ink outline-none transition placeholder:text-brand-ink-dim focus:border-brand-accent/60 focus:ring-2 focus:ring-brand-accent/20"
      />
      {pending && <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-brand-accent/30 border-t-brand-accent" aria-hidden />}
    </div>
  );
}
