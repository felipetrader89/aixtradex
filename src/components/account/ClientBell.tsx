"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { ToBody } from "@/components/ui/ToBody";
import { TradeCelebration } from "@/components/account/TradeCelebration";
import { ScreenFx } from "@/components/account/ScreenFx";
import { disablePush, enablePush, pushFlag, pushSupported } from "@/lib/push-client";
import { playSound, preloadSounds, unlockAudio } from "@/lib/sound-player";
import { CLIENT_EVENTS, GROUP_I18N, SOUNDS, SOUND_DEFAULT, SOUND_GROUPS, soundLabel } from "@/lib/sound-catalog";
import { TileBody, tileClass } from "@/components/ui/Tiles";
import { TONE_STRIP } from "@/components/notifications/NotifCards";
import type { NotifTone } from "@/lib/notification-report";

// Sininho do cliente: avisa quando uma operação fecha - com som de dinheiro no lucro e um tom grave e curto na perda.
// Consulta /api/account/alerts a cada 20 s. Som e aviso no aparelho (notificação do sistema) podem ser ligados/desligados.
// O som é gerado no navegador (sem arquivo de áudio). O navegador só libera som depois do primeiro toque na página.
// 2026-11-29: só a conta escolhida no topo do painel (trocar de conta remonta o sininho, com o "já visto" de cada conta).
// Na Dashboard o aviso é o cartão grande com efeitos (TradeCelebration); nas outras páginas, o pequeno do canto.

// 2026-11-30: alerta de preço que disparou (Mesa Pro) + efeito de tela cheia (confete no lucro, vidro trincando na perda) e som mais alto.
type PriceAlert = { id: number; symbol: string; price: number; direction: "above" | "below"; triggeredAt: string | null };
type Item = { id: number; login: string; symbol: string; side: number; net: number; currency: string | null; closeAt: string; grade: number | null; title: Record<string, string> | null };

const POLL_MS = 20_000;
const TAB_KEY = "aix_bell_tab";
const BELL_TABS = ["all", "trades", "signals", "notices", "affiliates"] as const;
type BellTab = (typeof BELL_TABS)[number];
const TAB_ICON: Record<BellTab, string> = { all: "🔔", trades: "💹", signals: "📡", notices: "📣", affiliates: "🤝" };
const NOTICE_CAT: Record<string, BellTab> = { signalNew: "signals", signalTarget: "signals", signalClosed: "signals", commission: "affiliates" };
const NOTICE_LOOK: Record<string, [string, NotifTone]> = {
  signalNew: ["🛰️", "sky"],
  signalTarget: ["🎯", "green"],
  signalClosed: ["📡", "sky"],
  goal: ["🏆", "green"],
  dayLoss: ["🛑", "red"],
  offline: ["⚠️", "amber"],
  news: ["📰", "amber"],
  analysis: ["🧠", "violet"],
  commission: ["🎁", "violet"],
  license: ["🔑", "amber"],
  update: ["⬆️", "sky"],
};
type BellRow = { key: string; cat: BellTab; tone: NotifTone; icon: string; title: string; body: string; at: string; href: string; unread: boolean; trade?: Item };
const SOUND_KEY = "aix_trade_sound";
const SEEN_KEY = "aix_trade_seen";
const FX_KEY = "aix_trade_fx";
const ALERT_SEEN_KEY = "aix_alert_seen";
// 2026-12-05: sons de arquivo (dinheiro, vidro, sinos) escolhidos pelo admin em Configurações → Sons e avisos; cada cliente pode
// trocar o seu no sininho ("Meus sons", guardado no aparelho). Avisos novos (sinal novo, alvo, meta, robô parado, notícia...) vêm
// em "notices" e também tocam.
type Notice = { id: number; kind: string; title: string; body: string; href: string | null; at: string };
type Sounds = { volume: number; map: Record<string, string> };
const MY_SOUND_KEY = "aix_snd_";
const NOTICE_SEEN_KEY = "aix_notice_seen";
const PICK_EVENTS = ["win", "loss", "alert", "signalNew", "signalTarget", "signalClosed", "goal", "news", "analysis"];
const PRIORITY = ["dayLoss", "offline", "goal", "commission", "signalNew", "signalTarget", "signalClosed", "news", "analysis", "license", "update"];
let soundsCfg: Sounds = { volume: SOUND_DEFAULT.volume, map: SOUND_DEFAULT.client };
function mySound(ev: string) {
  try {
    const v = localStorage.getItem(MY_SOUND_KEY + ev);
    if (v) return v;
  } catch {}
  return soundsCfg.map[ev] ?? SOUND_DEFAULT.client[ev];
}
function playEv(ev: string) {
  void playSound(mySound(ev), soundsCfg.volume);
}
function play(win: boolean) {
  playEv(win ? "win" : "loss");
}
function chime() {
  playEv("alert");
}

