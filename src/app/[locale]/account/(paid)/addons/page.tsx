import type { Metadata } from "next";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { BASE_SLOTS, extraSlotsActive, slotsFor, slotsOnSale } from "@/lib/addons";
import { PortalHeader } from "@/components/portal/ui";
import { AddonShop, type ShopLicense } from "@/components/portal/AddonShop";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.addons" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// ADICIONAIS (2026-12-05): estratégias extras e contas MT4 extras, por licença.
export default async function AddonsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.addons");
  const lic = await db()
    .select()
    .from(schema.licenses)
    .where(and(eq(schema.licenses.userId, user.id), eq(schema.licenses.product, PRODUCT.slug), eq(schema.licenses.status, "active"), sql`(${schema.licenses.expiresAt} is null or ${schema.licenses.expiresAt} > now())`));
  const used = lic.length
    ? await db()
        .select({ id: schema.licenseAccounts.licenseId, n: sql<number>`count(*)::int` })
        .from(schema.licenseAccounts)
        .where(inArray(schema.licenseAccounts.licenseId, lic.map((l) => l.id)))
        .groupBy(schema.licenseAccounts.licenseId)
    : [];
  const onSale = await slotsOnSale();
  const licenses: ShopLicense[] = lic
    .sort((a, b) => (a.plan === "lifetime" ? -1 : 1) - (b.plan === "lifetime" ? -1 : 1))
    .map((l) => ({
      id: l.id,
      key: l.key,
      plan: l.plan,
      slots: slotsFor(l),
      baseSlots: BASE_SLOTS[l.plan],
      extraSlots: extraSlotsActive(l),
      extraUntil: l.extraSlotsUntil && extraSlotsActive(l) ? l.extraSlotsUntil.toISOString() : null,
      maxAccounts: l.maxAccounts,
      usedAccounts: used.find((u) => u.id === l.id)?.n ?? 0,
      extraAccounts: l.extraAccounts,
    }));
  return (
    <div>
      <PortalHeader icon="gift" title={t("title")} intro={t("intro")} />
      <AddonShop locale={locale} licenses={licenses} slotsOnSale={onSale} />
    </div>
  );
}
