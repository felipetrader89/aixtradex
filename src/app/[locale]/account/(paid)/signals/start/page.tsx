import type { Metadata } from "next";
import { cookies } from "next/headers";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { StartSignalsNotice } from "@/components/portal/StartSignalsNotice";
import { PortalHeader } from "@/components/portal/ui";
import { db, schema } from "@/lib/db";
import { getSignalDefaults, signalBreakdown } from "@/lib/signals";
import { symbolLabel } from "@/lib/robot-options";
import { publicVirtual, virtualAccountsOf, virtualDetail } from "@/lib/virtual-signals";
import { SignalsStart, type FollowOption, type StartAccount, type StartCombo } from "@/components/portal/SignalsStart";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ v?: string; login?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.sigStart" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const verNum = (v: string | null | undefined) => {
  const m = /^(\d+)\.(\d+)/.exec(v ?? "");
  return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
};

// ATIVAR A SALA DE SINAIS (2026-12-07, pedido do Alesson: "simplificar, um passo a passo pra quem quer ativar a sala de sinais,
// ou na Conta virtual uma opção pra seguir as operações dela"). 3 passos: conta MT4 → como seguir (conta da casa, uma conta
// virtual do cliente ou o padrão recomendado) → instalar o Ai X Connector, com a situação REAL da conta no topo.
export default async function SignalsStartPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { v, login: qLogin } = await searchParams;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.sigStart");
  const ts = await getTranslations("Portal.signals");
  const nowMs = new Date().getTime();
  const [{ rows }, jar, defaults, house, mine, [connector]] = await Promise.all([
    loadAccountsWithStats(user.id),
    cookies(),
    getSignalDefaults(),
    publicVirtual(),
    virtualAccountsOf(user.id),
    db()
      .select({ id: schema.productVersions.id, version: schema.productVersions.version })
      .from(schema.productVersions)
      .where(and(eq(schema.productVersions.product, "pulse-connector"), eq(schema.productVersions.isCurrent, true)))
      .orderBy(desc(schema.productVersions.createdAt))
      .limit(1),
  ]);
  const logins = rows.map((r) => r.account.login);
  const [settings, openRows] = logins.length
    ? await Promise.all([
        db().select().from(schema.signalSettings).where(inArray(schema.signalSettings.login, logins)),
        db()
          .select({ login: schema.connectorOpen.login, n: sql<number>`count(*)::int` })
          .from(schema.connectorOpen)
          .where(and(inArray(schema.connectorOpen.login, logins), gte(schema.connectorOpen.updatedAt, new Date(nowMs - 5 * 60_000))))
          .groupBy(schema.connectorOpen.login),
      ])
    : [[], []];
  const openOf = new Map(openRows.map((r) => [r.login, r.n]));
  const accounts: StartAccount[] = rows.map((r) => {
    const s = settings.find((x) => x.login === r.account.login);
    const seenMin = s?.lastSeenAt ? Math.max(0, Math.round((nowMs - s.lastSeenAt.getTime()) / 60000)) : null;
    return {
      login: r.account.login,
      label: r.stats?.company ? `${r.account.login} · ${r.stats.company}` : r.account.login,
      demo: /demo|trial|contest/i.test(r.stats?.server ?? ""),
      active: Boolean(s?.active),
      mode: s?.mode ?? null,
      riskPct: s ? Number(s.riskPct) : null,
      fixedLot: s ? Number(s.fixedLot) : null,
      markets: s?.markets ?? [],
      seenMin,
      connVersion: s?.connVersion ?? null,
      outdated: Boolean(s?.connVersion && connector && verNum(s.connVersion) < verNum(connector.version)),
      open: openOf.get(r.account.login) ?? 0,
    };
  });
  const chosen = qLogin && logins.includes(qLogin) ? qLogin : jar.get(ACCOUNT_COOKIE)?.value;
  const login = (accounts.find((a) => a.login === chosen) ?? accounts[0])?.login ?? null;

  // opções de "como seguir": conta da casa, as contas virtuais do cliente e o padrão recomendado
  const fromVirtual = async (acc: NonNullable<typeof house>, key: string, title: string, icon: string): Promise<FollowOption> => {
    const d = await virtualDetail(acc);
    return {
      key,
      icon,
      title,
      mode: acc.mode,
      riskPct: Number(acc.riskPct),
      markets: acc.markets,
      maxOpen: acc.maxOpen,
      since: d.since.toISOString(),
      stats: { profitPct: d.profitPct, trades: d.trades, winRate: d.winRate, maxDd: d.maxDd },
    };
  };
  const options: FollowOption[] = [];
  if (house) options.push(await fromVirtual(house, "house", t("houseTitle"), "🏠"));
  for (const acc of mine.filter((x) => x.active && x.id !== house?.id)) options.push(await fromVirtual(acc, `v${acc.id}`, acc.name, "🧪"));
  options.push({ key: "rec", icon: "⭐", title: t("recTitle"), mode: defaults.mode, riskPct: defaults.riskPct, markets: defaults.markets, maxOpen: defaults.maxOpen, since: null, stats: null });
  const pre = v === "house" ? "house" : v && /^\d+$/.test(v) ? `v${v}` : null;
  // 2026-12-08: "Personalizar" no próprio passo a passo - ativo x método com mais acerto nos últimos 30 dias (sem os em teste)
  const tr = await getTranslations("Portal.ranking");
  const brk = await signalBreakdown(30);
  const combos: StartCombo[] = brk.byPair
    .filter((x) => !x.test && x.symbol && x.method && x.method !== "-" && x.signals >= 3 && (x.wins / x.signals >= 0.5 || x.r > 0))
    .sort((a, b) => b.wins / b.signals - a.wins / a.signals || b.r - a.r)
    .slice(0, 12)
    .map((x) => ({
      symbol: x.symbol!,
      method: x.method!,
      label: `${symbolLabel(x.symbol!)} · ${tr.has(`me_${x.method}`) ? tr(`me_${x.method}`) : x.method}`,
      signals: x.signals,
      winRate: x.wins / x.signals,
      r: x.r,
    }));

  // 2026-12-14 planos: quantos sinais por dia a conta escolhida recebe (-1 = sala completa)
  const tierNowS = login ? await (await import("@/lib/signals")).loginTier(login) : null;
  const capNow = tierNowS ? (await import("@/lib/plans")).TIERS[tierNowS].signalsDay : -1;

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="room" title={t("title")} intro={t("intro")} />
      {capNow >= 0 && (
        <StartSignalsNotice locale={locale} title={ts("capTitle", { n: capNow })} body={ts(tierNowS === "free" ? "capBodyFree" : "capBody")} cta={ts("startCta")} />
      )}
      <SignalsStart
        accounts={accounts}
        login={login}
        options={options}
        combos={combos}
        preselect={pre && options.some((o) => o.key === pre) ? pre : null}
        download={connector ? { href: `/api/download/${connector.id}?lang=${["pt", "en", "es"].includes(locale) ? locale : "en"}`, version: connector.version } : null}
        roomHref={`/${locale}/account/signals`}
        customHref={`/${locale}/account/signals#connector`}
        virtualHref={`/${locale}/account/signals/virtual`}
        ordersHref={`/${locale}/account/room?sala=sig`}
        accountsHref={`/${locale}/account/accounts`}
      />
    </div>
  );
}
