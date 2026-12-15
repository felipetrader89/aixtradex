"use client";

import { useEffect } from "react";

// HOME EM CARTÕES. Cada seção marcada com [data-stack] é um cartão.
// COMPUTADOR (>= 768px) - refeito em 2026-12-15 (2ª versão, pedido do Alesson: "os cards deveriam ser flutuantes, mostrar todos os
// cantos, com espaço acima/abaixo e dos lados; ao rolar o card vem e fica centralizado; não pode pular; sem rolagem pro lado;
// informação pequena demais em monitor menor - pense no cliente final"):
//   - cartão FLUTUANTE: margem em volta, cantos à mostra, altura = o conteúdo (não a tela);
//   - rolagem NATIVA do navegador; quando a pessoa PARA de rolar, a página desliza suave até o próximo cartão (na direção da
//     rolagem) ficar centralizado. Cartão maior que a tela para pelo alto e rola livre. Nada mexe durante a rolagem (era isso que "pulava").
//     O scroll-snap do CSS foi testado e puxava a página de volta pra abertura a cada giro da roda - não usar;
//   - entrada da DIREITA quando o cartão aparece (animação curta, uma vez, no compositor do navegador = lisa);
//   - ajuste de tamanho LEVE: o conteúdo só encolhe até 88% pra caber inteiro; se nem assim cabe, fica no tamanho normal e rola
//     (o título aparece no alto - encaixe pelo topo). Letra nunca fica miúda;
//   - a abertura ([data-home-stage]) ocupa a tela: menu em cima, cotações embaixo, headline e números no meio.
//   Classe "deck-on" no <html> liga o CSS. A largura da página fica travada (sem rolagem pro lado).
// CELULAR: sem grudar; cada cartão ENTRA subindo quando chega na tela.
const MIN_FIT = 0.88;
const HERO_MIN_FIT = 0.82;
const MAX_UP = 1.25; // monitor grande: o conteúdo cresce até 25% pra não ficar miúdo no meio de um cartão enorme
const CONTENT_W = 1152; // 72rem = largura máxima do conteúdo (globals.css)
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

    // ---------- computador ----------
    const desktopSetup = () => {
      const root = document.documentElement;
      root.classList.add("deck-on");
      const stage = document.querySelector<HTMLElement>("[data-home-stage]");
      const heroInner = stage?.querySelector<HTMLElement>("[data-hero-inner]") ?? null;
      const MARGIN = 20; // espaço em cima e embaixo do cartão (o cartão tem a altura da tela menos 2x isso - globals.css)
      const naturals = new Map<HTMLElement, number>();
      let measuring = false;

      const fitHero = () => {
        if (!stage || !heroInner) return;
        const box = heroInner.parentElement as HTMLElement;
        heroInner.style.zoom = "1";
        const cs = getComputedStyle(box);
        const avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const nat = heroInner.offsetHeight;
        const z = nat > 0 ? Math.max(HERO_MIN_FIT, Math.min(1, avail / nat)) : 1;
        heroInner.style.zoom = z < 0.999 ? z.toFixed(3) : "";
      };
      // encolhe só um pouco pra caber inteiro; se precisar mais que isso, fica no tamanho normal e vira cartão "alto" (encaixa pelo topo)
      // altura do conteúdo sem a altura fixa do cartão (classe deck-measure = altura livre)
      const natural = (c: HTMLElement) => {
        c.classList.add("deck-measure");
        const h = c.offsetHeight;
        c.classList.remove("deck-measure");
        return h;
      };
      const fitCard = (c: HTMLElement) => {
        c.style.setProperty("--fit", "1");
        const nat = natural(c);
        naturals.set(c, nat);
        const cs = getComputedStyle(c);
        const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const avail = window.innerHeight - MARGIN * 2;
        // o zoom só vale pro conteúdo (o respiro do cartão fica igual)
        let z = nat > avail ? (avail - pad) / Math.max(1, nat - pad) : 1;
        if (z >= 1) {
          const innerW = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
          z = Math.max(1, Math.min(MAX_UP, (avail - pad) / Math.max(1, nat - pad), innerW / CONTENT_W));
          if (z < 1.04) z = 1;
        }
        if (z >= MIN_FIT) {
          c.style.setProperty("--fit", Math.abs(z - 1) > 0.001 ? z.toFixed(3) : "1");
          c.classList.remove("deck-tall");
        } else {
          c.style.setProperty("--fit", "1");
          c.classList.add("deck-tall");
        }
      };
      const layout = () => {
        measuring = true;
        root.style.setProperty("--hdr-h", `${document.querySelector("header")?.offsetHeight ?? 77}px`);
        fitHero();
        all.forEach((c) => {
          if (getComputedStyle(c).display !== "none") fitCard(c);
        });
        measuring = false;
      };
      layout();

      // entrada da direita TODA VEZ que o cartão chega na tela (Alesson 15/12: "ao rolar o card não veio da direita");
      // quando o cartão sai da tela inteiro, fica armado de novo (sem animar - ninguém vê)
      let io: IntersectionObserver | null = null;
      if (!reduce && "IntersectionObserver" in window) {
        io = new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              const c = e.target as HTMLElement;
              if (!e.isIntersecting) {
                c.classList.remove("deck-in");
                c.classList.add("deck-armed");
              } else if (e.intersectionRatio >= 0.06) {
                c.classList.add("deck-in");
              }
            }
          },
          // -4px: cartão só encostado na borda da tela conta como fora (senão o vizinho nunca rearma e não entra de novo)
          { threshold: [0, 0.06], rootMargin: "-4px 0px -4px 0px" },
        );
        for (const c of all) {
          const r = c.getBoundingClientRect();
          if (!(r.top < window.innerHeight && r.bottom > 0)) c.classList.add("deck-armed"); // na tela ao abrir: fica como está
          io.observe(c);
        }
      }

      // conteúdo que chega depois (vitrine das 40, placar, listas) muda a altura: mede de novo
      let pending = 0;
      const ro = new ResizeObserver(() => {
        if (measuring || pending) return;
        pending = requestAnimationFrame(() => {
          pending = 0;
          const changed = all.some((c) => {
            if (getComputedStyle(c).display === "none") return false;
            const fit = c.style.getPropertyValue("--fit");
            c.style.setProperty("--fit", "1");
            const now = natural(c);
            c.style.setProperty("--fit", fit);
            return Math.abs(now - (naturals.get(c) ?? 0)) > 6;
          });
          if (changed) layout();
        });
      });
      all.forEach((c) => Array.from(c.children).forEach((ch) => ro.observe(ch)));
      const heroBox = heroInner?.parentElement ?? null;
      let heroH = heroBox?.clientHeight ?? 0;
      const roHero = new ResizeObserver(() => {
        if (!heroBox || Math.abs(heroBox.clientHeight - heroH) < 2) return;
        heroH = heroBox.clientHeight;
        fitHero();
      });
      if (heroBox) roHero.observe(heroBox);
      window.addEventListener("resize", layout);

      // quando a rolagem para, leva o próximo cartão pro meio da tela (veja "PARADAS" abaixo)
      let settleT = 0;
      let settling = false;
      let settleTo = 0;
      let settleEnd = 0;
      let lastWheelTs = -1e9;
      let glideDir = 0;
      let lastWheelAt = -1e9; // hora em que a página tratou o último giro
      let gestureDir = 0;
      let gestureUsed = false;
      let dir = 0; // 1 = descendo, -1 = subindo
      // posição na página sem contar a animação de entrada (o transform mexe no getBoundingClientRect)
      const absTop = (el: HTMLElement) => {
        let y = 0;
        let n: HTMLElement | null = el;
        while (n) {
          y += n.offsetTop;
          n = n.offsetParent as HTMLElement | null;
        }
        return y;
      };
      let dragging = false;
      // PARADAS: a abertura (topo), o centro de cada cartão que cabe na tela e, nos cartões altos, o alto (descendo) ou o fim
      // (subindo). Dentro de um cartão alto a rolagem é livre. Quando a pessoa para de rolar, a página desliza até a próxima
      // parada NA DIREÇÃO em que ela rolava - um giro da roda = o próximo cartão chega e fica no meio. Nunca puxa de volta.
      const settle = () => {
        if (dragging || !dir) return;
        // página ocupada: ainda chegando giro da roda - espera o giro acabar antes de deslizar
        if (performance.now() - lastWheelAt < 160) {
          window.clearTimeout(settleT);
          settleT = window.setTimeout(settle, 120);
          return;
        }
        const vh = window.innerHeight;
        const y = window.scrollY;
        const stops: number[] = [0];
        for (const c of all) {
          if (getComputedStyle(c).display === "none") continue;
          const top = absTop(c);
          const h = c.offsetHeight;
          if (c.classList.contains("deck-tall")) {
            const a = top - MARGIN;
            const z = top + h + MARGIN - vh;
            if (y > a + 2 && y < z - 2) return; // lendo um cartão alto: rolagem livre
            stops.push(dir > 0 ? a : z);
          } else {
            stops.push(Math.round(top + h / 2 - vh / 2));
          }
        }
        const ahead = stops.filter((s) => (dir > 0 ? s > y + 6 : s < y - 6));
        if (!ahead.length) return;
        const target = dir > 0 ? Math.min(...ahead) : Math.max(...ahead);
        if (Math.abs(target - y) > vh * 0.95) return; // longe demais (ex.: rodapé) - deixa como está
        settleTo = Math.max(0, Math.min(target, document.documentElement.scrollHeight - vh));
        gestureUsed = true;
        glideDir = settleTo > y ? 1 : -1;
        settling = true;
        window.clearTimeout(settleEnd);
        settleEnd = window.setTimeout(endSettle, 1600); // garantia
        window.scrollTo({ top: settleTo, behavior: reduce ? "auto" : "smooth" });
      };
      // fim do deslize: só quando chegou (ou a pessoa mexeu de novo) - senão o fim do deslize contaria como rolagem e
      // a página andaria mais um cartão sozinha
      function endSettle() {
        settling = false;
        dir = 0;
        window.clearTimeout(settleEnd);
      }
      // a direção vem SÓ do que a pessoa faz (roda do mouse, teclado) - o próprio deslize e o navegador ajustando a página
      // (conteúdo que carrega) não contam como rolagem da pessoa
      // GIRO DA RODA = GESTO. Eventos com menos de 220 ms entre eles (no relógio do próprio evento - não na hora em que a página
      // conseguiu tratar) são o mesmo giro. Um giro move UM cartão: depois que o deslize começou, o resto do giro (e a inércia
      // do touchpad) é engolido. Parou um instante e girou de novo = próximo cartão. Girar pro outro lado cancela na hora.
      const onWheel = (e: WheelEvent) => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.deltaY === 0) return;
        const d = e.deltaY > 0 ? 1 : -1;
        const fresh = e.timeStamp - lastWheelTs > 220 || d !== gestureDir;
        lastWheelTs = e.timeStamp;
        lastWheelAt = performance.now();
        if (fresh) {
          gestureDir = d;
          gestureUsed = false;
        }
        if (gestureUsed) {
          e.preventDefault();
          return;
        }
        if (settling) endSettle();
        dir = d;
      };
      const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 };
      const onKey = (e: KeyboardEvent) => {
        if (settling) endSettle();
        const t = e.target as HTMLElement | null;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        const k = KEYS[e.key];
        dir = k ? (e.key === " " && e.shiftKey ? -1 : k) : 0;
      };
      const onDown = () => {
        dragging = true;
      };
      const onUp = () => {
        dragging = false;
      };
      window.addEventListener("mousedown", onDown, { passive: true });
      window.addEventListener("mouseup", onUp, { passive: true });
      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("keydown", onKey);
      const onScroll = () => {
        if (settling) {
          const y = window.scrollY;
          // chegou (ou passou do ponto, empurrado por um giro atrasado): acabou o deslize
          if (Math.abs(y - settleTo) < 2 || (glideDir > 0 ? y > settleTo : y < settleTo)) endSettle();
          return;
        }
        if (!dir) return;
        window.clearTimeout(settleT);
        settleT = window.setTimeout(settle, 180);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("mousedown", onDown);
        window.removeEventListener("mouseup", onUp);
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("keydown", onKey);
        window.clearTimeout(settleEnd);
        window.clearTimeout(settleT);
        io?.disconnect();
        ro.disconnect();
        roHero.disconnect();
        cancelAnimationFrame(pending);
        window.removeEventListener("resize", layout);
        root.classList.remove("deck-on");
        root.style.removeProperty("--hdr-h");
        if (heroInner) heroInner.style.zoom = "";
        all.forEach((c) => {
          c.style.removeProperty("--fit");
          c.classList.remove("deck-tall", "deck-armed", "deck-in");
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
