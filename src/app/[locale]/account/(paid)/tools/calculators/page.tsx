import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ToolsTabs } from "@/components/account/tools/ToolsTabs";
import { LotCalculator } from "@/components/tools/LotCalculator";
import { GrowthCalculator } from "@/components/tools/GrowthCalculator";
import { RecoveryCalculator } from "@/components/tools/RecoveryCalculator";
import { chosenAccount, realDailyPace } from "@/lib/account-tools";
import { TileBody, tileClass } from "@/components/ui/Tiles";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ c?: string }> };
export const dynamic = "force-dynamic";

const CALCS = ["lot", "compound", "simple", "recovery"] as const;
type Calc = (typeof CALCS)[number];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.tools" });
  return { title: `${t("tabs.calculators")} · ${t("title")}`, robots: { index: false, follow: false } };
}

// Mesa Pro → Calculadoras: as mesmas do site, já preenchidas com o saldo da conta escolhida e o ritmo real dela nos últimos 30 dias.
export default async function ToolsCalculatorsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { c } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.tools");
  const tc = await getTranslations("Tools.calculators");
  const calc: Calc = CALCS.includes(c as Calc) ? (c as Calc) : "lot";
  const row = await chosenAccount(user.id);
  const balance = Number(row?.stats?.balance ?? 0);
  const monthStart = Number(row?.stats?.balance ?? 0) - Number(row?.stats?.resultMonth ?? 0);   // sem depósitos/saques do mês (2026-12-14)
  const ccy = row?.stats?.currency || "USD";
  const pace = row && balance > 0 ? await realDailyPace(row.account.login, row.stats?.brokerGmt, balance) : null;
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const down = monthStart > 0 && balance > 0 && balance < monthStart;

  return (
    <div className="flex flex-col">
      <PortalHeader icon="tools" title={t("title")} intro={t("intro")} />
      <ToolsTabs locale={locale} active="calculators" />

      {/* 2026-12-06 (Alesson: "deixe com excelência"): o ritmo REAL da conta em dia/semana/mês e onde ele leva o saldo */}
      {row && balance > 0 && (
        <section className="mb-6 overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-accent/10 via-brand-surface-2 to-brand-surface p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("calcAccount", { login: row.account.login })}</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-brand-ink">
                {nf.format(balance)} <span className="text-base font-semibold text-brand-ink-dim">{ccy}</span>
              </p>
            </div>
            {pace && <p className="text-xs text-brand-ink-dim">{t("calcPace", { days: pace.days, pos: pace.positive })}</p>}
          </div>
          {pace ? (
            <>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {(
                  [
                    ["day", 1],
                    ["week", 5],
                    ["month", 21],
                  ] as const
                ).map(([k, n]) => {
                  const pct = (Math.pow(1 + pace.pct / 100, n) - 1) * 100;
                  return (
                    <div key={k} className="rounded-2xl border border-brand-hairline bg-brand-bg/50 p-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-brand-ink-dim">{t(`pace.${k}`)}</p>
                      <p className={`mt-1 font-mono text-lg font-extrabold sm:text-2xl ${pct >= 0 ? "text-brand-accent" : "text-red-300"}`}>{pf.format(pct)}%</p>
                      <p className="font-mono text-[11px] text-brand-ink-dim">{pf.format((balance * pct) / 100)} {ccy}</p>
                    </div>
                  );
                })}
              </div>
              {pace.pct > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      ["m1", 21],
                      ["m3", 63],
                      ["y1", 252],
                    ] as const
                  ).map(([k, n]) => (
                    <div key={k} className="rounded-xl bg-brand-bg/30 px-3 py-2 text-center">
                      <p className="text-[10px] text-brand-ink-dim">{t(`pace.${k}`)}</p>
                      <p className="font-mono text-sm font-bold text-brand-ink">{nf.format(balance * Math.pow(1 + pace.pct / 100, n))}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
          <p className="mt-3 text-[11px] text-brand-ink-dim">{t("calcNote")}</p>
        </section>
      )}

      <nav className="mb-6 grid grid-cols-4 gap-1.5">
        {CALCS.map((k) => (
          <NextLink
            key={k}
            href={`/${locale}/account/tools/calculators${k === "lot" ? "" : `?c=${k}`}`}
            aria-current={k === calc ? "page" : undefined}
            className={tileClass(k === calc)}
          >
            <TileBody icon={{ lot: "⚖️", compound: "📈", simple: "➕", recovery: "🩹" }[k]} label={tc(`items.${k}.tab`)} />
          </NextLink>
        ))}
      </nav>

      {calc === "lot" && <LotCalculator initialBalance={balance} />}
      {calc === "compound" && <GrowthCalculator mode="compound" initialPrincipal={balance} initialRate={pace && pace.pct > 0 ? pace.pct : undefined} />}
      {calc === "simple" && <GrowthCalculator mode="simple" initialPrincipal={balance} initialRate={pace && pace.pct > 0 ? pace.pct : undefined} />}
      {calc === "recovery" && <RecoveryCalculator initial={down ? { before: monthStart, after: balance } : undefined} />}
    </div>
  );
}
