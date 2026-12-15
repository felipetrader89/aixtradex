import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sitePageMetadata } from "@/components/seo/sitePageMetadata";
import { PageHeader } from "@/components/sections/PageHeader";
import { Link } from "@/i18n/navigation";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { Flag } from "@/components/ui/Flag";
import { publicMarket } from "@/lib/market-public";
import { assetName, type MarketAsset } from "@/lib/market-assets";
import { CRYPTO_SORTS, cryptoTop, type CryptoSort } from "@/lib/crypto-markets";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string; c?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return sitePageMetadata({ locale, href: "/markets", namespace: "Markets", titleKey: "metaTitle", descriptionKey: "metaDescription" });
}

// Ai X MARKETS (2026-12-15, pedido do Alesson): os mercados em que a Ai X oferece soluções. No topo 2 tabelas: as 10 primeiras de
// Forex/CFDs (preço da corretora que os robôs mandam, filtro Moedas/Metais/Índices/Energia/Ações) e as 10 primeiras criptomoedas
// (Binance/CoinGecko, filtro Mais negociadas/Maiores altas/Maiores quedas/Valor de mercado). Embaixo, o que é cada mercado.
type Group = "fx" | "metal" | "index" | "energy" | "stocks";
const GROUPS: Group[] = ["fx", "metal", "index", "energy", "stocks"];
const GROUP_ICON: Record<Group, string> = { fx: "💱", metal: "🥇", index: "📈", energy: "🛢️", stocks: "🏢" };
const groupOf = (a: MarketAsset): Group | null => {
  if (a.cls === "fx" || a.cls === "metal" || a.cls === "index") return a.cls;
  if (a.cls === "crypto") return null;
  if (/^X(TI|BR|NG)|OIL/i.test(a.symbol)) return "energy";
  if (/GER|DE30|DE40|DAX/i.test(a.symbol)) return "index";
  return "stocks";
};
// pares de moedas pela liquidez (mais negociados no mundo primeiro)
const FX_RANK = ["EURUSD", "USDJPY", "GBPUSD", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP", "AUDJPY", "EURCHF", "AUDCAD", "AUDNZD", "EURAUD", "GBPCHF", "CADJPY"];
const rankOf = (s: string) => {
  const i = FX_RANK.indexOf(s);
  return i < 0 ? 99 : i;
};
const CCY = /^([A-Z]{3})([A-Z]{3})$/;

function Spark({ data, up }: { data: number[]; up: boolean }) {
  if (data.length < 2) return <span className="text-brand-ink-dim">-</span>;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const w = 96;
  const h = 28;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - ((v - min) / Math.max(max - min, 1e-9)) * (h - 4) - 2).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-24" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? "#33d6a0" : "#f87171"} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default async function MarketsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("Markets");
  const group: Group = (GROUPS as string[]).includes(sp.f ?? "") ? (sp.f as Group) : "fx";
  const sort: CryptoSort = (CRYPTO_SORTS as string[]).includes(sp.c ?? "") ? (sp.c as CryptoSort) : "volume";
  const [assets, crypto] = await Promise.all([publicMarket().catch(() => [] as MarketAsset[]), cryptoTop(sort).catch(() => [])]);
  const inGroup = (g: Group) => assets.filter((a) => groupOf(a) === g);
  const rows = inGroup(group)
    .sort((a, b) => (group === "fx" ? rankOf(a.symbol) - rankOf(b.symbol) : 0))
    .slice(0, 10);
  const nf = (v: number, d: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const usd = (v: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: v >= 100 ? 2 : v >= 1 ? 4 : 8, minimumFractionDigits: v >= 100 ? 2 : 2 }).format(v);
  const big = (v: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 }).format(v);
  const pct = (v: number | null) =>
    v == null ? <span className="text-brand-ink-dim">-</span> : <span className={v >= 0 ? "text-brand-accent" : "text-red-300"}>{`${v >= 0 ? "+" : ""}${nf(v, 2)}%`}</span>;
  const href = (f: Group, c: CryptoSort) => `/markets?f=${f}&c=${c}`;
  const markets = t.raw("what") as { key: string; tag: string; title: string; body: string[]; status: string }[];
  const th = "px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-brand-ink-dim";
  const td = "px-3 py-2.5";

  return (
    <>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        {/* ---------- Forex e CFDs ---------- */}
        <section id="forex" className="scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold uppercase text-chrome">{t("fxTitle")}</h2>
              <p className="mt-1 text-sm text-brand-ink-dim">{t("fxIntro")}</p>
            </div>
          </div>
          <nav className={`mt-4 ${tileGrid(5, 3)}`} aria-label={t("fxTitle")}>
            {GROUPS.map((g) => (
              <Link key={g} href={`${href(g, sort)}#forex`} scroll={false} className={tileClass(group === g, "accent", true)}>
                <TileBody icon={GROUP_ICON[g]} label={t(`groups.${g}`)} sub={inGroup(g).length} />
              </Link>
            ))}
          </nav>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-brand-hairline bg-brand-surface/70">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-brand-surface-2/60">
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>{t("col.asset")}</th>
                  <th className={`${th} text-right`}>{t("col.price")}</th>
                  <th className={`${th} text-right`}>{t("col.change")}</th>
                  <th className={`${th} text-right`}>{t("col.range")}</th>
                  <th className={`${th} text-right`}>{t("col.chart")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-brand-ink-dim">
                      {t("empty")}
                    </td>
                  </tr>
                )}
                {rows.map((a, i) => {
                  const m = CCY.exec(a.symbol);
                  const d = a.digits > 3 ? 5 : a.digits;
                  return (
                    <tr key={a.symbol} className="border-t border-brand-hairline">
                      <td className={`${td} font-mono text-xs text-brand-ink-dim`}>{i + 1}</td>
                      <td className={td}>
                        <span className="flex items-center gap-2">
                          {m && a.cls === "fx" ? (
                            <span className="flex shrink-0 items-center -space-x-1">
                              <Flag ccy={m[1]} className="!h-3.5 !w-5 ring-1 ring-brand-bg" />
                              <Flag ccy={m[2]} className="!h-3.5 !w-5 ring-1 ring-brand-bg" />
                            </span>
                          ) : (
                            <span className="text-base leading-none" aria-hidden="true">
                              {GROUP_ICON[group]}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block font-semibold text-brand-ink">{assetName(a.symbol, locale)}</span>
                            <span className="block font-mono text-[11px] text-brand-ink-dim">{a.pair}</span>
                          </span>
                        </span>
                      </td>
                      <td className={`${td} text-right font-mono text-brand-ink`}>{nf(a.price, d)}</td>
                      <td className={`${td} text-right font-mono`}>{pct(a.change)}</td>
                      <td className={`${td} text-right font-mono text-xs text-brand-ink-dim`}>
                        {a.lo24 != null && a.hi24 != null ? `${nf(a.lo24, d)} - ${nf(a.hi24, d)}` : "-"}
                      </td>
                      <td className={`${td} text-right`}>
                        <span className="inline-flex justify-end">
                          <Spark data={a.spark} up={(a.change ?? 0) >= 0} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-brand-ink-dim">{t("fxSource")}</p>
        </section>

        {/* ---------- Criptomoedas ---------- */}
        <section id="crypto" className="mt-12 scroll-mt-24">
          <h2 className="font-display text-xl font-bold uppercase text-chrome">{t("cryptoTitle")}</h2>
          <p className="mt-1 text-sm text-brand-ink-dim">{t("cryptoIntro")}</p>
          <nav className={`mt-4 ${tileGrid(4, 2)}`} aria-label={t("cryptoTitle")}>
            {CRYPTO_SORTS.map((c) => (
              <Link key={c} href={`${href(group, c)}#crypto`} scroll={false} className={tileClass(sort === c, "accent", true)}>
                <TileBody icon={{ volume: "🔥", gainers: "🚀", losers: "📉", cap: "🏆" }[c]} label={t(`sorts.${c}`)} />
              </Link>
            ))}
          </nav>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-brand-hairline bg-brand-surface/70">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-brand-surface-2/60">
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>{t("col.coin")}</th>
                  <th className={`${th} text-right`}>{t("col.price")}</th>
                  <th className={`${th} text-right`}>{t("col.change24")}</th>
                  <th className={`${th} text-right`}>{t("col.volume")}</th>
                  <th className={`${th} text-right`}>{t("col.cap")}</th>
                </tr>
              </thead>
              <tbody>
                {crypto.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-brand-ink-dim">
                      {t("empty")}
                    </td>
                  </tr>
                )}
                {crypto.map((c, i) => (
                  <tr key={c.symbol} className="border-t border-brand-hairline">
                    <td className={`${td} font-mono text-xs text-brand-ink-dim`}>{i + 1}</td>
                    <td className={td}>
                      <span className="flex items-center gap-2.5">
                        {c.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.image} alt="" width={22} height={22} loading="lazy" className="h-[22px] w-[22px] shrink-0 rounded-full" />
                        ) : (
                          <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-amber-300/15 text-[9px] font-extrabold text-amber-200">{c.symbol.slice(0, 3)}</span>
                        )}
                        <span className="min-w-0">
                          <span className="block font-semibold text-brand-ink">{c.name}</span>
                          <span className="block font-mono text-[11px] text-brand-ink-dim">{c.symbol}</span>
                        </span>
                      </span>
                    </td>
                    <td className={`${td} text-right font-mono text-brand-ink`}>{usd(c.price)}</td>
                    <td className={`${td} text-right font-mono`}>{pct(c.change)}</td>
                    <td className={`${td} text-right font-mono text-xs text-brand-ink-dim`}>{big(c.volume)}</td>
                    <td className={`${td} text-right font-mono text-xs text-brand-ink-dim`}>{c.marketCap ? big(c.marketCap) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-brand-ink-dim">{t("cryptoSource")}</p>
        </section>

        {/* ---------- O que é cada mercado ---------- */}
        <section className="mt-14">
          <h2 className="text-center font-display text-2xl font-bold uppercase text-chrome">{t("whatTitle")}</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-brand-ink-dim">{t("whatIntro")}</p>
          <ul className="mt-8 grid gap-4 lg:grid-cols-3">
            {markets.map((m) => (
              <li key={m.key} className="glow-border flex flex-col rounded-2xl bg-brand-surface p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-3xl" aria-hidden="true">
                    {m.key === "forex" ? "💱" : m.key === "crypto" ? "₿" : "⏱️"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                      m.key === "forex" ? "bg-brand-accent/15 text-brand-accent" : m.key === "crypto" ? "bg-sky-400/15 text-sky-200" : "bg-amber-300/15 text-amber-200"
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{m.tag}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-brand-ink">{m.title}</h3>
                <div className="mt-2 flex flex-col gap-2 text-sm leading-relaxed text-brand-ink-dim">
                  {m.body.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-6 rounded-2xl border border-amber-300/30 bg-amber-300/5 p-4 text-xs leading-relaxed text-amber-100/90">⚠️ {t("risk")}</p>
          <div className="mt-8 text-center">
            <Link href="/trial" className="inline-flex rounded-full bg-brand-accent px-6 py-3 text-sm font-bold text-brand-bg hover:brightness-110">
              {t("cta")} →
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
