import NextLink from "next/link";
import { allowedSlotsForLogin } from "@/lib/addons";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortalHeader } from "@/components/portal/ui";
import { RobotSettingsForm } from "@/components/portal/RobotSettingsForm";
import { NewsStrategyPanel } from "@/components/portal/NewsStrategyPanel";
import { NewsActivity } from "@/components/portal/NewsActivity";
import { RobotTabs } from "@/components/intel/RobotTabs";
import { requireCustomer } from "@/lib/portal";
import { canConfigure } from "@/lib/robot-access";
import { PRODUCT } from "@/lib/plans";
import { ROBOT_SYMBOLS, getRobotConfig, getRobotPolicy } from "@/lib/robot-settings";
import { STRATEGY_BANK, bankParams, slotBankMatch } from "@/lib/strategy-bank";
import { SLOT_KEYS, slotKeyOfOffset, type PairParams } from "@/lib/robot-options";
import { NEWS_APPROVED_PAIR, NEWS_MIN_ROBOT, NEWS_TEST_PAIRS, enforcePolicy, policyPair } from "@/lib/robot-options";
import { getBrokerSymbols } from "@/lib/broker-symbols";
import { listStrategies } from "@/app/actions/strategies";
import type { SlotStat } from "@/components/portal/StrategySlotsPanel";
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

