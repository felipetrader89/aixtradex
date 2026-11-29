"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

// App instalável: registra o service worker e, no painel, oferece "Instalar o app" com o passo a passo na tela:
//   Instalar → Instalando... (até o navegador avisar que terminou) → Criando o atalho... → Pronto! [Abrir o app]
//  • Android / Chrome / Edge (Windows, Mac, Linux, ChromeOS): o navegador avisa que dá pra instalar → botão Instalar.
//  • iPhone/iPad (Safari): não tem instalação automática → mostra como fazer (Compartilhar → Adicionar à Tela de Início).
// "Abrir o app": no Android tenta abrir o app instalado; no computador abre a janela do app. Se o navegador não deixar,
// o aviso explica onde está o ícone. Some quando já está dentro do app ou quando a pessoa dispensa (volta em 7 dias).

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Stage = "offer" | "installing" | "shortcut" | "done";
const DISMISS_KEY = "aix_install_dismissed";
const WAIT_MS = 7 * 86_400_000;
const START = "/account";

export function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

export function InstallApp() {
  const t = useTranslations("Portal.app");
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [android, setAndroid] = useState(false);
  const [show, setShow] = useState(false);
  const [stage, setStage] = useState<Stage>("offer");
  const [tried, setTried] = useState(false);
  const installed = useRef(false);

  useEffect(() => {
    registerServiceWorker();
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    let dismissed = false;
    try {
      dismissed = Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < WAIT_MS;
    } catch {}
    const ua = navigator.userAgent;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as PromptEvent);
      if (!dismissed) setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const onInstalled = () => {
      installed.current = true;
    };
    window.addEventListener("appinstalled", onInstalled);
    const apple = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const safari = apple && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    const timer = setTimeout(() => {
      setAndroid(/Android/.test(ua));
      if (safari && !dismissed) {
        setIos(true);
        setShow(true);
      }
    }, safari ? 2500 : 0);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      clearTimeout(timer);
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
    if (outcome !== "accepted") {
      dismiss();
      return;
    }
    setStage("installing");
    // espera o navegador avisar que instalou (no Android leva alguns segundos); no máximo 20 s
    const started = Date.now();
    await new Promise<void>((resolve) => {
      const tick = setInterval(() => {
        if (installed.current || Date.now() - started > 20_000) {
          clearInterval(tick);
          resolve();
        }
      }, 300);
    });
    setStage("shortcut");
    await new Promise((r) => setTimeout(r, 1800));
    setStage("done");
  }

  function openApp() {
    setTried(true);
    const url = `${location.origin}${START}`;
    if (android) {
      // Android: o app instalado atende os endereços do site - pede pro sistema abrir (cai no app, não numa aba)
      location.href = `intent://${location.host}${START}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(url)};end`;
      return;
    }
    // computador: abre a janela do app (Chrome/Edge já costumam abrir sozinhos depois de instalar)
    window.open(url, "_blank", "noopener");
  }

  if (!show) return null;
  const pct = stage === "installing" ? 45 : stage === "shortcut" ? 85 : stage === "done" ? 100 : 0;
  return (
    <div className="animate-slide-down fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-lg rounded-2xl border border-brand-accent/40 bg-brand-surface/95 p-3 shadow-2xl shadow-black/60 backdrop-blur sm:bottom-5">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-brand-ink">
            {stage === "offer" ? t("title") : stage === "installing" ? t("installing") : stage === "shortcut" ? t(android ? "shortcutPhone" : "shortcutPc") : t("doneTitle")}
          </p>
          <p className="text-xs leading-snug text-brand-ink-dim">
            {stage === "offer" ? (ios ? t("ios") : t("text")) : stage === "done" ? t(tried ? (android ? "doneHintPhone" : "doneHintPc") : android ? "doneTextPhone" : "doneTextPc") : t("wait")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {stage === "offer" && !ios && (
            <button type="button" onClick={install} className="rounded-xl bg-brand-accent px-3.5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110">
              {t("install")}
            </button>
          )}
          {stage === "done" && (
            <button type="button" onClick={openApp} className="rounded-xl bg-brand-accent px-3.5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110">
              {t("open")}
            </button>
          )}
          {(stage === "offer" || stage === "done") && (
            <button type="button" onClick={stage === "done" ? () => setShow(false) : dismiss} className="text-[11px] text-brand-ink-dim hover:text-brand-ink">
              {stage === "done" ? t("close") : t("later")}
            </button>
          )}
          {(stage === "installing" || stage === "shortcut") && (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" aria-hidden />
          )}
        </div>
      </div>
      {stage !== "offer" && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-brand-hairline">
          <div className="h-full rounded-full bg-brand-accent transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}
