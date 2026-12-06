"use client";

import { useEffect } from "react";

// HOME EM CARTÕES EMPILHADOS (2026-12-06, ideia do Alesson): cada seção marcada com [data-stack] é um cartão que gruda no
// topo e o próximo sobe POR CIMA dele ao rolar (como um baralho); o de trás encolhe um pouco e escurece.
// - cartão mais alto que a tela gruda pela parte de baixo (top negativo): dá pra ler tudo antes do próximo cobrir;
// - o "encolher" usa a propriedade `scale` (não briga com o transform do [data-reveal]);
// - sem JavaScript (ou com "reduzir movimento") os cartões só empilham, sem encolher.
export function StackDeck() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const all = Array.from(document.querySelectorAll<HTMLElement>("[data-stack]"));
    const header = document.querySelector<HTMLElement>("header");
    let cards: HTMLElement[] = [];
    let tops: number[] = [];
    let raf = 0;

    const layout = () => {
      cards = all.filter((c) => c.offsetHeight > 0); // os escondidos no celular (hidden sm:block) ficam de fora
      const base = (header?.offsetHeight ?? 64) + 10;
      const vh = window.innerHeight;
      tops = cards.map((c, i) => {
        const top = Math.min(base + Math.min(i, 5) * 6, vh - c.offsetHeight - 14);
        c.style.setProperty("--stack-top", `${Math.round(top)}px`);
        return top;
      });
      paint();
    };

    const paint = () => {
      raf = 0;
      if (reduce) return;
      const vh = window.innerHeight;
      for (let i = 0; i < cards.length; i++) {
        const next = cards[i + 1];
        let p = 0;
        if (next) {
          const stuck = Math.max(tops[i], 0);
          const nt = next.getBoundingClientRect().top;
          p = Math.min(1, Math.max(0, (vh - nt) / Math.max(vh - stuck, 1)));
        }
        cards[i].style.setProperty("--stack-s", (1 - 0.06 * p).toFixed(4));
        cards[i].style.setProperty("--stack-d", (0.55 * p).toFixed(3));
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };

    layout();
    const ro = new ResizeObserver(() => layout());
    all.forEach((c) => ro.observe(c));
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.documentElement.classList.add("stack-on");
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", layout);
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("stack-on");
    };
  }, []);
  return null;
}
