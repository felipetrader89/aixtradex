import NextLink from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortalHeader } from "@/components/portal/ui";
import { RobotSettingsForm } from "@/components/portal/RobotSettingsForm";
import { RobotTabs } from "@/components/intel/RobotTabs";
import { requireCustomer } from "@/lib/portal";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { ROBOT_SYMBOLS, getRobotConfig, getRobotPolicy } from "@/lib/robot-settings";
import { enforcePolicy, policyPair } from "@/lib/robot-options";
import { getBrokerSymbols } from "@/lib/broker-symbols";
import { listStrategies, slotViews } from "@/app/actions/strategies";
import { StrategySlotsPanel, type SlotStat } from "@/components/portal/StrategySlotsPanel";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// "PULSE RS v7.9.4" → compara com a versão mínima (robô sem versão = antigo)
function robotAtLeast(v: string | null | undefined, min: number[]) {
  const m = /v(\d+)\.(\d+)(?:\.(\d+))?/.exec(v ?? "");
  if (!m) return false;
  const got = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  for (let i = 0; i < 3; i++) if (got[i] !== min[i]) return got[i] > min[i];
  return true;
}

type Props = { params: Promise<{ locale: string; login: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal" });
  return { title: t("robot.configure"), robots: { index: false, follow: false } };
}

// Configuração do robô numa conta MT4: geral da conta (pares, operações, rebaixamento, metas, horário, dias, notícias) + cada par.
export default async function RobotSettingsPage({ params }: Props) {
  const { locale, login } = await params;
  setRequestLocale(locale);
  await requireCustomer(locale);
  const user = await canConfigure(login);
  if (!user) notFound();
  const [t, ti] = await Promise.all([getTranslations("Portal.robot"), getTranslations("Portal.intel")]);
  const [config, policy, broker, strategies, [stat], slots, slotRows] = await Promise.all([
    getRobotConfig(PRODUCT.slug, login),
    getRobotPolicy(),
    getBrokerSymbols(PRODUCT.slug, login),
    listStrategies(),
    db()
      .select({ eaVersion: schema.accountStats.eaVersion, currency: schema.accountStats.currency })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login))),
    slotViews(login),
    // v7.9.6: resultado de cada estratégia nos últimos 30 dias
    db().execute<{ slot: number; n: number; w: number; net: string }>(sql`
      select slot, count(*)::int n, count(*) filter (where net > 0)::int w, sum(net)::text net
      from robot_trades where product = ${PRODUCT.slug} and login = ${login} and close_at > now() - interval '30 days' group by slot`),
  ]);
  const slotStats: Record<string, SlotStat> = Object.fromEntries(slotRows.map((r) => [String(r.slot), { n: Number(r.n), w: Number(r.w), net: Number(r.net) }]));
  const { updatedAt, admin: savedByAdmin, ...values } = config;
  // Cliente sempre vê só o que o admin liberou (mesmo numa conta que um admin salvou); admin vê tudo.
  const formValues = user.isAdmin || !savedByAdmin ? values : enforcePolicy(values, policy);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="settings" title={t("title", { login })} intro={t("intro")}>
        <NextLink href={`/${locale}/account/accounts`} className="text-sm font-semibold text-brand-accent hover:underline">
          ← {t("back")}
        </NextLink>
      </PortalHeader>
      <RobotTabs base={`/${locale}/account/accounts/${login}`} active="config" labels={{ config: ti("tabConfig"), intel: ti("tabIntel") }} />
      {updatedAt && <p className="-mt-2 text-xs text-brand-ink-dim">{t("updated", { date: date.format(updatedAt) })}</p>}
      {user.isAdmin && <p className="-mt-2 text-xs text-amber-300">{t("adminNote")}</p>}
      <StrategySlotsPanel
        login={login}
        initial={slots}
        strategies={strategies}
        stats={slotStats}
        enabled={user.isAdmin || robotAtLeast(stat?.eaVersion, [7, 9, 6])}
        currency={stat?.currency || "USD"}
      />
      <RobotSettingsForm
        login={login}
        initial={formValues}
        symbols={[...ROBOT_SYMBOLS]}
        policy={user.isAdmin ? null : policy}
        defaultPair={policyPair(policy)}
        allowCustom={user.isAdmin}
        strategies={strategies}
        v794={user.isAdmin || robotAtLeast(stat?.eaVersion, [7, 9, 4])}
        version={updatedAt ? updatedAt.toISOString() : null}
        broker={
          broker
            ? {
                company: broker.company,
                updatedAt: broker.updatedAt.toISOString(),
                items: broker.symbols.map((b) => ({ k: b.k, d: b.d, c: b.c, p: b.p })),
              }
            : null
        }
      />
    </div>
  );
}
