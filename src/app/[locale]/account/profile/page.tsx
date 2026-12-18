import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, loadOrders, requireCustomer } from "@/lib/portal";
import { PortalHeader } from "@/components/portal/ui";
import { RobotAvatar } from "@/components/brand/RobotAvatar";
import { AvatarPicker, ProfileForm } from "@/components/account/ProfileEditor";
import { TelegramCard } from "@/components/account/TelegramCard";
import { userTier } from "@/lib/entitlements";
import { clientsGroupLink } from "@/lib/tg-groups";
import { telegramLinkUrl } from "@/lib/tg-bot";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.me" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// Perfil do cliente (2026-12-02): avatar (robozinho), dados do cadastro, licenças, contas e pedidos num lugar só.
export default async function ProfilePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.me");
  const ta = await getTranslations("Account");
  // 18/12: grupo de clientes no Telegram (só plano pago; o bot aprova a entrada pela licença)
  const tier = await userTier({ id: user.id });
  const paidPlan = Boolean(tier && tier !== "free");
  const groupUrl = paidPlan ? await clientsGroupLink().catch(() => null) : null;
  const [{ licenses, rows }, orders, [tgu]] = await Promise.all([loadAccountsWithStats(user.id), loadOrders(user.id), db().select({ chat: schema.users.tgChat, notify: schema.users.tgNotify }).from(schema.users).where(eq(schema.users.id, user.id))]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const now = new Date().getTime();
  const active = licenses.filter((l) => l.status === "active" && (!l.expiresAt || l.expiresAt.getTime() > now));
  const paid = orders.filter((o) => o.status === "paid").length;
  const base = `/${locale}/account`;
  const tiles: [string, string, string][] = [
    [t("licenses"), String(active.length), `${base}/licenses`],
    [t("accounts"), String(rows.length), `${base}/accounts`],
    [t("running"), `${rows.filter((r) => r.state === "running").length}/${rows.length}`, `${base}/accounts`],
    [t("orders"), String(paid), `${base}/orders`],
  ];
  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="profile" title={t("title")} intro={t("intro")} />

      <section className="relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-accent/15 via-brand-surface-2 to-brand-surface p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-brand-accent/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div className="rounded-full p-1 shadow-[0_0_40px_rgba(51,214,160,0.35)]">
            <RobotAvatar id={user.avatar} size={112} />
          </div>
          <div className="min-w-0">
            <p className="font-display text-2xl font-extrabold text-chrome sm:text-3xl">{user.name}</p>
            <p className="mt-0.5 break-all text-sm text-brand-ink-dim">{user.email}</p>
            <p className="mt-2 flex flex-wrap justify-center gap-2 text-xs sm:justify-start">
              {user.country && <span className="rounded-full border border-brand-hairline px-2.5 py-0.5 text-brand-ink">{user.country}</span>}
              {user.phone && <span className="rounded-full border border-brand-hairline px-2.5 py-0.5 font-mono text-brand-ink">{user.phone}</span>}
              <span className="rounded-full bg-brand-accent/15 px-2.5 py-0.5 font-semibold text-brand-accent">{t("since", { date: date.format(user.createdAt) })}</span>
              {active.map((l) => (
                <span key={l.id} className="rounded-full bg-amber-300/15 px-2.5 py-0.5 font-semibold text-amber-200">
                  {ta(`plan.${l.plan}`)}
                </span>
              ))}
            </p>
          </div>
        </div>
      </section>

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([k, v, href]) => (
          <NextLink key={k} href={href} className="stat-tile rounded-2xl border border-brand-hairline bg-brand-surface px-4 py-3.5 hover:border-brand-accent/40">
            <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{k}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-chrome">{v}</p>
          </NextLink>
        ))}
      </div>

      {/* 17/12: Telegram ligado ao cadastro (avisos e atendimento pelo bot) */}
      <section className="rounded-2xl border border-brand-accent/30 bg-brand-surface p-4 sm:p-5">
        <TelegramCard linked={Boolean(tgu?.chat)} notify={tgu?.notify !== false} linkUrl={telegramLinkUrl(user.id)} groupUrl={groupUrl} paid={paidPlan} />
      </section>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <AvatarPicker current={user.avatar} />
      </section>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("dataTitle")}</p>
        <ProfileForm name={user.name ?? ""} country={user.country ?? ""} phone={user.phone ?? ""} />
        <p className="mt-3 text-[11px] text-brand-ink-dim">{t("emailNote")}</p>
      </section>
    </div>
  );
}
