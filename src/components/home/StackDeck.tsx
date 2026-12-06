"use client";

import { useEffect } from "react";

// HOME EM CARTÕES EMPILHADOS (2026-12-06, ideia do Alesson): cada seção marcada com [data-stack] é um cartão que gruda no
// topo e o próximo sobe POR CIMA dele ao rolar (como um baralho); o de trás escurece (e no computador encolhe um pouco).
// - cartão mais alto que a tela gruda pela parte de baixo (top negativo): dá pra ler tudo antes do próximo cobrir;
// - o "encolher" usa a propriedade `scale` (não briga com o transform do [data-reveal]);
// - sem JavaScript (ou com "reduzir movimento") os cartões só empilham.
// 2026-12-06 (correção, celular tremendo/transparente da parte dos Planos pra baixo):
//   1) a barra de endereço do celular some/volta ao rolar e muda a altura da tela -> antes o top dos cartões altos era
//      recalculado a cada vez e eles pulavam. Agora a altura da tela só é relida quando muda a LARGURA (girar o celular);
//   2) encolher um cartão bem mais alto que a tela faz o celular perder pedaços da pintura (fica "transparente").
//      Agora: no celular não encolhe (só escurece) e, no computador, cartão mais alto que 1,1 tela também não encolhe;
//   3) só regrava as variáveis quando o valor muda de verdade, e o ResizeObserver ignora variação de 1-2 px.
export function StackDeck() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia("(max-width: 767px)");
    const all = Array.from(document.querySelectorAll<HTMLElement>("[data-stack]"));
    const header = document.querySelector<HTMLElement>("header");
    let cards: HTMLElement[] = [];
    let tops: number[] = [];
    let heights: number[] = [];
    const lastS = new Map<HTMLElement, string>();
    const lastD = new Map<HTMLElement, string>();
    let vh = window.innerHeight;
    let vw = window.innerWidth;
    let raf = 0;

    const layout = () => {
      cards = all.filter((c) => c.offsetHeight > 0); // os escondidos no celular (hidden sm:block) ficam de fora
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

    const set = (c: HTMLElement, map: Map<HTMLElement, string>, name: string, v: string) => {
      if (map.get(c) === v) return;
      map.set(c, v);
      c.style.setProperty(name, v);
    };

    const paint = () => {
      raf = 0;
      if (reduce) return;
      const small = mobile.matches;
      for (let i = 0; i < cards.length; i++) {
        const next = cards[i + 1];
        let p = 0;
        if (next) {
          const stuck = Math.max(tops[i], 0);
          const nt = next.getBoundingClientRect().top;
          p = Math.min(1, Math.max(0, (vh - nt) / Math.max(vh - stuck, 1)));
        }
        const canScale = !small && heights[i] <= vh * 1.1;
        set(cards[i], lastS, "--stack-s", canScale ? (1 - 0.06 * p).toFixed(3) : "1");
        set(cards[i], lastD, "--stack-d", (0.5 * p).toFixed(2));
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    // só a largura conta (no celular a altura muda o tempo todo com a barra de endereço)
    const onResize = () => {
      if (window.innerWidth === vw) return;
      vw = window.innerWidth;
      vh = window.innerHeight;
      layout();
    };

    layout();
    let pending = 0;
    const ro = new ResizeObserver(() => {
      const changed = cards.some((c, i) => Math.abs(c.offsetHeight - (heights[i] ?? 0)) > 2) || all.filter((c) => c.offsetHeight > 0).length !== cards.length;
      if (!changed || pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        layout();
      });
    });
    all.forEach((c) => ro.observe(c));
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(pending);
    };
  }, []);
  return null;
}
