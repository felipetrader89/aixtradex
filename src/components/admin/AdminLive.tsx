"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

// ATUALIZAÇÃO AUTOMÁTICA DO ADMIN (2026-12-04, pedido do Alesson): toda página do admin recarrega os dados sozinha,
// sem recarregar a página inteira (router.refresh = só os dados do servidor; menu, rolagem e o que está aberto ficam).
// - Visitas 10 s; Centro de Comando, Operações, Contas, Sinais e Pedidos 15 s; o resto 30 s.
// - Configurações e Arquivos do robô não atualizam (são formulários e envio de arquivo).
// - Não atualiza com a aba escondida, com o cursor num campo, nem com um campo alterado e ainda não salvo.
// - O botão no topo pausa/retoma (guardado neste navegador).
const KEY = "aix_admin_live";

function secondsFor(path: string): number {
  if (path.startsWith("/admin/settings") || path.startsWith("/admin/files")) return 0;
  if (path.startsWith("/admin/visitors")) return 10;
  if (path === "/admin" || /^\/admin\/(trades|accounts|signals|orders|binance)/.test(path)) return 15;
  return 30;
}

// algum campo com texto digitado e ainda não salvo? (o React deixa o defaultValue igual ao valor nos campos controlados)
function busy() {
  const a = document.activeElement as HTMLElement | null;
  if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return true;
  for (const el of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("main input, main textarea, main select")) {
    if (el instanceof HTMLSelectElement) {
      if ([...el.options].some((o) => o.selected !== o.defaultSelected) && el.options.length > 1 && [...el.options].some((o) => o.defaultSelected)) return true;
    } else if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      if (el.checked !== el.defaultChecked) return true;
    } else if (el.type !== "hidden" && el.type !== "file" && el.value !== el.defaultValue) return true;
  }
  return false;
}

export function AdminLive() {
  const router = useRouter();
  const path = usePathname() ?? "/admin";
  const secs = secondsFor(path);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0); // pisca o ponto a cada atualização
  const last = useRef(0);

  useEffect(() => {
    try {
      const p = localStorage.getItem(KEY) === "off";
      setTimeout(() => setPaused(p), 0);
    } catch {}
  }, []);

  useEffect(() => {
    if (!secs || paused) return;
    last.current = Date.now();
    const id = setInterval(() => {
      if (document.hidden || busy()) return;
      if (Date.now() - last.current < secs * 1000 - 500) return;
      last.current = Date.now();
      router.refresh();
      setTick((t) => t + 1);
    }, 1000);
    // voltou pra aba depois de um tempo: atualiza na hora
    const onVis = () => {
      if (!document.hidden && Date.now() - last.current > secs * 1000 && !busy()) {
        last.current = Date.now();
        router.refresh();
        setTick((t) => t + 1);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [router, secs, paused]);

  if (!secs) return null;
  const toggle = () => {
    const next = !paused;
    setPaused(next);
    try {
      localStorage.setItem(KEY, next ? "off" : "on");
    } catch {}
  };
  return (
    <button
      type="button"
      onClick={toggle}
      title={paused ? "Atualização automática pausada - toque pra ligar" : `Os dados desta página se atualizam sozinhos a cada ${secs} s - toque pra pausar`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        paused ? "border-brand-hairline text-brand-ink-dim" : "border-brand-accent/40 bg-brand-accent/10 text-brand-accent"
      }`}
    >
      <span key={tick} className={`h-2 w-2 rounded-full ${paused ? "bg-brand-ink-dim" : "animate-pulse bg-brand-accent"}`} />
      <span className="hidden sm:inline">{paused ? "Pausado" : `Ao vivo · ${secs}s`}</span>
    </button>
  );
}
