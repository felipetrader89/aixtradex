import { getTranslations, setRequestLocale } from "next-intl/server";
import NextLink from "next/link";
import { LicenseAccountsEditor } from "@/components/account/LicenseAccountsEditor";
import { PassRecharge, RenewButton } from "@/components/account/AccountActions";
import { Card, PortalHeader } from "@/components/portal/ui";
import { licenseState, passCredit, priceFor, swapsLeft } from "@/lib/licensing";
import { loadLicenses, requireCustomer } from "@/lib/portal";
import { PASS_DAYS, PASS_KEYS, PASS_PRICE_USD, PRODUCT, START_PRICE_USD } from "@/lib/plans";
import { siteConfig } from "@/lib/site-config";
import { founderRenewalPrice, founderState } from "@/lib/founder";
import { LAUNCH_BONUS_SLOTS, upgradeCredit } from "@/lib/offers";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal" });
  return { title: t("nav.licenses"), robots: { index: false, follow: false } };
}

const STATE_STYLE = {
  active: "bg-brand-accent text-brand-bg",
  expired: "bg-amber-500/20 text-amber-300",
  suspended: "bg-red-500/20 text-red-300",
} as const;

export default async function LicensesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Account");
  const tp = await getTranslations("Portal");
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const [{ licenses, accounts }, credit] = await Promise.all([loadLicenses(user.id), passCredit(user.id)]);
  // 2026-12-01: renovação da Mensal no preço da oferta de lançamento (1 vez por licença, enquanto a oferta estiver no prazo)
  const renewPromo = new Map<string, number>();
  await Promise.all(
    licenses
      .filter((l) => l.plan === "monthly" && l.tier !== "start")
      .map(async (l) => {
        const p = await founderRenewalPrice(l.id, priceFor("monthly", l.broker), user.id).catch(() => null);
        if (p != null) renewPromo.set(l.id, p);
      })
  );

  // 2026-12-09: Mensal → Vitalícia com crédito do que pagou nos últimos 90 dias (até US$200); vale o menor preço
  const upCredit = licenses.some((l) => l.plan === "monthly" && licenseState(l) === "active") ? await upgradeCredit(user.id).catch(() => 0) : 0;
  const launch = upCredit > 0 ? await founderState(new Date().getTime(), user.id).catch(() => null) : null;
  const lifeRegular = priceFor("lifetime", null);
  const upPrice = upCredit > 0 ? Math.min(lifeRegular - upCredit, launch?.active ? launch.lifetime : Infinity) : 0;

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="licenses" title={tp("licenses.title")} intro={tp("licenses.intro")} />
      {upCredit > 0 && (
        <section className="relative overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-br from-amber-300/15 via-brand-surface to-brand-bg p-5 sm:p-6">
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-300/20 blur-3xl" />
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200">♾️ {tp("upgrade.kicker")}</p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-chrome">
            {tp("upgrade.title")}{" "}
            <span className="text-amber-200">${upPrice}</span>{" "}
            <span className="text-base font-medium text-brand-ink-dim line-through">${lifeRegular}</span>
          </h2>
          <p className="mt-1 max-w-xl text-sm text-brand-ink-dim">{tp("upgrade.body", { credit: `$${upCredit}` })}</p>
          <ul className="mt-3 grid gap-1.5 text-sm text-brand-ink sm:grid-cols-2">
            <li>✓ {tp("upgrade.p1")}</li>
            <li>✓ {tp("upgrade.p2")}</li>
            <li>✓ {tp("upgrade.p3")}</li>
            {launch?.active && <li className="font-semibold text-amber-200">🎁 {tp("upgrade.bonus", { n: LAUNCH_BONUS_SLOTS })}</li>}
          </ul>
          <NextLink
            href={`/${locale}/payment?plan=licenseLifetime`}
            className="mt-4 inline-flex rounded-xl bg-amber-300 px-5 py-2.5 text-sm font-extrabold text-brand-bg shadow-[0_0_24px_rgba(252,211,77,0.35)] transition hover:brightness-110"
          >
            {tp("upgrade.cta")} →
          </NextLink>
        </section>
      )}
      {licenses.length === 0 ? (
        <Card className="text-center">
          <p className="text-sm text-brand-ink-dim">{t("empty")}</p>
          <NextLink href={`/${locale}/products`} className="mt-4 inline-block text-sm font-semibold text-brand-accent hover:underline">
            {t("seePlans")} →
          </NextLink>
        </Card>
      ) : (
        licenses.map((license) => {
          const state = licenseState(license);
          const logins = accounts.filter((a) => a.licenseId === license.id).map((a) => a.login);
          return (
            <Card key={license.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-bold text-chrome">{PRODUCT.name}</p>
                  <p className="text-sm text-brand-ink-dim">{license.freeTrial ? t("plan.freeTrial") : license.tier === "start" ? t("plan.start") : t(`plan.${license.plan}`)}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATE_STYLE[state]}`}>{t(`status.${state}`)}</span>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl bg-brand-surface-2 p-3">
                  <dt className="text-xs text-brand-ink-dim">{tp("licenses.checkTitle")}</dt>
                  <dd className="mt-1 text-sm text-brand-ink">{tp("licenses.checkBody")}</dd>
                </div>
                <div className="rounded-xl bg-brand-surface-2 p-3">
                  <dt className="text-xs text-brand-ink-dim">{tp("licenses.validity")}</dt>
                  <dd className="mt-1 font-semibold text-brand-ink">
                    {!license.expiresAt
                      ? t("lifetime")
                      : state === "expired"
                        ? t("expiredOn", { date: date.format(license.expiresAt) })
                        : t("expires", { date: date.format(license.expiresAt) })}
                  </dd>
                </div>
              </dl>
              <div className="mt-5 border-t border-brand-hairline pt-1">
                <p className="mx-auto mt-4 max-w-md text-xs text-brand-ink-dim">
                  {t("accountsTitle", { count: logins.length, max: license.maxAccounts })}
                </p>
                <LicenseAccountsEditor
                  licenseId={license.id}
                  max={license.maxAccounts}
                  initial={logins}
                  swapsLeft={swapsLeft(license)}
                  supportUrl={siteConfig.telegramDmUrl}
                />
              </div>
              {license.plan === "trial" && license.status === "active" && (
                <div className="mt-5 flex flex-col items-center gap-3 border-t border-brand-hairline pt-5 text-center">
                  <p className="text-sm font-semibold text-brand-ink">{t("passRechargeTitle")}</p>
                  <PassRecharge
                    licenseId={license.id}
                    options={PASS_KEYS.filter((k) => k === "pass7").map((k) => ({ key: k, label: t("passRechargeOption", { days: PASS_DAYS[k], price: `$${PASS_PRICE_USD[k]}` }) }))}
                  />
                  {credit > 0 && <p className="max-w-md text-xs text-brand-accent">{t("passCreditHint", { credit: `$${credit}` })}</p>}
                  <div className="flex flex-wrap justify-center gap-3 text-sm font-semibold">
                    <NextLink href={`/${locale}/payment?plan=licenseMonthly`} className="text-brand-accent hover:underline">
                      {t("passUpgradeMonthly")} →
                    </NextLink>
                    <NextLink href={`/${locale}/payment?plan=licenseLifetime`} className="text-brand-accent hover:underline">
                      {t("passUpgradeLifetime")} →
                    </NextLink>
                  </div>
                </div>
              )}
              {license.plan === "monthly" && license.status === "active" && (
                <div className="mt-5 border-t border-brand-hairline pt-5">
                  <RenewButton
                    licenseId={license.id}
                    price={`$${license.tier === "start" ? START_PRICE_USD : (renewPromo.get(license.id) ?? priceFor("monthly", license.broker))}`}
                    regular={renewPromo.has(license.id) ? `$${priceFor("monthly", license.broker)}` : undefined}
                  />
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}