type Props = { params: Promise<{ locale: string; login: string }>; searchParams: Promise<{ e?: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal" });
  return { title: t("robot.configure"), robots: { index: false, follow: false } };
}

// Configuração do robô numa conta MT4: geral da conta (pares, operações, rebaixamento, metas, horário, dias, notícias) + cada par.
export default async function RobotSettingsPage({ params, searchParams }: Props) {
  const { locale, login } = await params;
  // ?e=2 / ?e=3 abre direto na aba da estratégia; ?e=news = tela da estratégia de notícias (2026-12-05)
  const e = (await searchParams).e;
  const tab = e && /^(10|[2-9])$/.test(e) ? e : "1";
  setRequestLocale(locale);
  await requireCustomer(locale);
  const user = await canConfigure(login);
  if (!user) notFound();
  const [t, ti] = await Promise.all([getTranslations("Portal.robot"), getTranslations("Portal.intel")]);
  const [config, policy, broker, strategies, [stat], slotRows] = await Promise.all([
    getRobotConfig(PRODUCT.slug, login),
    getRobotPolicy(),
    getBrokerSymbols(PRODUCT.slug, login),
    listStrategies(),
    db()
      .select({ eaVersion: schema.accountStats.eaVersion, currency: schema.accountStats.currency })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login))),
    // v7.9.6: resultado de cada estratégia nos últimos 30 dias
    db().execute<{ slot: number; net: string; at: string }>(sql`
      select slot, net::text net, close_at::text at
      from robot_trades where product = ${PRODUCT.slug} and login = ${login} and close_at > now() - interval '30 days'`),
  ]);
  // estratégia de notícias: operou nos últimos 14 dias (Magic+9 = slot 9) sem ajuste do portal = ligada no gráfico do MT4
  const viaChartRows =
    e === "news" && !config.newsStrategy
      ? await db().execute<{ n: number }>(sql`select count(*)::int n from robot_trades where product = ${PRODUCT.slug} and login = ${login} and slot = 9 and close_at > now() - interval '14 days'`)
      : [];
  // 2026-12-14: cada estratégia conta só as operações depois que ela começou naquele lugar (slotSince) - igual ao Dashboard;
  // antes o cartão mostrava as operações da estratégia antiga do mesmo lugar (ex.: 718 op na vaga 1 que acabou de receber outra)
  const sinceOf = (slot: number) => {
    const key = slotKeyOfOffset(slot);
    const iso = key ? config.slotSince?.[key] : undefined;
    return iso ? Date.parse(iso) : 0;
  };
  const slotStats: Record<string, SlotStat> = {};
  for (const r of slotRows) {
    if (Date.parse(r.at) < sinceOf(Number(r.slot))) continue;
    const st = (slotStats[String(r.slot)] ??= { n: 0, w: 0, net: 0 });
    const net = Number(r.net);
    st.n++; if (net > 0) st.w++; st.net += net;
  }
  const { updatedAt, admin: savedByAdmin, ...values } = config;
  // Cliente sempre vê só o que o admin liberou (mesmo numa conta que um admin salvou); admin vê tudo.
  const formValues = user.isAdmin || !savedByAdmin ? values : enforcePolicy(values, policy);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  // 2026-12-10 (Alesson: "não pode interferir parâmetros de uma estratégia com outra"): par NOVO numa aba nasce com a receita
  // da estratégia daquela aba (Ai X Estratégias, reconhecida pelo nome ou pelos ajustes dos pares dela), não com o padrão genérico.
  const tabs: { key: string; name: string | null | undefined; symbols: string[]; pairs: Record<string, PairParams> }[] = [
    { key: "1", name: config.name1, symbols: config.symbols, pairs: config.pairs },
    ...SLOT_KEYS.filter((k) => config.slots?.[k]).map((k) => ({ key: k as string, name: config.slots![k]!.name, symbols: config.slots![k]!.symbols, pairs: config.slots![k]!.pairs })),
  ];
  const universe = [...new Set([...ROBOT_SYMBOLS, ...tabs.flatMap((x) => x.symbols)])];
  const bankTemplates: Record<string, Record<string, PairParams>> = {};
  for (const tb of tabs) {
    const nm = (tb.name ?? "").trim().toLowerCase();
    const preset = STRATEGY_BANK.find((b) => nm && [b.name.pt, b.name.en, b.name.es].some((x) => x.toLowerCase() === nm)) ?? slotBankMatch(tb.symbols, tb.pairs);
    if (preset) bankTemplates[tb.key] = Object.fromEntries(universe.map((sym) => [sym, bankParams(preset, sym)]));
  }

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
      {e === "news" ? (
        <NewsStrategyPanel
          login={login}
          initial={config.newsStrategy ?? null}
          viaChart={Number(viaChartRows[0]?.n ?? 0) > 0}
          robotOk={robotAtLeast(stat?.eaVersion, NEWS_MIN_ROBOT)}
          pairChoices={[NEWS_APPROVED_PAIR, ...(user.isAdmin ? NEWS_TEST_PAIRS : [])]}
          stats={slotStats["9"] ?? null}
          currency={stat?.currency || "USD"}
          backHref={`/${locale}/account/accounts/${login}`}
        />
      ) : null}
      {/* 2026-12-08: o que a estratégia de notícias fez (próximas notícias + diário de cada uma) */}
      {e === "news" && <NewsActivity login={login} ns={config.newsStrategy} ea={stat?.eaVersion ?? null} locale={locale} />}
      {e === "news" ? null : (
      <RobotSettingsForm
        initialTab={tab}
        bankTemplates={bankTemplates}
        maxSlots={user.isAdmin ? 10 : await allowedSlotsForLogin(login)}
        newsHref={`/${locale}/account/accounts/${login}?e=news`}
        newsOn={config.newsStrategy?.on ?? null}
        login={login}
        initial={formValues}
        symbols={[...ROBOT_SYMBOLS]}
        policy={user.isAdmin ? null : policy}
        defaultPair={policyPair(policy)}
        allowCustom={user.isAdmin}
        strategies={strategies}
        v794={user.isAdmin || robotAtLeast(stat?.eaVersion, [7, 9, 4])}
        version={updatedAt ? updatedAt.toISOString() : null}
        slotStats={slotStats}
        slotsEnabled={user.isAdmin || robotAtLeast(stat?.eaVersion, [7, 9, 6])}
        currency={stat?.currency || "USD"}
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
      )}
    </div>
  );
}
