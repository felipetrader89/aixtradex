import type { Metadata } from "next";
import { allowedSlotsForLogin } from "@/lib/addons";
import { ALL_SLOT_KEYS, SLOT_KEYS } from "@/lib/robot-options";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { STRATEGY_BANK, bankBrokerSymbols, bankForRobot, bankMatchesPair, bankText, type BankStatus } from "@/lib/strategy-bank";
import { allowedSymbolKeys } from "@/lib/broker-symbols";
import { robotAtLeast } from "@/lib/robot-version";
import { getRobotConfig } from "@/lib/robot-settings";
import { PRODUCT } from "@/lib/plans";
import { symbolLabel, type PairParams } from "@/lib/robot-options";
import { bankLiveStats, bankPeriodStats, type BankPeriod } from "@/lib/strategy-bank-stats";
import { BankApply } from "@/components/portal/BankApply";
import { StrategySlotsManager } from "@/components/portal/StrategySlotsManager";
import { db, schema } from "@/lib/db";
import { eq, sql } from "drizzle-orm";
import { ROBOT_SYMBOLS } from "@/lib/robot-options";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ slot?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.bank" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const ORDER: Record<BankStatus, number> = { research: 0, demo: 1, new: 2 };

// Banco de estratégias (2026-12-01): estratégias prontas pra aplicar com 1 toque na Estratégia 1, 2 ou 3 de uma conta.
export default async function StrategyBankPage({ params, searchParams }: Props) {
  const sp = await searchParams;
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.bank");
  const [{ rows }, jar, live, periods] = await Promise.all([loadAccountsWithStats(user.id), cookies(), bankLiveStats(90), bankPeriodStats()]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const accounts = rows.map((r) => ({ login: r.account.login, label: `${r.account.login}${r.stats?.company ? ` · ${r.stats.company}` : ""}` }));
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  // 2026-12-02: qual estratégia pronta está ATIVA nesta conta (Estratégia 1/2/3 e em quais pares). Um par conta como dela
  // quando os ajustes dele são os da estratégia (o tamanho da posição e a meta/limite do par não entram na comparação).
  const cfg = login ? await getRobotConfig(PRODUCT.slug, login) : null;
  // v7.9.11: estratégia de notícias ligada só no gráfico do MT4 (operou nos últimos 14 dias, nada salvo no portal)
  const newsViaChart =
    !!login && !cfg?.newsStrategy &&
    Number(
      (await db().execute<{ n: number }>(sql`select count(*)::int n from robot_trades where product = ${PRODUCT.slug} and login = ${login} and slot = 9 and close_at > now() - interval '14 days'`))[0]?.n ?? 0
    ) > 0;
  // 2026-12-05 (adicionais): quantas estratégias esta conta pode usar (licença + robô v7.9.12)
  const maxSlots = login ? await allowedSlotsForLogin(login) : 3;
  const groups: { slot: string; name: string; symbols: string[]; pairs: Record<string, PairParams> }[] = cfg
    ? [
        { slot: "1", name: cfg.name1 ?? "", symbols: cfg.symbols, pairs: cfg.pairs },
        ...SLOT_KEYS.flatMap((k) => (cfg.slots?.[k]?.symbols?.length ? [{ slot: k, name: cfg.slots[k]!.name, symbols: cfg.slots[k]!.symbols, pairs: cfg.slots[k]!.pairs }] : [])),
      ]
    : [];
  // 2026-12-08 (Alesson): lugares ocupados e o lugar escolhido no quadro de cima (?slot=N) - o formulário só oferece vagas
  const occupied = groups.filter((g) => g.symbols.length).map((g) => g.slot);
  const preferSlot = sp.slot && /^([1-9]|[1-4][0-9]|50)$/.test(sp.slot) && Number(sp.slot) <= maxSlots ? sp.slot : undefined;
  const activeOn: Record<string, { slot: string; symbols: string[] }[]> = {};
  for (const st of STRATEGY_BANK) {
    for (const g of groups) {
      const hit = g.symbols.filter((sym) => bankMatchesPair(st, sym, g.pairs[sym]));
      if (hit.length) (activeOn[st.id] ??= []).push({ slot: g.slot, symbols: hit });
    }
  }
  const [sig] = login ? await db().select({ active: schema.signalSettings.active }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login)) : [];
  // Price Action (ordens do gráfico da Mesa Pro, Magic +11): as vivas + o resultado de 30 dias
  const paOrders = login
    ? await db().execute<{ id: number; symbol: string }>(sql`select id, symbol from price_orders where login = ${login} and status in ('pending', 'sent') and (expires_at is null or expires_at > now()) order by id`)
    : [];
  const [paRes] = login
    ? await db().execute<{ n: number; net: string | null; cur: string | null }>(sql`
        select count(*)::int n, sum(net)::text net, (select currency from account_stats where login = ${login} limit 1) cur
        from robot_trades where product = ${PRODUCT.slug} and login = ${login} and slot = 11 and close_at > now() - interval '30 days'`)
    : [];
  // 2026-12-10 (Alesson): o cartão do Price Action aparece sempre; ligado = ordem armada ou posição aberta dele (igual ao Dashboard)
  const [paOpen] = login
    ? await db().execute<{ n: number; syms: string[] | null }>(sql`
        select count(*)::int n, array_agg(distinct symbol) syms from open_positions
        where product = ${PRODUCT.slug} and login = ${login} and slot = 11 and updated_at > now() - interval '3 minutes'`)
    : [];
  const pa = login
    ? {
        ids: paOrders.map((o) => o.id),
        open: Number(paOpen?.n ?? 0),
        symbols: [...new Set([...paOrders.map((o) => o.symbol), ...(paOpen?.syms ?? [])])],
        trades30: paRes?.n ?? 0,
        net30: Number(paRes?.net ?? 0),
        currency: paRes?.cur ?? null,
        href: `/${locale}/account/price-action`,
      }
    : undefined;
  const signalsOn = Boolean(sig?.active);
  const nf = (n: number, d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  // 2026-12-08: acerto dos últimos 30 dias (todas as contas) - só conta com 5+ operações
  const wr30 = (id: string) => {
    const m = periods[id]?.month;
    return m && m.n >= 5 ? m.wins / m.n : -1;
  };
  const money = (v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}$${nf(Math.abs(v), 2)}`;
  const periodRow = (id: string) => {
    const p = periods[id];
    const cell = (label: string, x?: BankPeriod) => (
      <div key={label} className="min-w-0 rounded-lg bg-brand-bg/50 px-2 py-1.5 text-center">
        <p className="text-[9px] font-bold uppercase tracking-wide text-brand-ink-dim">{label}</p>
        <p className={`font-mono text-xs font-bold ${!x?.n ? "text-brand-ink-dim" : x.per001 >= 0 ? "text-brand-accent" : "text-red-300"}`}>{x?.n ? money(x.per001) : "-"}</p>
        <p className="text-[9px] text-brand-ink-dim">{x?.n ? `${x.n} op · ${Math.round((x.wins / x.n) * 100)}%` : t("pNone")}</p>
      </div>
    );
    return (
      <div>
        <div className="grid grid-cols-4 gap-1.5">
          {cell(t("pToday"), p?.today)}
          {cell(t("pYesterday"), p?.yesterday)}
          {cell(t("p7"), p?.week)}
          {cell(t("p30"), p?.month)}
        </div>
        <p className="mt-1 text-[10px] text-brand-ink-dim">{t("pHint")}</p>
      </div>
    );
  };
  const approved = (id: string) => (live[id]?.n ?? 0) >= 30 && (live[id]?.pf === null || (live[id]?.pf ?? 0) >= 1.2);
  // v8 (2026-12-14): conta com robô v7.9.22+ vê as estratégias v8 (configuração aprovada por ativo) no lugar das antigas que elas substituem
  const acctRow = rows.find((r) => r.account.login === login);
  const eaV = acctRow?.stats?.eaVersion ?? acctRow?.account.lastEaVersion ?? null;
  // v8: ativos com o nome que a corretora desta conta usa (NAS100 -> USTEC, GER40 -> DE30...)
  const brokerSet = login ? await allowedSymbolKeys(PRODUCT.slug, login) : null;
  const symsOf = (st: (typeof STRATEGY_BANK)[number]) => (brokerSet && st.perSymbol ? bankBrokerSymbols(st, brokerSet) : st.symbols);
  const list = [...bankForRobot(robotAtLeast(eaV, [7, 9, 22]))].sort(
    (a, b) =>
      Number(!!activeOn[b.id]) - Number(!!activeOn[a.id]) ||
      Number(!!b.featured) - Number(!!a.featured) ||   // 2026-12-11: DESTAQUE (aprovada no teste) logo depois das ativas
      wr30(b.id) - wr30(a.id) ||
      Number(approved(b.id)) - Number(approved(a.id)) ||
      ORDER[a.status] - ORDER[b.status] ||
      (live[b.id]?.pf ?? 0) - (live[a.id]?.pf ?? 0)
  );
  const statusBadge = (id: string, s: BankStatus) =>
    approved(id)
      ? { text: t("statusLive"), cls: "bg-brand-accent text-brand-bg" }
      : s === "research"
        ? { text: t("statusResearch"), cls: "bg-brand-accent/20 text-brand-accent" }
        : s === "demo"
          ? { text: t("statusDemo"), cls: "bg-sky-400/15 text-sky-300" }
          : { text: t("statusNew"), cls: "bg-brand-surface-2 text-brand-ink-dim" };
  const riskCls = { low: "text-brand-accent", medium: "text-amber-300", high: "text-red-300" } as const;

  // 2026-12-14 planos: a próxima vaga com cadeado e o plano que libera mais estratégias
  const tierNow = await (await import("@/lib/entitlements")).userTier(user);
  const { TIERS: TT } = await import("@/lib/plans");
  const nextTier = (["start", "pro", "vip", "lifetime"] as const).find((k) => TT[k].slots > maxSlots);
  const tpl = await getTranslations({ locale, namespace: "Portal.plansPage" });
  const lockedSlot =
    tierNow && tierNow !== "lifetime" && tierNow !== "lifebase" && nextTier && maxSlots < 10
      ? { slot: String(maxSlots + 1), plan: tpl(`name_${nextTier}`), href: `/${locale}/account/plans?from=slots` }
      : undefined;

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />

      <section className="glow-border flex flex-col gap-3 rounded-2xl bg-brand-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold text-chrome">🛠️ {t("buildTitle")}</h2>
          <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t("buildText")}</p>
        </div>
        {login && (
          <NextLink
            href={`/${locale}/account/accounts/${login}`}
            className="shrink-0 rounded-full border border-brand-accent/60 px-4 py-2 text-center text-xs font-semibold text-brand-accent hover:bg-brand-accent/10"
          >
            {t("buildBtn")}
          </NextLink>
        )}
      </section>

      {/* 2026-12-14: conta com robô antigo não vê as estratégias v8 (o robô não tem os motores) - aviso pra atualizar */}
      {login && eaV && !robotAtLeast(eaV, [7, 9, 22]) && (
        <section className="spot flex flex-col gap-3 rounded-2xl border border-brand-accent/60 bg-brand-accent/[0.07] p-4 shadow-[0_0_30px_rgba(51,214,160,0.12)] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-brand-accent">🧪 {t("v8Title", { n: STRATEGY_BANK.filter((s) => s.v8).length })}</h2>
            <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t("v8Text", { n: STRATEGY_BANK.filter((s) => s.v8).length })}</p>
          </div>
          <NextLink
            href={`/${locale}/account/downloads`}
            className="shrink-0 rounded-full bg-brand-accent px-4 py-2 text-center text-xs font-bold text-brand-bg hover:opacity-90"
          >
            ⬇️ {t("v8Btn")}
          </NextLink>
        </section>
      )}

      {login && (
        <StrategySlotsManager
          login={login}
          slots={ALL_SLOT_KEYS.filter((k) => Number(k) <= maxSlots || groups.some((g) => g.slot === k)).map((k) => {
            const g = groups.find((x) => x.slot === k);
            // nome: a estratégia pronta reconhecida nesse lugar, senão o nome salvo (2/3) ou "personalizada"
            const bank = STRATEGY_BANK.find((st) => activeOn[st.id]?.some((on) => on.slot === k));
            return { slot: k, name: bank ? bankText(bank.name, locale) : g?.name || null, symbols: g?.symbols ?? [] };
          })}
          signalsOn={signalsOn}
          adjustHref={`/${locale}/account/accounts/${login}`}
          signalsHref={`/${locale}/account/signals#connector`}
          news={{
            on: cfg?.newsStrategy ? cfg.newsStrategy.on : null,
            viaChart: newsViaChart,
            pairs: Object.values(cfg?.newsStrategy?.pairs ?? {}),
            href: `/${locale}/account/news`,
          }}
          pa={pa}
          locked={lockedSlot}
          newsLock={tierNow && !TT[tierNow].news ? tpl(tierNow === "lifebase" ? "lifeProShort" : "name_vip") : undefined}
          paLock={tierNow && !TT[tierNow].pa ? tpl(tierNow === "lifebase" ? "lifeProShort" : "name_pro") : undefined}
        />
      )}

      {preferSlot && (
        <p className="-mb-2 rounded-xl border border-brand-accent/50 bg-brand-accent/10 px-4 py-2.5 text-sm font-semibold text-brand-accent">
          🎯 {t(occupied.includes(preferSlot) ? "pickingSwap" : "pickingFor", { n: preferSlot })}
        </p>
      )}
      <ul id="banco" className="grid scroll-mt-24 gap-4 lg:grid-cols-2">
        {list.map((s) => {
          const b = statusBadge(s.id, s.status);
          const lv = live[s.id];
          return (
            <li key={s.id} className="min-w-0">
              {activeOn[s.id] ? (
                <details className="spot group rounded-2xl border border-brand-accent/60 bg-brand-accent/[0.06] p-4 shadow-[0_0_30px_rgba(51,214,160,0.12)] sm:p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-base font-bold text-brand-ink">{bankText(s.name, locale)}</span>
                      <span className="mt-0.5 block text-xs font-bold text-brand-accent">
                        ✓ {activeOn[s.id].map((on) => `${t("slotN", { n: on.slot })} · ${on.symbols.map(symbolLabel).join(", ")}`).join(" | ")}
                      </span>
                      {periods[s.id]?.month?.n ? (
                        <span className="mt-0.5 block text-[11px] text-brand-ink-dim">
                          {t("p30")}: {money(periods[s.id].month.per001)} · {periods[s.id].month.n} op · {Math.round((periods[s.id].month.wins / periods[s.id].month.n) * 100)}%
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 rounded-full border border-brand-accent/50 px-3 py-1 text-[11px] font-semibold text-brand-accent group-open:hidden">{t("details")} ▾</span>
                    <span className="hidden shrink-0 rounded-full border border-brand-hairline px-3 py-1 text-[11px] font-semibold text-brand-ink-dim group-open:inline">{t("hide")} ▴</span>
                  </summary>
                  <div className="mt-3 flex flex-col gap-3 border-t border-brand-hairline pt-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="min-w-0 font-display text-lg font-bold text-brand-ink">{bankText(s.name, locale)}</h2>
                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                  {s.featured && <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-bg">⭐ {t("featured")}</span>}
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.cls}`}>{b.text}</span>
                </span>
              </div>
              {activeOn[s.id] && (
                <p className="rounded-xl bg-brand-accent/15 px-3 py-1.5 text-xs font-bold text-brand-accent">
                  ✓ {activeOn[s.id].map((on) => `${t("slotN", { n: on.slot })} · ${on.symbols.map(symbolLabel).join(", ")}`).join(" | ")}
                </p>
              )}
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-brand-ink-dim">
                <span>
                  {t("risk")}: <b className={riskCls[s.risk]}>{t(`risk_${s.risk}`)}</b>
                </span>
                <span>⏱ {s.tf}</span>
                {/* 2026-12-08: selo "Robô v7.9.9+" saiu - desde 04/12 robô abaixo da v7.9.9 não roda mais (prazo com trava) */}
                <span className="font-mono">{symsOf(s).join(" · ")}</span>
              </p>
              <p className="text-sm leading-relaxed text-brand-ink">{bankText(s.how, locale)}</p>
              <p className="rounded-xl bg-brand-bg/50 px-3 py-2 text-xs leading-relaxed text-brand-ink-dim">🛡️ {bankText(s.weak, locale)}</p>
              {s.proof && <p className="text-xs text-brand-accent">📊 {bankText(s.proof, locale)}</p>}
              {periodRow(s.id)}
              <p className="text-xs text-brand-ink-dim">
                {lv?.n ? t("live", { n: lv.n, pct: nf(lv.winRate), pf: lv.pf === null ? "∞" : nf(lv.pf, 2), accounts: lv.accounts }) : t("liveNone")}
              </p>
              {login ? (
                <BankApply
                  bankId={s.id}
                  accounts={accounts}
                  initialLogin={login}
                  suggested={symsOf(s)}
                  others={[...ROBOT_SYMBOLS].filter((x) => !symsOf(s).includes(x))}
                  maxSlots={maxSlots}
                  occupied={occupied}
                  preferSlot={preferSlot}
                />
              ) : (
                <p className="text-xs text-amber-200">{t("noAccount")}</p>
              )}
                  </div>
                </details>
              ) : (
                <div className="spot flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="min-w-0 font-display text-lg font-bold text-brand-ink">{bankText(s.name, locale)}</h2>
                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                  {s.featured && <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-bg">⭐ {t("featured")}</span>}
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.cls}`}>{b.text}</span>
                </span>
              </div>
              {activeOn[s.id] && (
                <p className="rounded-xl bg-brand-accent/15 px-3 py-1.5 text-xs font-bold text-brand-accent">
                  ✓ {activeOn[s.id].map((on) => `${t("slotN", { n: on.slot })} · ${on.symbols.map(symbolLabel).join(", ")}`).join(" | ")}
                </p>
              )}
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-brand-ink-dim">
                <span>
                  {t("risk")}: <b className={riskCls[s.risk]}>{t(`risk_${s.risk}`)}</b>
                </span>
                <span>⏱ {s.tf}</span>
                {/* 2026-12-08: selo "Robô v7.9.9+" saiu - desde 04/12 robô abaixo da v7.9.9 não roda mais (prazo com trava) */}
                <span className="font-mono">{symsOf(s).join(" · ")}</span>
              </p>
              <p className="text-sm leading-relaxed text-brand-ink">{bankText(s.how, locale)}</p>
              <p className="rounded-xl bg-brand-bg/50 px-3 py-2 text-xs leading-relaxed text-brand-ink-dim">🛡️ {bankText(s.weak, locale)}</p>
              {s.proof && <p className="text-xs text-brand-accent">📊 {bankText(s.proof, locale)}</p>}
              {periodRow(s.id)}
              <p className="text-xs text-brand-ink-dim">
                {lv?.n ? t("live", { n: lv.n, pct: nf(lv.winRate), pf: lv.pf === null ? "∞" : nf(lv.pf, 2), accounts: lv.accounts }) : t("liveNone")}
              </p>
              {login ? (
                <BankApply
                  bankId={s.id}
                  accounts={accounts}
                  initialLogin={login}
                  suggested={symsOf(s)}
                  others={[...ROBOT_SYMBOLS].filter((x) => !symsOf(s).includes(x))}
                  maxSlots={maxSlots}
                  occupied={occupied}
                  preferSlot={preferSlot}
                />
              ) : (
                <p className="text-xs text-amber-200">{t("noAccount")}</p>
              )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("footer")}</p>
    </div>
  );
}
