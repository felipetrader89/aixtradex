"use client";

import { useEffect } from "react";

// HOME EM CARTÕES (2026-12-06, ideia do Alesson). Cada seção marcada com [data-stack] é um cartão.
// COMPUTADOR (>= 768px): baralho - o cartão gruda no topo e o próximo sobe POR CIMA dele; o de trás escurece e encolhe um pouco.
//   - cartão mais alto que a tela gruda pela parte de baixo (top negativo) pra dar tempo de ler tudo;
//   - "encolher" usa a propriedade `scale` (não briga com o transform do [data-reveal]); cartão > 1,1 tela não encolhe.
// CELULAR: SEM grudar. A barra de endereço do celular aparece/some ao rolar e todo elemento grudado (sticky) pula junto -
//   da parte dos Planos pra baixo os cartões são maiores que a tela e ficavam grudados quase o tempo todo -> tremia e piscava
//   (o mapa animado dentro do cartão grudado forçava redesenho). No celular cada cartão ENTRA subindo e crescendo quando chega
//   na tela (uma vez só, sem trabalho a cada rolagem).
// Sem JavaScript (ou com "reduzir movimento") os cartões aparecem normais.
export function StackDeck() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wide = window.matchMedia("(min-width: 768px)");
    const all = Array.from(document.querySelectorAll<HTMLElement>("[data-stack]"));
    let stop: () => void = () => {};

    // ---------- celular: entrada de cada cartão ----------
    const mobileSetup = () => {
      if (reduce || !("IntersectionObserver" in window)) return () => {};
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add("stack-in");
            io.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -12% 0px", threshold: 0.01 },
      );
      for (const c of all) {
        const r = c.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) continue; // já na tela: fica como está
        c.classList.add("stack-armed");
        io.observe(c);
      }
      return () => {
        io.disconnect();
        all.forEach((c) => c.classList.remove("stack-armed", "stack-in"));
      };
    };

    // ---------- computador: baralho ----------
    const desktopSetup = () => {
      const header = document.querySelector<HTMLElement>("header");
      let cards: HTMLElement[] = [];
      let tops: number[] = [];
      let heights: number[] = [];
      const lastS = new Map<HTMLElement, string>();
      const lastD = new Map<HTMLElement, string>();
      let vh = window.innerHeight;
      let raf = 0;
      let pending = 0;
      const set = (c: HTMLElement, map: Map<HTMLElement, string>, name: string, v: string) => {
        if (map.get(c) === v) return;
        map.set(c, v);
        c.style.setProperty(name, v);
      };
      const paint = () => {
        raf = 0;
        if (reduce) return;
        for (let i = 0; i < cards.length; i++) {
          const next = cards[i + 1];
          let p = 0;
          if (next) {
            const stuck = Math.max(tops[i], 0);
            const nt = next.getBoundingClientRect().top;
            p = Math.min(1, Math.max(0, (vh - nt) / Math.max(vh - stuck, 1)));
          }
          set(cards[i], lastS, "--stack-s", heights[i] <= vh * 1.1 ? (1 - 0.06 * p).toFixed(3) : "1");
          set(cards[i], lastD, "--stack-d", (0.5 * p).toFixed(2));
        }
      };
      const layout = () => {
        vh = window.innerHeight;
        cards = all.filter((c) => c.offsetHeight > 0);
        const base = (header?.offsetHeight ?? 64) + 10;
        heights = cards.map((c) => c.offsetHeight);
        tops = cards.map((c, i) => {
          const top = Math.round(Math.min(base + Math.min(i, 5) * 6, vh - heights[i] - 14));
          const v = `${top}px`;
          if (c.style.getPropertyValue("--stack-top") !== v) c.style.setProperty("--stack-top", v);
          return top;
        });
        paint();
      };
      const onScroll = () => {
        if (!raf) raf = requestAnimationFrame(paint);
      };
      layout();
      const ro = new ResizeObserver(() => {
        // 2026-12-14: cartão que nasce escondido e aparece depois (vitrine da v8, carregada no navegador) também refaz o baralho
        const changed = cards.some((c, i) => Math.abs(c.offsetHeight - (heights[i] ?? 0)) > 2) || all.filter((c) => c.offsetHeight > 0).length !== cards.length;
        if (!changed || pending) return;
        pending = requestAnimationFrame(() => {
          pending = 0;
          layout();
        });
      });
      all.forEach((c) => ro.observe(c));
      window.addEventListener("resize", layout);
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        ro.disconnect();
        window.removeEventListener("resize", layout);
        window.removeEventListener("scroll", onScroll);
        cancelAnimationFrame(raf);
        cancelAnimationFrame(pending);
        all.forEach((c) => {
          c.style.removeProperty("--stack-top");
          c.style.removeProperty("--stack-s");
          c.style.removeProperty("--stack-d");
        });
      };
    };

    const start = () => {
      stop();
      stop = wide.matches ? desktopSetup() : mobileSetup();
    };
    start();
    wide.addEventListener("change", start);
    return () => {
      wide.removeEventListener("change", start);
      stop();
    };
  }, []);
  return null;
}
