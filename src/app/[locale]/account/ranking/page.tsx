import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, paidAccess, requireCustomer } from "@/lib/portal";
import { ProLocked } from "@/components/account/ProLocked";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { CopyRankedButton } from "@/components/portal/CopyRankedButton";
import { RANK_MIN_PF, RANK_MIN_TRADES, rankConfigs, rankPairs, type RankStats } from "@/lib/ranking";
import type { PairParams } from "@/lib/robot-options";
import { assetName } from "@/lib/market-assets";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ d?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.ranking" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const PERIODS = [7, 30, 90] as const;
const tfName = (m: number) => (m >= 1440 ? `D${m / 1440}` : m >= 60 ? `H${m / 60}` : `M${m}`);

// Ranking: pares e configurações que mais estão dando resultado em todas as contas que rodam o robô, com "copiar e ativar".
export default async function RankingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { d } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const access = await paidAccess(user);
  if (!access.paid) return <ProLocked locale={locale} feature="ranking" hadLicense={access.had} />;
  const t = await getTranslations("Portal.ranking");
  const days = PERIODS.includes(Number(d) as (typeof PERIODS)[number]) ? Number(d) : 30;
  const [{ rows }, jar, pairs, configs] = await Promise.all([loadAccountsWithStats(user.id), cookies(), rankPairs(days), rankConfigs(days)]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  const nf = (n: number, dg = 2) => new Intl.NumberFormat(locale, { minimumFractionDigits: dg, maximumFractionDigits: dg }).format(n);
  const pfText = (s: RankStats) => (s.pf === null ? "∞" : nf(s.pf));
  const money = (n: number) => `${n >= 0 ? "+" : "-"}$${nf(Math.abs(n))}`;

  // Resumo legível da configuração (o que o cliente reconhece do robô).
  const chips = (p: PairParams) => {
    const z = Number(p.rsiZone) || 0;
    const out = [
      `RSI ${50 - 5 * z}/${50 + 5 * z}`,
      t("period", { n: p.rsiPeriod }),
      tfName(Number(p.rsiTf) || 1),
      t(p.breakout ? "breakout" : "reversal"),
      t(`dir${Number(p.direction) || 0}`),
      p.zones ? t(`zones${Number(p.zonesMode) || 0}`) : t("noZones"),
      p.adx ? `ADX ${p.adxLevel}` : t("noAdx"),
    ];
    if (Number(p.mesa) > 0) out.push(t("mesa", { n: p.mesa }));
    if (p.exitUnit === "money" && (p.profitValue || p.lossValue)) out.push(t("exitMoney", { tp: p.profitValue || "auto", sl: p.lossValue || "auto" }));
    else if (p.exitUnit === "pct" && (p.profitValue || p.lossValue)) out.push(t("exitPct", { tp: p.profitValue || "auto", sl: p.lossValue || "auto" }));
    else if (p.profitPips || p.lossPips) out.push(t("exitPips", { tp: p.profitPips || "auto", sl: p.lossPips || "auto" }));
    else out.push(t("exitAuto"));
    if (p.recovery) out.push(t("recovery"));
    return out;
  };

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="ranking" title={t("title")} intro={t("intro", { n: RANK_MIN_TRADES, pf: nf(RANK_MIN_PF, 1) })} />

      <nav className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <NextLink
            key={p}
            href={`/${locale}/account/ranking?d=${p}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${p === days ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`}
          >
            {t("days", { n: p })}
          </NextLink>
        ))}
      </nav>

      {/* Configurações aprovadas */}
      <section>
        <h2 className="font-display text-lg font-bold text-chrome">{t("configsTitle")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("configsIntro")}</p>
        {configs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("configsEmpty", { n: RANK_MIN_TRADES, pf: nf(RANK_MIN_PF, 1) })}</p>
        ) : (
          <ol className="mt-4 grid gap-3 lg:grid-cols-2">
            {configs.map((c, i) => (
              <li key={`${c.symbol}-${c.fp}`} className="glow-border flex flex-col gap-3 rounded-2xl bg-brand-surface p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-display text-base font-bold text-brand-ink">
                    <span className="mr-2 text-brand-accent">#{i + 1}</span>
                    {assetName(c.symbol, locale)} <span className="font-mono text-xs text-brand-ink-dim">{c.symbol}</span>
                  </p>
                  <span className="rounded-full bg-brand-accent/10 px-2.5 py-0.5 text-xs font-bold text-brand-accent">{t("pf", { v: pfText(c) })}</span>
                </div>
                <dl className="grid grid-cols-4 gap-2 text-center text-xs">
                  {[
                    [t("trades"), String(c.n)],
                    [t("winRate"), `${nf(c.winRate, 0)}%`],
                    [t("per001"), money(c.per001)],
                    [t("accounts"), String(c.accounts)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-brand-surface-2 px-1 py-2">
                      <dd className="font-mono font-bold text-brand-ink">{v}</dd>
                      <dt className="mt-0.5 text-[10px] uppercase tracking-wide text-brand-ink-dim">{k}</dt>
                    </div>
                  ))}
                </dl>
                <ul className="flex flex-wrap gap-1.5">
                  {chips(c.params).map((x) => (
                    <li key={x} className="rounded-full border border-brand-hairline px-2 py-0.5 text-[11px] text-brand-ink-dim">
                      {x}
                    </li>
                  ))}
                </ul>
                <CopyRankedButton login={login} symbol={c.symbol} fp={c.fp} />
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Pares */}
      <section>
        <h2 className="font-display text-lg font-bold text-chrome">{t("pairsTitle")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("pairsIntro")}</p>
        {pairs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("pairsEmpty")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-brand-hairline">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-brand-surface-2 text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-3 py-2 text-left">{t("pair")}</th>
                  <th className="px-3 py-2 text-right">{t("trades")}</th>
                  <th className="px-3 py-2 text-right">{t("winRate")}</th>
                  <th className="px-3 py-2 text-right">{t("pfShort")}</th>
                  <th className="px-3 py-2 text-right">{t("per001")}</th>
                  <th className="px-3 py-2 text-right">{t("accounts")}</th>
                </tr>
              </thead>
              <tbody>
                {pairs.map((p) => (
                  <tr key={p.symbol} className="border-t border-brand-hairline">
                    <td className="px-3 py-2">
                      <span className="font-semibold text-brand-ink">{assetName(p.symbol, locale)}</span>{" "}
                      {p.ok ? (
                        <span className="ml-1 rounded-full bg-brand-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-accent">{t("approved")}</span>
                      ) : p.n < RANK_MIN_TRADES ? (
                        <span className="ml-1 text-[10px] uppercase text-brand-ink-dim">{t("fewTrades")}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{p.n}</td>
                    <td className="px-3 py-2 text-right font-mono">{nf(p.winRate, 0)}%</td>
                    <td className={`px-3 py-2 text-right font-mono font-bold ${p.pf === null || p.pf >= 1 ? "text-brand-accent" : "text-red-300"}`}>{pfText(p)}</td>
                    <td className={`px-3 py-2 text-right font-mono ${p.per001 >= 0 ? "text-brand-accent" : "text-red-300"}`}>{money(p.per001)}</td>
                    <td className="px-3 py-2 text-right font-mono">{p.accounts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="text-xs leading-relaxed text-brand-ink-dim">{t("note")}</p>
    </div>
  );
}
