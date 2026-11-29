"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

// Aviso grande de operação fechada na Dashboard (home do painel), 2026-11-29.
// Lucro: cartão no centro do topo com brilho, moedas e faíscas saindo, valor subindo de 0 até o lucro.
// Perda: cartão vermelho com um tremor curto e o valor - sem festa, aviso calmo.
// Nas outras páginas o aviso continua o pequeno do canto (ClientBell).

export type CelebrationItem = { id: number; login: string; symbol: string; side: number; net: number; currency: string | null; grade: number | null; title: Record<string, string> | null };

// faíscas em volta do cartão (posições fixas, sem sorteio na tela)
// duas levas: a primeira junto com o cartão e a segunda logo depois (moedas desenhadas em CSS, aparecem em qualquer aparelho)
const SPARKS = Array.from({ length: 44 }, (_, n) => {
  const wave = n < 22 ? 0 : 1;
  const i = n % 22;
  const a = (i / 22) * Math.PI * 2 + wave * 0.14;
  const d = (i % 2 ? 165 : 120) + wave * 30;
  return { dx: Math.round(Math.cos(a) * d * 1.7), dy: Math.round(Math.sin(a) * d), coin: i % 3 === 0, delay: wave * 650 + (i % 6) * 40 };
});

export function TradeCelebration({ item, onOpen, onClose }: { item: CelebrationItem; onOpen: () => void; onClose: () => void }) {
  const t = useTranslations("Portal.bell");
  const locale = useLocale();
  const win = item.net >= 0;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const total = Math.abs(item.net);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 1100);
      setShown(total * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const close = setTimeout(onClose, 9000);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(close);
    };
  }, [item, onClose]);

  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amount = `${win ? "+" : "-"}${nf.format(shown)}${item.currency ? ` ${item.currency}` : ""}`;
  const comment = item.title ? (item.title[locale] ?? item.title.pt) : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[75] flex justify-center px-3 sm:top-24">
      <div className="relative">
        {win && (
          <div className="celebrate-sparks" aria-hidden>
            {SPARKS.map((s, i) => (
              <span
                key={i}
                className={s.coin ? "celebrate-coin" : "celebrate-spark"}
                style={{ "--dx": `${s.dx}px`, "--dy": `${s.dy}px`, animationDelay: `${120 + s.delay}ms` } as React.CSSProperties}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onOpen}
          className={`pointer-events-auto relative flex w-[min(26rem,calc(100vw-1.5rem))] items-center gap-4 overflow-hidden rounded-3xl border-2 bg-brand-surface/95 px-5 py-4 text-left shadow-2xl backdrop-blur ${
            win ? "celebrate-pop border-brand-accent/70 shadow-[0_0_60px_rgba(51,214,160,0.45)]" : "celebrate-shake border-red-400/70 shadow-[0_0_50px_rgba(239,68,68,0.35)]"
          }`}
        >
          {win && <span className="celebrate-shine" aria-hidden />}
          <span className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl ${win ? "celebrate-glow bg-brand-accent/15" : "bg-red-500/15"}`}>
            {win ? "💰" : "🛡️"}
          </span>
          <span className="relative min-w-0 flex-1">
            <span className={`block text-xs font-bold uppercase tracking-wider ${win ? "text-brand-accent" : "text-red-300"}`}>
              {win ? t("winTitle", { symbol: item.symbol }) : t("lossTitle", { symbol: item.symbol })}
            </span>
            <span className={`block font-mono text-3xl font-extrabold tabular-nums leading-tight ${win ? "text-brand-accent" : "text-red-300"}`}>{amount}</span>
            <span className="block truncate text-xs text-brand-ink-dim">
              {t(item.side === 0 ? "buy" : "sell")} · {t("account", { login: item.login })}
              {item.grade != null ? ` · ${t("grade", { grade: item.grade })}` : ""}
            </span>
            {comment && <span className="mt-0.5 block truncate text-xs text-brand-ink">{comment}</span>}
          </span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("dismiss")}
          className="pointer-events-auto absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-brand-hairline bg-brand-surface text-xs text-brand-ink-dim hover:text-brand-ink"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
