"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// CONFETE DE CONCLUSÃO (2026-12-08, pedido do Alesson: "no final, onde mostra os parabéns, coloque o efeito dos confetes").
// Uma explosão do meio da tela + chuva fina, ~3,5 s, depois some sozinho. Vai pro <body> (o blur do topo prende "fixed").
// Respeita "reduzir movimento" do aparelho. Uso: renderizar <Confetti /> junto com a tela de parabéns (dispara ao aparecer).
const COLORS = ["#33D6A0", "#F5C451", "#5BC0FF", "#FF7A9A", "#FFFFFF", "#A78BFA"];
type P = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; round: boolean; delay: number };

export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [mounted, setMounted] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!mounted) return;
    const end = setTimeout(() => setGone(true), 3800);
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => clearTimeout(end);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const scale = Math.min(1.4, Math.max(0.7, Math.min(W, H) / 700));
    const parts: P[] = [];
    const burst = (n: number, delay: number, power: number, x: number, y: number) => {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2);
        const v = rnd(4, 15) * power * scale;
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rnd(2, 6), r: rnd(0, 6.28), vr: rnd(-0.3, 0.3), w: rnd(6, 11), h: rnd(3, 6), c: COLORS[i % COLORS.length], round: i % 5 === 0, delay });
      }
    };
    burst(160, 0, 1, W / 2, H * 0.42);
    burst(90, 350, 0.8, W * 0.25, H * 0.5);
    burst(90, 550, 0.8, W * 0.75, H * 0.5);
    for (let i = 0; i < 80; i++) parts.push({ x: rnd(0, W), y: rnd(-H * 0.4, -10), vx: rnd(-1, 1), vy: rnd(1, 3), r: rnd(0, 6.28), vr: rnd(-0.2, 0.2), w: rnd(6, 10), h: rnd(3, 5), c: COLORS[i % COLORS.length], round: false, delay: 250 });
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const el = now - t0;
      ctx.clearRect(0, 0, W, H);
      const fade = el > 2800 ? Math.max(0, 1 - (el - 2800) / 800) : 1;
      for (const p of parts) {
        if (el < p.delay) continue;
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.28;
        p.x += p.vx + Math.sin((el + p.w * 40) / 180) * 0.6;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.h * 0.8, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-p.w / 2, (-p.h / 2) * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 0.5);
        ctx.restore();
      }
      if (el < 3700) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(end);
    };
  }, [mounted]);
  if (!mounted || gone) return null;
  return createPortal(<canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[200] h-screen w-screen" />, document.body);
}
