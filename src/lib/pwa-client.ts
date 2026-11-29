// Estado do app instalável no navegador (só no cliente). Compartilhado pelo aviso de instalação e pelo botão
// "Instalar app" do topo do painel. Cada aparelho tem o seu: instalar no celular não muda nada no notebook.

export type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export type Stage = "offer" | "installing" | "shortcut" | "done";
export type Browser = "ios" | "android" | "chrome" | "edge" | "safari-mac" | "firefox" | "other";
export type PwaState = {
  ready: boolean; // já leu o aparelho (evita piscar no servidor)
  standalone: boolean; // aberto dentro do app
  installed: boolean; // o app já está instalado neste aparelho
  canPrompt: boolean; // o navegador deixa instalar com um clique
  browser: Browser;
  panel: boolean; // aviso aberto
  stage: Stage;
  tried: boolean; // já tentou abrir o app
};

const DISMISS_KEY = "aix_install_dismissed";
const WAIT_MS = 86_400_000; // "Agora não" esconde o aviso por 1 dia (o botão do topo continua)
export const START = "/account";

let deferred: PromptEvent | null = null;
let state: PwaState = { ready: false, standalone: false, installed: false, canPrompt: false, browser: "other", panel: false, stage: "offer", tried: false };
const subs = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};

export const pwaStore = {
  subscribe(f: () => void) {
    subs.add(f);
    return () => subs.delete(f);
  },
  get: () => state,
  server: () => state,
};

function detect(): Browser {
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  if (apple) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Edg\//.test(ua)) return "edge";
  if (/Chrome\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua) && ua.includes("Macintosh")) return "safari-mac";
  return "other";
}

const dismissedRecently = () => {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < WAIT_MS;
  } catch {
    return false;
  }
};

let started = false;
export function initPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const browser = detect();
  set({ ready: true, standalone, browser });
  if (standalone) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    set({ canPrompt: true, installed: false, panel: state.panel || !dismissedRecently() });
  });
  window.addEventListener("appinstalled", () => set({ installed: true }));
  // o app já está instalado neste aparelho? (Chrome/Edge, pelo manifest)
  const nav = navigator as { getInstalledRelatedApps?: () => Promise<unknown[]> };
  nav.getInstalledRelatedApps?.().then((apps) => apps.length && set({ installed: true })).catch(() => {});
  // iPhone/iPad: não existe instalação automática - o aviso mostra como fazer
  if (browser === "ios" && !dismissedRecently()) setTimeout(() => set({ panel: true }), 2500);
}

export function openPanel() {
  set({ panel: true, stage: "offer" });
}
export function closePanel(remember: boolean) {
  set({ panel: false });
  if (remember)
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
}

export async function startInstall() {
  if (!deferred) return;
  const ev = deferred;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  deferred = null;
  set({ canPrompt: false });
  if (outcome !== "accepted") {
    set({ panel: false }); // cancelou a janela do navegador: some só por agora (o botão do topo continua)
    return;
  }
  set({ stage: "installing" });
  const t0 = Date.now();
  await new Promise<void>((resolve) => {
    const tick = setInterval(() => {
      if (state.installed || Date.now() - t0 > 20_000) {
        clearInterval(tick);
        resolve();
      }
    }, 300);
  });
  set({ stage: "shortcut", installed: true });
  await new Promise((r) => setTimeout(r, 1800));
  set({ stage: "done" });
}

export function openApp() {
  set({ tried: true });
  const url = `${location.origin}${START}`;
  if (state.browser === "android") {
    // Android: o app instalado atende os endereços do site - pede pro sistema abrir (cai no app, não numa aba)
    location.href = `intent://${location.host}${START}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    return;
  }
  window.open(url, "_blank", "noopener");
}
