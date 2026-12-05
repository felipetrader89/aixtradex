import { getLocale, getTranslations } from "next-intl/server";
import { LocalClock } from "@/components/room/LocalTime";
import { BIAS_ICON, BIAS_STYLE, assetName, pick, priceFmt, type MarketAsset } from "@/lib/market-assets";

// Análise do dia (Ferramentas → Análise do dia com IA): o viés atual de cada ativo, do trader sênior IA, com o texto no idioma da página,
// suportes, resistências e o ponto que invalida a ideia. Cada cartão tem âncora (#XAUUSD) - os cartões de Cotações levam direto pra cá.
// 2026-12-05 (Alesson): mostra TODOS os ativos com dados; sem leitura da IA = leitura técnica automática (RSI, variação, faixa)
export async function AnalysisBoard({ assets, now, techLabels }: { assets: MarketAsset[]; now: number; techLabels: { title: string; up: string; down: string; neutral: string; pro: string } }) {
  const t = await getTranslations("Tools.market");
  const locale = await getLocale();
  const list = assets;
  const pct = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  if (!list.length) return <p className="rounded-2xl border border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("empty")}</p>;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {list.map((a) => {
        if (!a.bias) {
          const fmt0 = priceFmt(locale, a.digits);
          const r = a.rsiH1 ?? 50;
          const tone = r >= 60 ? "up" : r <= 40 ? "down" : "neutral";
          return (
            <article key={a.symbol} id={a.symbol} className="flex scroll-mt-28 flex-col rounded-2xl border border-brand-hairline bg-brand-surface/80 p-5">
              <header className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-bold text-brand-ink">{assetName(a.symbol, locale)}</h2>
                  <p className="font-mono text-[11px] text-brand-ink-dim">{a.pair}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold tabular-nums text-brand-ink">{fmt0.format(a.price)}</p>
                  {a.change != null && <p className={`font-mono text-xs font-semibold ${(a.change ?? 0) >= 0 ? "text-brand-accent" : "text-red-300"}`}>{pct.format(a.change)}%</p>}
                </div>
              </header>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{techLabels.title}</p>
              <p className={`mt-1 text-sm font-semibold ${tone === "up" ? "text-brand-accent" : tone === "down" ? "text-red-300" : "text-brand-ink"}`}>
                {techLabels[tone]} · RSI 1h {Math.round(r)}
              </p>
              {a.hi24 != null && a.lo24 != null && (
                <p className="mt-1 font-mono text-xs text-brand-ink-dim">
                  {t("range24")}: {fmt0.format(a.lo24)} - {fmt0.format(a.hi24)}
                </p>
              )}
              <p className="mt-auto pt-3 text-[11px] text-brand-accent">{techLabels.pro}</p>
            </article>
          );
        }
        const b = a.bias!;
        const fmt = priceFmt(locale, a.digits);
        const name = assetName(a.symbol, locale);
        const up = (a.change ?? 0) >= 0;
        const text = pick(b.text, locale) ?? b.text.pt;
        return (
          <article key={a.symbol} id={a.symbol} className="glow-border flex scroll-mt-28 flex-col rounded-2xl bg-gradient-to-b from-brand-surface-2 to-brand-surface p-5 sm:p-6">
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg font-bold text-chrome">{name}</h2>
                {name !== a.pair && <p className="font-mono text-[11px] text-brand-ink-dim">{a.pair}</p>}
              </div>
              <div className="text-right">
                <p className="font-mono text-lg font-bold tabular-nums text-brand-ink">{fmt.format(a.price)}</p>
                {a.change != null && <p className={`font-mono text-xs font-semibold ${up ? "text-brand-accent" : "text-red-300"}`}>{pct.format(a.change)}%</p>}
              </div>
            </header>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-display text-sm font-extrabold uppercase tracking-wide ${BIAS_STYLE[b.kind]}`}>
                <span aria-hidden>{BIAS_ICON[b.kind]}</span>
                {t(`bias.${b.kind}`)}
              </span>
              {b.regime && ["trend_up", "trend_down", "range", "volatile"].includes(b.regime) && (
                <span className="rounded-full border border-brand-hairline px-2.5 py-1 text-[11px] font-semibold text-brand-ink-dim">{t(`regime.${b.regime}`)}</span>
              )}
              <span className="ml-auto flex items-center gap-2 text-[11px] text-brand-ink-dim">
                {t("confidence")}
                <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-brand-bg" aria-hidden>
                  <span className="absolute inset-y-0 left-0 rounded-full bg-brand-accent" style={{ width: `${Math.min(100, Math.max(0, b.confidence))}%` }} />
                </span>
                <span className="font-mono font-semibold text-brand-ink">{b.confidence}%</span>
              </span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-brand-ink">{text}</p>

            {(b.supports.length > 0 || b.resistances.length > 0) && (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-brand-bg/50 p-3">
                  <dt className="font-semibold uppercase tracking-wide text-red-300">{t("resistances")}</dt>
                  <dd className="mt-1 space-y-0.5 font-mono tabular-nums text-brand-ink">
                    {b.resistances.length ? b.resistances.map((v) => <span key={v} className="block">{fmt.format(v)}</span>) : "—"}
                  </dd>
                </div>
                <div className="rounded-xl bg-brand-bg/50 p-3">
                  <dt className="font-semibold uppercase tracking-wide text-brand-accent">{t("supports")}</dt>
                  <dd className="mt-1 space-y-0.5 font-mono tabular-nums text-brand-ink">
                    {b.supports.length ? b.supports.map((v) => <span key={v} className="block">{fmt.format(v)}</span>) : "—"}
                  </dd>
                </div>
              </dl>
            )}
            {b.invalidation > 0 && (b.kind === "buy" || b.kind === "sell") && (
              <p className="mt-3 text-xs text-brand-ink-dim">{t(b.kind === "buy" ? "invalidBuy" : "invalidSell", { price: fmt.format(b.invalidation) })}</p>
            )}
            <p className="mt-auto pt-4 text-[11px] text-brand-ink-dim">{t.rich("readAt", { time: () => <LocalClock iso={b.at} now={now} /> })}</p>
          </article>
        );
      })}
    </div>
  );
}
