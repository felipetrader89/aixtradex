"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "next-intl";

// Widget gratuito da TradingView (calendário econômico, manchetes). Eles liberam o uso em qualquer site, com o crédito visível.
// O script lê a configuração do próprio texto da tag <script>. Tema escuro e fundo transparente pra combinar com o site.
const TV_LOCALE: Record<string, string> = { pt: "br", en: "en", es: "es" };

export function TradingViewWidget({ script, config, height, credit, href }: { script: "events" | "timeline"; config: Record<string, unknown>; height: number; credit: string; href: string }) {
  const box = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const json = JSON.stringify({ colorTheme: "dark", isTransparent: true, width: "100%", height, locale: TV_LOCALE[locale] ?? "en", ...config });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.innerHTML = '<div class="tradingview-widget-container__widget"></div>';
    const s = document.createElement("script");
    s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${script}.js`;
    s.async = true;
    s.type = "text/javascript";
    s.innerHTML = json;
    el.appendChild(s);
    return () => {
      el.innerHTML = "";
    };
  }, [script, json]);

  return (
    <div className="glow-border overflow-hidden rounded-2xl bg-brand-surface p-2 sm:p-3">
      <div ref={box} className="tradingview-widget-container" style={{ minHeight: height }} />
      <p className="px-2 pt-2 text-right text-[11px] text-brand-ink-dim">
        <a href={href} target="_blank" rel="noopener nofollow" className="hover:text-brand-accent">
          {credit}
        </a>
      </p>
    </div>
  );
}
