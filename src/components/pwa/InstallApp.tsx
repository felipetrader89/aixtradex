"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { closePanel, initPwa, openApp, openPanel, pwaStore, startInstall } from "@/lib/pwa-client";

// App instalável (estado em src/lib/pwa-client.ts, um por aparelho):
//  • aviso flutuante: Instalar → Instalando... → Criando o atalho... → Pronto! [Abrir o app]
//  • botão "Instalar app" no topo do painel (InstallButton): sempre à mão, mesmo depois de fechar o aviso
//  • navegador sem instalação com um clique (iPhone, Safari no Mac, Firefox, Chrome que parou de oferecer): mostra como fazer nele

export function InstallApp() {
  const t = useTranslations("Portal.app");
  const s = useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.server);
  useEffect(() => initPwa(), []);

  if (!s.ready || s.standalone || !s.panel) return null;
  const phone = s.browser === "android" || s.browser === "ios";
  const manual = !s.canPrompt && s.stage === "offer";
  const pct = s.stage === "installing" ? 45 : s.stage === "shortcut" ? 85 : s.stage === "done" ? 100 : 0;
  const title =
    s.stage === "offer"
      ? s.installed && !s.canPrompt
        ? t("alreadyTitle")
        : t("title")
      : s.stage === "installing"
        ? t("installing")
        : s.stage === "shortcut"
          ? t(phone ? "shortcutPhone" : "shortcutPc")
          : t("doneTitle");
  const text =
    s.stage === "offer"
      ? s.installed && !s.canPrompt
        ? t(phone ? "alreadyPhone" : "alreadyPc")
        : manual
          ? t(`how.${s.browser}`)
          : t("text")
      : s.stage === "done"
        ? t(s.tried ? (phone ? "doneHintPhone" : "doneHintPc") : phone ? "doneTextPhone" : "doneTextPc")
        : t("wait");

  return (
    <div className="animate-slide-down fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-lg rounded-2xl border border-brand-accent/40 bg-brand-surface/95 p-3 shadow-2xl shadow-black/60 backdrop-blur sm:bottom-5">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app/app-icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-brand-ink">{title}</p>
          <p className="text-xs leading-snug text-brand-ink-dim">{text}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {s.stage === "offer" && s.canPrompt && (
            <button type="button" onClick={() => void startInstall()} className="rounded-xl bg-brand-accent px-3.5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110">
              {t("install")}
            </button>
          )}
          {(s.stage === "done" || (s.stage === "offer" && s.installed && !s.canPrompt)) && (
            <button type="button" onClick={openApp} className="rounded-xl bg-brand-accent px-3.5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110">
              {t("open")}
            </button>
          )}
          {(s.stage === "offer" || s.stage === "done") && (
            <button type="button" onClick={() => closePanel(s.stage === "offer" && !s.installed)} className="text-[11px] text-brand-ink-dim hover:text-brand-ink">
              {s.stage === "done" || s.installed ? t("close") : t("later")}
            </button>
          )}
          {(s.stage === "installing" || s.stage === "shortcut") && <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" aria-hidden />}
        </div>
      </div>
      {s.stage !== "offer" && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-brand-hairline">
          <div className="h-full rounded-full bg-brand-accent transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

// Botão do topo do painel: some dentro do app; mostra "Instalar app" (ou "Abrir o app" quando já está instalado neste aparelho).
export function InstallButton() {
  const t = useTranslations("Portal.app");
  const s = useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.server);
  useEffect(() => initPwa(), []);
  if (!s.ready || s.standalone) return null;
  return (
    <button
      type="button"
      onClick={openPanel}
      title={s.installed ? t("open") : t("installShort")}
      className="flex items-center gap-1 rounded-full border border-brand-accent/40 px-2.5 py-1 text-xs font-semibold text-brand-accent transition hover:bg-brand-accent/10"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
      </svg>
      <span className="hidden sm:inline lg:hidden min-[1536px]:inline">{s.installed ? t("open") : t("installShort")}</span>
    </button>
  );
}
