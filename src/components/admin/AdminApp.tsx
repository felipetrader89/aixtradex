"use client";

import { useEffect, useState } from "react";

// APP DO ADMIN (2026-12-05, pedido do Alesson): ícone próprio "Ai X Admin" no celular, que abre no Centro de Comando e recebe
// TODOS os avisos (vendas, cadastros, clientes entrando, visitas com a bandeira do país, operações de todas as contas...).
// Service worker com escopo /admin (registro separado do app do cliente = inscrição de aviso separada, scope 'admin' no banco).
// <AdminApp boot /> no layout do admin só registra e renova; o cartão completo fica em Configurações → Sons e avisos.

const FLAG = "aix_admin_push";
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
const reg = () => navigator.serviceWorker.register("/sw.js", { scope: "/admin" });

async function subscribe() {
  const r = await fetch("/api/admin/push", { cache: "no-store" });
  const { key } = (await r.json()) as { key: string | null };
  if (!key) return false;
  const sw = await reg();
  await navigator.serviceWorker.ready.catch(() => null);
  const want = keyBytes(key);
  let sub = await sw.pushManager.getSubscription();
  const same = (a: ArrayBuffer | null | undefined) => !!a && new Uint8Array(a).length === want.length && new Uint8Array(a).every((v, i) => v === want[i]);
  if (sub && !same(sub.options.applicationServerKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  const ok = await fetch("/api/admin/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  if (ok.ok) localStorage.setItem(FLAG, "1");
  return ok.ok;
}

export function AdminApp({ boot = false }: { boot?: boolean }) {
  const [standalone, setStandalone] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  const [on, setOn] = useState(false);
  const [devices, setDevices] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    reg().catch(() => {});
    const onBip = (e: Event) => {
      e.preventDefault();
      deferred = e as BIP;
      setCanInstall(true);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    setTimeout(() => {
      setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      setCanInstall(Boolean(deferred));
      setPerm(supported() ? Notification.permission : "unsupported");
    }, 0);
    // já ligou antes neste aparelho: renova a inscrição (a não ser que tenha desligado)
    let flag: string | null = null;
    try {
      flag = localStorage.getItem(FLAG);
    } catch {}
    if (supported() && Notification.permission === "granted" && flag !== "0") void subscribe().then((ok) => setOn(ok)).catch(() => {});
    if (!boot)
      fetch("/api/admin/push", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { devices?: number }) => setDevices(d.devices ?? 0))
        .catch(() => {});
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, [boot]);

  if (boot) return null;

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const r = await deferred.userChoice.catch(() => ({ outcome: "dismissed" }));
    deferred = null;
    setCanInstall(false);
    setMsg(r.outcome === "accepted" ? "Instalado! Procure o ícone “Ai X Admin” na tela do celular." : "Instalação cancelada.");
  };
  const enable = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== "granted") return setMsg("O aparelho não deu permissão. Libere as notificações do site nas configurações do navegador.");
      const ok = await subscribe();
      setOn(ok);
      if (ok) {
        await fetch("/api/admin/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ test: true }) });
        setDevices((d) => (d ?? 0) + 1);
        setMsg("Avisos ligados neste aparelho. Mandei um aviso de teste.");
      } else setMsg("Não consegui ligar agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };
  const disable = async () => {
    setBusy(true);
    try {
      localStorage.setItem(FLAG, "0");
      const sw = await navigator.serviceWorker.getRegistration("/admin");
      const sub = await sw?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/admin/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setOn(false);
      setMsg("Avisos desligados neste aparelho.");
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    await fetch("/api/admin/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ test: true }) });
    setMsg("Aviso de teste enviado pra todos os aparelhos do admin.");
  };

  const step = "flex items-start gap-3 rounded-xl border border-brand-hairline bg-brand-surface-2/40 p-3";
  const btn = "rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg hover:brightness-110 disabled:opacity-60";
  return (
    <section id="app" className="scroll-mt-24 rounded-2xl border border-amber-300/40 bg-gradient-to-br from-amber-300/10 via-brand-surface to-brand-surface p-4 sm:p-5">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app/admin-192.png" alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-2xl" />
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-chrome">📲 App do admin no celular</h2>
          <p className="text-xs text-brand-ink-dim">
            Ícone próprio “Ai X Admin”, abre no Centro de Comando e avisa tudo: vendas, cadastros, clientes entrando, visitas com a bandeira do país, operações
            de todas as contas, sinais e alertas do sistema. {devices != null && <b className="text-brand-ink">Aparelhos recebendo agora: {devices}.</b>}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 lg:grid-cols-3">
        <div className={step}>
          <span className="text-xl">1️⃣</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-ink">Instalar o app admin</p>
            {standalone ? (
              <p className="text-xs text-brand-accent">✓ Você já está no app admin.</p>
            ) : canInstall ? (
              <button type="button" onClick={install} className={`${btn} mt-2`}>
                Instalar “Ai X Admin”
              </button>
            ) : (
              <p className="text-xs text-brand-ink-dim">
                {ios
                  ? "No iPhone: abra esta página no Safari → botão Compartilhar → “Adicionar à Tela de Início”."
                  : "No Android: abra esta página no Chrome → menu ⋮ → “Instalar app” (ou “Adicionar à tela inicial”)."}
              </p>
            )}
          </div>
        </div>
        <div className={step}>
          <span className="text-xl">2️⃣</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-ink">Ligar os avisos neste aparelho</p>
            {perm === "unsupported" ? (
              <p className="text-xs text-amber-200">Este navegador não recebe avisos. No iPhone, só funciona dentro do app instalado (passo 1).</p>
            ) : on ? (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-brand-accent">● Ligado neste aparelho</span>
                <button type="button" disabled={busy} onClick={disable} className="text-xs text-brand-ink-dim underline hover:text-red-300">
                  desligar
                </button>
              </div>
            ) : (
              <button type="button" disabled={busy} onClick={enable} className={`${btn} mt-2`}>
                {busy ? "Ligando..." : "Ligar avisos"}
              </button>
            )}
          </div>
        </div>
        <div className={step}>
          <span className="text-xl">3️⃣</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-ink">Testar</p>
            <button type="button" onClick={test} className="mt-2 rounded-full border border-brand-accent/50 px-4 py-2 text-xs font-bold text-brand-accent hover:bg-brand-accent/10">
              Mandar aviso de teste
            </button>
          </div>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-brand-ink-dim">
        Som no celular: com o app fechado, o aviso toca o som de notificação do próprio aparelho (no Android dá pra escolher um toque só pro “Ai X Admin” em
        Configurações → Apps → Ai X Admin → Notificações). Com o app aberto, toca o som escolhido abaixo. Quais avisos chegam no celular: lista “📲 Avisos no celular do admin” mais abaixo.
      </p>
      {msg && <p className="mt-2 text-xs font-semibold text-brand-accent">{msg}</p>}
    </section>
  );
}
