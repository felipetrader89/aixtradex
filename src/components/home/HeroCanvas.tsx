"use client";

import { useEffect, useRef } from "react";

// Fundo do topo da Home (2026-12-02): gráfico de velas "vivo" correndo devagar + linha da média brilhando + rede de pontos
// que acende perto do mouse. Fica atrás do texto, bem apagado. Para quando sai da tela ou a aba fica escondida;
// quem pediu menos movimento no aparelho vê um quadro parado.
const GREEN = "51,214,160";
const RED = "244,94,120";

type Candle = { o: number; h: number; l: number; c: number };

export function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const host = canvas.parentElement as HTMLElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, last = 0, step = 0;
    const mouse = { x: -9999, y: -9999 };
    const candles: Candle[] = [];
    let price = 100;
    const nodes: { x: number; y: number; vx: number; vy: number }[] = [];

    function newCandle(): Candle {
      const o = price;
      const drift = (Math.random() - 0.48) * 2.2;
      const c = o + drift;
      const h2 = Math.max(o, c) + Math.random() * 1.1;
      const l2 = Math.min(o, c) - Math.random() * 1.1;
      price = c;
      return { o, h: h2, l: l2, c };
    }

    function resize() {
      const r = host.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas!.width = Math.round(w * dpr); canvas!.height = Math.round(h * dpr);
      canvas!.style.width = `${w}px`; canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.ceil(w / 16) + 4;
      while (candles.length < want) candles.push(newCandle());
      const n = w < 640 ? 26 : 60;
      nodes.length = 0;
      for (let i = 0; i < n; i++) nodes.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25 });
    }

    function draw(t: number) {
      ctx!.clearRect(0, 0, w, h);
      // velas
      const cw = 16, body = 7;
      const shift = reduce ? 0 : ((t / 60) % cw);
      const vis = candles.slice(-Math.ceil(w / cw) - 2);
      let lo = Infinity, hi = -Infinity;
      for (const k of vis) { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); }
      const pad = (hi - lo) * 0.25 || 1;
      const top = h * 0.18, bot = h * 0.92;
      const Y = (v: number) => bot - ((v - lo + pad) / (hi - lo + 2 * pad)) * (bot - top);
      // vela viva: a última se mexe um pouco
      const live = vis[vis.length - 1];
      if (live && !reduce) { live.c += (Math.random() - 0.5) * 0.18; live.h = Math.max(live.h, live.c); live.l = Math.min(live.l, live.c); price = live.c; }
      const ema: number[] = [];
      vis.forEach((k, i) => {
        const x = i * cw - shift;
        const up = k.c >= k.o;
        const col = up ? GREEN : RED;
        ctx!.strokeStyle = `rgba(${col},0.35)`;
        ctx!.beginPath(); ctx!.moveTo(x + body / 2, Y(k.h)); ctx!.lineTo(x + body / 2, Y(k.l)); ctx!.stroke();
        ctx!.fillStyle = `rgba(${col},${up ? 0.22 : 0.18})`;
        const y1 = Y(Math.max(k.o, k.c)), y2 = Y(Math.min(k.o, k.c));
        ctx!.fillRect(x, y1, body, Math.max(1, y2 - y1));
        ema.push(i === 0 ? k.c : ema[i - 1] + (k.c - ema[i - 1]) * 0.18);
      });
      // média brilhando
      ctx!.save();
      ctx!.shadowColor = `rgba(${GREEN},0.9)`; ctx!.shadowBlur = 12;
      ctx!.strokeStyle = `rgba(${GREEN},0.55)`; ctx!.lineWidth = 2;
      ctx!.beginPath();
      ema.forEach((v, i) => { const x = i * cw - shift + body / 2; if (i) ctx!.lineTo(x, Y(v)); else ctx!.moveTo(x, Y(v)); });
      ctx!.stroke();
      ctx!.restore();
      // rede de pontos (acende perto do mouse)
      for (const n of nodes) {
        if (!reduce) { n.x += n.vx; n.y += n.vy; if (n.x < 0 || n.x > w) n.vx *= -1; if (n.y < 0 || n.y > h) n.vy *= -1; }
      }
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        const near = Math.max(0, 1 - dm / 220);
        ctx!.fillStyle = `rgba(${GREEN},${0.18 + near * 0.6})`;
        ctx!.beginPath(); ctx!.arc(a.x, a.y, 1.4 + near * 1.6, 0, Math.PI * 2); ctx!.fill();
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 110) {
            const nb = Math.max(0, 1 - Math.hypot(b.x - mouse.x, b.y - mouse.y) / 220);
            ctx!.strokeStyle = `rgba(${GREEN},${(1 - d / 110) * (0.06 + Math.max(near, nb) * 0.35)})`;
            ctx!.beginPath(); ctx!.moveTo(a.x, a.y); ctx!.lineTo(b.x, b.y); ctx!.stroke();
          }
        }
      }
    }

    function loop(t: number) {
      raf = requestAnimationFrame(loop);
      if (!visible || t - last < 33) return; // ~30 quadros por segundo
      last = t;
      step += 1;
      if (step % 36 === 0) { candles.push(newCandle()); if (candles.length > 400) candles.splice(0, 100); }
      draw(t);
    }

    const onMove = (e: PointerEvent) => { const r = host.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; });
    const onVis = () => { visible = !document.hidden; };
    resize();
    if (reduce) draw(0);
    else {
      raf = requestAnimationFrame(loop);
      io.observe(host);
      host.addEventListener("pointermove", onMove);
      host.addEventListener("pointerleave", onLeave);
      document.addEventListener("visibilitychange", onVis);
    }
    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(0); });
    ro.observe(host);
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      host.removeEventListener("pointermove", onMove); host.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="hero-canvas pointer-events-none absolute inset-0" />;
}
