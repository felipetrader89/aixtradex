import { useLocale, useTranslations } from "next-intl";
import type { AccountStats } from "@/lib/db/schema";
import type { AccountLiveState } from "@/lib/account-stats";
import { PanelIconSvg, type PanelIcon } from "@/components/panel/PanelShell";

// Peças visuais da área do cliente (server components).

// Título da página: ícone do menu antes do nome e o subtítulo ao lado (no celular, embaixo).
export function PortalHeader({ title, intro, icon, children }: { title: string; intro?: string; icon?: PanelIcon; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3.5">
        {icon && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand-accent/30 bg-brand-accent/10 text-brand-accent shadow-[0_0_24px_rgba(51,214,160,0.15)]">
            <PanelIconSvg name={icon} className="h-6 w-6" />
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-x-4 gap-y-0.5 md:flex-row md:items-center">
          <h1 className="shrink-0 font-display text-2xl font-extrabold text-chrome sm:text-3xl">{title}</h1>
          {intro && <p className="max-w-2xl text-sm text-brand-ink-dim md:border-l md:border-brand-hairline md:pl-4">{intro}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5 backdrop-blur-sm ${className}`}>{children}</section>;
}

export function CardTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-brand-accent">{children}</h2>;
}

export function useMoney() {
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (value: string | number, currency?: string | null, signed = false) => {
    const n = Number(value);
    const text = nf.format(Math.abs(n));
    const sign = n < 0 ? "-" : signed && n > 0 ? "+" : "";
    return `${sign}${text}${currency ? ` ${currency}` : ""}`;
  };
}

export const resultTone = (value: string | number) =>
  Number(value) > 0 ? "text-brand-accent" : Number(value) < 0 ? "text-red-400" : "text-brand-ink";

const STATE_STYLE: Record<AccountLiveState, { dot: string; badge: string }> = {
  running: { dot: "bg-brand-accent animate-pulse", badge: "bg-brand-accent/15 text-brand-accent" },
  autotradingOff: { dot: "bg-amber-400", badge: "bg-amber-400/15 text-amber-300" },
  inactive: { dot: "bg-red-400", badge: "bg-red-500/15 text-red-300" },
  waiting: { dot: "bg-brand-ink-dim", badge: "bg-brand-surface-2 text-brand-ink-dim" },
};

export function StateBadge({ state }: { state: AccountLiveState }) {
  const t = useTranslations("Portal.stats.state");
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${STATE_STYLE[state].badge}`}>
      <span className={`h-2 w-2 rounded-full ${STATE_STYLE[state].dot}`} />
      {t(state)}
    </span>
  );
}

function Metric({ label, value, tone = "text-brand-ink", hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <div className="panel-tile rounded-xl bg-brand-surface-2 p-3">
      <p className="text-[11px] text-brand-ink-dim">{label}</p>
      <p className={`mt-1 font-mono text-base font-bold sm:text-lg ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-brand-ink-dim">{hint}</p>}
    </div>
  );
}

// Cartão completo de uma conta MT4: corretora, status, saldo, resultados e ordens abertas.
export function AccountStatsCard({
  login,
  planLabel,
  state,
  stats,
  lastCheckAt,
  configureHref,
  configureLabel,
  defaultOpen = false,
  children,
}: {
  login: string;
  planLabel: string;
  state: AccountLiveState;
  stats?: AccountStats;
  lastCheckAt?: Date | null;
  configureHref?: string;
  configureLabel?: string;
  defaultOpen?: boolean;
  children?: React.ReactNode;
}) {
  const t = useTranslations("Portal.stats");
  const locale = useLocale();
  const money = useMoney();
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  const cur = stats?.currency;

  // Fechado: só a faixa da conta (corretora, número, servidor, alavancagem, licença | status, atualização, configurar).
  // Clicar na faixa abre os números embaixo. Compacto pra quem tem várias contas.
  return (
    <details open={defaultOpen} className="group panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 backdrop-blur-sm open:pb-5">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-2xl p-5 transition-colors hover:bg-brand-surface-2/40 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-brand-ink-dim transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m9 6 6 6-6 6" />
          </svg>
          <div className="min-w-0">
            <p className="text-xs text-brand-ink-dim">{stats?.company ?? t("brokerUnknown")}</p>
            <p className="font-mono text-xl font-extrabold text-chrome">{login}</p>
            <p className="mt-0.5 text-xs text-brand-ink-dim">
              {[stats?.server, stats?.leverage ? `1:${stats.leverage}` : null, planLabel]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StateBadge state={state} />
          {stats && <p className="text-[11px] text-brand-ink-dim">{t("updated", { time: when.format(stats.reportedAt) })}</p>}
          {configureHref && (
            <a href={configureHref} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-accent hover:underline">
              <PanelIconSvg name="settings" className="h-3.5 w-3.5" />
              {configureLabel}
            </a>
          )}
        </div>
      </summary>
      <div className="px-5">

      <p className="text-xs text-brand-ink-dim">
        {state === "inactive"
          ? t("stateHint.inactive", { date: when.format(stats?.reportedAt ?? lastCheckAt ?? new Date()) })
          : t(`stateHint.${state}`)}
      </p>

      {stats && (
        <>
          <div className="stagger mt-4 grid grid-cols-2 gap-2 md:grid-cols-3">
            <Metric label={t("balance")} value={money(stats.balance, cur)} />
            <Metric label={t("equity")} value={money(stats.equity, cur)} />
            <Metric
              label={t("floating")}
              value={money(stats.floating, cur, true)}
              tone={resultTone(stats.floating)}
              hint={`${t("openOrders", { count: stats.openOrders })}${stats.pendingOrders ? ` · ${t("pendingOrders", { count: stats.pendingOrders })}` : ""}`}
            />
            <Metric label={t("balanceYesterday")} value={money(stats.balanceDayStart, cur)} />
            <Metric label={t("balanceWeek")} value={money(stats.balanceWeekStart, cur)} />
            <Metric label={t("balanceMonth")} value={money(stats.balanceMonthStart, cur)} />
          </div>
          <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{t("results")}</p>
          <div className="stagger grid grid-cols-2 gap-2 md:grid-cols-4">
            <Metric label={t("today")} value={money(stats.resultToday, cur, true)} tone={resultTone(stats.resultToday)} />
            <Metric label={t("yesterday")} value={money(stats.resultYesterday, cur, true)} tone={resultTone(stats.resultYesterday)} />
            <Metric label={t("week")} value={money(stats.resultWeek, cur, true)} tone={resultTone(stats.resultWeek)} />
            <Metric label={t("month")} value={money(stats.resultMonth, cur, true)} tone={resultTone(stats.resultMonth)} />
          </div>
        </>
      )}
      {children}
      </div>
    </details>
  );
}
