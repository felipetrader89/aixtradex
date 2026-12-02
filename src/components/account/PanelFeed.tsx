"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";

type News = { symbol: string; pair: string; at: string; text: { pt: string; en: string | null; es: string | null } };
type Asset = { symbol: string; pair: string; bias: { kind: string; confidence: number; text: { pt: string; en: string; es: string } } | null };
type Item = { key: string; pair: string; tag?: string; tone?: "buy" | "sell" | "both" | "none"; text: string; href: string };

const firstSentence = (s: string, max = 170) => {
  const one = s.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s/)[0] ?? s;
  return one.length > max ? one.slice(0, max - 1) + "…" : one;
};

// Faixa do painel (2026-12-02): à esquerda as notícias de impacto (o que pode mexer com o mercado), à direita a análise do
// trader sênior por par. As duas sobem devagar sem parar (param ao passar o mouse). Clique leva pra página completa no painel.
// Celular: uma faixa só, intercalando notícia e análise.
export function PanelFeed({ newsHref, marketHref }: { newsHref: string; marketHref: string }) {
  const t = useTranslations("Portal.feed");
  const locale = useLocale();
  const lang = (locale === "en" || locale === "es" ? locale : "pt") as "pt" | "en" | "es";
  const [news, setNews] = useState<Item[]>([]);
  const [anal, setAnal] = useState<Item[]>([]);

  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch("/api/public/news", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { news?: News[] } | null) => {
          if (!alive || !d?.news) return;
          setNews(d.news.map((n) => ({ key: `n${n.symbol}`, pair: n.pair, text: firstSentence(n.text[lang] ?? n.text.pt), href: newsHref })));
        })
        .catch(() => {});
      fetch("/api/public/market", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { assets?: Asset[] } | null) => {
          if (!alive || !d?.assets) return;
          setAnal(
            d.assets
              .filter((a) => a.bias?.text?.[lang] || a.bias?.text?.pt)
              .map((a) => ({
                key: `a${a.symbol}`,
                pair: a.pair,
                tone: a.bias!.kind as Item["tone"],
                tag: `${t(`k_${a.bias!.kind}`)} · ${a.bias!.confidence}%`,
                text: firstSentence(a.bias!.text[lang] || a.bias!.text.pt),
                href: `${marketHref}#${a.symbol}`,
              }))
          );
        })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 180_000);
    return () => { alive = false; clearInterval(id); };
  }, [lang, newsHref, marketHref, t]);

  if (!news.length && !anal.length) return null;
  const mixed: Item[] = [];
  for (let i = 0; i < Math.max(news.length, anal.length); i++) {
    if (news[i]) mixed.push(news[i]);
    if (anal[i]) mixed.push(anal[i]);
  }
  return (
    <div className="mb-5">
      <div className="hidden gap-3 md:grid md:grid-cols-2">
        <Column title={t("news")} icon="📰" items={news} more={t("more")} allHref={newsHref} all={t("allNews")} />
        <Column title={t("analysis")} icon="📊" items={anal} more={t("more")} allHref={marketHref} all={t("allAnalysis")} />
      </div>
      <div className="md:hidden">
        <Column title={t("mixed")} icon="📡" items={mixed} more={t("more")} allHref={newsHref} all={t("allNews")} />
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

function Column({ title, icon, items, more, allHref, all }: { title: string; icon: string; items: Item[]; more: string; allHref: string; all: string }) {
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
        <NextLink href={allHref} className="text-[11px] font-semibold text-brand-ink-dim hover:text-brand-accent">
          {all} →
        </NextLink>
      </div>
      <div className="feed-viewport relative h-[5.5rem] overflow-hidden">
        <ul className={items.length > 1 ? "feed-track" : ""} style={{ animationDuration: `${secs}s` }}>
          {loop.map((it, i) => (
            <li key={`${it.key}-${i}`} className="h-[2.75rem] px-3 py-1">
              <NextLink href={it.href} className="group flex h-full items-start gap-2">
                <span className="mt-0.5 shrink-0 rounded-md bg-brand-bg/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-ink">{it.pair}</span>
                {it.tag && <span className={`mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${TONE[it.tone ?? "none"]}`}>{it.tag}</span>}
                <span className="line-clamp-2 min-w-0 text-[12px] leading-snug text-brand-ink-dim group-hover:text-brand-ink">
                  {it.text} <span className="font-semibold text-brand-accent">{more}</span>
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
