"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ToBody } from "@/components/ui/ToBody";
import Link from "next/link";
import { ScreenFx } from "@/components/account/ScreenFx";
import { playSound, preloadSounds, unlockAudio } from "@/lib/sound-player";
import { SOUND_DEFAULT } from "@/lib/sound-catalog";
import "flag-icons/css/flag-icons.min.css";
import { TileBody, tileClass } from "@/components/ui/Tiles";
import { TONE_STRIP } from "@/components/notifications/NotifCards";
import type { NotifTone } from "@/lib/notification-report";

// Sininho do admin: avisa (com som) quando cliente se cadastra, entra no portal, faz pedido, paga ou pede acesso.
// 2026-11-30: também as operações fechadas de TODAS as contas (vitória/perda com o mesmo som e efeito de tela do cliente),
// abas (Tudo, Vendas, Operações, Clientes), escolha de quais operações avisam (todas, só reais, nenhuma) e, no computador,
// painel na lateral direita. Consulta /api/admin/activity a cada 15 s. Som e efeitos podem ser desligados.

type Kind = "signup" | "online" | "order" | "paid" | "claim" | "ai" | "signal" | "signalNew" | "payout" | "commission" | "referral" | "download" | "engine" | "offline" | "trial";
type Item = { id: number; kind: Kind; email: string | null; name: string | null; detail: string | null; createdAt: string };
type Trade = { id: number; login: string; symbol: string; side: number; lots: number; net: number; currency: string | null; demo: boolean; closeAt: string };
type Visitor = { id: string; country: string | null; path: string | null; firstSeen: string; device: string | null };
type Feed = { sounds?: { volume: number; map: Record<string, string> }; unread: number; seen: number; online: { email: string; name: string | null; lastSeenAt: string }[]; items: Item[]; trades: Trade[]; visitors: Visitor[] };
type TradesMode = "all" | "real" | "off";
type Tab = "all" | "sales" | "trades" | "signals" | "clients" | "affiliates" | "system";
const TABS: [Tab, string, string][] = [
  ["all", "🔔", "Tudo"],
  ["sales", "💵", "Vendas"],
  ["trades", "💹", "Operações"],
  ["signals", "📡", "Sinais"],
  ["clients", "👥", "Clientes"],
  ["affiliates", "🤝", "Afiliados"],
  ["system", "🛠️", "Sistema"],
];
const TAB_KEY = "aix_admin_bell_tab";

const POLL_MS = 15_000;
const SOUND_KEY = "aix_admin_sound";
const FX_KEY = "aix_admin_fx";
const TRADES_KEY = "aix_admin_trades";
const TRADE_SEEN_KEY = "aix_admin_trade_seen";
const VISITS_KEY = "aix_admin_visits";
const regionName = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["pt-BR"], { type: "region" }) : null;
const countryName = (c: string | null) => (c ? (regionName?.of(c) ?? c) : "País desconhecido");
const pagePath = (p: string | null) => (p ? p.replace(/^\/(pt|en|es)(?=\/|$)/, "") || "/" : "-");
function Flag({ c }: { c: string | null }) {
  return c && /^[A-Z]{2}$/.test(c) ? <span className={`fi fi-${c.toLowerCase()} rounded-[2px]`} /> : <span>🌐</span>;
}

