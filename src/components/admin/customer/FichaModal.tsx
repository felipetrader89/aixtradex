"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ToBody } from "@/components/ui/ToBody";

const noSub = () => () => {};

export type FichaTab = { key: string; label: string; icon: string; badge?: string | number | null };

// 16/12 (Alesson): FICHA DO CLIENTE numa janela larga (50-100 px de folga de cada lado, como os cartões da Home), com abas.
// A página de trás não rola com a janela aberta (trava o html e a roda fica dentro da janela). Esc ou o fundo fecham.
// O conteúdo de cada aba vem pronto do servidor; a aba aberta fica no endereço (?tab=) pra voltar nela depois de salvar.
export function FichaModal({
  title,
  subtitle,
  head,
  tabs,
  panels,
  initialTab,
  closeHref,
  flash,
}: {
  title: string;
  subtitle?: string;
  head?: React.ReactNode;
  tabs: FichaTab[];
  panels: Record<string, React.ReactNode>;
  initialTab?: string;
  closeHref: string;
  flash?: React.ReactNode;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab && panels[initialTab] ? initialTab : tabs[0]?.key);
  const close = () => router.push(closeHref, { scroll: false });
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [closeHref, router]);

  const pick = (key: string) => {
    setTab(key);
    body.current?.scrollTo({ top: 0 });
    const url = new URL(window.location.href);
    url.searchParams.set("tab", key);
    url.searchParams.delete("msg");
    window.history.replaceState(null, "", url.pathname + url.search);
  };

  // só depois de montar: o ToBody não desenha nada no servidor (sem isso o React acusa diferença na 1ª carga com ?ficha=)
  const mounted = useSyncExternalStore(noSub, () => true, () => false);
  if (!mounted) return null;
  return (
    <ToBody>
      <div className="fixed inset-0 z-[80] flex items-stretch justify-center p-2 sm:p-6 lg:px-[50px] lg:py-8 2xl:px-[100px]" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" aria-label="Fechar" onClick={close} className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm" />
        <div className="relative flex w-full max-w-[1600px] flex-col overflow-hidden rounded-2xl border border-brand-accent/30 bg-brand-bg shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9),0_0_50px_rgba(51,214,160,0.12)]">
          <div className="flex items-start justify-between gap-3 border-b border-brand-hairline px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {head}
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold text-brand-ink sm:text-xl">{title}</p>
                {subtitle && <p className="truncate text-xs text-brand-ink-dim">{subtitle}</p>}
              </div>
            </div>
            <button type="button" onClick={close} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-brand-hairline text-xl leading-none text-brand-ink hover:border-brand-accent/60" aria-label="Fechar">
              ×
            </button>
          </div>
          {/* abas = grade de quadrados (regra dos menus), nunca fileira que rola de lado */}
          {tabs.length > 1 && (
          <div className="grid grid-cols-4 gap-1.5 border-b border-brand-hairline bg-brand-surface/60 p-2 sm:grid-cols-7 sm:px-6">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => pick(t.key)}
                aria-pressed={tab === t.key}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2 text-[11px] font-semibold transition sm:flex-row sm:gap-2 sm:text-sm ${
                  tab === t.key ? "border-brand-accent bg-brand-accent/15 text-brand-ink" : "border-brand-hairline text-brand-ink-dim hover:border-brand-accent/50 hover:text-brand-ink"
                }`}
              >
                <span aria-hidden="true">{t.icon}</span>
                <span className="truncate">{t.label}</span>
                {t.badge != null && t.badge !== "" && t.badge !== 0 && (
                  <span className="absolute right-1 top-1 rounded-full bg-brand-accent/20 px-1.5 text-[10px] font-bold text-brand-accent sm:static">{t.badge}</span>
                )}
              </button>
            ))}
          </div>
          )}
          <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            {flash}
            {tab ? panels[tab] : null}
          </div>
        </div>
      </div>
    </ToBody>
  );
}
