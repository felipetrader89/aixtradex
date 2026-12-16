import type { Metadata } from "next";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireCustomer } from "@/lib/portal";
import { db, schema } from "@/lib/db";
import { PRODUCT, lifetimeProPrice } from "@/lib/plans";
import { partnerBrokers } from "@/lib/site-config";
import { ACCOUNT_MONTHLY_PRICE, ADDON_PRICE, MAX_SLOTS, accountAddonPrice, baseSlotsOf, extraSlotsActive, slotsFor, slotsOnSale } from "@/lib/addons";
import { slotAddonPrice } from "@/lib/offers";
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
  // 2026-12-15: sem pacote de estratégias nem preço de lançamento (ofertas antigas saíram)
  const [onSale, accLifetime] = await Promise.all([slotsOnSale(), accountAddonPrice("lifetime")]);
  // 2026-12-09: preço de cada quantidade de estratégias (o pacote de 5 sai por US$39) e conta extra da Vitalícia na semana do lançamento
  const slotPrices = Array.from({ length: 10 }, (_, i) => slotAddonPrice(i + 1));
  const licenses: ShopLicense[] = lic
    .sort((a, b) => (a.plan === "lifetime" ? -1 : 1) - (b.plan === "lifetime" ? -1 : 1))
    .map((l) => ({
      id: l.id,
      key: l.key,
      plan: l.plan,
      tier: l.tier,
      slots: slotsFor(l),
      baseSlots: baseSlotsOf(l),
      bonusSlots: l.bonusSlots,
      extraSlots: extraSlotsActive(l),
      extraUntil: l.extraSlotsUntil && extraSlotsActive(l) ? l.extraSlotsUntil.toISOString() : null,
      maxAccounts: l.maxAccounts,
      usedAccounts: used.find((u) => u.id === l.id)?.n ?? 0,
      extraAccounts: l.extraAccounts,
      proUntil: l.plan === "lifetime" && l.proUntil ? l.proUntil.toISOString() : null,
    }));
  return (
    <div>
      <PortalHeader icon="gift" title={t("title")} intro={t("intro")} />
      <AddonShop
        locale={locale}
        licenses={licenses}
        slotsOnSale={onSale}
        slotPrices={slotPrices}
        pack={{ qty: 0, price: 0 }}
        accPrice={{ monthly: ACCOUNT_MONTHLY_PRICE, lifetime: accLifetime, trial: ADDON_PRICE.account }}
        accRegular={{ monthly: ACCOUNT_MONTHLY_PRICE, lifetime: ADDON_PRICE.account, trial: ADDON_PRICE.account }}
        launchEnds={null}
        proPrice={lifetimeProPrice(lic.some((l) => l.plan === "lifetime" && partnerBrokers.some((b) => b.slug === l.broker)))}
        maxSlots={MAX_SLOTS}
      />
    </div>
  );
}