const KIND: Record<Kind, { icon: string; label: string; tone: string }> = {
  paid: { icon: "💰", label: "Pagamento confirmado", tone: "text-brand-accent" },
  order: { icon: "🛒", label: "Pedido novo", tone: "text-amber-300" },
  signup: { icon: "✨", label: "Cadastro novo", tone: "text-sky-300" },
  trial: { icon: "🎁", label: "Teste grátis ativado", tone: "text-brand-accent" },
  claim: { icon: "🔑", label: "Pedido de acesso", tone: "text-violet-300" },
  online: { icon: "🟢", label: "Cliente entrou no portal", tone: "text-brand-ink" },
  ai: { icon: "🤖", label: "Gasto da IA", tone: "text-amber-300" }, // 2026-11-30: aviso do limite de gasto
  signal: { icon: "📡", label: "Sinal encerrado", tone: "text-sky-300" }, // 2026-12-03: resultado de cada sinal da sala
  // 2026-12-05: avisos novos (pente fino das notificações)
  signalNew: { icon: "🛰️", label: "Sinal novo publicado", tone: "text-sky-300" },
  payout: { icon: "🏧", label: "Pedido de saque (indicação)", tone: "text-amber-300" },
  commission: { icon: "🎁", label: "Comissão gerada", tone: "text-brand-accent" },
  referral: { icon: "🤝", label: "Cadastro por indicação", tone: "text-violet-300" },
  download: { icon: "⬇️", label: "Cliente baixou o robô", tone: "text-brand-ink" },
  engine: { icon: "🚨", label: "Motor de sinais parado", tone: "text-red-300" },
  offline: { icon: "⚠️", label: "Robô de cliente parou", tone: "text-amber-300" },
};
// 2026-12-06: abas novas Sinais e Afiliados (pedido do Alesson) + cor da faixa de cada cartão
const SALES: Kind[] = ["paid", "order"];
const CLIENTS: Kind[] = ["trial", "signup", "online", "claim", "download"];
const SIGNALS: Kind[] = ["signal", "signalNew"];
const AFFILIATES: Kind[] = ["payout", "commission", "referral"];
const SYSTEM: Kind[] = ["engine", "ai", "offline"];
const inTab = (k: Kind, tab: Tab) =>
  tab === "all" ||
  (tab === "sales" && SALES.includes(k)) ||
  (tab === "clients" && CLIENTS.includes(k)) ||
  (tab === "signals" && SIGNALS.includes(k)) ||
  (tab === "affiliates" && AFFILIATES.includes(k)) ||
  (tab === "system" && SYSTEM.includes(k));
const ACT_TONE: Record<Kind, NotifTone> = {
  paid: "win",
  order: "amber",
  signup: "sky",
  trial: "green",
  claim: "violet",
  online: "dim",
  ai: "amber",
  signal: "sky",
  signalNew: "sky",
  payout: "amber",
  commission: "violet",
  referral: "violet",
  download: "dim",
  engine: "red",
  offline: "amber",
};
const actTone = (i: Item): NotifTone => (i.kind === "signal" ? (/· -\d/.test(i.detail ?? "") ? "loss" : /· \+\d/.test(i.detail ?? "") ? "win" : "sky") : ACT_TONE[i.kind]);
// Quando chegam vários de uma vez, toca o som do mais importante.
const PRIORITY: Kind[] = ["engine", "paid", "payout", "order", "commission", "offline", "ai", "trial", "signup", "referral", "claim", "signal", "signalNew", "download", "online"];

// 2026-12-05: cada evento toca o som escolhido em Admin → Configurações → Sons e avisos (vem junto do /api/admin/activity)
let soundsCfg: { volume: number; map: Record<string, string> } = { volume: SOUND_DEFAULT.volume, map: SOUND_DEFAULT.admin };
function play(kind: string) {
  void playSound(soundsCfg.map[kind] ?? SOUND_DEFAULT.admin[kind], soundsCfg.volume);
}

