"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

// App instalável: registra o service worker e, no painel, oferece "Instalar o app".
//  • Android / Chrome / Edge (inclusive Windows e Mac): o navegador avisa que dá pra instalar → botão Instalar.
//  • iPhone/iPad (Safari): não tem botão automático → mostra como fazer (Compartilhar → Adicionar à Tela de Início).
// Some quando o app já está instalado (abre em janela própria) ou quando a pessoa dispensa (volta depois de 7 dias).

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const DISMISS_KEY = "aix_install_dismissed";
const WAIT_MS = 7 * 86_400_000;

export function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

export function InstallApp() {
  const t = useTranslations("Portal.app");
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    registerServiceWorker();
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    let dismissed = false;
    try {
      dismissed = Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < WAIT_MS;
    } catch {}
    if (dismissed) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as PromptEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const safari = apple && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    const timer = safari
      ? setTimeout(() => {
          setIos(true);
          setShow(true);
        }, 2500)
      : undefined;
    const onInstalled = () => setShow(false);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) clearTimeout(timer);
    };
  }, []);

  function dismiss() {
    setShow(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
  }

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") setShow(false);
    else dismiss();
  }

  if (!show) return null;
  return (
    <div className="animate-slide-down fixed inset-x-3 bottom-3 z-[80] mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-brand-accent/40 bg-brand-surface/95 p-3 shadow-2xl shadow-black/60 backdrop-blur sm:bottom-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-brand-ink">{t("title")}</p>
        <p className="text-xs leading-snug text-brand-ink-dim">{ios ? t("ios") : t("text")}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {!ios && (
          <button type="button" onClick={install} className="rounded-xl bg-brand-accent px-3.5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110">
            {t("install")}
          </button>
        )}
        <button type="button" onClick={dismiss} className="text-[11px] text-brand-ink-dim hover:text-brand-ink">
          {t("later")}
        </button>
      </div>
    </div>
  );
}
