"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { TradeCelebration } from "@/components/account/TradeCelebration";
import { disablePush, enablePush, pushFlag, pushSupported } from "@/lib/push-client";

// Sininho do cliente: avisa quando uma operação fecha - com som de dinheiro no lucro e um tom grave e curto na perda.
// Consulta /api/account/alerts a cada 20 s. Som e aviso no aparelho (notificação do sistema) podem ser ligados/desligados.
// O som é gerado no navegador (sem arquivo de áudio). O navegador só libera som depois do primeiro toque na página.
// 2026-11-29: só a conta escolhida no topo do painel (trocar de conta remonta o sininho, com o "já visto" de cada conta).
// Na Dashboard o aviso é o cartão grande com efeitos (TradeCelebration); nas outras páginas, o pequeno do canto.

type Item = { id: number; login: string; symbol: string; side: number; net: number; currency: string | null; closeAt: string; grade: number | null; title: Record<string, string> | null };

const POLL_MS = 20_000;
const SOUND_KEY = "aix_trade_sound";
const SEEN_KEY = "aix_trade_seen";

let audio: AudioContext | null = null;
function getAudio() {
  if (typeof window === "undefined") return null;
  audio ??= new AudioContext();
  return audio;
}

function tone(ctx: AudioContext, type: OscillatorType, freq: number, start: number, dur: number, vol: number, endFreq?: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

// Lucro: "ka-ching" de caixa registradora (estalo da gaveta + duas campainhas metálicas + brilho de moedas).
// Perda: dois tons graves e suaves descendo (aviso calmo, sem alarme).
function play(win: boolean) {
  const ctx = getAudio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  const t = ctx.currentTime + 0.02;
  if (win) {
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const noise = ctx.createBufferSource();
    const hp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    g.gain.value = 0.25;
    noise.buffer = buf;
    noise.connect(hp).connect(g).connect(ctx.destination);
    noise.start(t);
    for (const [f, s] of [
      [2637, 0.06],
      [3520, 0.06],
      [2637, 0.16],
      [3951, 0.16],
    ] as const) {
      tone(ctx, "triangle", f, t + s, 0.7, 0.12);
      tone(ctx, "sine", f * 2.01, t + s, 0.35, 0.03);
    }
    for (let i = 0; i < 5; i++) tone(ctx, "sine", 4200 + i * 380, t + 0.3 + i * 0.045, 0.12, 0.025);
  } else {
    tone(ctx, "triangle", 392, t, 0.28, 0.14, 370);
    tone(ctx, "triangle", 311, t + 0.24, 0.5, 0.13, 262);
  }
}

export function ClientBell({ roomHref, homeHref, login }: { roomHref: string; homeHref: string; login: string }) {
  const t = useTranslations("Portal.bell");
  const locale = useLocale();
  const pathname = usePathname();
  const home = pathname === homeHref || pathname === `${homeHref}/`;
  const seenKey = `${SEEN_KEY}_${login}`;
  const [items, setItems] = useState<Item[]>([]);
  const [seen, setSeen] = useState(0);
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(true);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  // aviso no aparelho com o app fechado (Web Push): quando ligado, o próprio servidor avisa e a página não repete a notificação
  const [push, setPush] = useState(false);
  const pushRef = useRef(false);
  const [ring, setRing] = useState(0);
  const [toast, setToast] = useState<Item | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const lastId = useRef<number | null>(null);
  const soundRef = useRef(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 64, left: 12 });
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (i: Item) => `${i.net > 0 ? "+" : i.net < 0 ? "-" : ""}${nf.format(Math.abs(i.net))}${i.currency ? ` ${i.currency}` : ""}`;
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

  const notifyDevice = useCallback(
    (i: Item) => {
      if (pushRef.current || typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return;
      const title = i.net >= 0 ? t("winTitle", { symbol: i.symbol }) : t("lossTitle", { symbol: i.symbol });
      const body = `${money(i)} · ${t("account", { login: i.login })}`;
      navigator.serviceWorker?.ready
        .then((reg) => reg.showNotification(title, { body, icon: "/app/icon-192.png", badge: "/app/icon-192.png", tag: `trades-${i.login}`, renotify: true, data: { url: roomHref } } as NotificationOptions))
        .catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, roomHref, locale]
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/account/alerts?login=${encodeURIComponent(login)}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items: Item[] };
      const newest = data.items[0]?.id ?? 0;
      if (lastId.current !== null && newest > lastId.current) {
        const fresh = data.items.filter((i) => i.id > lastId.current!);
        const top = fresh[0];
        if (top) {
          if (soundRef.current) play(fresh.reduce((s, i) => s + i.net, 0) >= 0);
          setRing((r) => r + 1);
          setToast(top);
          fresh.slice(0, 3).forEach(notifyDevice);
        }
      }
      lastId.current = newest;
      setItems(data.items);
    } catch {}
  }, [notifyDevice, login, setToast]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SOUND_KEY) !== "off";
      soundRef.current = saved;
      const seenId = Number(localStorage.getItem(seenKey) ?? 0);
      setTimeout(() => {
        setSound(saved);
        setSeen(seenId);
        setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
      }, 0);
      // já deu permissão antes: renova a inscrição deste aparelho (a não ser que o cliente tenha desligado)
      if (pushSupported() && Notification.permission === "granted" && pushFlag() !== "0")
        void enablePush(locale).then((on) => {
          pushRef.current = on;
          setPush(on);
        });
    } catch {}
    const unlock = () => void getAudio()?.resume();
    window.addEventListener("pointerdown", unlock, { once: true });
    const first = setTimeout(load, 0);
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pointerdown", unlock);
    };
  }, [load, seenKey, locale]);

  useEffect(() => {
    if (!toast || home) return;
    const id = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(id);
  }, [toast, home]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const unread = items.filter((i) => i.id > seen).length;

  function toggle() {
    const next = !open;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (next && rect) {
      const width = Math.min(384, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
      setPos({ top: rect.bottom + 10, left });
    }
    setOpen(next);
    setToast(null);
    if (next && items[0]) {
      setSeen(items[0].id);
      try {
        localStorage.setItem(seenKey, String(items[0].id));
      } catch {}
    }
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    soundRef.current = next;
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {}
    if (next) play(true);
  }

  async function askPermission() {
    if (typeof Notification === "undefined") return;
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    setPerm(p);
    if (p !== "granted") return;
    const on = await enablePush(locale);
    pushRef.current = on;
    setPush(on);
  }

  async function turnOffPush() {
    pushRef.current = false;
    setPush(false);
    await disablePush();
  }

  return (
    <div ref={panelRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={t("label", { count: unread })}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-brand-ink-dim transition hover:bg-brand-surface-2 hover:text-brand-ink"
      >
        <svg key={`sino-${ring}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`h-5 w-5 ${ring ? "bell-ring" : ""}`} aria-hidden>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span key={`num-${unread}`} className="badge-pop absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-[18px] text-white shadow-[0_0_10px_rgba(239,68,68,0.6)]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{ top: pos.top, left: pos.left }}
          className="animate-slide-down fixed z-[70] flex max-h-[75vh] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-brand-hairline bg-brand-surface/95 shadow-2xl shadow-black/50 backdrop-blur"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-hairline px-4 py-3">
            <p className="font-display text-sm font-bold text-chrome">{t("title")}</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={toggleSound}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${sound ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim"}`}
              >
                {sound ? `🔔 ${t("soundOn")}` : `🔕 ${t("soundOff")}`}
              </button>
              {push ? (
                <button type="button" onClick={turnOffPush} title={t("deviceOnHint")} className="rounded-full bg-brand-accent/15 px-2.5 py-1 text-[11px] font-semibold text-brand-accent">
                  📲 {t("deviceOn")}
                </button>
              ) : (
                (perm === "default" || (perm === "granted" && pushSupported())) && (
                  <button type="button" onClick={askPermission} title={t("deviceHint")} className="rounded-full bg-brand-surface-2 px-2.5 py-1 text-[11px] font-semibold text-brand-ink hover:text-brand-accent">
                    📲 {t("device")}
                  </button>
                )
              )}
            </div>
          </div>
          <ul className="panel-scroll-area flex-1 overflow-y-auto py-1">
            {items.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-brand-ink-dim">{t("empty")}</li>
            ) : (
              items.map((i) => (
                <li key={i.id}>
                  <a href={roomHref} className="flex gap-3 px-4 py-2.5 transition hover:bg-brand-surface-2">
                    <span className="mt-0.5 text-base leading-none">{i.net >= 0 ? "💰" : "🛡️"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-brand-ink">
                        <span className="font-mono font-semibold">{i.symbol}</span> · {t(i.side === 0 ? "buy" : "sell")} ·{" "}
                        <span className={`font-mono font-bold ${i.net >= 0 ? "text-brand-accent" : "text-red-400"}`}>{money(i)}</span>
                      </span>
                      {i.title && <span className="block truncate text-xs text-brand-ink-dim">{i.title[locale] ?? i.title.pt}</span>}
                      <span className="block text-[11px] text-brand-ink-dim">
                        {t("account", { login: i.login })} · {time.format(new Date(i.closeAt))}
                        {i.grade != null ? ` · ${t("grade", { grade: i.grade })}` : ""}
                      </span>
                    </span>
                  </a>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      {toast && !open && home && <TradeCelebration key={toast.id} item={toast} onOpen={() => (location.href = roomHref)} onClose={closeToast} />}

      {toast && !open && !home && (
        <button
          type="button"
          onClick={toggle}
          className={`animate-slide-down fixed bottom-5 right-5 z-[70] flex max-w-sm items-center gap-3 rounded-2xl border bg-brand-surface/95 px-4 py-3 text-left shadow-2xl shadow-black/50 backdrop-blur ${
            toast.net >= 0 ? "border-brand-accent/50" : "border-red-400/50"
          }`}
        >
          <span className="text-2xl">{toast.net >= 0 ? "💰" : "🛡️"}</span>
          <span className="min-w-0">
            <span className={`block text-sm font-semibold ${toast.net >= 0 ? "text-brand-accent" : "text-red-300"}`}>
              {toast.net >= 0 ? t("winTitle", { symbol: toast.symbol }) : t("lossTitle", { symbol: toast.symbol })}
            </span>
            <span className="block truncate text-xs text-brand-ink-dim">
              {money(toast)} · {t("account", { login: toast.login })}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
