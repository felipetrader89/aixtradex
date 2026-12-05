"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Rastreador de visitas do próprio site (sem Google Analytics nem serviço externo): avisa cada página aberta e, a cada
// 30 s com a aba à vista, que a pessoa continua aqui (é assim que o admin vê quem está online agora).
// O id do navegador é aleatório e fica só no próprio navegador.
const KEY = "aix_vid";

function visitorId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function send(path: string, heartbeat: boolean) {
  const v = visitorId();
  if (!v) return;
  // 2026-12-05: link de indicação (?ref=) e origem da campanha (?utm_source= / ?utm_campaign=) vão junto na página aberta
  let a: string | null = null, us: string | null = null, uc: string | null = null;
  if (!heartbeat) {
    try {
      const q = new URLSearchParams(location.search);
      a = q.get("ref");
      us = q.get("utm_source");
      uc = q.get("utm_campaign");
    } catch {}
  }
  const body = JSON.stringify({ v, p: path, r: heartbeat ? null : document.referrer || null, l: navigator.language, hb: heartbeat ? 1 : 0, a, us, uc });
  try {
    if (!heartbeat && navigator.sendBeacon) navigator.sendBeacon("/api/visit", new Blob([body], { type: "text/plain" }));
    else void fetch("/api/visit", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } });
  } catch {}
}

export function VisitTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    send(pathname, false);
    const id = setInterval(() => {
      if (!document.hidden) send(pathname, true);
    }, 30_000);
    const onVisible = () => !document.hidden && send(pathname, true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);
  return null;
}
