import type { Metadata } from "next";
import { cookies } from "next/headers";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { isDemoServer } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { NotifTimeline, notifMoney } from "@/components/notifications/NotifCards";
import { TzCookie } from "@/components/notifications/TzCookie";
import { clientNotifications, notifSummary, parseNotifScope, parsePeriod, parseTzo, periodRange, type NotifCat } from "@/lib/notification-report";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; c?: string; s?: string; l?: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.notif" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const CATS = ["all", "trades", "signals", "notices", "affiliates"] as const;
const CAT_ICON: Record<(typeof CATS)[number], string> = { all: "🔔", trades: "💹", signals: "📡", notices: "📣", affiliates: "🤝" };
const PERIOD_ICON = { today: "☀️", yesterday: "🌙", week: "🗓️", month: "📆", "30d": "📊" } as const;

// RELATÓRIO DAS NOTIFICAÇÕES DO CLIENTE (2026-12-06): o "Ver tudo" do sininho. Filtros: período (hoje, ontem, semana, mês, 30 dias),
// tipo (operações, sinais, avisos, afiliados), contas (todas, reais, demo, ou uma conta). Resumo no topo + linha do tempo por dia.
export default async function NotificationsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.notif");
  const [{ rows: accts }, jar] = await Promise.all([loadAccountsWithStats(user.id), cookies()]);
  const tzoCookie = parseTzo(jar.get("aix_tzo")?.value);
  const tzo = tzoCookie ?? 0;
  const period = parsePeriod(sp.p);
  const scope = parseNotifScope(sp.s);
  const cat = (CATS as readonly string[]).includes(sp.c ?? "") ? (sp.c as (typeof CATS)[number]) : "all";
  const accounts = [...new Map(accts.map((r) => [r.account.login, { login: r.account.login, demo: isDemoServer(r.stats?.server) }])).values()];
  const one = sp.l && accounts.some((a) => a.login === sp.l) ? sp.l : null;
  const logins = accounts.filter((a) => (one ? a.login === one : scope === "all" || (scope === "demo") === a.demo)).map((a) => a.login);
  const { from, to } = periodRange(period, tzo);
  const all = await clientNotifications(user.id, logins, locale, from, to);
  // a conta/real/demo filtra só o que é de conta (operações); avisos gerais ficam
  const sum = notifSummary(all);
  const rows = cat === "all" ? all : all.filter((r) => r.cat === (cat as NotifCat));
  const base = `/${locale}/account/notifications`;
  const href = (o: Partial<Record<"p" | "c" | "s" | "l", string | null>>) => {
    const q = new URLSearchParams();
    const v = { p: period as string, c: cat as string, s: scope as string, l: one, ...o };
    if (v.p && v.p !== "today") q.set("p", v.p);
    if (v.c && v.c !== "all") q.set("c", v.c);
    if (v.s && v.s !== "all") q.set("s", v.s);
    if (v.l) q.set("l", v.l);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  const count = (c: (typeof CATS)[number]) => (c === "all" ? sum.total : c === "trades" ? sum.trades : sum[c]);
  const mainNet = sum.net[0];

  return (
    <div className="flex flex-col gap-5">
      <TzCookie current={tzoCookie} />
      <PortalHeader icon="bell" title={t("title")} intro={t("intro")} />

      {/* telão do período */}
      <section className="relative overflow-hidden rounded-3xl border border-[#33D6A0]/40 bg-gradient-to-br from-[#33D6A0]/10 via-brand-surface-2 to-brand-surface p-5 shadow-[0_0_40px_-12px_rgba(51,214,160,0.45)] sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#33D6A0]/10 blur-3xl" aria-hidden />
        <div className="relative grid gap-4 sm:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-accent">
              {PERIOD_ICON[period]} {t(`p.${period}`)}
            </p>
            <p className={`mt-1 font-mono text-4xl font-extrabold sm:text-5xl ${!mainNet || mainNet[1] >= 0 ? "text-brand-accent drop-shadow-[0_0_18px_rgba(51,214,160,0.55)]" : "text-red-300 drop-shadow-[0_0_18px_rgba(248,113,113,0.5)]"}`}>
              {mainNet ? notifMoney(mainNet[1], mainNet[0], locale) : notifMoney(0, null, locale)}
            </p>
            {sum.net.slice(1, 3).map(([c, v]) => (
              <p key={c} className={`font-mono text-sm font-bold ${v >= 0 ? "text-brand-accent" : "text-red-300"}`}>
                {notifMoney(v, c, locale)}
              </p>
            ))}
            <p className="mt-1 text-xs text-brand-ink-dim">{t("resultHint")}</p>
            {sum.trades > 0 && (
              <div className="mt-3">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-brand-bg/60">
                  <span className="bg-[#33D6A0] shadow-[0_0_10px_rgba(51,214,160,0.8)]" style={{ width: `${(sum.wins / sum.trades) * 100}%` }} />
                  <span className="bg-red-400" style={{ width: `${(sum.losses / sum.trades) * 100}%` }} />
                </div>
                <p className="mt-1.5 flex justify-between text-[11px] text-brand-ink-dim">
                  <span>
                    <b className="text-brand-accent">{sum.wins}</b> {t("wins")} · <b className="text-red-300">{sum.losses}</b> {t("losses")}
                  </span>
                  <span>
                    {t("rate")} <b className="text-brand-ink">{sum.rate}%</b>
                  </span>
                </p>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 self-start">
            {(
              [
                ["💹", t("c.trades"), sum.trades],
                ["📡", t("c.signals"), sum.signals],
                ["📣", t("c.notices"), sum.notices],
                ["🤝", t("c.affiliates"), sum.affiliates],
              ] as [string, string, number][]
            ).map(([i, l, v]) => (
              <div key={l} className="rounded-2xl border border-brand-hairline bg-brand-bg/40 px-3 py-2.5">
                <p className="text-[11px] text-brand-ink-dim">
                  {i} {l}
                </p>
                <p className="font-mono text-xl font-extrabold text-brand-ink">{v}</p>
              </div>
            ))}
            {sum.best && (sum.best.net ?? 0) > 0 && (
              <div className="col-span-2 rounded-2xl border border-[#33D6A0]/30 bg-[#33D6A0]/5 px-3 py-2 text-[11px] text-brand-ink-dim">
                🏅 {t("best")} <b className="font-mono text-brand-ink">{sum.best.title}</b> <b className="font-mono text-brand-accent">{notifMoney(sum.best.net ?? 0, sum.best.currency, locale)}</b>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* filtros: grade de quadrados (regra do Alesson) */}
      <section className="flex flex-col gap-3 rounded-2xl border border-brand-hairline bg-brand-surface p-3 sm:p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{t("period")}</p>
        <div className={tileGrid(5)}>
          {(["today", "yesterday", "week", "month", "30d"] as const).map((p) => (
            <NextLink key={p} href={href({ p })} className={tileClass(period === p, "accent", true)} scroll={false}>
              <TileBody icon={PERIOD_ICON[p]} label={t(`p.${p}`)} />
            </NextLink>
          ))}
        </div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{t("type")}</p>
        <div className={tileGrid(5)}>
          {CATS.map((c) => (
            <NextLink key={c} href={href({ c })} className={tileClass(cat === c, "accent", true)} scroll={false}>
              <TileBody icon={CAT_ICON[c]} label={t(`c.${c}`)} sub={String(count(c))} />
            </NextLink>
          ))}
        </div>
        {accounts.length > 0 && (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{t("accounts")}</p>
            <div className={tileGrid(6)}>
              {(["all", "real", "demo"] as const).map((s) => (
                <NextLink key={s} href={href({ s, l: null })} className={tileClass(scope === s && !one, "sky", true)} scroll={false}>
                  <TileBody icon={s === "all" ? "🌐" : s === "real" ? "💵" : "🧪"} label={t(`s.${s}`)} />
                </NextLink>
              ))}
              {accounts.length > 1 &&
                accounts.map((a) => (
                  <NextLink key={a.login} href={href({ l: a.login, s: null })} className={tileClass(one === a.login, "sky", true)} scroll={false}>
                    <TileBody icon={a.demo ? "🧪" : "💵"} label={<span className="font-mono">{a.login}</span>} />
                  </NextLink>
                ))}
            </div>
          </>
        )}
      </section>

      <NotifTimeline
        rows={rows}
        locale={locale}
        tzo={tzo}
        linkBase={`/${locale}`}
        labels={{ account: t("account"), demo: t("demo"), real: t("real"), empty: t("empty"), dayTotal: t("dayTotal"), more: t("more") }}
      />
    </div>
  );
}
