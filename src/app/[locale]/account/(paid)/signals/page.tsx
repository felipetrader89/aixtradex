import type { Metadata } from "next";
import { cookies } from "next/headers";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { db, schema } from "@/lib/db";
import { listSources } from "@/lib/signals";
import { SignalFollow } from "@/components/portal/SignalFollow";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.signals" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const pick = (l: { pt: string; en: string; es: string } | null | undefined, locale: string) =>
  l ? (locale === "pt" || locale === "en" || locale === "es" ? l[locale] : l.en) || l.pt : "";

// Ai X Signals (2026-12-01): sinais das estratégias que a Ai X roda nas contas dela; o Ai X Connector copia no MT4 do cliente.
export default async function SignalsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.signals");
  const [{ rows }, jar, sources] = await Promise.all([loadAccountsWithStats(user.id), cookies(), listSources(true)]);
  const logins = rows.map((r) => r.account.login);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  const subs = logins.length
    ? await db()
        .select()
        .from(schema.signalSubscriptions)
        .where(and(inArray(schema.signalSubscriptions.login, logins), eq(schema.signalSubscriptions.active, true)))
    : [];
  const [connector] = await db()
    .select({ id: schema.productVersions.id, version: schema.productVersions.version })
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, "pulse-connector"), eq(schema.productVersions.isCurrent, true)))
    .orderBy(desc(schema.productVersions.createdAt))
    .limit(1);
  const lang = ["pt", "en", "es"].includes(locale) ? locale : "en";
  const nf = (n: number, d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader icon="room" title={t("title")} intro={t("intro")} />

      <section className="glow-border flex flex-col gap-3 rounded-2xl bg-brand-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-chrome">🔌 {t("connectorTitle")}</h2>
            {(() => {
              const seen = subs.map((x) => x.lastSeenAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
              return seen > Date.now() - 120_000 ? (
                <p className="mt-1 text-xs font-semibold text-brand-accent">● {t("online")}</p>
              ) : subs.length ? (
                <p className="mt-1 text-xs font-semibold text-amber-200">○ {t("offline")}</p>
              ) : null;
            })()}
            <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t("connectorText")}</p>
          </div>
          {connector ? (
            <a href={`/api/download/${connector.id}?lang=${lang}`} className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-center text-sm font-bold text-brand-bg hover:brightness-110">
              ⬇ {t("download", { v: connector.version })}
            </a>
          ) : (
            <span className="text-xs text-amber-200">{t("soon")}</span>
          )}
        </div>
        <details className="rounded-xl bg-brand-bg/40 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-brand-accent">{t("howTitle")}</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-brand-ink">
            <li>{t("step1")}</li>
            <li>{t("step2")}</li>
            <li>{t("step3")}</li>
            <li>{t("step4")}</li>
          </ol>
          <p className="mt-2 text-[11px] text-brand-ink-dim">{t("howNote")}</p>
        </details>
      </section>

      {sources.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("empty")}</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {sources.map((s) => {
            const pf = s.stats.gl > 0 ? s.stats.gw / s.stats.gl : null;
            const mine = subs.filter((x) => x.sourceId === s.id).map((x) => ({ login: x.login, mult: Number(x.mult) }));
            return (
              <li key={s.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 font-display text-lg font-bold text-brand-ink">{pick(s.name, locale)}</h2>
                  {s.open > 0 && <span className="shrink-0 rounded-full bg-brand-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-brand-accent">● {t("openNow", { n: s.open })}</span>}
                </div>
                {s.description && <p className="text-sm leading-relaxed text-brand-ink">{pick(s.description, locale)}</p>}
                <p className="font-mono text-xs text-brand-ink-dim">{s.symbols.join(" · ") || "-"}</p>
                <dl className="grid grid-cols-4 gap-2 text-center text-xs">
                  {[
                    [t("trades"), String(s.stats.n)],
                    [t("winRate"), s.stats.n ? `${nf((s.stats.w / s.stats.n) * 100)}%` : "-"],
                    [t("factor"), s.stats.n ? (pf === null ? "∞" : nf(pf, 2)) : "-"],
                    [t("followers"), String(s.followers)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-brand-surface-2 px-1 py-2">
                      <dd className="font-mono font-bold text-brand-ink">{v}</dd>
                      <dt className="mt-0.5 text-[10px] uppercase tracking-wide text-brand-ink-dim">{k}</dt>
                    </div>
                  ))}
                </dl>
                <p className="text-[11px] text-brand-ink-dim">{t("statsNote")}</p>
                {login ? (
                  <SignalFollow sourceId={s.id} accounts={logins} initialLogin={login} following={mine} />
                ) : (
                  <p className="text-xs text-amber-200">{t("noAccount")}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("footer")}</p>
    </div>
  );
}
