"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";

type News = {
  symbol: string;
  pair: string;
  at: string;
  text: { pt: string; en: string | null; es: string | null };
};
type Comment = { id: number; symbols: string; title: { pt: string; en: string; es: string }; text: { pt: string; en: string; es: string }; grade: number | null };
type Item = {
  key: string;
  pair: string;
  tag?: string;
  tone?: "buy" | "sell" | "both" | "none";
  text: string;
  href: string;
};

const firstSentence = (s: string, max = 170) => {
  const one =
    s
      .replace(/\s+/g, " ")
      .trim()
      .split(/(?<=[.!?])\s/)[0] ?? s;
  return one.length > max ? one.slice(0, max - 1) + "…" : one;
};

// Faixa do painel (2026-12-02): à esquerda as notícias de impacto (o que pode mexer com o mercado), à direita a análise do
// trader sênior por par. As duas sobem devagar sem parar (param ao passar o mouse). Clique leva pra página completa no painel.
// 2026-12-06 (Alesson): no celular fica só a barrinha (📡 Notícias e análises ● Ver todas →), sem nada passando dentro.
// No computador cada pessoa oculta/mostra a faixa (guardado no aparelho); o padrão vem de Admin → Aparência (ui.feedDesktop).
const FEED_KEY = "aix_feed";
const feedListeners = new Set<() => void>();
function readFeed(): string | null {
  try {
    return localStorage.getItem(FEED_KEY);
  } catch {
    return null;
  }
}
function writeFeed(v: "1" | "0") {
  try {
    localStorage.setItem(FEED_KEY, v);
  } catch {}
  feedListeners.forEach((f) => f());
}
const subscribeFeed = (f: () => void) => {
  feedListeners.add(f);
  return () => feedListeners.delete(f);
};

export function PanelFeed({
  newsHref,
  marketHref,
  defaultOpen = true,
}: {
  newsHref: string;
  marketHref: string;
  defaultOpen?: boolean;
}) {
  const saved = useSyncExternalStore(subscribeFeed, readFeed, () => null);
  const pathname = usePathname() ?? "";
  const open = saved == null ? defaultOpen : saved === "1";
  const t = useTranslations("Portal.feed");
  const locale = useLocale();
  const lang = (locale === "en" || locale === "es" ? locale : "pt") as
    "pt" | "en" | "es";
  const [news, setNews] = useState<Item[]>([]);
  const [anal, setAnal] = useState<Item[]>([]);

  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch("/api/public/news", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { news?: News[] } | null) => {
          if (!alive || !d?.news) return;
          // 2026-12-08: a mesma frase (ex.: "Índice do dólar caiu...") vinha em vários ativos seguidos - mostra uma vez só
          const seen = new Set<string>();
          setNews(
            d.news
              .map((n) => ({
                key: `n${n.symbol}`,
                pair: n.pair,
                text: firstSentence(n.text[lang] ?? n.text.pt),
                href: newsHref,
              }))
              .filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true))),
          );
        })
        .catch(() => {});
      // 2026-12-15 (Alesson): no lugar do viés do dia, os comentários reais do trader sênior nas operações das contas da casa
      fetch("/api/public/comments", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { comments?: Comment[] } | null) => {
          if (!alive || !d?.comments) return;
          setAnal(
            d.comments.slice(0, 10).map((c) => ({
              key: `c${c.id}`,
              pair: c.symbols,
              tone: "none" as Item["tone"],
              tag: c.grade != null ? t("grade", { g: c.grade }) : undefined,
              text: firstSentence(`${c.title[lang] || c.title.pt}: ${c.text[lang] || c.text.pt}`),
              href: marketHref,
            })),
          );
        })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 180_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [lang, newsHref, marketHref, t]);

  // 2026-12-06: na Mesa Pro (/tools) a faixa some - o espaço é do gráfico
  if (pathname.includes("/account/tools")) return null;
  // 2026-12-09 (Alesson: "limpar a Dashboard pra só o que interessa"): na Dashboard a faixa fica sempre na linha fina
  const onDash = /\/account\/?$/.test(pathname);
  // linha fina: notícias e análises misturadas passando da direita pra esquerda (para ao passar o mouse)
  const ticker = [...news.slice(0, 6), ...anal.slice(0, 6)];
  const mixedBar = (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-brand-hairline bg-gradient-to-r from-brand-surface-2/80 to-brand-surface/80 px-3 py-1.5">
      <p className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">
        <span aria-hidden>📡</span>
        <span className="hidden sm:inline">{t("mixed")}</span>
        <span className="live-dot ml-1 shrink-0" aria-hidden />
      </p>
      {ticker.length > 0 ? (
        <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
          <div className="feed-x flex w-max gap-8 whitespace-nowrap text-[11px] text-brand-ink-dim hover:[animation-play-state:paused]">
            {[0, 1].map((rep) =>
              ticker.map((it, i) => (
                <NextLink key={`${rep}-${it.key}-${i}`} href={it.href} className="inline-flex items-center gap-1.5 hover:text-brand-ink" aria-hidden={rep === 1}>
                  <b className="font-mono text-brand-ink">{it.pair}</b>
                  {it.tag && <span className={`rounded px-1 py-px text-[9px] font-bold ${TONE[it.tone ?? "none"] ?? TONE.none}`}>{it.tag}</span>}
                  <span className="max-w-[28rem] truncate">{it.text}</span>
                </NextLink>
              )),
            )}
          </div>
        </div>
      ) : (
        <span className="flex-1" />
      )}
      <div className="flex shrink-0 items-center gap-3">
        <NextLink
          href={newsHref}
          className="text-[11px] font-semibold text-brand-ink-dim hover:text-brand-accent"
        >
          {t("news")} →
        </NextLink>
        <NextLink
          href={marketHref}
          className="hidden text-[11px] font-semibold text-brand-ink-dim hover:text-brand-accent md:inline"
        >
          {t("analysis")} →
        </NextLink>
        <button
          type="button"
          onClick={() => writeFeed("1")}
          className={`${onDash ? "hidden" : "hidden md:inline"} rounded-lg border border-brand-hairline px-2 py-0.5 text-[11px] font-semibold text-brand-ink-dim hover:border-brand-accent/60 hover:text-brand-accent`}
        >
          ▼ {t("show")}
        </button>
      </div>
    </div>
  );
  return (
    <div className="mb-4">
      <div className="md:hidden">{mixedBar}</div>
      <div className="hidden md:block">
        {open && !onDash && (news.length > 0 || anal.length > 0) ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => writeFeed("0")}
              title={t("hide")}
              className="absolute -top-2.5 right-3 z-10 rounded-full border border-brand-hairline bg-brand-bg px-2 py-0.5 text-[10px] font-semibold text-brand-ink-dim hover:border-brand-accent/60 hover:text-brand-accent"
            >
              ▲ {t("hide")}
            </button>
            <div className="grid grid-cols-2 gap-3">
              <Column
                title={t("news")}
                icon="📰"
                items={news}
                more={t("more")}
                allHref={newsHref}
                all={t("allNews")}
              />
              <Column
                title={t("analysis")}
                icon="📊"
                items={anal}
                more={t("more")}
                allHref={marketHref}
                all={t("allAnalysis")}
              />
            </div>
          </div>
        ) : (
          mixedBar
        )}
      </div>
    </div>
  );
}

