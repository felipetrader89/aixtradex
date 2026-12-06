"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LocalClock } from "@/components/room/LocalTime";
import { BIAS_ICON, BIAS_STYLE, assetMeta, assetName, pick, priceFmt, type ProAsset, type ProTf } from "@/lib/market-assets";
import {
  adxLevel,
  alignment,
  dayRangeUsed,
  nearestLevels,
  pipSize,
  rsiZone,
  trendOf,
  weekPosition,
  whereVsYesterday,
  type Trend,
} from "@/lib/market-tech";
import { CandleChart, type Level } from "@/components/account/tools/CandleChart";
import { NewsText } from "@/components/account/tools/NewsFeed";
import { PriceAlerts } from "@/components/account/tools/PriceAlerts";
import { PriceActionPanel } from "@/components/account/tools/PriceActionPanel";
import { ToBody } from "@/components/ui/ToBody";
import type { PriceAlertView } from "@/lib/price-alerts";

// 2026-12-06 (Alesson): FAVORITAR ATIVOS na Mesa Pro. ☆ em cada ativo da lista (e ao lado do nome do ativo escolhido);
// os favoritos vão pro topo da lista e ganham o filtro "★ Favoritos". Guardado no aparelho (localStorage aix_mesa_fav).
const FAV_KEY = "aix_mesa_fav";
const favSubs = new Set<() => void>();
const readFavs = () => {
  try {
    return localStorage.getItem(FAV_KEY) ?? "";
  } catch {
    return "";
  }
};
function useFavAssets() {
  const raw = useSyncExternalStore(
    (cb) => {
      favSubs.add(cb);
      return () => favSubs.delete(cb);
    },
    readFavs,
    () => ""
  );
  const favs = useMemo(() => raw.split(",").filter(Boolean), [raw]);
  const toggle = useCallback((sym: string) => {
    const cur = readFavs().split(",").filter(Boolean);
    const next = cur.includes(sym) ? cur.filter((x) => x !== sym) : [...cur, sym];
    try {
      localStorage.setItem(FAV_KEY, next.join(","));
    } catch {}
    favSubs.forEach((f) => f());
  }, []);
  return { favs, toggle };
}

function FavStar({ on, onToggle, label, big = false }: { on: boolean; onToggle: () => void; label: string; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`shrink-0 rounded-md leading-none transition ${big ? "px-1.5 py-1 text-xl" : "px-1 py-1 text-sm"} ${on ? "text-amber-300 drop-shadow-[0_0_6px_rgba(252,211,77,0.7)]" : "text-brand-ink-dim/60 hover:text-amber-200"}`}
    >
      {on ? "★" : "☆"}
    </button>
  );
}

export type RobotOnAsset = {
  active: boolean;
  setup: string | null; // resumo da configuração do par ("RSI 15/85 · período 7 · M1")
  today: number;
  todayOps: number;
  todayWins: number;
  week: number;
  weekOps: number;
  positions: { side: number; lots: number; profit: number; openPrice: number; sl: number; tp: number }[];
};
export type ProAccount = { login: string; currency: string; href: string; robot: Record<string, RobotOnAsset> } | null;

const TFS: ProTf[] = ["M15", "H1", "H4", "D1"];
const TREND_STYLE: Record<Trend, string> = {
  up: "text-brand-accent",
  down: "text-red-300",
  mixed: "text-amber-200",
  na: "text-brand-ink-dim",
};
const TREND_ICON: Record<Trend, string> = { up: "▲", down: "▼", mixed: "⇅", na: "·" };

