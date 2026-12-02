"use client";

import { useEffect } from "react";

// Efeitos da Home (2026-12-02), num componente só:
// 1) [data-reveal]: o bloco entra em cascata (sobe e aparece) quando chega na tela. Quem já está na tela ao abrir não pisca.
//    Sem JavaScript tudo aparece normal (a classe que esconde só entra pelo script).
// 2) .spot: brilho que segue o mouse dentro do cartão (variáveis --sx/--sy).
export function RevealOnScroll() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    let io: IntersectionObserver | null = null;
    if (!reduce && "IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            (e.target as HTMLElement).classList.add("reveal-in");
            io!.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
      );
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) continue; // já visível: fica como está
        el.classList.add("reveal-armed");
        io.observe(el);
      }
    }
    const onMove = (e: PointerEvent) => {
      const card = (e.target as HTMLElement | null)?.closest?.(".spot") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--sx", `${e.clientX - r.left}px`);
      card.style.setProperty("--sy", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      io?.disconnect();
      document.removeEventListener("pointermove", onMove);
    };
  }, []);
  return null;
}
