"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocalClock } from "@/components/room/LocalTime";
import { BIAS_ICON, BIAS_STYLE, CLASS_ORDER, assetName, priceFmt, type AssetClass, type MarketAsset } from "@/lib/market-assets";

const STALE_MS = 90 * 60_000;

function Spark({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return <div className="h-10" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${(36 - ((v - min) / span) * 32 + 2).toFixed(2)}`);
  const color = up ? "var(--color-brand-accent)" : "#f87171";
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      <polygon points={`0,40 ${pts.join(" ")} 100,40`} fill={color} opacity="0.08" />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// Quadro de cotações (Ferramentas → Cotações): preço da corretora que os robôs mandam a cada 15 min, variação do dia, faixa de 24 h,
// minigráfico das últimas 24 h e o viés do trader sênior IA. Atualiza sozinho a cada minuto.
export function MarketBoard({ initial, now: serverNow }: { initial: MarketAsset[]; now: number }) {
  const t = useTranslations("Tools.market");
  const tq = useTranslations("Tools.quotes");
  const locale = useLocale();
  const [assets, setAssets] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [cls, setCls] = useState<AssetClass | "all">("all");

  useEffect(() => {
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/public/market", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { assets: MarketAsset[] };
        if (data.assets.length) setAssets(data.assets);
        setNow(Date.now());
      } catch {}
    };
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  const classes = useMemo(() => CLASS_ORDER.filter((c) => assets.some((a) => a.cls === c)), [assets]);
  const shown = assets.filter((a) => cls === "all" || a.cls === cls);
  const pct = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });

  if (!assets.length) return <p className="rounded-2xl border border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("empty")}</p>;

  return (
    <div>
      {classes.length > 1 && (
        <div role="tablist" className="mb-5 flex flex-wrap gap-2">
          {(["all", ...classes] as const).map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={cls === c}
              onClick={() => setCls(c)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                cls === c ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"
              }`}
            >
              {c === "all" ? t("all") : t(`cls.${c}`)}
            </button>
          ))}
        </div>
      )}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((a) => {
          const fmt = priceFmt(locale, a.digits);
          const stale = now - new Date(a.updatedAt).getTime() > STALE_MS;
          const up = (a.change ?? 0) >= 0;
          const name = assetName(a.symbol, locale);
          const pos = a.hi24 != null && a.lo24 != null && a.hi24 > a.lo24 ? ((a.price - a.lo24) / (a.hi24 - a.lo24)) * 100 : 50;
          return (
            <li key={a.symbol}>
              <Link href={`/tools/ai-analysis#${a.symbol}`} className={`glow-border hover-card flex h-full flex-col rounded-2xl bg-brand-surface p-4 sm:p-5 ${stale ? "opacity-75" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold text-brand-ink">{name}</p>
                    {name !== a.pair && <p className="font-mono text-[11px] text-brand-ink-dim">{a.pair}</p>}
                  </div>
                  {a.change != null && (
                    <span className={`shrink-0 rounded-lg px-2 py-0.5 font-mono text-xs font-bold ${up ? "bg-brand-accent/10 text-brand-accent" : "bg-red-400/10 text-red-300"}`}>
                      {up ? "▲" : "▼"} {pct.format(a.change)}%
                    </span>
                  )}
                </div>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-chrome sm:text-[1.7rem]">{fmt.format(a.price)}</p>
                <div className="mt-2">
                  <Spark values={a.spark} up={up} />
                </div>
                {a.hi24 != null && a.lo24 != null && (
                  <div className="mt-2">
                    <div className="flex justify-between text-[10px] uppercase tracking-wide text-brand-ink-dim">
                      <span>{t("range24")}</span>
                      {a.rsiH1 != null && <span>{t("rsi")} {a.rsiH1.toFixed(0)}</span>}
                    </div>
                    <div className="relative mt-1.5 h-1.5 rounded-full bg-brand-bg">
                      <span className="absolute top-1/2 h-3 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-ink" style={{ left: `${Math.min(100, Math.max(0, pos))}%` }} />
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-brand-ink-dim">
                      <span>{fmt.format(a.lo24)}</span>
                      <span>{fmt.format(a.hi24)}</span>
                    </div>
                  </div>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-[11px] text-brand-ink-dim">
                  {a.bias ? (
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${BIAS_STYLE[a.bias.kind]}`}>
                      {t("ai")} · <span aria-hidden>{BIAS_ICON[a.bias.kind]}</span> {t(`bias.${a.bias.kind}`)} · {a.bias.confidence}%
                    </span>
                  ) : (
                    // 15/12: a leitura do viés foi desligada (14/12) - sem leitura não mostra nada (antes "Sem leitura da IA agora" em todo cartão)
                    <span />
                  )}
                  <span>{stale ? t("closed") : t.rich("updated", { time: () => <LocalClock iso={a.updatedAt} now={now} /> })}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 space-y-1 text-xs text-brand-ink-dim">
        <p>{tq("delay")}</p>
        <p>{tq("sources")}</p>
      </div>
    </div>
  );
}