const TONE: Record<string, string> = {
  buy: "bg-brand-accent/15 text-brand-accent",
  sell: "bg-red-500/15 text-red-300",
  both: "bg-amber-300/15 text-amber-200",
  none: "bg-brand-surface-2 text-brand-ink-dim",
};

function Column({
  title,
  icon,
  items,
  more,
  allHref,
  all,
}: {
  title: string;
  icon: string;
  items: Item[];
  more: string;
  allHref: string;
  all: string;
}) {
  if (!items.length) return <div className="hidden md:block" />;
  // lista dobrada: quando a primeira metade sai por cima, a segunda está no mesmo lugar -> volta sem pulo
  const loop = items.length > 1 ? [...items, ...items] : items;
  const secs = Math.max(16, items.length * 6);
  return (
    <section className="feed-box overflow-hidden rounded-2xl border border-brand-hairline bg-gradient-to-b from-brand-surface-2/80 to-brand-surface/80">
      <div className="flex items-center justify-between gap-2 border-b border-brand-hairline/70 px-3 py-1.5">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">
          <span aria-hidden>{icon}</span>
          {title}
          <span className="live-dot ml-1" aria-hidden />
        </p>
        <NextLink
          href={allHref}
          className="text-[11px] font-semibold text-brand-ink-dim hover:text-brand-accent"
        >
          {all} →
        </NextLink>
      </div>
      <div className="feed-viewport relative h-[5.5rem] overflow-hidden">
        <ul
          className={items.length > 1 ? "feed-track" : ""}
          style={{ animationDuration: `${secs}s` }}
        >
          {loop.map((it, i) => (
            <li key={`${it.key}-${i}`} className="h-[2.75rem] px-3 py-1">
              <NextLink
                href={it.href}
                className="group flex h-full items-start gap-2"
              >
                <span className="mt-0.5 shrink-0 rounded-md bg-brand-bg/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-ink">
                  {it.pair}
                </span>
                {it.tag && (
                  <span
                    className={`mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${TONE[it.tone ?? "none"]}`}
                  >
                    {it.tag}
                  </span>
                )}
                <span className="line-clamp-2 min-w-0 text-[12px] leading-snug text-brand-ink-dim group-hover:text-brand-ink">
                  {it.text}{" "}
                  <span className="font-semibold text-brand-accent">
                    {more}
                  </span>
                </span>
              </NextLink>
            </li>
          ))}
        </ul>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-brand-surface-2/90 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-brand-surface/90 to-transparent" />
      </div>
    </section>
  );
}
