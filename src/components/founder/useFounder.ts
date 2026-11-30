"use client";

import { useEffect, useState } from "react";

// Estado da oferta de fundador (vem de /api/public/founder). Uma consulta só por página, dividida entre a faixa, os cartões e o checkout.
export type Founder = {
  active: boolean;
  upcoming: boolean;
  startsAt: string;
  endsAt: string;
  seats: number;
  seatsLeft: number;
  monthly: number;
  lifetime: number;
  couponOff: number;
  couponLeft: number;
  clientsOnly: boolean;
};

let shared: Promise<Founder | null> | null = null;
let sharedAt = 0;

function load() {
  if (!shared || Date.now() - sharedAt > 60_000) {
    sharedAt = Date.now();
    shared = fetch("/api/public/founder", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Founder>) : null))
      .catch(() => null);
  }
  return shared;
}

export function useFounder() {
  const [state, setState] = useState<Founder | null>(null);
  useEffect(() => {
    let alive = true;
    const run = () => load().then((s) => alive && setState(s));
    run();
    const id = setInterval(run, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return state;
}

// Relógio que anda a cada segundo (só no navegador).
export function useNow(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

export function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return { d, h: p(h), m: p(m), s: p(sec) };
}
