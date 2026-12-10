import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { PRODUCT } from "@/lib/plans";
import { db, schema } from "@/lib/db";
import { getRobotConfig, getRobotPolicy } from "@/lib/robot-settings";
import { allowedSymbolKeys } from "@/lib/broker-symbols";
import { PROFILE_LIMITS, RISK_PROFILES, SLOT_KEYS, hasValue, symbolLabel } from "@/lib/robot-options";
import { STRATEGY_BANK, bankText, slotBankMatch, type BankStatus } from "@/lib/strategy-bank";
import { bankLiveStats, bankPeriodStats } from "@/lib/strategy-bank-stats";
import { robotAtLeast } from "@/lib/robot-version";
import { ACCOUNT_COOKIE, isDemoServer } from "@/lib/panel";
import { Card, PortalHeader } from "@/components/portal/ui";
import { SetupWizard, type SetupProfile, type SetupStrategy } from "@/components/setup/SetupWizard";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ slot?: string; bank?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Setup" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const ORDER: Record<BankStatus, number> = { research: 0, demo: 1, new: 2 };
const RISK_FIT = { conservative: ["low"], moderate: ["low", "medium"], aggressive: ["low", "medium", "high"] } as const;

// ASSISTENTE IA (refeito em 2026-12-03): ativar a conta escolhida no topo em 5 passos - conta, o que usar, perfil de risco,
// estratégia e revisar. Aplica com setupAccountAction (src/app/actions/setup.ts). O assistente antigo (leitura de velas por par)
// saiu da tela: a escolha agora é das estratégias prontas do Ai X Estratégias, com o resultado ao vivo de todas as contas.
export default async function StartPage({ params, searchParams }: Props) {
  const { slot: qSlot, bank: qBank } = await searchParams;
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Setup");
  const base = `/${locale}/account`;
  const [{ rows }, jar] = await Promise.all([loadAccountsWithStats(user.id), cookies()]);

  if (!rows.length) {
    return (
      <div className="flex flex-col gap-6">
        <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />
        <Card className="text-center">
          <p className="text-sm text-brand-ink-dim">{t("noAccount")}</p>
          <NextLink href={`${base}/licenses`} className="mt-4 inline-block text-sm font-semibold text-brand-accent hover:underline">
            {t("noAccountCta")} →
          </NextLink>
        </Card>
      </div>
    );
  }

  // a conta é SEMPRE a do seletor do topo (a mesma regra do layout: cookie, senão a primeira)
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const row = rows.find((r) => r.account.login === chosen) ?? rows[0];
  const login = row.account.login;
  const product = PRODUCT.slug;
  const [config, allowed, live, periods, policy, [sig]] = await Promise.all([
    getRobotConfig(product, login),
    allowedSymbolKeys(product, login),
    bankLiveStats(90),
    bankPeriodStats(),
    user.isAdmin ? Promise.resolve(null) : getRobotPolicy(),
    db()
      .select({ active: schema.signalSettings.active, seen: schema.signalSettings.lastSeenAt, v: schema.signalSettings.connVersion, risk: schema.signalSettings.riskPct })
      .from(schema.signalSettings)
      .where(eq(schema.signalSettings.login, login)),
  ]);
  const ea = row.stats?.eaVersion ?? row.account.lastEaVersion ?? null;
  const now = new Date().getTime();

  // como a conta está agora (Estratégias 1-3 + sinais)
  const maxSlots = await (await import("@/lib/addons")).allowedSlotsForLogin(login);
  const current = [
    { slot: "1", symbols: config.symbols, name: config.symbols.length ? (slotBankMatch(config.symbols, config.pairs)?.name ?? null) : null, saved: config.name1 },
    ...SLOT_KEYS.filter((k) => Number(k) <= maxSlots || config.slots?.[k]?.symbols?.length).map((k) => {
      const sl = config.slots?.[k];
      return { slot: k, symbols: sl?.symbols ?? [], name: sl?.symbols?.length ? (slotBankMatch(sl.symbols, sl.pairs)?.name ?? null) : null, saved: sl?.name };
    }),
  ].map((c) => ({
    slot: c.slot,
    name: c.symbols.length ? (c.name ? bankText(c.name, locale) : ("saved" in c && c.saved) || t("now.custom")) : null,
    pairs: c.symbols.map(symbolLabel).join(", "),
  }));

  // 2026-12-10 (Alesson): estratégia já ativa em alguma vaga aparece marcada no passo a passo (não ativar a mesma 2x)
  const activeBank: Record<string, string> = {};
  for (const c of [
    { slot: "1", symbols: config.symbols, pairs: config.pairs, saved: config.name1 },
    ...SLOT_KEYS.filter((k) => config.slots?.[k]?.symbols?.length).map((k) => ({ slot: k as string, symbols: config.slots![k]!.symbols, pairs: config.slots![k]!.pairs, saved: config.slots![k]!.name })),
  ]) {
    if (!c.symbols.length) continue;
    const nm = (c.saved ?? "").trim().toLowerCase();
    const preset = STRATEGY_BANK.find((b) => nm && [b.name.pt, b.name.en, b.name.es].some((x) => x.toLowerCase() === nm)) ?? slotBankMatch(c.symbols, c.pairs);
    if (preset && !activeBank[preset.id]) activeBank[preset.id] = c.slot;
  }

  // perfis que o admin libera
  const profiles: SetupProfile[] = (Object.keys(RISK_PROFILES) as (keyof typeof RISK_PROFILES)[])
    .filter((p) => !policy || hasValue(policy.riskProfile.allow, p))
    .map((p) => ({ key: p, risk: RISK_PROFILES[p], goal: PROFILE_LIMITS[p].goal, loss: PROFILE_LIMITS[p].loss }));

  // estratégias que esta conta consegue rodar (robô novo o bastante e pelo menos um par na corretora), as aprovadas ao vivo primeiro
  const wr30 = (id: string) => {
    const m = periods[id]?.month;
    return m && m.n >= 5 ? m.wins / m.n : -1;
  };
  const approved = (id: string) => (live[id]?.n ?? 0) >= 30 && (live[id]?.pf === null || (live[id]?.pf ?? 0) >= 1.2);
  const strategies: SetupStrategy[] = STRATEGY_BANK.filter((s) => !s.minRobot || robotAtLeast(ea, s.minRobot))
    .map((s) => ({ s, symbols: s.symbols.filter((x) => allowed.has(x)) }))
    .filter((x) => x.symbols.length > 0)
    // 2026-12-08 (Alesson): maior acerto dos últimos 30 dias primeiro (com 5+ operações), igual ao passo a passo dos sinais
    .sort((a, b) => wr30(b.s.id) - wr30(a.s.id) || Number(approved(b.s.id)) - Number(approved(a.s.id)) || ORDER[a.s.status] - ORDER[b.s.status] || (live[b.s.id]?.pf ?? 0) - (live[a.s.id]?.pf ?? 0))
    .map(({ s, symbols }) => ({
      id: s.id,
      name: bankText(s.name, locale),
      how: bankText(s.how, locale),
      proof: s.proof ? bankText(s.proof, locale) : null,
      risk: s.risk,
      status: approved(s.id) ? "live" : s.status,
      tf: s.tf,
      symbols: symbols.map((k) => ({ key: k, label: symbolLabel(k) })),
      live: live[s.id] && live[s.id].n > 0 ? { n: live[s.id].n, winRate: live[s.id].winRate, pf: live[s.id].pf } : null,
      m30: periods[s.id]?.month?.n ? { n: periods[s.id].month.n, winRate: periods[s.id].month.wins / periods[s.id].month.n, per001: periods[s.id].month.per001 } : null,
    }));

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />
      <SetupWizard
        key={login}
        login={login}
        account={{
          login,
          company: row.stats?.company ?? null,
          server: row.stats?.server ?? row.account.lastServer ?? null,
          demo: isDemoServer(row.stats?.server ?? row.account.lastServer),
          balance: row.stats?.balance ?? null,
          currency: row.stats?.currency ?? null,
          state: row.state,
          ea,
          other: rows.length > 1,
        }}
        connector={{ active: Boolean(sig?.active), online: Boolean(sig?.seen && now - sig.seen.getTime() < 120_000), version: sig?.v ?? null }}
        current={current}
        activeBank={activeBank}
        preferSlot={qSlot && /^(?:[1-9]|10)$/.test(qSlot) ? qSlot : undefined}
        preferBank={qBank && /^[a-z0-9-]{2,40}$/.test(qBank) ? qBank : undefined}
        signalsOn={Boolean(sig?.active)}
        profiles={profiles}
        fit={RISK_FIT}
        strategies={strategies}
        links={{
          downloads: `${base}/downloads`,
          guide: `${base}/guide`,
          home: base,
          room: `${base}/room`,
          signals: `${base}/signals`,
          bank: `${base}/strategies`,
          config: `${base}/accounts/${login}`,
        }}
      />
    </div>
  );
}
