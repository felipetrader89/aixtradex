import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, eq } from "drizzle-orm";
import { requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { CloudWizard, type CloudAcc } from "@/components/portal/CloudWizard";
import { db, schema } from "@/lib/db";
import { cloudSignalSettings } from "@/lib/cloud-signals";
import { getExnessCreds } from "@/lib/exness-partner";
import { licenseState } from "@/lib/licensing";
import { TIER_RANK, tierOf } from "@/lib/plans";
import { isPlaceholderEmail } from "@/lib/auth";
import { partnerBrokers } from "@/lib/site-config";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.cloud" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// 17/12 (Alesson): Ai X Cloud pro cliente - grátis pra quem está no código de parceiro (IB) da Exness do Alesson.
export default async function CloudPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.cloud");
  const [rows, lics, [u], creds] = await Promise.all([
    db().select().from(schema.cloudAccounts).where(and(eq(schema.cloudAccounts.userId, user.id), eq(schema.cloudAccounts.role, "client"))),
    db().select().from(schema.licenses).where(eq(schema.licenses.userId, user.id)),
    db().select({ ib: schema.users.exnessIb }).from(schema.users).where(eq(schema.users.id, user.id)),
    getExnessCreds().catch(() => null),
  ]);
  const tier = lics.filter((l) => licenseState(l) === "active").map((l) => tierOf(l)).sort((a, b) => TIER_RANK[b] - TIER_RANK[a])[0] ?? "free";
  const accounts: CloudAcc[] = await Promise.all(
    rows.map(async (r) => {
      const c = await cloudSignalSettings(r);
      return {
        id: r.id,
        accountId: r.accountId,
        isDemo: r.isDemo,
        status: r.status,
        balance: r.state.balance ?? null,
        currency: r.currency,
        sig: { active: c.active === true, riskPct: Number(c.riskPct), mode: c.mode, trailMode: c.trailMode, trail: c.trail, dailyLossPct: Number(c.dailyLossPct) },
      };
    }),
  );
  const ex = partnerBrokers.find((b) => b.slug === "exness")!;
  const ib = (u?.ib ?? null) as "ok" | "no" | "error" | null;
  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="cloud" title={t("title")} intro={t("intro")} />
      <CloudWizard ib={ib} ibOn={Boolean(creds)} email={isPlaceholderEmail(user.email) ? "" : user.email} code={ex.ibCode} link={ex.link} accounts={accounts} free={tier === "free"} />
    </div>
  );
}
