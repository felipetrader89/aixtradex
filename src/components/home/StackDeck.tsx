"use client";

import { useEffect } from "react";

// HOME EM CARTÕES. Cada seção marcada com [data-stack] é um cartão.
// COMPUTADOR (>= 768px) - 2026-12-15 (Alesson: "não conseguimos ver todo o card, sempre fica de fora o título"):
//   - a ABERTURA ([data-home-stage]) é uma tela inteira parada: menu em cima, faixa de cotações embaixo, headline e números no meio;
//   - cada cartão tem o tamanho da tela e o conteúdo se AJUSTA pra caber inteiro (zoom = espaço / altura do conteúdo, nunca maior
//     que 1) - o título nunca fica de fora, em qualquer resolução;
//   - ao rolar, o próximo cartão entra DA DIREITA PRA ESQUERDA por cima do anterior, com a borda da frente acesa em neon e um
//     leve giro 3D; o de trás recua, escurece e vai um pouco pra esquerda. Classe "deck-on" no <html> liga o CSS (globals.css).
//   - posição "natural" de cada cartão = soma das alturas dos anteriores (todos têm altura fixa) - sem ler a posição do sticky.
// CELULAR: sem grudar (a barra de endereço fazia tremer); cada cartão ENTRA subindo quando chega na tela.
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
        if (r.top < window.innerHeight && r.bottom > 0) continue;
        c.classList.add("stack-armed");
        io.observe(c);
      }
      return () => {
        io.disconnect();
        all.forEach((c) => c.classList.remove("stack-armed", "stack-in"));
      };
    };

    // ---------- computador: abertura parada + cartões que entram da direita ----------
    const desktopSetup = () => {
      const root = document.documentElement;
      root.classList.add("deck-on");
      const stage = document.querySelector<HTMLElement>("[data-home-stage]");
      const heroInner = stage?.querySelector<HTMLElement>("[data-hero-inner]") ?? null;
      const GAP = 12; // margem do cartão até a borda da tela
      let cards: HTMLElement[] = [];
      let tops: number[] = []; // onde cada um gruda
      let hs: number[] = []; // altura de cada um
      let offs: number[] = []; // posição natural no documento
      let vh = window.innerHeight;
      let raf = 0;
      let pending = 0;
      let measuring = false;
      const naturals = new Map<HTMLElement, number>();

      const fitHero = () => {
        if (!stage || !heroInner) return;
        const box = heroInner.parentElement as HTMLElement; // a <section> da abertura
        heroInner.style.zoom = "1";
        const cs = getComputedStyle(box);
        const avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const nat = heroInner.offsetHeight;
        const z = nat > 0 ? Math.max(0.55, Math.min(1, avail / nat)) : 1;
        heroInner.style.zoom = z < 0.999 ? z.toFixed(3) : "";
      };
      // conteúdo do cartão cabe inteiro: zoom nos filhos diretos
      const fitCard = (c: HTMLElement, H: number) => {
        c.style.setProperty("--fit", "1");
        c.style.height = "auto";
        const cs = getComputedStyle(c);
        const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const nat = c.offsetHeight - pad;
        c.style.height = "";
        naturals.set(c, c.offsetHeight);
        const z = nat > 0 ? Math.max(0.5, Math.min(1, (H - pad - 4) / nat)) : 1;
        c.style.setProperty("--fit", z.toFixed(3));
      };

      const layout = () => {
        measuring = true;
        vh = window.innerHeight;
        root.style.setProperty("--deck-h", `${vh - GAP * 2}px`);
        root.style.setProperty("--hdr-h", `${document.querySelector("header")?.offsetHeight ?? 77}px`);
        fitHero();
        cards = all.filter((c) => getComputedStyle(c).display !== "none");
        const H = vh - GAP * 2;
        for (const c of cards) fitCard(c, H);
        const list: HTMLElement[] = stage ? [stage, ...cards] : cards;
        tops = list.map((el) => (el === stage ? 0 : GAP));
        hs = list.map((el) => (el === stage ? stage!.offsetHeight : H));
        // posição natural: a abertura começa no topo do <main>; cada cartão vem logo depois do anterior (sem margens no modo baralho)
        // o 1º da lista começa onde está agora (sem sticky ativo ele ainda não foi deslocado: a abertura é o 1º filho do <main>)
        const firstTop = list[0] === stage ? (document.querySelector("main")?.getBoundingClientRect().top ?? 0) + window.scrollY : (list[0].previousElementSibling?.getBoundingClientRect().bottom ?? 0) + window.scrollY;
        let acc = firstTop;
        offs = list.map((el, i) => {
          const o = acc;
          acc += hs[i];
          return o;
        });
        list.forEach((el, i) => {
          el.style.zIndex = String(i + 1);
        });
        cardsAll = list;
        measuring = false;
        paint();
      };
      let cardsAll: HTMLElement[] = [];
      const memo = new Map<HTMLElement, Record<string, string>>();
      const setVar = (el: HTMLElement, name: string, v: string) => {
        const prev = memo.get(el) ?? {};
        if (prev[name] === v) return;
        prev[name] = v;
        memo.set(el, prev);
        el.style.setProperty(name, v);
      };
      const paint = () => {
        raf = 0;
        const s = window.scrollY;
        const n = cardsAll.length;
        const enter: number[] = new Array(n).fill(0); // 1 = fora (à direita), 0 = no lugar
        for (let i = 0; i < n; i++) {
          if (i === 0) continue;
          const nat = offs[i] - s;
          const L = Math.max(1, hs[i - 1] + tops[i - 1] - tops[i]);
          const p = Math.min(1, Math.max(0, (nat - tops[i]) / L));
          enter[i] = p;
          const el = cardsAll[i];
          // pino visual no topo enquanto entra (sem o sticky ainda): sobe o que falta e desliza da direita
          const dy = nat > tops[i] ? tops[i] - nat : 0;
          setVar(el, "--dx", reduce ? "0" : p.toFixed(4));
          setVar(el, "--dy", `${Math.round(reduce ? 0 : p >= 1 ? 0 : dy)}px`);
          setVar(el, "--edge", p > 0.002 && p < 0.998 ? "1" : "0");
        }
        for (let i = 0; i < n; i++) {
          const el = cardsAll[i];
          const q = i + 1 < n ? 1 - enter[i + 1] : 0; // quanto o próximo já cobriu este
          setVar(el, "--q", reduce ? "0" : q.toFixed(4));
        }
      };
      const onScroll = () => {
        if (!raf) raf = requestAnimationFrame(paint);
      };
      layout();
      const ro = new ResizeObserver(() => {
        if (measuring || pending) return;
        const changed = all.some((c) => {
          if (getComputedStyle(c).display === "none") return cardsAll.includes(c);
          return !cardsAll.includes(c);
        });
        if (!changed) {
          // conteúdo mudou de tamanho (vitrine carregada, lista nova): mede de novo só se a altura natural mudou de verdade
          // mede sem o ajuste (zoom 1), igual ao fitCard - senão o próprio ajuste parece "mudança" e vira um laço
          const grew = cards.some((c) => {
            const before = naturals.get(c) ?? 0;
            const fit = c.style.getPropertyValue("--fit");
            c.style.setProperty("--fit", "1");
            c.style.height = "auto";
            const now = c.offsetHeight;
            c.style.height = "";
            c.style.setProperty("--fit", fit);
            return Math.abs(now - before) > 6;
          });
          if (!grew) return;
        }
        pending = requestAnimationFrame(() => {
          pending = 0;
          layout();
        });
      });
      // o cartão tem altura fixa: vigia o CONTEÚDO (filhos diretos) - a vitrine das 40 e as listas chegam depois e crescem
      all.forEach((c) => {
        ro.observe(c);
        Array.from(c.children).forEach((ch) => ro.observe(ch));
      });
      // a faixa de cotações e os números carregam depois e mudam o espaço da abertura: reajusta a headline quando a caixa muda
      const heroBox = heroInner?.parentElement ?? null;
      let heroH = heroBox?.clientHeight ?? 0;
      const roHero = new ResizeObserver(() => {
        if (!heroBox || Math.abs(heroBox.clientHeight - heroH) < 2) return;
        heroH = heroBox.clientHeight;
        fitHero();
      });
      if (heroBox) roHero.observe(heroBox);
      window.addEventListener("resize", layout);
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        ro.disconnect();
        roHero.disconnect();
        window.removeEventListener("resize", layout);
        window.removeEventListener("scroll", onScroll);
        cancelAnimationFrame(raf);
        cancelAnimationFrame(pending);
        root.classList.remove("deck-on");
        root.style.removeProperty("--deck-h");
        root.style.removeProperty("--hdr-h");
        if (heroInner) heroInner.style.zoom = "";
        [...all, ...(stage ? [stage] : [])].forEach((c) => {
          ["--dx", "--dy", "--edge", "--q", "--fit"].forEach((v) => c.style.removeProperty(v));
          c.style.zIndex = "";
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