const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
function ago(iso: string, now: number) {
  const s = Math.round((new Date(iso).getTime() - now) / 1000);
  if (s > -60) return "agora";
  if (s > -3600) return rtf.format(Math.round(s / 60), "minute");
  if (s > -86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}
const who = (i: { name: string | null; email: string | null }) =>
  i.name || (i.email && !i.email.endsWith("@sem-email.invalid") ? i.email : null) || "Cliente";
const money = (v: number, cur: string | null) =>
  `${v > 0 ? "+" : v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${cur && cur !== "USD" ? ` ${cur}` : ""}`;

type Row = { key: string; at: string; unread: boolean } & ({ type: "act"; item: Item } | { type: "trade"; trade: Trade });

export function AdminBell() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [snap, setSnap] = useState<{ a: number; t: number } | null>(null);
  const [sound, setSound] = useState(true);
  const [fxOn, setFxOn] = useState(true);
  const [mode, setMode] = useState<TradesMode>("all");
  const [visitsOn, setVisitsOn] = useState(true);
  const visitsRef = useRef(true);
  const knownVisitors = useRef<Set<string> | null>(null);
  const [tradeSeen, setTradeSeen] = useState(0);
  const [ring, setRing] = useState(0);
  const [toast, setToast] = useState<{ icon: string; title: string; sub: string; tone: string } | null>(null);
  const [fx, setFx] = useState<{ key: number; win: boolean; text: string; label: string } | null>(null);
  const closeFx = useCallback(() => setFx(null), []);
  const [now, setNow] = useState(0);
  const lastId = useRef<number | null>(null);
  const lastTrade = useRef<number | null>(null);
  const soundRef = useRef(true);
  const fxRef = useRef(true);
  const modeRef = useRef<TradesMode>("all");
  const panelRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 64, left: 12 });

  const counts = (t: Trade) => modeRef.current === "all" || (modeRef.current === "real" && !t.demo);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/activity", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as Feed;
      data.trades ??= [];
      if (data.sounds) soundsCfg = data.sounds;
      // portal: cadastro, pedido, pagamento...
      const newest = data.items[0]?.id ?? 0;
      let toastSet = false;
      if (lastId.current !== null && newest > lastId.current) {
        const fresh = data.items.filter((i) => i.id > lastId.current!);
        const top = PRIORITY.map((k) => fresh.find((i) => i.kind === k)).find(Boolean);
        if (top) {
          if (soundRef.current) play(top.kind);
          setRing((r) => r + 1);
          setToast({ icon: KIND[top.kind].icon, title: KIND[top.kind].label, sub: `${who(top)}${top.detail ? ` · ${top.detail}` : ""}`, tone: KIND[top.kind].tone });
          toastSet = true;
        }
      }
      lastId.current = newest;
      // visitante novo chegando no site (2026-11-30)
      data.visitors ??= [];
      const ids = new Set(data.visitors.map((v) => v.id));
      if (knownVisitors.current && visitsRef.current && !toastSet) {
        const fresh = data.visitors.find((v) => !knownVisitors.current!.has(v.id));
        if (fresh) {
          if (soundRef.current) play("visitor");
          setToast({ icon: "🌎", title: "Visitante no site", sub: `${countryName(fresh.country)} · ${pagePath(fresh.path)}`, tone: "text-sky-300" });
          toastSet = true;
        }
      }
      knownVisitors.current = ids;
      // operações dos robôs
      const newestTrade = data.trades[0]?.id ?? 0;
      if (lastTrade.current !== null && newestTrade > lastTrade.current && modeRef.current !== "off") {
        const fresh = data.trades.filter((t) => t.id > lastTrade.current! && counts(t));
        if (fresh.length) {
          const sum = fresh.reduce((s, t) => s + t.net, 0);
          if (soundRef.current && !toastSet) play(sum >= 0 ? "tradeWin" : "tradeLoss");
          if (fxRef.current)
            setFx({
              key: newestTrade,
              win: sum >= 0,
              text: money(sum, fresh[0].currency),
              label: fresh.length === 1 ? `${sum >= 0 ? "Lucro" : "Perda"} no ${fresh[0].symbol} · ${fresh[0].login}` : `${fresh.length} operações fechadas`,
            });
          setRing((r) => r + 1);
          if (!toastSet)
            setToast({
              icon: sum >= 0 ? "💰" : "🛡️",
              title: fresh.length === 1 ? `${sum >= 0 ? "Lucro" : "Perda"} no ${fresh[0].symbol}` : `${fresh.length} operações fechadas`,
              sub: `${money(sum, fresh[0].currency)} · conta ${fresh[0].login}${fresh[0].demo ? " (demo)" : " (real)"}`,
              tone: sum >= 0 ? "text-brand-accent" : "text-red-300",
            });
        }
      }
      lastTrade.current = Math.max(lastTrade.current ?? 0, newestTrade);
      setFeed(data);
      setNow(Date.now());
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SOUND_KEY) !== "off";
      const fxSaved = localStorage.getItem(FX_KEY) !== "off";
      const m = (localStorage.getItem(TRADES_KEY) as TradesMode | null) ?? "all";
      const seen = Number(localStorage.getItem(TRADE_SEEN_KEY) ?? 0);
      const vis = localStorage.getItem(VISITS_KEY) !== "off";
      const savedTab = localStorage.getItem(TAB_KEY) as Tab | null;
      visitsRef.current = vis;
      soundRef.current = saved;
      fxRef.current = fxSaved;
      modeRef.current = ["all", "real", "off"].includes(m) ? m : "all";
      setTimeout(() => {
        if (savedTab && TABS.some(([k]) => k === savedTab)) setTab(savedTab);
        setSound(saved);
        setFxOn(fxSaved);
        setMode(modeRef.current);
        setTradeSeen(seen);
        setVisitsOn(vis);
      }, 0);
    } catch {}
    const unlock = () => {
      unlockAudio();
      preloadSounds([soundsCfg.map.paid, soundsCfg.map.tradeWin, soundsCfg.map.tradeLoss]);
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
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  const trades = (feed?.trades ?? []).filter((t) => mode === "all" || (mode === "real" && !t.demo));
  const unreadTrades = mode === "off" ? 0 : trades.filter((t) => t.id > tradeSeen).length;
  const unread = (feed?.unread ?? 0) + unreadTrades;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = unread > 0 && !open ? `(${unread}) ${base}` : base;
  }, [unread, open]);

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

  function toggle() {
    const next = !open;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (next && rect) {
      const width = Math.min(384, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
      setPos({ top: rect.bottom + 10, left });
    }
    setSide(window.matchMedia("(min-width: 1024px)").matches);
    setSnap(next ? { a: feed?.seen ?? 0, t: tradeSeen } : null);
    setOpen(next);
    setToast(null);
    const newest = feed?.items[0]?.id ?? 0;
    if (next && feed && feed.unread > 0) {
      setFeed({ ...feed, unread: 0 });
      void fetch("/api/admin/activity", { method: "POST", body: JSON.stringify({ upTo: newest }) });
    }
    const topTrade = feed?.trades[0]?.id ?? 0;
    if (next && topTrade) {
      setTradeSeen(topTrade);
      try {
        localStorage.setItem(TRADE_SEEN_KEY, String(topTrade));
      } catch {}
    }
  }

  const save = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  };
  function toggleSound() {
    const next = !sound;
    setSound(next);
    soundRef.current = next;
    save(SOUND_KEY, next ? "on" : "off");
    if (next) play("paid");
  }
  function toggleFx() {
    const next = !fxOn;
    setFxOn(next);
    fxRef.current = next;
    save(FX_KEY, next ? "on" : "off");
    if (next) setFx({ key: Date.now(), win: true, text: "+$10,00", label: "Efeitos ligados" });
  }
  function toggleVisits() {
    const next = !visitsOn;
    setVisitsOn(next);
    visitsRef.current = next;
    save(VISITS_KEY, next ? "on" : "off");
  }
  function chooseMode(m: TradesMode) {
    setMode(m);
    modeRef.current = m;
    save(TRADES_KEY, m);
  }

  const onlineCount = feed?.online.length ?? 0;
  const seenAct = snap?.a ?? feed?.seen ?? 0;
  const seenTrade = snap?.t ?? tradeSeen;
  const allRows: Row[] = [
    ...(feed?.items ?? []).filter((i) => KIND[i.kind]).map((i): Row => ({ key: `a${i.id}`, at: i.createdAt, unread: i.id > seenAct, type: "act", item: i })),
    ...trades.map((t): Row => ({ key: `t${t.id}`, at: t.closeAt, unread: t.id > seenTrade, type: "trade", trade: t })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const rowIn = (r: Row, k: Tab) => (r.type === "trade" ? k === "all" || k === "trades" : inTab(r.item.kind, k));
  const rows = allRows.filter((r) => rowIn(r, tab));
  const pickTab = (k: Tab) => {
    setTab(k);
    save(TAB_KEY, k);
  };
  const todayNet = trades.filter((t) => now - new Date(t.closeAt).getTime() < 86_400_000).reduce((s, t) => s + t.net, 0);
  const chip = (on: boolean) => `rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${on ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim hover:text-brand-ink"}`;

  const body = (
    <>
      <div className="border-b border-brand-hairline px-4 py-3 pr-12">
        <p className="font-display text-sm font-bold text-chrome">Notificações</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={toggleSound} className={chip(sound)} title="Som dos avisos">
            {sound ? "🔔 Som" : "🔕 Sem som"}
          </button>
          <button type="button" onClick={toggleFx} className={chip(fxOn)} title="Confete na vitória e vidro trincando na perda">
            🎉 {fxOn ? "Efeitos" : "Sem efeitos"}
          </button>
          <button type="button" onClick={toggleVisits} className={chip(visitsOn)} title="Avisar quando um visitante novo entrar no site">
            🌎 {visitsOn ? "Avisar visitas" : "Sem aviso de visitas"}
          </button>
          <Link href="/admin/settings/sounds" onClick={() => setOpen(false)} className={chip(false)} title="Escolher o som de cada aviso (admin e clientes)">
            🎵 Sons
          </Link>
          <span className="mx-0.5 w-px self-stretch bg-brand-hairline" />
          {(
            [
              ["all", "📈 Todas as operações"],
              ["real", "💵 Só contas reais"],
              ["off", "Sem operações"],
            ] as [TradesMode, string][]
          ).map(([m, label]) => (
            <button key={m} type="button" onClick={() => chooseMode(m)} className={chip(mode === m)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 2026-12-06: abas em quadrados (regra do Alesson) com o número de novas */}
      <div className="grid grid-cols-4 gap-1 border-b border-brand-hairline px-2 py-2">
        {TABS.map(([k, icon, label]) => {
          const n = allRows.filter((r) => r.unread && rowIn(r, k)).length;
          return (
            <button key={k} type="button" onClick={() => pickTab(k)} className={`${tileClass(tab === k, "accent", true)} !min-h-[2.9rem]`}>
              <TileBody icon={icon} label={label} />
              {n > 0 && <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-red-500 px-1 text-center text-[9px] font-bold leading-4 text-white">{n > 99 ? "99+" : n}</span>}
            </button>
          );
        })}
      </div>

      {(tab === "all" || tab === "clients") && (
        <div className="border-b border-brand-hairline px-4 py-3">
          <p className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">
            <span>No site agora · {feed?.visitors?.length ?? 0}</span>
            <Link href="/admin/visitors" onClick={() => setOpen(false)} className="normal-case text-brand-accent hover:underline">
              Visitas ao vivo →
            </Link>
          </p>
          {feed?.visitors?.length ? (
            <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto">
              {feed.visitors.map((v) => (
                <li key={v.id} className="flex items-center gap-2 text-xs">
                  <Flag c={v.country} />
                  <span className="text-brand-ink">{countryName(v.country)}</span>
                  <span className="truncate text-brand-ink-dim">· {pagePath(v.path)}</span>
                  <span className="ml-auto shrink-0 text-[10px] text-brand-ink-dim">{v.device === "mobile" ? "📱" : v.device === "tablet" ? "📱" : "💻"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-3 text-xs text-brand-ink-dim">Ninguém navegando no site agora.</p>
          )}
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">Online agora no portal · {onlineCount}</p>
          {onlineCount === 0 ? (
            <p className="text-xs text-brand-ink-dim">Nenhum cliente com o portal aberto agora.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {feed!.online.map((o) => (
                <span key={o.email} className="inline-flex items-center gap-1.5 rounded-full bg-brand-accent/10 px-2.5 py-1 text-xs text-brand-ink" title={o.email}>
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-accent" />
                  {who(o)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {tab === "trades" && mode !== "off" && (
        <div className="flex items-center justify-between border-b border-brand-hairline px-4 py-2.5 text-xs">
          <span className="text-brand-ink-dim">Últimas 24 h ({mode === "real" ? "contas reais" : "todas as contas"})</span>
          <span className={`font-mono font-bold ${todayNet >= 0 ? "text-brand-accent" : "text-red-300"}`}>{money(todayNet, null)}</span>
        </div>
      )}

      <ul className="panel-scroll-area flex-1 overflow-y-auto py-1">
        {rows.length === 0 ? (
          <li className="px-4 py-6 text-center text-xs text-brand-ink-dim">{tab === "trades" && mode === "off" ? "Avisos de operações desligados." : "Nada por aqui ainda."}</li>
        ) : (
          rows.slice(0, 60).map((r) =>
            r.type === "act" ? (
              <li key={r.key} className={`mx-2 my-1 flex gap-3 rounded-xl border-l-4 px-3 py-2.5 ${TONE_STRIP[actTone(r.item)]} ${r.unread ? "ring-1 ring-inset ring-white/10" : ""}`}>
                <span className="mt-0.5 text-base leading-none">{KIND[r.item.kind].icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-brand-ink">
                    <span className={`font-semibold ${KIND[r.item.kind].tone}`}>{KIND[r.item.kind].label}</span> · {who(r.item)}
                  </p>
                  {r.item.detail && <p className="truncate text-xs text-brand-ink-dim">{r.item.detail}</p>}
                  {r.item.email && !r.item.email.endsWith("@sem-email.invalid") && <p className="truncate text-[11px] text-brand-ink-dim">{r.item.email}</p>}
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-brand-ink-dim">
                  {ago(r.at, now)}
                  {r.unread && <span className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />}
                </span>
              </li>
            ) : (
              <li key={r.key}>
                <Link
                  href={`/admin/trades?l=${r.trade.login}`}
                  onClick={() => setOpen(false)}
                  className={`mx-2 my-1 flex gap-3 rounded-xl border-l-4 px-3 py-2.5 transition hover:brightness-125 ${TONE_STRIP[r.trade.net >= 0 ? "win" : "loss"]} ${r.unread ? "ring-1 ring-inset ring-white/10" : ""}`}
                >
                  <span className="mt-0.5 text-base leading-none">{r.trade.net >= 0 ? "💰" : "🛡️"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-brand-ink">
                      <span className="font-mono font-semibold">{r.trade.symbol}</span> · {r.trade.side === 0 ? "compra" : "venda"} {r.trade.lots.toFixed(2)} ·{" "}
                      <span className={`font-mono font-bold ${r.trade.net >= 0 ? "text-brand-accent" : "text-red-400"}`}>{money(r.trade.net, r.trade.currency)}</span>
                    </p>
                    <p className="text-[11px] text-brand-ink-dim">
                      conta {r.trade.login} · <span className={r.trade.demo ? "text-amber-300" : "text-brand-accent"}>{r.trade.demo ? "demo" : "real"}</span>
                    </p>
                  </div>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-brand-ink-dim">
                    {ago(r.at, now)}
                    {r.unread && <span className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />}
                  </span>
                </Link>
              </li>
            )
          )
        )}
      </ul>
      <div className="grid grid-cols-3 border-t border-brand-hairline text-center text-xs font-semibold">
        <Link href="/admin" onClick={() => setOpen(false)} className="border-r border-brand-hairline px-2 py-2.5 text-brand-accent hover:bg-brand-surface-2">
          Centro de Comando
        </Link>
        <Link href={`/admin/notifications${tab === "all" ? "" : `?c=${tab}`}`} onClick={() => setOpen(false)} className="border-r border-brand-hairline px-2 py-2.5 text-amber-200 hover:bg-brand-surface-2">
          📋 Ver tudo →
        </Link>
        <Link href="/admin/trades" onClick={() => setOpen(false)} className="px-2 py-2.5 text-brand-accent hover:bg-brand-surface-2">
          Operações ao vivo
        </Link>
      </div>
    </>
  );

  return (
    <div ref={panelRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={`Notificações${unread ? ` (${unread} novas)` : ""}`}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-brand-ink-dim transition hover:bg-brand-surface-2 hover:text-brand-ink"
      >
        <svg
          key={`sino-${ring}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-5 w-5 ${ring ? "bell-ring" : ""}`}
          aria-hidden
        >
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span key={`num-${unread}`} className="badge-pop absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-[18px] text-white shadow-[0_0_10px_rgba(239,68,68,0.6)]">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
        {onlineCount > 0 && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-brand-bg bg-brand-accent" title={`${onlineCount} online`} />}
      </button>

      {open && !side && (
        <ToBody>
        <div
          ref={dropRef}
          style={{ top: pos.top, left: pos.left }}
          className="animate-slide-down fixed z-[70] flex max-h-[80vh] w-[min(26rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border-2 border-amber-300/80 bg-brand-surface shadow-[0_0_40px_rgba(252,211,77,0.22)]"
        >
          {body}
        </div>
        </ToBody>
      )}
      {open &&
        side &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[84] bg-black/40 backdrop-blur-[2px]" aria-hidden />
            <div ref={drawerRef} role="dialog" aria-label="Notificações" className="bell-drawer fixed inset-y-0 right-0 z-[85] flex w-[28rem] max-w-[92vw] flex-col border-l-2 border-amber-300 bg-brand-surface shadow-[-10px_0_50px_rgba(252,211,77,0.22)]">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
                className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
              >
                ✕
              </button>
              {body}
            </div>
          </>,
          document.body
        )}

      {fx && <ScreenFx key={fx.key} win={fx.win} text={fx.text} label={fx.label} onDone={closeFx} />}

      {toast && !open && (
        <ToBody>
        <button
          type="button"
          onClick={toggle}
          className="animate-slide-down fixed bottom-5 right-5 z-[70] flex max-w-[min(24rem,calc(100vw-2.5rem))] items-center gap-3 rounded-2xl border border-brand-accent/30 bg-brand-surface/95 px-4 py-3 text-left shadow-2xl shadow-black/50 backdrop-blur"
        >
          <span className="text-xl">{toast.icon}</span>
          <span className="min-w-0">
            <span className={`block text-sm font-semibold ${toast.tone}`}>{toast.title}</span>
            <span className="block truncate text-xs text-brand-ink-dim">{toast.sub}</span>
          </span>
        </button>
        </ToBody>
      )}
    </div>
  );
}
