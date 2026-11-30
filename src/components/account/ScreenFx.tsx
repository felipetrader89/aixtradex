"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

// Efeito de tela cheia quando uma operação fecha (2026-11-30, pedido do Alesson), no computador e no celular:
//  • lucro: explosão de confete saindo do meio da tela + o valor grande no centro;
//  • perda: o vidro "trinca" a partir do centro (rachaduras crescendo + anéis), treme, e os cacos caem; valor em vermelho.
// Tudo desenhado num canvas (sem biblioteca, sem imagem). Não bloqueia cliques. Quem prefere menos movimento (ajuste do aparelho)
// vê só o valor. Some sozinho em ~3,5 s.

const COLORS = ["#33d6a0", "#fbbf24", "#ffffff", "#38bdf8", "#f472b6", "#a78bfa"];

type P = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; round: boolean; delay: number };
type Shard = { pts: [number, number][]; x: number; y: number; vx: number; vy: number; r: number; vr: number; delay: number };

export function ScreenFx({ win, text, label, onDone }: { win: boolean; text: string; label?: string; onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const done = setTimeout(onDone, 3600);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || reduce) return () => clearTimeout(done);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);
    const cx = W / 2;
    const cy = H / 2;
    const scale = Math.min(1.4, Math.max(0.7, Math.min(W, H) / 700));
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    let raf = 0;
    const t0 = performance.now();

    if (win) {
      // duas levas de confete do centro (a segunda um pouco depois) + chuva fina dos lados de cima
      const parts: P[] = [];
      const burst = (n: number, delay: number, power: number) => {
        for (let i = 0; i < n; i++) {
          const a = rnd(0, Math.PI * 2);
          const v = rnd(4, 15) * power * scale;
          parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rnd(2, 6), r: rnd(0, 6.28), vr: rnd(-0.3, 0.3), w: rnd(6, 11), h: rnd(3, 6), c: COLORS[i % COLORS.length], round: i % 5 === 0, delay });
        }
      };
      burst(170, 0, 1);
      burst(110, 380, 0.8);
      for (let i = 0; i < 70; i++) parts.push({ x: rnd(0, W), y: rnd(-H * 0.4, -10), vx: rnd(-1, 1), vy: rnd(1, 3), r: rnd(0, 6.28), vr: rnd(-0.2, 0.2), w: rnd(6, 10), h: rnd(3, 5), c: COLORS[i % COLORS.length], round: false, delay: 250 });
      const frame = (now: number) => {
        const el = now - t0;
        ctx.clearRect(0, 0, W, H);
        const fade = el > 2700 ? Math.max(0, 1 - (el - 2700) / 800) : 1;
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
          } else {
            // "vira" no ar: a largura muda com o giro
            ctx.fillRect(-p.w / 2, (-p.h / 2) * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 0.5);
          }
          ctx.restore();
        }
        if (el < 3600) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    } else {
      // rachaduras saindo do centro em zigue-zague
      const maxR = Math.hypot(W, H) * 0.55;
      const rays: [number, number][][] = [];
      const N = 15;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2 + rnd(-0.15, 0.15);
        const pts: [number, number][] = [[cx, cy]];
        let r = 0;
        let a = a0;
        while (r < maxR) {
          r += rnd(28, 70) * scale;
          a = a0 + rnd(-0.09, 0.09);
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        rays.push(pts);
      }
      const at = (ray: [number, number][], radius: number) => ray.find(([x, y]) => Math.hypot(x - cx, y - cy) >= radius) ?? ray[ray.length - 1];
      const rings = [55, 120, 210].map((rr) => rr * scale);
      // cacos: triângulos entre duas rachaduras vizinhas, perto do centro
      const shards: Shard[] = [];
      for (let i = 0; i < N; i++) {
        const A = rays[i];
        const B = rays[(i + 1) % N];
        for (let k = 0; k < rings.length; k++) {
          const r1 = k ? rings[k - 1] : 8;
          const r2 = rings[k];
          const p1 = at(A, r1), p2 = at(B, r1), p3 = at(A, r2), p4 = at(B, r2);
          for (const tri of [[p1, p2, p3], [p2, p4, p3]] as [number, number][][]) {
            const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
            const my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            shards.push({
              pts: tri.map(([x, y]) => [x - mx, y - my]) as [number, number][],
              x: mx,
              y: my,
              vx: ((mx - cx) / 60) * rnd(0.3, 1),
              vy: rnd(-2, 0.5),
              r: 0,
              vr: rnd(-0.08, 0.08),
              delay: 650 + k * 90 + rnd(0, 160),
            });
          }
        }
      }
      boxRef.current?.classList.add("fx-shake");
      const line = "rgba(235, 245, 255, 0.9)";
      const frame = (now: number) => {
        const el = now - t0;
        ctx.clearRect(0, 0, W, H);
        // clarão do impacto
        if (el < 260) {
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 220 * scale);
          g.addColorStop(0, `rgba(255,255,255,${0.55 * (1 - el / 260)})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
        const grow = Math.min(1, el / 320);
        const fade = el > 2400 ? Math.max(0, 1 - (el - 2400) / 900) : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = line;
        ctx.shadowColor = "rgba(180, 220, 255, 0.8)";
        ctx.shadowBlur = 6;
        ctx.lineWidth = 1.4;
        for (const ray of rays) {
          const n = Math.max(2, Math.ceil(ray.length * grow));
          ctx.beginPath();
          ctx.moveTo(ray[0][0], ray[0][1]);
          for (let i = 1; i < n; i++) ctx.lineTo(ray[i][0], ray[i][1]);
          ctx.stroke();
        }
        if (el > 200) {
          ctx.lineWidth = 1;
          ctx.globalAlpha = fade * Math.min(1, (el - 200) / 200);
          for (const rr of rings) {
            ctx.beginPath();
            rays.forEach((ray, i) => {
              const [x, y] = at(ray, rr);
              if (i) ctx.lineTo(x, y);
              else ctx.moveTo(x, y);
            });
            ctx.closePath();
            ctx.stroke();
          }
        }
        ctx.restore();
        // cacos caindo
        for (const s of shards) {
          if (el < s.delay) continue;
          s.vy += 0.42;
          s.x += s.vx;
          s.y += s.vy;
          s.r += s.vr;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - (el - s.delay) / 1500) * 0.9;
          ctx.translate(s.x, s.y);
          ctx.rotate(s.r);
          ctx.beginPath();
          ctx.moveTo(s.pts[0][0], s.pts[0][1]);
          ctx.lineTo(s.pts[1][0], s.pts[1][1]);
          ctx.lineTo(s.pts[2][0], s.pts[2][1]);
          ctx.closePath();
          ctx.fillStyle = "rgba(200, 225, 255, 0.16)";
          ctx.fill();
          ctx.strokeStyle = "rgba(235, 245, 255, 0.75)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
        if (el < 3600) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [win, onDone]);

  // vai direto no <body>: o sininho fica dentro de cabeçalhos com desfoque/animação, que prenderiam o "fixed" numa faixa
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={boxRef} className="pointer-events-none fixed inset-0 z-[90]" aria-hidden>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 flex items-center justify-center">
        {/* 2026-11-30: o valor fica num cartão escuro (no meio do confete os números sumiam) */}
        <div
          className={`fx-amount mx-4 flex flex-col items-center rounded-3xl border-2 bg-brand-bg/90 px-8 py-5 text-center backdrop-blur-md sm:px-12 sm:py-7 ${
            win ? "border-brand-accent/70 shadow-[0_0_60px_rgba(51,214,160,0.45)]" : "border-red-400/70 shadow-[0_0_60px_rgba(248,113,113,0.4)]"
          }`}
        >
          {label && <span className={`mb-1 font-display text-sm font-bold uppercase tracking-wider sm:text-base ${win ? "text-brand-accent" : "text-red-300"}`}>{label}</span>}
          <span
            className={`font-display text-5xl font-extrabold tabular-nums sm:text-7xl ${win ? "text-brand-accent" : "text-red-400"}`}
            style={{ textShadow: win ? "0 0 26px rgba(51,214,160,0.55)" : "0 0 24px rgba(248,113,113,0.5)" }}
          >
            {text}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
