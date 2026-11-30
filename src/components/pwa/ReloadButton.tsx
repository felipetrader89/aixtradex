"use client";

import { useState, useSyncExternalStore } from "react";

// Botão de recarregar a página (2026-11-30): o app instalado (computador ou celular) abre sem a barra do navegador,
// então não tem o "recarregar" de sempre. Só aparece quando o painel está aberto como app.
const QUERY = "(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const isApp = () => window.matchMedia(QUERY).matches || (navigator as { standalone?: boolean }).standalone === true;

export function ReloadButton({ label }: { label: string }) {
  const app = useSyncExternalStore(subscribe, isApp, () => false);
  const [spin, setSpin] = useState(false);
  if (!app) return null;
  return (
    <button
      type="button"
      onClick={() => {
        setSpin(true);
        location.reload();
      }}
      title={label}
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-full text-brand-ink-dim transition hover:bg-brand-surface-2 hover:text-brand-accent"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`h-[18px] w-[18px] ${spin ? "reload-spin" : ""}`} aria-hidden>
        <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
      </svg>
    </button>
  );
}
