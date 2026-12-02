"use client";

import { useEffect, useRef, useState } from "react";

type Asset = {
  symbol: string;
  price: number;
  digits: number;
  rsiH1: number | null;
  bias: { kind: "buy" | "sell" | "both" | "none"; confidence: number; text: { pt: string; en: string; es: string } } | null;
};
export type AiTerminalLabels = { title: string; analyzing: string; bias: string; confidence: string; kinds: Record<string, string>; note: string; waiting: string };

// "Terminal da IA" na Home (2026-12-02): a análise REAL do trader sênior (a mesma do painel), digitada ativo por ativo.
// Vem de /api/public/market (preço da corretora + viés do dia). Sem movimento pra quem pediu menos movimento.
export function AiTerminal({ locale, labels }: { locale: string; labels: AiTerminalLabels }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [typing, setTyping] = useState("");
  const box = useRef<HTMLDivElement | null>(null);
  const lang = (locale === "en" || locale === "es" ? locale : "pt") as "pt" | "en" | "es";

  useEffect(() => {
    let alive = true;
    fetch("/api/public/market", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { assets?: Asset[] } | null) => {
        if (!alive || !d?.assets) return;
        setAssets(d.assets.filter((a) => a.bias && a.bias.text[lang]));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [lang]);

  useEffect(() => {
    if (!assets.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fmt = (a: Asset) => new Intl.NumberFormat(locale, { minimumFractionDigits: a.digits > 3 ? 4 : 2, maximumFractionDigits: a.digits > 3 ? 5 : 2 }).format(a.price);
    const firstSentences = (t: string) => {
      const parts = t.split(/(?<=[.!?])\s+/);
      let out = "";
      for (const p of parts) { if ((out + p).length > 210 && out) break; out += (out ? " " : "") + p; }
      return out.length > 230 ? out.slice(0, 227) + "…" : out;
    };
    const script = (a: Asset) => [
      `> ${labels.analyzing} ${a.symbol} · ${fmt(a)}${a.rsiH1 != null ? ` · RSI H1 ${Math.round(a.rsiH1)}` : ""}`,
      `> ${labels.bias}: ${labels.kinds[a.bias!.kind] ?? a.bias!.kind} · ${labels.confidence} ${a.bias!.confidence}%`,
      `> ${firstSentences(a.bias!.text[lang])}`,
    ];
    if (reduce) {
      const id = setTimeout(() => setLines(script(assets[0])), 0);
      return () => clearTimeout(id);
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let idx = 0;
    const wait = (ms: number) => new Promise<void>((res) => { timer = setTimeout(res, ms); });
    const visible = { v: true };
    const io = new IntersectionObserver(([e]) => { visible.v = e.isIntersecting; });
    if (box.current) io.observe(box.current);
    (async () => {
      while (!cancelled) {
        const a = assets[idx % assets.length];
        idx += 1;
        const done: string[] = [];
        setLines([]);
        for (const line of script(a)) {
          for (let i = 1; i <= line.length && !cancelled; i += 2) {
            while (!visible.v && !cancelled) await wait(400);
            setTyping(line.slice(0, i));
            await wait(line.startsWith("> " + labels.analyzing) ? 22 : 14);
          }
          done.push(line);
          setLines([...done]);
          setTyping("");
          await wait(380);
        }
        await wait(5200);
      }
    })();
    return () => { cancelled = true; clearTimeout(timer); io.disconnect(); };
  }, [assets, labels, lang, locale]);

  return (
    <div ref={box} className="ai-terminal relative overflow-hidden rounded-2xl border border-brand-accent/30 bg-[#06111d] shadow-[0_0_60px_rgba(51,214,160,0.08)]">
      <div className="flex items-center gap-2 border-b border-brand-hairline px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-300/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-brand-accent/80" />
        <span className="ml-2 flex items-center gap-2 font-mono text-[11px] text-brand-ink-dim">
          <span className="live-dot" aria-hidden="true" />
          {labels.title}
        </span>
      </div>
      <div className="min-h-[13.5rem] px-4 py-4 font-mono text-[12.5px] leading-relaxed text-brand-ink sm:min-h-[11rem] sm:text-[13px]" aria-live="off">
        {!assets.length && <p className="text-brand-ink-dim">{"> "}{labels.waiting}</p>}
        {lines.map((l, i) => (
          <p key={i} className={i === 1 ? "text-brand-accent" : i === 2 ? "text-brand-ink-dim" : ""}>
            {l}
          </p>
        ))}
        {typing && (
          <p className={lines.length === 1 ? "text-brand-accent" : lines.length === 2 ? "text-brand-ink-dim" : ""}>
            {typing}
            <span className="term-caret" aria-hidden="true" />
          </p>
        )}
      </div>
      <p className="border-t border-brand-hairline px-4 py-2 text-[11px] text-brand-ink-dim">{labels.note}</p>
    </div>
  );
}