export function ClientBell({ roomHref, homeHref, toolsHref, login }: { roomHref: string; homeHref: string; toolsHref: string; login: string }) {
  const t = useTranslations("Portal.bell");
  const locale = useLocale();
  const pathname = usePathname();
  const home = pathname === homeHref || pathname === `${homeHref}/`;
  // 2026-12-05 (Alesson): avisos de TODAS as contas do cliente (cada aviso mostra o número da conta), não só a escolhida no topo
  const seenKey = `${SEEN_KEY}_all`;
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
  const [fx, setFx] = useState<{ key: number; win: boolean; text: string; label: string } | null>(null);
  const [fxOn, setFxOn] = useState(true);
  const fxRef = useRef(true);
  const closeFx = useCallback(() => setFx(null), []);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [noticeSeen, setNoticeSeen] = useState(0);
  const lastNotice = useRef<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [tab, setTab] = useState<BellTab>("all");
  // o que já tinha sido visto ANTES de abrir: com a caixa aberta as novas continuam marcadas (bolinha verde e número nas abas)
  const [snap, setSnap] = useState<{ t: number; n: number; a: number } | null>(null);
  const [mine, setMine] = useState<Record<string, string>>({});
  const [alertSeen, setAlertSeen] = useState(0);
  const [alertToast, setAlertToast] = useState<PriceAlert | null>(null);
  const lastAlert = useRef<number | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const lastId = useRef<number | null>(null);
  const soundRef = useRef(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  // computador: as notificações abrem num painel na lateral direita (2026-11-30); celular: a caixa embaixo do sino
  const [side, setSide] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 64, left: 12 });
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (i: Item) => `${i.net > 0 ? "+" : i.net < 0 ? "-" : ""}${nf.format(Math.abs(i.net))}${i.currency ? ` ${i.currency}` : ""}`;
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  const pf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 5 });

  const notifyDevice = useCallback(
    (i: Item) => {
      if (pushRef.current || typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return;
      const title = i.net >= 0 ? t("winTitle", { symbol: i.symbol }) : t("lossTitle", { symbol: i.symbol });
      const body = `${money(i)} · ${t("account", { login: i.login })}`;
      navigator.serviceWorker?.ready
        .then((reg) => reg.showNotification(title, { body, icon: "/app/app-icon-192.png", badge: "/app/app-icon-192.png", tag: `trades-${i.login}`, renotify: true, data: { url: roomHref } } as NotificationOptions))
        .catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, roomHref, locale]
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/account/alerts?locale=${locale}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items: Item[]; priceAlerts?: PriceAlert[]; notices?: Notice[]; sounds?: Sounds };
      if (data.sounds) soundsCfg = data.sounds;
      const nt = data.notices ?? [];
      const newestN = nt.reduce((m, n) => Math.max(m, n.id), 0);
      if (lastNotice.current !== null) {
        const freshN = nt.filter((n) => n.id > lastNotice.current!);
        if (freshN.length) {
          const top = [...freshN].sort((x, y) => PRIORITY.indexOf(x.kind) - PRIORITY.indexOf(y.kind))[0];
          if (soundRef.current) playEv(top.kind);
          setRing((r) => r + 1);
          if (!pushRef.current && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden)
            navigator.serviceWorker?.ready.then((reg) => reg.showNotification(top.title, { body: top.body, icon: "/app/app-icon-192.png", badge: "/app/app-icon-192.png", tag: `notice-${top.id}`, data: { url: `/${locale}${top.href ?? "/account"}` } })).catch(() => {});
        }
      }
      lastNotice.current = Math.max(lastNotice.current ?? 0, newestN);
      setNotices(nt);
      const pa = data.priceAlerts ?? [];
      const newestAlert = pa.reduce((m, a) => Math.max(m, a.id), 0);
      if (lastAlert.current !== null) {
        const freshA = pa.filter((a) => a.id > lastAlert.current!);
        if (freshA[0]) {
          if (soundRef.current) chime();
          setRing((r) => r + 1);
          setAlertToast(freshA[0]);
        }
      }
      lastAlert.current = Math.max(lastAlert.current ?? 0, newestAlert);
      setAlerts(pa);
      const newest = data.items[0]?.id ?? 0;
      if (lastId.current !== null && newest > lastId.current) {
        const fresh = data.items.filter((i) => i.id > lastId.current!);
        const top = fresh[0];
        if (top) {
          const sum = fresh.reduce((s, i) => s + i.net, 0);
          if (soundRef.current) play(sum >= 0);
          if (fxRef.current) {
            const cur = fresh[0].currency ? ` ${fresh[0].currency}` : "";
            const label = fresh.length === 1 ? t(sum >= 0 ? "winTitle" : "lossTitle", { symbol: fresh[0].symbol }) : t("fxMany", { n: fresh.length });
            setFx({ key: newest, win: sum >= 0, text: `${sum > 0 ? "+" : sum < 0 ? "-" : ""}${nf.format(Math.abs(sum))}${cur}`, label });
          }
          setRing((r) => r + 1);
          setToast(top);
          fresh.slice(0, 3).forEach(notifyDevice);
        }
      }
      lastId.current = newest;
      setItems(data.items);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifyDevice, login, setToast, locale]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SOUND_KEY) !== "off";
      soundRef.current = saved;
      const fxSaved = localStorage.getItem(FX_KEY) !== "off";
      fxRef.current = fxSaved;
      const seenId = Number(localStorage.getItem(seenKey) ?? 0);
      const alertSeenId = Number(localStorage.getItem(ALERT_SEEN_KEY) ?? 0);
      const noticeSeenId = Number(localStorage.getItem(NOTICE_SEEN_KEY) ?? 0);
      const my: Record<string, string> = {};
      for (const ev of PICK_EVENTS) {
        const v = localStorage.getItem(MY_SOUND_KEY + ev);
        if (v) my[ev] = v;
      }
      const savedTab = localStorage.getItem(TAB_KEY) as BellTab | null;
      setTimeout(() => {
        if (savedTab && (BELL_TABS as readonly string[]).includes(savedTab)) setTab(savedTab);
        setSound(saved);
        setFxOn(fxSaved);
        setSeen(seenId);
        setAlertSeen(alertSeenId);
        setNoticeSeen(noticeSeenId);
        setMine(my);
        setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
      }, 0);
      // já deu permissão antes: renova a inscrição deste aparelho (a não ser que o cliente tenha desligado)
      if (pushSupported() && Notification.permission === "granted" && pushFlag() !== "0")
        void enablePush(locale).then((on) => {
          pushRef.current = on;
          setPush(on);
        });
    } catch {}
    const unlock = () => {
      unlockAudio();
      preloadSounds([mySound("win"), mySound("loss")]);
    };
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
      const n = e.target as Node;
      if (panelRef.current?.contains(n) || drawerRef.current?.contains(n) || dropRef.current?.contains(n)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  useEffect(() => {
    if (!alertToast) return;
    const id = setTimeout(() => setAlertToast(null), 9000);
    return () => clearTimeout(id);
  }, [alertToast]);

  const unread = items.filter((i) => i.id > seen).length + alerts.filter((a) => a.id > alertSeen).length + notices.filter((n) => n.id > noticeSeen).length;

  function toggle() {
    const next = !open;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (next && rect) {
      const width = Math.min(384, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
      setPos({ top: rect.bottom + 10, left });
    }
    setSide(window.matchMedia("(min-width: 1024px)").matches);
    setSnap(next ? { t: seen, n: noticeSeen, a: alertSeen } : null);
    setOpen(next);
    setToast(null);
    setAlertToast(null);
    const topAlert = alerts.reduce((m, a) => Math.max(m, a.id), 0);
    if (next && topAlert) {
      setAlertSeen(topAlert);
      try {
        localStorage.setItem(ALERT_SEEN_KEY, String(topAlert));
      } catch {}
    }
    const topNotice = notices.reduce((m, n) => Math.max(m, n.id), 0);
    if (next && topNotice) {
      setNoticeSeen(topNotice);
      try {
        localStorage.setItem(NOTICE_SEEN_KEY, String(topNotice));
      } catch {}
    }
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

  function toggleFx() {
    const next = !fxOn;
    setFxOn(next);
    fxRef.current = next;
    try {
      localStorage.setItem(FX_KEY, next ? "on" : "off");
    } catch {}
    if (next) setFx({ key: Date.now(), win: true, text: "+10,00", label: t("fxTest") });
  }

  function pickSound(ev: string, id: string) {
    const next = { ...mine };
    if (id) next[ev] = id;
    else delete next[ev];
    setMine(next);
    try {
      if (id) localStorage.setItem(MY_SOUND_KEY + ev, id);
      else localStorage.removeItem(MY_SOUND_KEY + ev);
    } catch {}
    playEv(ev);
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

  // 2026-12-06: uma lista só (operações + avisos + alertas de preço), separada por abas
  const rows: BellRow[] = [
    ...items.map((i): BellRow => ({ key: `t${i.id}`, cat: "trades", tone: i.net >= 0 ? "win" : "loss", icon: i.net >= 0 ? "💰" : "🛡️", title: "", body: "", at: i.closeAt, href: i.symbol.startsWith("📡") ? `${homeHref}/signals` : roomHref, unread: i.id > (snap?.t ?? seen), trade: i })),
    ...notices.map((n): BellRow => ({ key: `n${n.id}`, cat: NOTICE_CAT[n.kind] ?? "notices", tone: NOTICE_LOOK[n.kind]?.[1] ?? "dim", icon: NOTICE_LOOK[n.kind]?.[0] ?? "🔔", title: n.title, body: n.body, at: n.at, href: `/${locale}${n.href ?? "/account"}`, unread: n.id > (snap?.n ?? noticeSeen) })),
    ...alerts.map((a): BellRow => ({ key: `a${a.id}`, cat: "notices", tone: "amber", icon: "🎯", title: t("alertHit", { symbol: a.symbol, price: pf.format(a.price) }), body: t(a.direction === "above" ? "alertUp" : "alertDown"), at: a.triggeredAt ?? new Date(0).toISOString(), href: `${toolsHref}#${a.symbol}`, unread: a.id > (snap?.a ?? alertSeen) })),
  ].sort((x, y) => y.at.localeCompare(x.at));
  const shown = tab === "all" ? rows : rows.filter((r) => r.cat === tab);
  function pickTab(k: BellTab) {
    setTab(k);
    try {
      localStorage.setItem(TAB_KEY, k);
    } catch {}
  }

  const panelBody = (
    <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-hairline px-4 py-3 pr-12 lg:pr-12">
            <p className="font-display text-sm font-bold text-chrome">{t("title")}</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={toggleSound}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${sound ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim"}`}
              >
                {sound ? `🔔 ${t("soundOn")}` : `🔕 ${t("soundOff")}`}
              </button>
              <button
                type="button"
                onClick={() => setPicker((v) => !v)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${picker ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim hover:text-brand-ink"}`}
              >
                🎵 {t("mySounds")}
              </button>
              <button
                type="button"
                onClick={toggleFx}
                title={t("fxHint")}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${fxOn ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim"}`}
              >
                🎉 {t(fxOn ? "fxOn" : "fxOff")}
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
          {picker && (
            <div className="border-b border-brand-hairline px-4 py-3">
              <p className="mb-2 text-[11px] text-brand-ink-dim">{t("mySoundsHint")}</p>
              <div className="flex flex-col gap-2">
                {CLIENT_EVENTS.filter((e) => PICK_EVENTS.includes(e.key)).map((e) => (
                  <div key={e.key} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 text-[11px] font-semibold text-brand-ink">{t(`ev.${e.key}`)}</span>
                    <select
                      value={mine[e.key] ?? ""}
                      onChange={(x) => pickSound(e.key, x.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-brand-hairline bg-brand-surface-2 px-2 py-1 text-[11px] text-brand-ink"
                    >
                      <option value="">{t("soundDefault")}</option>
                      {SOUND_GROUPS.map((g) => (
                        <optgroup key={g.key} label={GROUP_I18N[g.key][locale === "pt" ? 0 : locale === "es" ? 2 : 1]}>
                          {SOUNDS.filter((x) => x.group === g.key).map((x) => (
                            <option key={x.id} value={x.id}>
                              {soundLabel(x.id, locale)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <button type="button" onClick={() => playEv(e.key)} aria-label={t("soundTest")} className="shrink-0 rounded-full bg-brand-surface-2 px-2 py-1 text-[11px] text-brand-accent hover:bg-brand-accent/15">
                      ▶
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* 2026-12-06: abas em quadrados (Todas, Operações, Sinais, Avisos, Afiliados) com o número de novas em cada */}
          <div className="grid grid-cols-5 gap-1 border-b border-brand-hairline px-2 py-2">
            {BELL_TABS.map((k) => {
              const n = rows.filter((r) => r.unread && (k === "all" || r.cat === k)).length;
              return (
                <button key={k} type="button" onClick={() => pickTab(k)} className={`${tileClass(tab === k, "accent", true)} !min-h-[2.9rem]`}>
                  <TileBody icon={TAB_ICON[k]} label={t(`tabs.${k}`)} />
                  {n > 0 && <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-red-500 px-1 text-center text-[9px] font-bold leading-4 text-white">{n > 9 ? "9+" : n}</span>}
                </button>
              );
            })}
          </div>
          <ul className="panel-scroll-area flex-1 overflow-y-auto py-1">
            {shown.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-brand-ink-dim">{tab === "all" ? t("empty") : t("tabEmpty")}</li>
            ) : (
              shown.slice(0, 40).map((r) => (
                <li key={r.key}>
                  <a
                    href={r.href}
                    className={`mx-2 my-1 flex gap-3 rounded-xl border-l-4 px-3 py-2.5 transition hover:brightness-125 ${TONE_STRIP[r.tone]} ${r.unread ? "ring-1 ring-inset ring-white/10" : ""}`}
                  >
                    <span className="mt-0.5 text-base leading-none">{r.icon}</span>
                    <span className="min-w-0 flex-1">
                      {r.trade ? (
                        <>
                          <span className="block text-sm text-brand-ink">
                            <span className="font-mono font-semibold">{r.trade.symbol}</span> · {t(r.trade.side === 0 ? "buy" : "sell")} ·{" "}
                            <span className={`font-mono font-bold ${r.trade.net >= 0 ? "text-brand-accent" : "text-red-400"}`}>{money(r.trade)}</span>
                          </span>
                          {r.trade.title && <span className="block truncate text-xs text-brand-ink-dim">{r.trade.title[locale] ?? r.trade.title.pt}</span>}
                          <span className="block text-[11px] text-brand-ink-dim">
                            {t("account", { login: r.trade.login })} · {time.format(new Date(r.at))}
                            {r.trade.grade != null ? ` · ${t("grade", { grade: r.trade.grade })}` : ""}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="block text-sm text-brand-ink">{r.title}</span>
                          <span className="block truncate text-[11px] text-brand-ink-dim">
                            {r.body ? `${r.body} · ` : ""}
                            {time.format(new Date(r.at))}
                          </span>
                        </>
                      )}
                    </span>
                    {r.unread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#33D6A0] shadow-[0_0_8px_rgba(51,214,160,0.9)]" />}
                  </a>
                </li>
              ))
            )}
          </ul>
          <div className="grid grid-cols-2 border-t border-brand-hairline text-center text-xs font-semibold">
            <a href={`${homeHref}/notifications${tab === "all" ? "" : `?c=${tab}`}`} className="border-r border-brand-hairline px-3 py-2.5 text-brand-accent hover:bg-brand-surface-2">
              📋 {t("seeAll")} →
            </a>
            <a href={toolsHref} className="px-3 py-2.5 text-brand-accent hover:bg-brand-surface-2">
              🎯 {t("alertsCreate")}
            </a>
          </div>
    </>
  );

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

      {open && !side && (
        <ToBody>
        <div
          ref={dropRef}
          style={{ top: pos.top, left: pos.left }}
          className="animate-slide-down fixed z-[70] flex max-h-[75vh] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border-2 border-[#33D6A0]/80 bg-brand-surface shadow-[0_0_40px_rgba(51,214,160,0.25)]"
        >
          {panelBody}
        </div>
        </ToBody>
      )}

      {open &&
        side &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[84] bg-black/40 backdrop-blur-[2px]" aria-hidden />
            <div
              ref={drawerRef}
              role="dialog"
              aria-label={t("title")}
              className="bell-drawer fixed inset-y-0 right-0 z-[85] flex w-[26rem] max-w-[92vw] flex-col border-l-2 border-[#33D6A0] bg-brand-surface shadow-[-10px_0_50px_rgba(51,214,160,0.28)]"
            >
              {/* 2026-12-06: visual novo - borda verde neon (o admin é dourado) */}
              <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#33D6A0] to-transparent" aria-hidden />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
              >
                ✕
              </button>
              {panelBody}
            </div>
          </>,
          document.body
        )}

      {fx && <ScreenFx key={fx.key} win={fx.win} text={fx.text} label={fx.label} onDone={closeFx} />}

      {alertToast && !open && (
        <ToBody>
        <a
          href={`${toolsHref}#${alertToast.symbol}`}
          className="animate-slide-down fixed bottom-5 left-5 z-[70] flex max-w-[min(24rem,calc(100vw-2.5rem))] items-center gap-3 rounded-2xl border border-amber-300/50 bg-brand-surface/95 px-4 py-3 text-left shadow-2xl shadow-black/50 backdrop-blur"
        >
          <span className="text-2xl">🎯</span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-amber-200">{t("alertHit", { symbol: alertToast.symbol, price: pf.format(alertToast.price) })}</span>
            <span className="block truncate text-xs text-brand-ink-dim">{t(alertToast.direction === "above" ? "alertUp" : "alertDown")}</span>
          </span>
        </a>
        </ToBody>
      )}

      {toast && !open && home && (
        <ToBody>
          <TradeCelebration key={toast.id} item={toast} onOpen={() => (location.href = roomHref)} onClose={closeToast} />
        </ToBody>
      )}

      {toast && !open && !home && (
        <ToBody>
        <button
          type="button"
          onClick={toggle}
          className={`animate-slide-down fixed bottom-5 right-5 z-[70] flex max-w-[min(24rem,calc(100vw-2.5rem))] items-center gap-3 rounded-2xl border bg-brand-surface/95 px-4 py-3 text-left shadow-2xl shadow-black/50 backdrop-blur ${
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
        </ToBody>
      )}
    </div>
  );
}