// Mesa Pro → Mercado: lista de ativos + o ativo escolhido com gráfico, painel técnico, leitura da IA, histórico das leituras,
// última notícia e o que o robô da conta escolhida está fazendo nele. Atualiza sozinho a cada 2 min (o robô manda a cada 15).
export function MarketPro({ assets, account, now, alerts: initialAlerts = [] }: { assets: ProAsset[]; account: ProAccount; now: number; alerts?: PriceAlertView[] }) {
  const t = useTranslations("Portal.tools");
  const tm = useTranslations("Tools.market");
  const locale = useLocale();
  const router = useRouter();
  const robot = useMemo(() => account?.robot ?? {}, [account]);

  // Ordem: ativos ligados no robô da conta primeiro, depois o resto na ordem do site.
  const { favs, toggle: toggleFav } = useFavAssets();
  const list = useMemo(() => {
    const fav = favs.map((f) => assets.find((a) => a.symbol === f)).filter((a): a is ProAsset => Boolean(a));
    const rest = assets.filter((a) => !favs.includes(a.symbol));
    const on = rest.filter((a) => robot[a.symbol]?.active);
    return [...fav, ...on, ...rest.filter((a) => !robot[a.symbol]?.active)];
  }, [assets, robot, favs]);
  // 2026-12-06: filtro da lista por classe (Moedas, Metais, Cripto, Índices, Outros) - só as classes que existem aparecem
  const [cat, setCat] = useState<string>("all");
  const cats = useMemo(
    () => ["all", ...(favs.length ? ["fav"] : []), ...["fx", "metal", "crypto", "index", "other"].filter((c) => list.some((x) => assetMeta(x.symbol).cls === c))],
    [list, favs]
  );
  const shown = useMemo(() => (cat === "all" || (cat === "fav" && !favs.length) ? list : cat === "fav" ? list.filter((x) => favs.includes(x.symbol)) : list.filter((x) => assetMeta(x.symbol).cls === cat)), [list, cat, favs]);
  const [sel, setSel] = useState<string>(() => list[0]?.symbol ?? "");
  const [tf, setTf] = useState<ProTf>("H1");
  const [picker, setPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  // lista de ativos aberta: tocar fora dela fecha
  useEffect(() => {
    if (!picker) return;
    const close = (e: PointerEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPicker(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [picker]);
  const [alerts, setAlerts] = useState<PriceAlertView[]>(initialAlerts);
  // tela cheia do gráfico (Esc fecha; a página por trás não rola)
  const [full, setFull] = useState(false);
  const [fullH, setFullH] = useState(600);
  useEffect(() => {
    if (!full) return;
    const fit = () => setFullH(Math.max(320, window.innerHeight - 150));
    fit();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("resize", fit);
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [full]);

  // #XAUUSD no endereço abre direto o ativo (links da Sala de Operações e das Cotações).
  useEffect(() => {
    const pick = () => {
      const h = window.location.hash.slice(1).toUpperCase();
      if (h && assets.some((a) => a.symbol === h)) setTimeout(() => setSel(h), 0);
    };
    pick();
    window.addEventListener("hashchange", pick); // link da faixa de análises com a Mesa Pro já aberta
    return () => window.removeEventListener("hashchange", pick);
  }, [assets]);
  useEffect(() => {
    const id = setInterval(() => !document.hidden && router.refresh(), 120_000);
    return () => clearInterval(id);
  }, [router]);

  const a = list.find((x) => x.symbol === sel) ?? list[0];
  const pct = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const nf1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });

  if (!a) return <p className="rounded-2xl border border-brand-hairline p-5 text-sm text-brand-ink-dim">{tm("empty")}</p>;

  const fmt = priceFmt(locale, a.digits);
  const b = a.bias;
  const pip = pipSize(a);
  // distância em pips (forex) ou em preço (ouro, índices, cripto)
  const dist = (v: number) => {
    const d = Math.abs(v - a.price);
    return pip ? `${nf1.format(d / pip)} pips` : fmt.format(d);
  };
  const atrText = (v: number | null) => (v == null ? "—" : pip ? `${nf1.format(v / pip)} pips` : fmt.format(v));
  const r = robot[a.symbol];
  const ccy = account?.currency ?? "USD";

  const levels: Level[] = [
    ...(b?.resistances ?? []).map((v) => ({ v, kind: "res" as const, label: t("lvRes") })),
    ...(b?.supports ?? []).map((v) => ({ v, kind: "sup" as const, label: t("lvSup") })),
    ...(b && b.invalidation > 0 && (b.kind === "buy" || b.kind === "sell") ? [{ v: b.invalidation, kind: "inv" as const, label: t("lvInv") }] : []),
    ...(a.ind.pdh != null ? [{ v: a.ind.pdh, kind: "pdh" as const, label: t("lvPdh") }] : []),
    ...(a.ind.pdl != null ? [{ v: a.ind.pdl, kind: "pdl" as const, label: t("lvPdl") }] : []),
    // ordens abertas da conta neste ativo: entrada, stop e alvo
    ...(robot[a.symbol]?.positions ?? []).flatMap((p) => [
      { v: p.openPrice, kind: "entry" as const, label: `${p.side === 0 ? t("posBuy") : t("posSell")} ${p.lots}` },
      ...(p.sl > 0 ? [{ v: p.sl, kind: "sl" as const, label: "SL" }] : []),
      ...(p.tp > 0 ? [{ v: p.tp, kind: "tp" as const, label: "TP" }] : []),
    ]),
  ];

  const trends: { tf: string; trend: Trend; rsi: number | null }[] = [
    { tf: "D1", trend: trendOf(a.price, a.ind.ema50d1, a.ind.ema200d1), rsi: a.ind.rsid1 },
    { tf: "H4", trend: trendOf(a.price, a.ind.ema50h4, a.ind.ema200h4), rsi: a.ind.rsih4 },
    { tf: "H1", trend: trendOf(a.price, a.ind.ema50h1, a.ind.ema200h1), rsi: a.ind.rsih1 },
  ];
  const al = alignment(a);
  const used = dayRangeUsed(a);
  const where = whereVsYesterday(a);
  const wk = weekPosition(a);
  const near = nearestLevels(a);
  // níveis do Operar Preço: máx/mín/abertura/fechamento de ontem (vela D1 anterior), máx/mín da semana, resistência/suporte
  const d1 = a.bars.D1 ?? [];
  const prevD = d1.length >= 2 ? d1[d1.length - 2] : null;
  const paLevels = [
    a.ind.pdh != null ? { key: "pdh", v: a.ind.pdh } : null,
    a.ind.pdl != null ? { key: "pdl", v: a.ind.pdl } : null,
    prevD ? { key: "pdo", v: prevD.o } : null,
    prevD ? { key: "pdc", v: prevD.c } : null,
    a.ind.pwh != null ? { key: "pwh", v: a.ind.pwh } : null,
    a.ind.pwl != null ? { key: "pwl", v: a.ind.pwl } : null,
    near.resistance != null ? { key: "res", v: near.resistance } : null,
    near.support != null ? { key: "sup", v: near.support } : null,
  ].filter((x): x is { key: string; v: number } => Boolean(x));
  const adx = adxLevel(a.ind.adxh4);
  // nome, selos do robô, preço, viés e variação de um ativo (lista do computador, seletor e lista do celular)
  const rowContent = (x: ProAsset) => {
    const up = (x.change ?? 0) >= 0;
    const rr = robot[x.symbol];
    return (
      <>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold text-brand-ink">{assetName(x.symbol, locale)}</span>
            {rr?.active && <span className="rounded bg-brand-accent/15 px-1 text-[9px] font-bold uppercase text-brand-accent">{t("robotTag")}</span>}
            {!!rr?.positions.length && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" title={t("openNow")} />}
          </span>
          <span className="block font-mono text-[11px] tabular-nums text-brand-ink-dim">{priceFmt(locale, x.digits).format(x.price)}</span>
        </span>
        <span className="text-right">
          {x.bias && <span className={`block text-xs font-bold ${BIAS_STYLE[x.bias.kind].split(" ").find((c) => c.startsWith("text-"))}`}>{BIAS_ICON[x.bias.kind]}</span>}
          {x.change != null && <span className={`block font-mono text-[11px] font-semibold ${up ? "text-brand-accent" : "text-red-300"}`}>{pct.format(x.change)}%</span>}
        </span>
      </>
    );
  };
  const choose = (sym: string) => {
    setSel(sym);
    setPicker(false);
    history.replaceState(null, "", `#${sym}`);
  };
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5";
  const h2 = "mb-4 text-xs font-semibold uppercase tracking-wide text-brand-accent";

  return (
    <div className="flex flex-col gap-5">
    {/* 2026-12-02 (versão PRO): computador = cartões do ativo à esquerda e a lista de ativos à DIREITA na mesma altura
        (a lista rola por dentro); embaixo o gráfico de ponta a ponta, com tela cheia e as ordens abertas desenhadas. */}
    {/* 2026-12-06 (Alesson: "estilo spot da Binance"): ESQUERDA a lista compacta de ativos (tipo livro de ofertas), CENTRO o
        ativo + gráfico grande + painel técnico e robô, DIREITA os alertas de preço e os níveis. Celular: seletor, centro, alertas. */}
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
      {/* ===== LISTA DE ATIVOS =====
          Computador: lista na lateral direita. Celular (2026-11-30): um seletor com o ativo atual; tocando, abre a lista completa
          (pares do robô primeiro) - rolar de lado escondia ativos. */}
      <aside className="relative min-w-0 lg:sticky lg:top-24 lg:order-1 lg:self-start">
        <div ref={pickerRef} className="lg:hidden">
          <button
            type="button"
            onClick={() => setPicker((v) => !v)}
            aria-expanded={picker}
            aria-label={t("pickAsset")}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-brand-accent/50 bg-brand-accent/10 px-3.5 py-3 text-left"
          >
            {rowContent(a)}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`h-5 w-5 shrink-0 text-brand-accent transition-transform ${picker ? "rotate-180" : ""}`} aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          <p className="mt-1.5 text-center text-[11px] text-brand-ink-dim">{t("pickHint", { n: list.length })}</p>
          {picker && (
            <>
              <div className="animate-slide-down absolute inset-x-0 top-[3.9rem] z-40 max-h-[65vh] overflow-y-auto rounded-2xl border border-brand-hairline bg-brand-surface p-2 shadow-2xl shadow-black/60">
                <div className="flex flex-wrap gap-1 px-1.5 pt-1.5">
            {cats.map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c} className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${cat === c ? "bg-brand-accent text-brand-bg" : "bg-brand-bg/60 text-brand-ink-dim hover:text-brand-ink"}`}>
                {t(`cat_${c}`)}
              </button>
            ))}
          </div>
                {[
                  { title: `★ ${t("cat_fav")}`, items: shown.filter((x) => favs.includes(x.symbol)) },
                  { title: t("pickRobot"), items: shown.filter((x) => !favs.includes(x.symbol) && robot[x.symbol]?.active) },
                  { title: t("pickOthers"), items: shown.filter((x) => !favs.includes(x.symbol) && !robot[x.symbol]?.active) },
                ]
                  .filter((g) => g.items.length)
                  .map((g) => (
                    <div key={g.title} className="mb-1">
                      <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-brand-accent">{g.title}</p>
                      {g.items.map((x) => (
                        <div key={x.symbol} className={`flex items-center gap-1 rounded-xl pl-1 ${x.symbol === a.symbol ? "bg-brand-accent/10" : "hover:bg-brand-surface-2"}`}>
                          <FavStar on={favs.includes(x.symbol)} onToggle={() => toggleFav(x.symbol)} label={t(favs.includes(x.symbol) ? "favOff" : "favOn")} />
                          <button type="button" onClick={() => choose(x.symbol)} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-2.5 pr-3 text-left">
                            {rowContent(x)}
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            </>
          )}
        </div>
        <div className="hidden overflow-hidden rounded-2xl border border-brand-hairline bg-brand-surface/80 lg:block">
          <p className="flex items-center justify-between border-b border-brand-hairline px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">
            <span>{t("watchlist")}</span>
            <span>{list.length}</span>
          </p>
          <div className="flex flex-wrap gap-1 px-1.5 pt-1.5">
            {cats.map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c} className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${cat === c ? "bg-brand-accent text-brand-bg" : "bg-brand-bg/60 text-brand-ink-dim hover:text-brand-ink"}`}>
                {t(`cat_${c}`)}
              </button>
            ))}
          </div>
        <div className="flex max-h-[calc(100vh-12rem)] flex-col gap-0.5 overflow-y-auto p-1.5" role="tablist" aria-label={t("watchlist")}>
          {shown.map((x) => {
            const on = x.symbol === a.symbol;
            return (
              <div key={x.symbol} className={`flex items-center rounded-lg border-l-2 transition-colors ${on ? "border-brand-accent bg-brand-accent/10" : favs.includes(x.symbol) ? "border-amber-300/60 hover:bg-brand-surface-2" : "border-transparent hover:bg-brand-surface-2"}`}>
                <FavStar on={favs.includes(x.symbol)} onToggle={() => toggleFav(x.symbol)} label={t(favs.includes(x.symbol) ? "favOff" : "favOn")} />
                <button type="button" role="tab" aria-selected={on} onClick={() => choose(x.symbol)} className="flex min-w-0 flex-1 items-center justify-between gap-2 py-1.5 pr-2.5 text-left">
                  {rowContent(x)}
                </button>
              </div>
            );
          })}
        </div>
        </div>
      </aside>

      {/* ===== ATIVO ESCOLHIDO ===== */}
      <div className="flex min-w-0 flex-col gap-4 lg:order-2">
        <section className={`${card} !py-3 flex flex-wrap items-center justify-between gap-3`}>
          <div className="min-w-0">
            <h2 className="flex items-center gap-1 font-display text-xl font-extrabold text-chrome">
              {assetName(a.symbol, locale)}
              <FavStar big on={favs.includes(a.symbol)} onToggle={() => toggleFav(a.symbol)} label={t(favs.includes(a.symbol) ? "favOff" : "favOn")} />
            </h2>
            <p className="font-mono text-xs text-brand-ink-dim">
              {a.pair} · {tm.rich("updated", { time: () => <LocalClock iso={a.updatedAt} now={now} /> })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {b && (
              <span className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-display text-sm font-extrabold uppercase tracking-wide ${BIAS_STYLE[b.kind]}`}>
                <span aria-hidden>{BIAS_ICON[b.kind]}</span>
                {tm(`bias.${b.kind}`)} · {b.confidence}%
              </span>
            )}
            <div className="text-right">
              <p className="font-mono text-2xl font-bold tabular-nums text-brand-ink">{fmt.format(a.price)}</p>
              {a.change != null && (
                <p className={`font-mono text-sm font-semibold ${a.change >= 0 ? "text-brand-accent" : "text-red-300"}`}>
                  {pct.format(a.change)}% {t("today")}
                </p>
              )}
            </div>
          </div>
        </section>



        {/* gráfico de ponta a ponta (tela cheia no botão). Tela cheia vai direto pro <body> (ToBody): dentro do painel, a animação
            de entrada prende o "fixed" no bloco e a tela cheia não abria (computador) ou ficava preta (celular). */}
        {full ? (
          <>
            <div className={`${card} text-center text-xs text-brand-ink-dim`}>{t("fullScreen")}…</div>
            <ToBody>
        <section className={full ? "fixed inset-0 z-[80] overflow-auto bg-brand-bg p-3 sm:p-6" : `${card} !p-3 sm:!p-5`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-accent">
                {t("chart")}
                {full && <span className="font-display text-base normal-case tracking-normal text-chrome">{assetName(a.symbol, locale)} · {fmt.format(a.price)}</span>}
                {!!r?.positions.length && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-300">{t("ordersOnChart", { n: r.positions.length })}</span>}
              </h3>
              <div className="flex items-center gap-2">
              <div role="tablist" className="flex gap-1 rounded-full border border-brand-hairline p-1">
                {TFS.map((x) => (
                  <button
                    key={x}
                    type="button"
                    role="tab"
                    aria-selected={tf === x}
                    onClick={() => setTf(x)}
                    className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${tf === x ? "bg-brand-accent text-brand-bg" : "text-brand-ink-dim hover:text-brand-ink"}`}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setFull((v) => !v)}
                className="flex items-center gap-1.5 rounded-full border border-brand-accent/50 px-3 py-1.5 text-xs font-bold text-brand-accent hover:bg-brand-accent/10"
                aria-label={full ? t("exitFull") : t("fullScreen")}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden>
                  {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                </svg>
                <span className="hidden sm:inline">{full ? t("exitFull") : t("fullScreen")}</span>
              </button>
              </div>
            </div>
            <CandleChart
              key={`${a.symbol}-${tf}-${full ? "f" : "n"}`}
              bars={a.bars[tf]}
              digits={a.digits}
              price={a.price}
              levels={levels}
              emaLabel={t("ema20")}
              ohlcLabels={[t("o"), t("h"), t("l"), t("c")]}
              height={full ? fullH : undefined}
            />
            <p className="mt-2 text-[11px] text-brand-ink-dim">{t("chartNote", { n: a.bars[tf].length, tf })}</p>
          </section>
            </ToBody>
          </>
        ) : (
        <section className={full ? "fixed inset-0 z-[80] overflow-auto bg-brand-bg p-3 sm:p-6" : `${card} !p-3 sm:!p-5`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-accent">
              {t("chart")}
              {full && <span className="font-display text-base normal-case tracking-normal text-chrome">{assetName(a.symbol, locale)} · {fmt.format(a.price)}</span>}
              {!!r?.positions.length && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-300">{t("ordersOnChart", { n: r.positions.length })}</span>}
            </h3>
            <div className="flex items-center gap-2">
            <div role="tablist" className="flex gap-1 rounded-full border border-brand-hairline p-1">
              {TFS.map((x) => (
                <button
                  key={x}
                  type="button"
                  role="tab"
                  aria-selected={tf === x}
                  onClick={() => setTf(x)}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${tf === x ? "bg-brand-accent text-brand-bg" : "text-brand-ink-dim hover:text-brand-ink"}`}
                >
                  {x}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setFull((v) => !v)}
              className="flex items-center gap-1.5 rounded-full border border-brand-accent/50 px-3 py-1.5 text-xs font-bold text-brand-accent hover:bg-brand-accent/10"
              aria-label={full ? t("exitFull") : t("fullScreen")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden>
                {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
              </svg>
              <span className="hidden sm:inline">{full ? t("exitFull") : t("fullScreen")}</span>
            </button>
            </div>
          </div>
          <CandleChart
            key={`${a.symbol}-${tf}-${full ? "f" : "n"}`}
            bars={a.bars[tf]}
            digits={a.digits}
            price={a.price}
            levels={levels}
            emaLabel={t("ema20")}
            ohlcLabels={[t("o"), t("h"), t("l"), t("c")]}
            height={full ? fullH : undefined}
          />
          <p className="mt-2 text-[11px] text-brand-ink-dim">{t("chartNote", { n: a.bars[tf].length, tf })}</p>
        </section>
        )}

        {/* 2026-12-06 PRICE ACTION: Operar Preço embaixo do gráfico (níveis de ontem/semana/IA -> ordem pendente no MT4) */}
        <PriceActionPanel
          key={`pa-${a.symbol}`}
          login={account?.login ?? null}
          symbol={a.symbol}
          digits={a.digits}
          price={a.price}
          atr={a.ind.atrh1}
          levels={paLevels}
        />
        {/* 2026-12-06 (Alesson): alerta de preço logo abaixo do gráfico e acima do painel técnico (celular e computador) - é aqui
            que entra o Operar Preço (Price Action) */}
        <PriceAlerts
          key={a.symbol}
          symbol={a.symbol}
          digits={a.digits}
          price={a.price}
          levels={[
            ...(near.resistance != null ? [{ label: t("lvRes"), v: near.resistance }] : []),
            ...(near.support != null ? [{ label: t("lvSup"), v: near.support }] : []),
            ...(a.ind.pdh != null && a.ind.pdh !== near.resistance ? [{ label: t("lvPdh"), v: a.ind.pdh }] : []),
            ...(a.ind.pdl != null && a.ind.pdl !== near.support ? [{ label: t("lvPdl"), v: a.ind.pdl }] : []),
          ]}
          items={alerts}
          onChange={setAlerts}
        />
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* painel técnico */}
          <section className={card}>
            <h3 className={h2}>{t("techTitle")}</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                  <th className="pb-2 font-semibold">{t("tf")}</th>
                  <th className="pb-2 font-semibold">{t("trend")}</th>
                  <th className="pb-2 text-right font-semibold">RSI 14</th>
                </tr>
              </thead>
              <tbody>
                {trends.map((x) => {
                  const z = rsiZone(x.rsi);
                  return (
                    <tr key={x.tf} className="border-t border-brand-hairline/60">
                      <td className="py-2 font-mono font-bold text-brand-ink">{x.tf}</td>
                      <td className={`py-2 font-semibold ${TREND_STYLE[x.trend]}`}>
                        <span aria-hidden>{TREND_ICON[x.trend]}</span> {t(`trends.${x.trend}`)}
                      </td>
                      <td className="py-2 text-right">
                        <span className="font-mono tabular-nums text-brand-ink">{x.rsi == null ? "—" : nf1.format(x.rsi)}</span>
                        {z !== "na" && <span className={`ml-2 text-[11px] ${z === "overbought" || z === "oversold" ? "font-bold text-amber-200" : "text-brand-ink-dim"}`}>{t(`rsi.${z}`)}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <Stat label={t("alignTitle")} value={al.known ? t("align", { up: al.up, down: al.down, n: al.known }) : "—"} />
              <Stat label={t("adxTitle")} value={a.ind.adxh4 == null ? "—" : `${nf1.format(a.ind.adxh4)} · ${t(`adx.${adx}`)}`} />
              <Stat label={t("atrD1")} value={atrText(a.ind.atrd1)} />
              <Stat label={t("atrH1")} value={atrText(a.ind.atrh1)} />
              <Stat
                label={t("dayUsed")}
                value={used ? `${nf1.format(used.pct)}%` : "—"}
                hint={used ? t(used.pct >= 100 ? "dayStretched" : used.pct >= 70 ? "dayLate" : "dayRoom") : undefined}
                tone={used && used.pct >= 100 ? "warn" : undefined}
              />
              <Stat label={t("vsYesterday")} value={where === "na" ? "—" : t(`where.${where}`)} />
              <Stat label={t("weekPos")} value={wk == null ? "—" : `${nf1.format(wk)}%`} hint={wk == null ? undefined : t("weekPosHint")} />
              <Stat label={t("rangeLevels")} value={a.ind.pwh != null && a.ind.pwl != null ? `${fmt.format(a.ind.pwl)} – ${fmt.format(a.ind.pwh)}` : "—"} />
            </dl>
            <p className="mt-4 text-[11px] leading-relaxed text-brand-ink-dim">{t("techNote")}</p>
          </section>

          {/* leitura da IA */}
          <section className={card}>
            <h3 className={h2}>{t("aiTitle")}</h3>
            {b ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {b.regime && ["trend_up", "trend_down", "range", "volatile"].includes(b.regime) && (
                    <span className="rounded-full border border-brand-hairline px-2.5 py-1 text-[11px] font-semibold text-brand-ink-dim">{tm(`regime.${b.regime}`)}</span>
                  )}
                  <span className="ml-auto flex items-center gap-2 text-[11px] text-brand-ink-dim">
                    {tm("confidence")}
                    <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-brand-bg" aria-hidden>
                      <span className="absolute inset-y-0 left-0 rounded-full bg-brand-accent" style={{ width: `${Math.min(100, Math.max(0, b.confidence))}%` }} />
                    </span>
                    <span className="font-mono font-semibold text-brand-ink">{b.confidence}%</span>
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-brand-ink">{pick(b.text, locale) ?? b.text.pt}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-brand-bg/50 p-3">
                    <dt className="font-semibold uppercase tracking-wide text-red-300">{tm("resistances")}</dt>
                    <dd className="mt-1 space-y-0.5 font-mono tabular-nums text-brand-ink">
                      {b.resistances.length ? b.resistances.map((v) => <span key={v} className="block">{fmt.format(v)} <span className="text-brand-ink-dim">({dist(v)})</span></span>) : "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-brand-bg/50 p-3">
                    <dt className="font-semibold uppercase tracking-wide text-brand-accent">{tm("supports")}</dt>
                    <dd className="mt-1 space-y-0.5 font-mono tabular-nums text-brand-ink">
                      {b.supports.length ? b.supports.map((v) => <span key={v} className="block">{fmt.format(v)} <span className="text-brand-ink-dim">({dist(v)})</span></span>) : "—"}
                    </dd>
                  </div>
                </dl>
                {(near.support != null || near.resistance != null) && (
                  <p className="mt-3 text-xs text-brand-ink-dim">
                    {t("nearest", {
                      sup: near.support != null ? `${fmt.format(near.support)} (${dist(near.support)})` : "—",
                      res: near.resistance != null ? `${fmt.format(near.resistance)} (${dist(near.resistance)})` : "—",
                    })}
                  </p>
                )}
                {b.invalidation > 0 && (b.kind === "buy" || b.kind === "sell") && (
                  <p className="mt-2 text-xs text-amber-200">{tm(b.kind === "buy" ? "invalidBuy" : "invalidSell", { price: fmt.format(b.invalidation) })}</p>
                )}
                <p className="mt-3 text-[11px] text-brand-ink-dim">{tm.rich("readAt", { time: () => <LocalClock iso={b.at} now={now} /> })}</p>
              </>
            ) : (
              <p className="text-sm text-brand-ink-dim">{tm("noBias")}</p>
            )}
          </section>

          {/* o robô neste ativo */}
          <section className={card}>
            <h3 className={h2}>{t("robotTitle")}</h3>
            {!account ? (
              <p className="text-sm text-brand-ink-dim">{t("noAccount")}</p>
            ) : (
              <>
                <p className={`text-sm font-semibold ${r?.active ? "text-brand-accent" : "text-brand-ink-dim"}`}>
                  {r?.active ? t("robotOn", { login: account.login }) : t("robotOff", { login: account.login })}
                </p>
                {r?.setup && <p className="mt-1 font-mono text-xs text-brand-ink-dim">{r.setup}</p>}
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <Stat label={t("resToday")} value={r ? `${money.format(r.today)} ${ccy}` : "—"} hint={r ? t("ops", { n: r.todayOps, w: r.todayWins }) : undefined} tone={r && r.today < 0 ? "bad" : r && r.today > 0 ? "good" : undefined} />
                  <Stat label={t("res7d")} value={r ? `${money.format(r.week)} ${ccy}` : "—"} hint={r ? t("opsOnly", { n: r.weekOps }) : undefined} tone={r && r.week < 0 ? "bad" : r && r.week > 0 ? "good" : undefined} />
                </dl>
                <h4 className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{t("openNow")}</h4>
                {r?.positions.length ? (
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {r.positions.map((p, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-brand-bg/50 px-3 py-2">
                        <span className={`font-bold ${p.side === 0 ? "text-brand-accent" : "text-red-300"}`}>
                          {t(p.side === 0 ? "buy" : "sell")} {p.lots.toFixed(2)}
                        </span>
                        <span className="font-mono text-xs text-brand-ink-dim">{fmt.format(p.openPrice)}</span>
                        <span className={`font-mono font-semibold tabular-nums ${p.profit >= 0 ? "text-brand-accent" : "text-red-300"}`}>
                          {money.format(p.profit)} {ccy}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-brand-ink-dim">{t("noOpen")}</p>
                )}
                <NextLink href={account.href} className="mt-4 inline-block text-sm font-semibold text-brand-accent hover:underline">
                  {t("adjust")} →
                </NextLink>
              </>
            )}
          </section>

          {/* histórico das leituras + notícia */}
          <section className={card}>
            <h3 className={h2}>{t("historyTitle")}</h3>
            {a.history.length ? (
              <ol className="flex flex-wrap gap-1.5">
                {[...a.history].reverse().map((h) => (
                  <li
                    key={h.at}
                    title={`${tm(`bias.${h.kind}`)} · ${h.confidence}%`}
                    className={`flex flex-col items-center rounded-lg border px-2 py-1 ${BIAS_STYLE[h.kind]}`}
                  >
                    <span className="text-xs font-bold" aria-hidden>{BIAS_ICON[h.kind]}</span>
                    <span className="font-mono text-[10px] text-brand-ink-dim"><LocalClock iso={h.at} now={now} /></span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-brand-ink-dim">—</p>
            )}
            <p className="mt-2 text-[11px] text-brand-ink-dim">{t("historyNote")}</p>
            <h4 className="mt-5 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{t("newsTitle")}</h4>
            {a.news ? (
              <>
                <NewsText text={pick(a.news.text, locale) ?? a.news.text.pt} className="mt-2" />
                <p className="mt-1 text-[11px] text-brand-ink-dim"><LocalClock iso={a.news.at} now={now} /></p>
              </>
            ) : (
              <p className="mt-1 text-sm text-brand-ink-dim">{t("noNews")}</p>
            )}
          </section>
        </div>
      </div>


    </div>
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "good" | "bad" | "warn" }) {
  const c = tone === "good" ? "text-brand-accent" : tone === "bad" ? "text-red-300" : tone === "warn" ? "text-amber-200" : "text-brand-ink";
  return (
    <div className="rounded-xl bg-brand-bg/50 px-3 py-2.5">
      <dt className="text-[11px] text-brand-ink-dim">{label}</dt>
      <dd className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${c}`}>{value}</dd>
      {hint && <dd className="mt-0.5 text-[11px] leading-snug text-brand-ink-dim">{hint}</dd>}
    </div>
  );
}
