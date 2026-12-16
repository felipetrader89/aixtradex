import { and, eq, isNotNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db, schema } from "@/lib/db";
import { brokerOfServer } from "@/lib/exness-partner";
import { partnerBrokers } from "@/lib/site-config";
import { DismissBox } from "@/components/portal/DismissBox";

// 16/12 (funil das corretoras parceiras): o robô manda o servidor do MT4; se NENHUMA conta do cliente está numa parceira,
// o painel mostra que na parceira o plano sai 20% mais barato todo mês (e o cliente pode fechar o aviso).
export async function PartnerBrokerNotice({ userId, locale }: { userId: string; locale: string }) {
  const rows = await db()
    .select({ server: schema.licenseAccounts.lastServer })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenses.userId, userId), isNotNull(schema.licenseAccounts.lastServer)));
  if (!rows.length) return null;
  const brokers = rows.map((r) => brokerOfServer(r.server));
  if (brokers.some((b) => b && b !== "other")) return null;
  const t = await getTranslations({ locale, namespace: "Portal.partnerNotice" });
  return (
    <DismissBox id="partner-notice-v1" closeLabel={t("close")}>
      <p className="font-display text-base font-extrabold text-chrome">🤝 {t("title")}</p>
      <p className="mt-1 text-sm text-brand-ink">{t("body")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {partnerBrokers.map((b) => (
          <a
            key={b.slug}
            href={b.link}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-brand-hairline bg-brand-surface px-3 py-1.5 text-xs font-semibold text-brand-ink hover:border-brand-accent/60"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/brokers/${b.slug}.png`} alt="" className="h-4 w-auto" />
            {b.name} ↗
          </a>
        ))}
        <a href={`/${locale}/account/plans`} className="ml-auto text-sm font-semibold text-brand-accent hover:underline">
          {t("cta")} →
        </a>
      </div>
    </DismissBox>
  );
}
