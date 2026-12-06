"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

// Abertura do app instalado (2026-11-29). Só aparece dentro do app (display-mode: standalone, regra no globals.css),
// a cada carregamento completo: abrir o app, puxar pra atualizar, trocar o idioma.
// O ícone chega em 16 pedaços que se montam, o nome "Ai X TradeX" sobe letra por letra e a tela some sozinha.
// É só CSS: começa a animar já no primeiro desenho da página, antes do JavaScript carregar.

const GRID = 4;
const PIECES = Array.from({ length: GRID * GRID }, (_, i) => {
  const r = Math.floor(i / GRID);
  const c = i % GRID;
  // espalha os pedaços em volta (posições fixas, sem sorteio na tela)
  const a = ((i * 137.5) % 360) * (Math.PI / 180);
  const d = 90 + ((i * 53) % 70);
  return { r, c, x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d), rot: ((i * 71) % 180) - 90, delay: 60 + ((i * 37) % 9) * 45 };
});
const NAME = ["A", "i", " ", "X", " ", "T", "r", "a", "d", "e", "X"];

// Ícone se montando em 16 pedaços + brilho e anel verde. Usado na abertura do app e no topo da Home do site (2026-11-29).
export function AssembleIcon({ size = 112, delay = 0 }: { size?: number; delay?: number }) {
  return (
    <div className="app-splash-icon" style={{ width: size, height: size, "--r": `${Math.round(size * 0.23)}px` } as React.CSSProperties}>
      {PIECES.map((p, i) => (
        <span
          key={i}
          className="app-splash-piece"
          style={
            {
              left: `${p.c * 25}%`,
              top: `${p.r * 25}%`,
              backgroundPosition: `${(p.c / (GRID - 1)) * 100}% ${(p.r / (GRID - 1)) * 100}%`,
              "--x": `${Math.round((p.x * size) / 112)}px`,
              "--y": `${Math.round((p.y * size) / 112)}px`,
              "--rot": `${p.rot}deg`,
              animationDelay: `${delay + p.delay}ms`,
            } as React.CSSProperties
          }
        />
      ))}
      <span className="app-splash-shine" style={delay ? { animationDelay: `${delay + 950}ms, ${delay + 1000}ms` } : undefined} />
    </div>
  );
}

// Nome "Ai X TradeX" subindo letra por letra (o primeiro X na cor de destaque).
export function AssembleName({ className, delay = 900 }: { className?: string; delay?: number }) {
  return (
    <p className={className}>
      {NAME.map((ch, i) => (
        <span key={i} className={ch === "X" && i === 3 ? "text-brand-accent" : undefined} style={{ animationDelay: `${delay + i * 45}ms` }}>
          {ch === " " ? " " : ch}
        </span>
      ))}
    </p>
  );
}

// 2026-12-06 ABERTURA NOVA DO APP DO CLIENTE (pedido do Alesson: "com os efeitos de abertura do admin; lá é dourado, aqui verde neon").
// Sequência (~2,8 s, só CSS, anima já no primeiro desenho):
//  1. chão em grade verde neon correndo em perspectiva + velinhas de candle subindo (verdes e algumas vermelhas);
//  2. o ícone novo chega em 25 pedaços girando em 3D e se monta;
//  3. um anel neon se desenha em volta, gira e dá um pulso;
//  4. "Ai X TradeX" cai letra por letra em verde neon; a frase aparece;
//  5. Robô · Sinais · Mesa Pro · IA ligam um a um, a barra neon enche e a tela abre como zoom.
const CS_GRID = 5;
const CS_ICON = "/app/app-icon-512.png?v=1";
const CS_PIECES = Array.from({ length: CS_GRID * CS_GRID }, (_, i) => {
  const r = Math.floor(i / CS_GRID);
  const c = i % CS_GRID;
  const a = ((i * 137.5) % 360) * (Math.PI / 180);
  const d = 120 + ((i * 61) % 110);
  return { r, c, x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d), rx: ((i * 97) % 300) - 150, ry: ((i * 53) % 300) - 150, delay: 80 + ((i * 29) % 11) * 38 };
});
const CS_CANDLES = Array.from({ length: 14 }, (_, i) => ({ left: 3 + ((i * 67) % 94), delay: (i * 191) % 1900, dur: 1700 + ((i * 113) % 1300), h: 10 + ((i * 37) % 22), red: i % 4 === 3 }));
const CS_WORD = ["A", "i", " ", "X", " ", "T", "r", "a", "d", "e", "X"];

