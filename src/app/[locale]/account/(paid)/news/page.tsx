import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { getRobotConfig } from "@/lib/robot-settings";
import { PRODUCT } from "@/lib/plans";
import { NEWS_CURRENCIES, NEWS_DEFAULT, NEWS_OPTIONS, NEWS_PAIR_CHOICES, symbolLabel } from "@/lib/robot-options";
import { robotAtLeast } from "@/lib/robot-version";
import { calendarEvents } from "@/lib/market-news";
import { NewsWizard, type NewsCur } from "@/components/portal/NewsWizard";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.newsWiz" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// ESTRATÉGIA DE NOTÍCIAS - PASSO A PASSO (2026-12-08, pedido do Alesson: "achei muito escondida, poderia ter uma página passo a
// passo como o Assistente, com a página de conclusão"). Conta = a do seletor do topo. 3 passos: moedas (com quantas notícias
// fortes vêm nos próximos 7 dias) → jeito de operar (3 perfis + lote) → revisar e ativar → Parabéns. Grava com
// saveNewsStrategyAction (o mesmo do Configurar robô → aba Notícias, que continua pra ajuste fino).
export default async function NewsStartPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.newsWiz");
  const [{ rows }, jar, cal] = await Promise.all([loadAccountsWithStats(user.id), cookies(), calendarEvents().catch(() => [])]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const row = rows.find((r) => r.account.login === chosen) ?? rows[0];
  if (!row) {
    return (
      <div className="flex flex-col gap-5">
        <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />
        <p className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5 text-sm text-amber-100">{t("noAccount")}</p>
      </div>
    );
  }
  const login = row.account.login;
  const cfg = await getRobotConfig(PRODUCT.slug, login);
  const ea = row.stats?.eaVersion ?? row.account.lastEaVersion ?? null;
  const now = new Date().getTime();
  const week = now + 7 * 86_400_000;
  const upcoming = cal.filter((e) => {
    const at = new Date(e.date).getTime();
    return at > now && at < week;
  });
  const currencies: NewsCur[] = NEWS_CURRENCIES.map((c) => {
    const ev = upcoming.filter((e) => e.country === c);
    const high = ev.filter((e) => e.impact === "High");
    const next = (high[0] ?? ev.find((e) => e.impact === "Medium")) || null;
    return {
      code: c,
      pairs: NEWS_PAIR_CHOICES[c].map((p) => ({ key: p, label: symbolLabel(p) })),
      high: high.length,
      medium: ev.filter((e) => e.impact === "Medium").length,
      next: next ? { title: next.title, at: new Date(next.date).toISOString(), impact: next.impact } : null,
    };
  }).sort((a, b) => b.high - a.high || b.medium - a.medium);

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />
      <NewsWizard
        key={login}
        login={login}
        demo={/demo|trial|contest/i.test(row.stats?.server ?? row.account.lastServer ?? "")}
        robotOk={robotAtLeast(ea, [7, 9, 11])}
        current={cfg.newsStrategy ?? null}
        defaults={NEWS_DEFAULT}
        lots={[...NEWS_OPTIONS.lots]}
        currencies={currencies}
        links={{
          diary: `/${locale}/account/accounts/${login}?e=news`,
          center: `/${locale}/account/news-center`,
          downloads: `/${locale}/account/downloads`,
          home: `/${locale}/account`,
        }}
      />
    </div>
  );
}
