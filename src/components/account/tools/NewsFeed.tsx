"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LocalClock } from "@/components/room/LocalTime";
import { assetName, pick, type MarketNews } from "@/lib/market-assets";

// Texto da notícia da IA: **negrito** vira negrito de verdade e cada item com horário ("~13:30 UTC", "- ", "1.") começa numa linha.
export function NewsText({ text, className = "" }: { text: string; className?: string }) {
  const lines = text
    .replace(/\s+-\s+(?=\*\*|~|\d{1,2}\/\d{1,2})/g, "\n")
    .replace(/(?<!,)\s+(?=~\d{1,2}[:h]\d{2})/g, "\n")
    .replace(/\s+(?=\d\.\s)/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <div className={`space-y-1.5 text-sm leading-relaxed text-brand-ink ${className}`}>
      {lines.map((l, i) => (
        <p key={i}>
          {l.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 ? <b key={j} className="font-semibold text-chrome">{part}</b> : part.replace(/\*\*/g, "")))}
        </p>
      ))}
    </div>
  );
}

// Mesa Pro → Notícias: linha do tempo (mais nova primeiro), com filtro por ativo.
export function NewsFeed({ items, now }: { items: MarketNews[]; now: number }) {
  const t = useTranslations("Portal.tools");
  const locale = useLocale();
  const [sym, setSym] = useState<string>("all");
  const symbols = [...new Set(items.map((i) => i.symbol))];
  const shown = items.filter((i) => sym === "all" || i.symbol === sym).sort((a, b) => b.at.localeCompare(a.at));

  if (!items.length) return <p className="rounded-2xl border border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("noNews")}</p>;

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {["all", ...symbols].map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={sym === s}
            onClick={() => setSym(s)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${sym === s ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`}
          >
            {s === "all" ? t("allAssets") : assetName(s, locale)}
          </button>
        ))}
      </div>
      <ol className="relative space-y-4 border-l border-brand-hairline pl-5">
        {shown.map((n) => (
          <li key={`${n.symbol}-${n.at}`} className="relative">
            <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-brand-bg bg-brand-accent" aria-hidden />
            <p className="flex flex-wrap items-center gap-2 text-xs text-brand-ink-dim">
              <span className="rounded-md bg-brand-accent/10 px-2 py-0.5 font-bold text-brand-accent">{assetName(n.symbol, locale)}</span>
              <LocalClock iso={n.at} now={now} />
            </p>
            <NewsText text={pick(n.text, locale) ?? n.text.pt} className="mt-1.5" />
          </li>
        ))}
      </ol>
      <p className="mt-6 text-xs text-brand-ink-dim">{t("newsNote")}</p>
    </div>
  );
}
