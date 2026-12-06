"use client";

import { useEffect, useRef, useState } from "react";

// Avisos da Home (2026-12-05): "Cliente do <país> lucrou +$X na estratégia Y". Só conta real de cliente (ver lib/home-feed.ts).
// Um de cada vez, no canto de baixo à esquerda (o foguetinho fica à direita), some sozinho. Som curtinho e baixo só depois
// que a pessoa já mexeu na página (o navegador bloqueia antes) e com botão pra desligar (guardado no aparelho).
type L = { pt: string; en: string; es: string };
type Item = { id: string; kind: "robot" | "news" | "signals"; country: string | null; symbol: string; net: number; currency: string; strategy: L | null; at: string };
export type ToastLabels = { robot: string; robotNamed: string; news: string; signals: string; someone: string; from: string; ago: string; now: string; mute: string; unmute: string; close: string };

const SHOW_MS = 6500;
const GAP_MS = 14000;
const FIRST_MS = 7000;

const flag = (cc: string) => cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

function ding() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.4);
    o.onended = () => ctx.close();
  } catch {
    /* sem som, tudo bem */
  }
}

export function HomeToasts({ locale, labels }: { locale: string; labels: ToastLabels }) {
  const [items, setItems] = useState<Item[]>([]);
  const [cur, setCur] = useState<Item | null>(null);
  const [visible, setVisible] = useState(false);
  const [sound, setSound] = useState(true);
  const touched = useRef(false);
  const idx = useRef(0);
  const closed = useRef(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("aix_toast_sound") === "0") setSound(false);
      if (sessionStorage.getItem("aix_toast_off") === "1") closed.current = true;
    } catch {
      /* armazenamento bloqueado */
    }
    const mark = () => (touched.current = true);
    window.addEventListener("pointerdown", mark, { once: true });
    window.addEventListener("keydown", mark, { once: true });
    window.addEventListener("scroll", mark, { once: true, passive: true });
    fetch("/api/public/feed", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: Item[] } | null) => setItems(d?.items ?? []))
      .catch(() => {});
    return () => {
      window.removeEventListener("pointerdown", mark);
      window.removeEventListener("keydown", mark);
      window.removeEventListener("scroll", mark);
    };
  }, []);

  useEffect(() => {
    if (!items.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let hideT = 0;
    const show = () => {
      if (closed.current || document.hidden) return;
      const it = items[idx.current % items.length];
      idx.current++;
      setCur(it);
      setVisible(true);
      if (sound && touched.current && !reduce) ding();
      hideT = window.setTimeout(() => setVisible(false), SHOW_MS);
    };
    const first = window.setTimeout(show, FIRST_MS);
    const every = window.setInterval(show, SHOW_MS + GAP_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      window.clearTimeout(hideT);
    };
  }, [items, sound]);

  if (!cur) return null;
  const nf = new Intl.NumberFormat(locale, { style: "currency", currency: cur.currency || "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let country = "";
  try {
    country = cur.country ? (new Intl.DisplayNames([locale], { type: "region" }).of(cur.country) ?? cur.country) : "";
  } catch {
    country = cur.country ?? "";
  }
  const who = cur.country ? labels.from.replace("{country}", country) : labels.someone;
  const money = `+${nf.format(cur.net)}`;
  const strat = cur.strategy ? (locale === "pt" || locale === "es" || locale === "en" ? cur.strategy[locale] : cur.strategy.en) : "";
  const tpl = cur.kind === "signals" ? labels.signals : cur.kind === "news" ? labels.news : strat ? labels.robotNamed : labels.robot;
  const text = tpl.replace("{who}", who).replace("{money}", money).replace("{strategy}", strat).replace("{symbol}", cur.symbol);
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(cur.at)) / 60000));
  const ago = mins < 2 ? labels.now : mins < 60 ? labels.ago.replace("{t}", `${mins} min`) : labels.ago.replace("{t}", `${Math.round(mins / 60)} h`);

  // 2026-12-06 (Alesson): faixa FINA de ponta a ponta no rodapé da tela (antes um cartão alto no canto)
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-0 bottom-0 z-40 transition-all duration-500 ${visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"}`}
    >
      <div className="relative flex h-9 items-center gap-2 border-t border-brand-accent/40 bg-brand-bg/95 pl-3 pr-16 backdrop-blur sm:h-10 sm:gap-3 sm:pl-6 sm:pr-24">
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-accent to-transparent" aria-hidden="true" />
        <span className="live-dot shrink-0" aria-hidden="true" />
        <span className="shrink-0 text-base leading-none" aria-hidden="true">
          {cur.country ? flag(cur.country) : "🌍"}
        </span>
        <p className="min-w-0 flex-1 truncate text-[12px] text-brand-ink sm:text-[13px]">
          {text} <span className="text-brand-ink-dim">· {ago}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            const v = !sound;
            setSound(v);
            try {
              localStorage.setItem("aix_toast_sound", v ? "1" : "0");
            } catch {}
          }}
          className="shrink-0 text-xs text-brand-ink-dim hover:text-brand-accent"
          aria-label={sound ? labels.mute : labels.unmute}
          title={sound ? labels.mute : labels.unmute}
        >
          {sound ? "🔊" : "🔇"}
        </button>
        <button
          type="button"
          onClick={() => {
            closed.current = true;
            setVisible(false);
            try {
              sessionStorage.setItem("aix_toast_off", "1");
            } catch {}
          }}
          className="h-6 w-6 shrink-0 rounded-full text-base leading-none text-brand-ink-dim hover:text-brand-ink"
          aria-label={labels.close}
        >
          ×
        </button>
      </div>
    </div>
  );
}
