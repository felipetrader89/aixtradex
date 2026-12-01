import type { Metadata } from "next";
import NextLink from "next/link";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { STRATEGY_BANK, bankText, type BankStatus } from "@/lib/strategy-bank";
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
  const nf = (n: number, d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const approved = (id: string) => (live[id]?.n ?? 0) >= 30 && (live[id]?.pf === null || (live[id]?.pf ?? 0) >= 1.2);
  const list = [...STRATEGY_BANK].sort(
    (a, b) => Number(approved(b.id)) - Number(approved(a.id)) || ORDER[a.status] - ORDER[b.status] || (live[b.id]?.pf ?? 0) - (live[a.id]?.pf ?? 0)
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

      <ul className="grid gap-4 lg:grid-cols-2">
        {list.map((s) => {
          const b = statusBadge(s.id, s.status);
          const lv = live[s.id];
          return (
            <li key={s.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="min-w-0 font-display text-lg font-bold text-brand-ink">{bankText(s.name, locale)}</h2>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.cls}`}>{b.text}</span>
              </div>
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