export function AppSplash() {
  const t = useTranslations("Portal.app");
  const checks = [t("splashCheck1"), t("splashCheck2"), t("splashCheck3"), t("splashCheck4")];
  return (
    <div className="app-splash" aria-hidden>
      <div className="cs-floor" />
      {CS_CANDLES.map((c, i) => (
        <span key={i} className={`cs-candle${c.red ? " cs-red" : ""}`} style={{ left: `${c.left}%`, height: c.h, animationDelay: `${c.delay}ms`, animationDuration: `${c.dur}ms` }} />
      ))}
      <div className="cs-stage">
        <span className="cs-ring" />
        <div className="cs-icon">
          {CS_PIECES.map((p, i) => (
            <span
              key={i}
              className="cs-piece"
              style={
                {
                  left: `${p.c * 20}%`,
                  top: `${p.r * 20}%`,
                  backgroundImage: `url(${CS_ICON})`,
                  backgroundPosition: `${(p.c / (CS_GRID - 1)) * 100}% ${(p.r / (CS_GRID - 1)) * 100}%`,
                  "--x": `${p.x}px`,
                  "--y": `${p.y}px`,
                  "--rx": `${p.rx}deg`,
                  "--ry": `${p.ry}deg`,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            />
          ))}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={CS_ICON} alt="" className="cs-full" />
          <span className="cs-shine" />
        </div>
      </div>
      <p className="cs-word font-display">
        {CS_WORD.map((ch, i) => (
          <span key={i} className={i === 3 ? "cs-x" : undefined} style={{ animationDelay: `${1150 + i * 55}ms` }}>
            {ch}
          </span>
        ))}
      </p>
      <p className="cs-tag">{t("splashTag")}</p>
      <div className="cs-checks">
        {checks.map((c, i) => (
          <span key={c} style={{ animationDelay: `${1700 + i * 140}ms` }}>
            <i>✓</i>
            {c}
          </span>
        ))}
      </div>
      <span className="cs-bar" />
    </div>
  );
}

// Puxar pra atualizar dentro do app: o indicador mostra o ícone + o nome (antes o navegador mostrava só uma bolinha).
// Solta depois da marca = recarrega a página (e a abertura acima aparece de novo).
export function PullRefresh() {
  const t = useTranslations("Portal.app");
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const LIMIT = 80;

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    const scrolledParent = (el: EventTarget | null) => {
      for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) if (n.scrollTop > 0) return true;
      return false;
    };
    const down = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && e.touches.length === 1 && !scrolledParent(e.target) ? e.touches[0].clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) setPull((pullRef.current = 0));
        return;
      }
      const v = Math.min(130, dy * 0.5);
      pullRef.current = v;
      setDrag(true);
      setPull(v);
    };
    const up = () => {
      if (start.current === null) return;
      start.current = null;
      setDrag(false);
      if (pullRef.current >= LIMIT) {
        setBusy(true);
        setPull(LIMIT);
        setTimeout(() => location.reload(), 350);
      } else setPull((pullRef.current = 0));
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, []);

  if (!pull && !busy) return null;
  const ready = pull >= LIMIT;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[190] flex justify-center" style={{ transform: `translateY(${pull - 56}px)`, transition: drag ? "none" : "transform .25s ease" }}>
      <div className={`flex items-center gap-2.5 rounded-full border bg-brand-surface/95 py-1.5 pl-1.5 pr-4 shadow-2xl shadow-black/60 backdrop-blur ${ready ? "border-brand-accent/70" : "border-brand-hairline"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/app/app-icon-192.png"
          alt=""
          width={36}
          height={36}
          className={`h-9 w-9 rounded-full ${busy ? "animate-spin" : ""}`}
          style={busy ? undefined : { transform: `rotate(${pull * 3}deg) scale(${0.7 + Math.min(1, pull / LIMIT) * 0.3})` }}
        />
        <span className="leading-tight">
          <span className="block font-display text-sm font-extrabold text-brand-ink">
            Ai <span className="text-brand-accent">X</span> TradeX
          </span>
          <span className={`block text-[11px] ${ready ? "text-brand-accent" : "text-brand-ink-dim"}`}>{busy ? t("refreshing") : ready ? t("release") : t("pull")}</span>
        </span>
      </div>
    </div>
  );
}
