import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { GoLiveWizard, type GoLiveAccount } from "@/components/portal/GoLiveWizard";
import { brokerOfServer } from "@/lib/exness-partner";
import { isDemoServer } from "@/lib/panel";
import { TIER_RANK, tierOf, type TierKey } from "@/lib/plans";
import { partnerBrokers } from "@/lib/site-config";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.goLive" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const TIER_NAME: Record<TierKey, string> = { free: "Grátis", start: "Start", pro: "Pro", vip: "VIP", lifetime: "Vitalícia", lifebase: "Vitalícia", pass: "Passe" };
const TIER_NAME_EN: Partial<Record<TierKey, string>> = { free: "Free", lifetime: "Lifetime", lifebase: "Lifetime", pass: "Pass" };
const TIER_NAME_ES: Partial<Record<TierKey, string>> = { free: "Gratis", lifetime: "Vitalicia", lifebase: "Vitalicia", pass: "Pase" };

// 16/12 (Alesson): PASSO A PASSO DA DEMO PRA CONTA REAL numa corretora parceira. Mostra a situação real do cliente em cada
// passo (plano que libera conta real, conta real no painel, robô ligado na conta real e se a corretora é parceira) e termina
// em Parabéns + confete quando o robô aparece numa conta real de corretora parceira.
export default async function GoLivePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.goLive");
  const { licenses, rows } = await loadAccountsWithStats(user.id);
  const now = new Date();
  const active = licenses.filter((l) => l.status !== "suspended" && (!l.expiresAt || l.expiresAt > now));
  const best = active.map((l) => tierOf(l)).sort((a, b) => TIER_RANK[b] - TIER_RANK[a])[0] ?? null;
  const tierName = best ? ((locale === "en" ? TIER_NAME_EN[best] : locale === "es" ? TIER_NAME_ES[best] : undefined) ?? TIER_NAME[best]) : null;
  const accounts: GoLiveAccount[] = rows.map((r) => {
    const server = r.stats?.server ?? r.account.lastServer ?? null;
    const b = brokerOfServer(server);
    return {
      login: r.account.login,
      server,
      company: r.stats?.company ?? null,
      demo: server ? isDemoServer(server) : null,
      broker: b && b !== "other" ? (partnerBrokers.find((p) => p.slug === b)?.name ?? null) : null,
      running: r.state === "running" || r.state === "autotradingOff",
    };
  });
  const base = `/${locale}/account`;
  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="coin" title={t("title")} intro={t("intro")} />
      <GoLiveWizard
        accounts={accounts}
        paid={Boolean(best && best !== "free")}
        tierName={tierName}
        brokers={partnerBrokers.map((b) => ({ slug: b.slug, name: b.name, link: b.link, ib: b.ibCode }))}
        links={{ plans: `${base}/plans`, licenses: `${base}/licenses`, downloads: `${base}/downloads`, guide: `${base}/guide`, strategies: `${base}/strategies` }}
      />
    </div>
  );
}
