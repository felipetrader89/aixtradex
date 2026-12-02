import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { STRATEGY_BANK, bankParams, bankText, type BankStatus } from "@/lib/strategy-bank";
import { getRobotConfig } from "@/lib/robot-settings";
import { PRODUCT } from "@/lib/plans";
import { symbolLabel, type PairParams } from "@/lib/robot-options";
import { bankLiveStats } from "@/lib/strategy-bank-stats";
import { BankApply } from "@/components/portal/BankApply";
import { ROBOT_SYMBOLS } from "@/lib/robot-options";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.bank" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const ORDER: Record<BankStatus, number> = { research: 0, demo: 1, new: 2 };

// Banco de estratégias (2026-12-01): estratégias prontas pra aplicar com 1 toque na Estratégia 1, 2 ou 3 de uma conta.
export default async function StrategyBankPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.bank");
  const [{ rows }, jar, live] = await Promise.all([loadAccountsWithStats(user.id), cookies(), bankLiveStats(90)]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const accounts = rows.map((r) => ({ login: r.account.login, label: `${r.account.login}${r.stats?.company ? ` · ${r.stats.company}` : ""}` }));
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  // 2026-12-02: qual estratégia pronta está ATIVA nesta conta (Estratégia 1/2/3 e em quais pares). Um par conta como dela
  // quando os ajustes dele são os da estratégia (o tamanho da posição e a meta/limite do par não entram na comparação).
  const cfg = login ? await getRobotConfig(PRODUCT.slug, login) : null;
  const groups: { slot: string; name: string; symbols: string[]; pairs: Record<string, PairParams> }[] = cfg
    ? [
        { slot: "1", name: "", symbols: cfg.symbols, pairs: cfg.pairs },
        ...(["2", "3"] as const).flatMap((k) => (cfg.slots?.[k]?.symbols?.length ? [{ slot: k, name: cfg.slots[k]!.name, symbols: cfg.slots[k]!.symbols, pairs: cfg.slots[k]!.pairs }] : [])),
      ]
    : [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const activeOn: Record<string, { slot: string; symbols: string[] }[]> = {};
  for (const st of STRATEGY_BANK) {
    for (const g of groups) {
      const hit = g.symbols.filter((sym) => {
        const mine = g.pairs[sym];
        if (!mine) return false;
        const want = bankParams(st, sym) as unknown as Record<string, unknown>;
        const keys = Object.keys({ ...st.base, ...(sym === "XAUUSD" ? (st.gold ?? st.other ?? {}) : (st.other ?? {})) });
        return keys.length > 0 && keys.every((k) => same((mine as unknown as Record<string, unknown>)[k], want[k]));
      });
      if (hit.length) (activeOn[st.id] ??= []).push({ slot: g.slot, symbols: hit });
    }
  }
  const nf = (n: number, d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const approved = (id: string) => (live[id]?.n ?? 0) >= 30 && (live[id]?.pf === null || (live[id]?.pf ?? 0) >= 1.2);
  const list = [...STRATEGY_BANK].sort(
    (a, b) => Number(!!activeOn[b.id]) - Number(!!activeOn[a.id]) || Number(approved(b.id)) - Number(approved(a.id)) || ORDER[a.status] - ORDER[b.status] || (live[b.id]?.pf ?? 0) - (live[a.id]?.pf ?? 0)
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

      {login && (
        <section className="overflow-hidden rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-4 sm:p-5">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">
            <span className="live-dot" aria-hidden /> {t("activeTitle", { login })}
          </p>
          {Object.keys(activeOn).length ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {STRATEGY_BANK.filter((st) => activeOn[st.id]).flatMap((st) =>
                activeOn[st.id].map((on) => (
                  <li key={`${st.id}-${on.slot}`} className="rounded-xl border border-brand-hairline bg-brand-bg/50 px-3 py-2.5">
                    <p className="font-display text-sm font-bold text-brand-ink">{bankText(st.name, locale)}</p>
                    <p className="mt-0.5 text-[11px] text-brand-ink-dim">
                      {t("slotN", { n: on.slot })} · <span className="font-mono text-brand-accent">{on.symbols.map(symbolLabel).join(" · ")}</span>
                    </p>
                  </li>
                ))
              )}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-brand-ink-dim">{t("activeNone")}</p>
          )}
        </section>
      )}

      <ul className="grid gap-4 lg:grid-cols-2">
        {list.map((s) => {
          const b = statusBadge(s.id, s.status);
          const lv = live[s.id];
          return (
            <li
              key={s.id}
              className={`spot flex min-w-0 flex-col gap-3 rounded-2xl border bg-brand-surface/90 p-4 sm:p-5 ${activeOn[s.id] ? "pro-ring border-brand-accent/60 shadow-[0_0_30px_rgba(51,214,160,0.12)]" : "border-brand-hairline"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="min-w-0 font-display text-lg font-bold text-brand-ink">{bankText(s.name, locale)}</h2>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.cls}`}>{b.text}</span>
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
                {s.minRobot && <span className="rounded-full bg-amber-400/15 px-2 font-semibold text-amber-200">{t("needRobot")}</span>}
                <span className="font-mono">{s.symbols.join(" · ")}</span>
              </p>
              <p className="text-sm leading-relaxed text-brand-ink">{bankText(s.how, locale)}</p>
              <p className="rounded-xl bg-brand-bg/50 px-3 py-2 text-xs leading-relaxed text-brand-ink-dim">🛡️ {bankText(s.weak, locale)}</p>
              {s.proof && <p className="text-xs text-brand-accent">📊 {bankText(s.proof, locale)}</p>}
              <p className="text-xs text-brand-ink-dim">
                {lv?.n ? t("live", { n: lv.n, pct: nf(lv.winRate), pf: lv.pf === null ? "∞" : nf(lv.pf, 2), accounts: lv.accounts }) : t("liveNone")}
              </p>
              {login ? (
                <BankApply
                  bankId={s.id}
                  accounts={accounts}
                  initialLogin={login}
                  suggested={s.symbols}
                  others={[...ROBOT_SYMBOLS].filter((x) => !s.symbols.includes(x))}
                />
              ) : (
                <p className="text-xs text-amber-200">{t("noAccount")}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("footer")}</p>
    </div>
  );
}
