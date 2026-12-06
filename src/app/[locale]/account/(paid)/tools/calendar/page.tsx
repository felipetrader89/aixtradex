import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { ToolsTabs } from "@/components/account/tools/ToolsTabs";
import { AiXCalendar } from "@/components/tools/AiXCalendar";
import { alertsOf, listCalendar, rangeOf, type CalRange } from "@/lib/calendar";
import { chosenAccount, robotConfig } from "@/lib/account-tools";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ r?: string; d?: string }> };

const RANGES = ["lastweek", "yesterday", "today", "tomorrow", "week", "nextweek", "month"] as const;
// filtro da URL: ?r=hoje... ou ?d=AAAA-MM-DD (um dia)
function pickRange(sp: { r?: string; d?: string }): { range: CalRange | null; date: string | null; from: Date; to: Date } {
  if (sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d)) {
    const from = new Date(`${sp.d}T00:00:00Z`);
    return { range: null, date: sp.d, from, to: new Date(from.getTime() + 86_400_000) };
  }
  const range = (RANGES as readonly string[]).includes(sp.r ?? "") ? (sp.r as CalRange) : "week";
  const [from, to] = rangeOf(range);
  return { range, date: null, from, to };
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.tools" });
  return { title: `${t("tabs.calendar")} · ${t("title")}`, robots: { index: false, follow: false } };
}

// Mesa Pro → Calendário: o calendário econômico (TradingView, gratuito) + como o filtro de notícias do robô da conta está ajustado.
export default async function ToolsCalendarPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const f = pickRange(await searchParams);
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.tools");
  const tr = await getTranslations("Portal.robot");
  const row = await chosenAccount(user.id);
  const cfg = row ? await robotConfig(row.account.login) : null;
  const [rows, mine] = await Promise.all([listCalendar(f.from, f.to).catch(() => []), alertsOf(user.id)]);

  return (
    <div className="flex flex-col">
      <PortalHeader icon="tools" title={t("title")} intro={t("intro")} />
      <ToolsTabs locale={locale} active="calendar" />
      {row && cfg && (
        <section className="mb-6 rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("newsFilterTitle", { login: row.account.login })}</h3>
          {cfg.newsFilter ? (
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Item label={t("nfImpact")} value={t(cfg.newsMedium ? "nfHighMed" : "nfHigh")} />
              <Item label={tr("newsBefore")} value={t("minutes", { n: cfg.newsBefore })} />
              <Item label={tr("newsAfter")} value={t("minutes", { n: cfg.newsAfter })} />
              <Item label={tr("newsClose")} value={tr(`newsCloses.c${cfg.newsClose}`)} />
            </dl>
          ) : (
            <p className="text-sm text-amber-200">{t("nfOff")}</p>
          )}
          <p className="mt-3 text-xs text-brand-ink-dim">{t("nfNote")}</p>
          <NextLink href={`/${locale}/account/accounts/${row.account.login}`} className="mt-2 inline-block text-xs font-semibold text-brand-accent hover:underline">
            {t("adjust")} →
          </NextLink>
        </section>
      )}
      <AiXCalendar rows={rows} range={f.range} date={f.date} alerts={mine} basePath={`/${locale}/account/tools/calendar`} newsHref={`/${locale}/account/news-center`} />
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-brand-bg/50 px-3 py-2.5">
      <dt className="text-[11px] text-brand-ink-dim">{label}</dt>
      <dd className="mt-0.5 font-semibold text-brand-ink">{value}</dd>
    </div>
  );
}
