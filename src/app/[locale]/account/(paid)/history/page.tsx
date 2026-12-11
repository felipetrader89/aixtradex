import type { Metadata } from "next";
import { cookies } from "next/headers";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { HIST_PERIODS, tradeHistory, type HistPeriod, type HistRow } from "@/lib/trade-history";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ a?: string; p?: string; o?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.history" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const ORIGINS = ["all", "robot", "signals", "news", "pa"] as const;
const ORIGIN_ICON: Record<string, string> = { all: "📋", robot: "🤖", signals: "📡", news: "📰", pa: "🎯" };

// 2026-12-11 HISTÓRICO DAS OPERAÇÕES (pedido do Alesson): todas as operações fechadas das contas do cliente, com a ORIGEM de cada
// uma (Estratégia N + nome, Notícias, Price Action ou sinal do Ai X Signals com o método). Filtros em quadrados: conta, período,
// origem (e cada estratégia). Resumo + tabela (ordena pelo título - TableSorter do painel).
export default async function HistoryPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.history");
  const ts = await getTranslations("Portal.signals");
  const [{ rows: accts }, jar] = await Promise.all([loadAccountsWithStats(user.id), cookies()]);
  const logins = accts.map((r) => r.account.login);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const acct = sp.a === "all" ? "all" : sp.a && logins.includes(sp.a) ? sp.a : chosen && logins.includes(chosen) ? chosen : (logins[0] ?? "all");
  const period: HistPeriod = (HIST_PERIODS as readonly string[]).includes(sp.p ?? "") ? (sp.p as HistPeriod) : "30";
  const origin = sp.o ?? "all";
  const base = `/${locale}/account/history`;
  const href = (k: "a" | "p" | "o", v: string) => {
    const q = new URLSearchParams({ a: acct, p: period, o: origin, [k]: v });
    return `${base}?${q.toString()}`;
  };

  const all = await tradeHistory(acct === "all" ? logins : [acct], period);
  // estratégias que aparecem no período (pra filtrar uma só)
  const slotTiles = [...new Map(all.filter((r) => r.origin === "robot" && r.slotKey).map((r) => [r.slotKey!, r.strategy])).entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
  const match = (r: HistRow) => (origin === "all" ? true : origin.startsWith("s") ? r.origin === "robot" && r.slotKey === origin.slice(1) : r.origin === origin);
  const list = all.filter(match);

  const money = (v: number, cur: string | null) =>
    new Intl.NumberFormat(locale === "pt" ? "pt-BR" : locale, { style: cur && /^[A-Z]{3}$/.test(cur) ? "currency" : "decimal", currency: cur && /^[A-Z]{3}$/.test(cur) ? cur : undefined, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const curs = [...new Set(list.map((r) => r.currency ?? "USD"))];
  const cur = curs.length === 1 ? curs[0] : null;
  const sum = (rs: HistRow[]) => rs.reduce((a, r) => a + r.net, 0);
  const wins = list.filter((r) => r.net > 0).length;
  const when = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const dur = (r: HistRow) => {
    const m = Math.max(0, Math.round((r.closeAt.getTime() - r.openAt.getTime()) / 60000));
    return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
  };
  const meLabel = (m: string | null) => (m ? (ts.has(`me_${m}`) ? ts(`me_${m}`) : m) : "");
  const originLabel = (r: HistRow) =>
    r.origin === "signals"
      ? `📡 ${r.signalId != null ? t("signalN", { id: r.signalId }) : t("o_signals")}${r.method ? ` · ${meLabel(r.method)}` : ""}`
      : r.origin === "news"
        ? `📰 ${t("o_news")}`
        : r.origin === "pa"
          ? `🎯 ${t("o_pa")}`
          : `🤖 ${t("strategyN", { n: r.slotKey ?? "1" })}${r.strategy ? ` · ${r.strategy}` : r.former ? ` · ${t("former")}` : ""}`;
  const byOrigin = (["robot", "signals", "news", "pa"] as const)
    .map((o) => {
      const rs = all.filter((r) => r.origin === o);
      return { o, n: rs.length, w: rs.filter((r) => r.net > 0).length, s: sum(rs) };
    })
    .filter((x) => x.n > 0);
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";
  const shown = list.slice(0, 500);

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="accounts" title={t("title")} intro={t("intro")} />

      {logins.length === 0 ? (
        <section className={card}>
          <p className="text-sm text-brand-ink-dim">{t("noAccount")}</p>
        </section>
      ) : (
        <>
          <section className={`${card} flex flex-col gap-4`}>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">{t("account")}</p>
              <div className={`grid gap-1.5 ${tileGrid(6, 3)}`}>
                {logins.length > 1 && (
                  <NextLink href={href("a", "all")} className={tileClass(acct === "all", "accent", true)}>
                    <TileBody icon="🏦" label={t("allAccounts")} />
                  </NextLink>
                )}
                {accts.map((r) => (
                  <NextLink key={r.account.login} href={href("a", r.account.login)} className={tileClass(acct === r.account.login, "accent", true)}>
                    <TileBody icon={r.state === "running" ? "🟢" : "⚪"} label={<span className="font-mono">{r.account.login}</span>} />
                  </NextLink>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">{t("period")}</p>
              <div className={`grid gap-1.5 ${tileGrid(5, 3)}`}>
                {HIST_PERIODS.map((p) => (
                  <NextLink key={p} href={href("p", p)} className={tileClass(period === p, "accent", true)}>
                    <TileBody icon="🗓️" label={t(`p_${p}`)} />
                  </NextLink>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">{t("origin")}</p>
              <div className={`grid gap-1.5 ${tileGrid(6, 3)}`}>
                {ORIGINS.map((o) => (
                  <NextLink key={o} href={href("o", o)} className={tileClass(origin === o, "accent", true)}>
                    <TileBody icon={ORIGIN_ICON[o]} label={t(`o_${o}`)} />
                  </NextLink>
                ))}
                {slotTiles.map(([k, name]) => (
                  <NextLink key={k} href={href("o", `s${k}`)} className={tileClass(origin === `s${k}`, "sky", true)}>
                    <TileBody icon="🤖" label={t("strategyN", { n: k })} sub={name ? <span className="line-clamp-1">{name}</span> : undefined} />
                  </NextLink>
                ))}
              </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { l: t("ops"), v: String(list.length) },
              { l: t("winRate"), v: list.length ? `${Math.round((wins / list.length) * 100)}%` : "-" },
              { l: t("result"), v: cur ? money(sum(list), cur) : `${sum(list).toFixed(2)} (${t("mixed")})`, tone: sum(list) > 0 ? "text-brand-accent" : sum(list) < 0 ? "text-red-300" : "text-brand-ink" },
              {
                l: `${t("best")} / ${t("worst")}`,
                v: list.length ? `${Math.max(...list.map((r) => r.net)).toFixed(2)} / ${Math.min(...list.map((r) => r.net)).toFixed(2)}` : "-",
              },
            ].map((c) => (
              <div key={c.l} className="rounded-2xl border border-brand-hairline bg-brand-surface p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">{c.l}</p>
                <p className={`mt-1 font-display text-xl font-extrabold ${c.tone ?? "text-brand-ink"}`}>{c.v}</p>
              </div>
            ))}
          </section>

          {byOrigin.length > 1 && (
            <section className={card}>
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">{t("byOrigin")}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {byOrigin.map((x) => (
                  <NextLink key={x.o} href={href("o", x.o)} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 transition hover:border-brand-accent/50">
                    <p className="text-sm font-bold text-brand-ink">
                      {ORIGIN_ICON[x.o]} {t(`o_${x.o}`)}
                    </p>
                    <p className="mt-1 text-xs text-brand-ink-dim">
                      {x.n} · {Math.round((x.w / x.n) * 100)}%
                    </p>
                    <p className={`font-mono text-sm font-bold ${x.s > 0 ? "text-brand-accent" : x.s < 0 ? "text-red-300" : "text-brand-ink"}`}>{x.s.toFixed(2)}</p>
                  </NextLink>
                ))}
              </div>
            </section>
          )}

          <section className={card}>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">
              {t("list")} {list.length > shown.length && <span className="normal-case tracking-normal">· {t("showing", { n: shown.length })}</span>}
            </p>
            {shown.length === 0 ? (
              <p className="text-sm text-brand-ink-dim">{t("empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="text-brand-ink-dim">
                    <tr>
                      <th className="py-2 pr-3">{t("c_closed")}</th>
                      {acct === "all" && <th className="py-2 pr-3">{t("c_account")}</th>}
                      <th className="py-2 pr-3">{t("c_origin")}</th>
                      <th className="py-2 pr-3">{t("c_symbol")}</th>
                      <th className="py-2 pr-3">{t("c_side")}</th>
                      <th className="py-2 pr-3">{t("c_lots")}</th>
                      <th className="py-2 pr-3">{t("c_prices")}</th>
                      <th className="py-2 pr-3">{t("c_time")}</th>
                      <th className="py-2 pr-3 text-right">{t("c_result")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.key} className="border-t border-brand-hairline align-top">
                        <td className="py-2 pr-3 whitespace-nowrap text-brand-ink-dim">{when.format(r.closeAt)}</td>
                        {acct === "all" && <td className="py-2 pr-3 font-mono">{r.login}</td>}
                        <td className="py-2 pr-3 text-brand-ink">{originLabel(r)}</td>
                        <td className="py-2 pr-3 font-mono font-semibold text-brand-ink">{r.symbol}</td>
                        <td className={`py-2 pr-3 font-semibold ${r.side === 0 ? "text-sky-300" : "text-amber-300"}`}>{r.side === 0 ? t("buy") : t("sell")}</td>
                        <td className="py-2 pr-3 font-mono">{r.lots.toFixed(2)}</td>
                        <td className="py-2 pr-3 font-mono whitespace-nowrap">
                          {r.openPrice} → {r.closePrice}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap text-brand-ink-dim">{dur(r)}</td>
                        <td className={`py-2 pr-3 text-right font-mono font-bold ${r.net > 0 ? "text-brand-accent" : r.net < 0 ? "text-red-300" : "text-brand-ink"}`}>{money(r.net, r.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
