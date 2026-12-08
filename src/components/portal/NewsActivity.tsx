import { and, desc, eq, gte } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { calendarEvents } from "@/lib/market-news";
import { newsEventsFor } from "@/lib/news-events";
import { robotAtLeast } from "@/lib/robot-version";
import type { NewsStrategy } from "@/lib/robot-options";

// O QUE A ESTRATÉGIA DE NOTÍCIAS FEZ (2026-12-08, Alesson: "ativei, não abriu e não tem nada no painel"): próximas notícias que
// vão armar nesta conta + o diário de cada notícia (armou / não disparou e apagou / abriu / não armou) + as operações fechadas.
export async function NewsActivity({ login, ns, ea, locale }: { login: string; ns: NewsStrategy | undefined; ea: string | null; locale: string }) {
  const t = await getTranslations("Portal.newsLog");
  const now = new Date().getTime();
  const [cal, events, trades] = await Promise.all([
    calendarEvents().catch(() => []),
    newsEventsFor([login], 14),
    db()
      .select()
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), eq(schema.robotTrades.login, login), eq(schema.robotTrades.slot, 9), gte(schema.robotTrades.closeAt, new Date(now - 14 * 86_400_000))))
      .orderBy(desc(schema.robotTrades.closeAt))
      .limit(30),
  ]);
  const on = Boolean(ns?.on);
  const pairs = (ns?.pairs ?? {}) as Record<string, string>;
  const upcoming = on
    ? cal
        .filter((e) => pairs[e.country] && (e.impact === "High" || (ns?.medium && e.impact === "Medium")) && new Date(e.date).getTime() > now - 15 * 60_000)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .slice(0, 8)
    : [];
  const when = new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const logs = robotAtLeast(ea, [7, 9, 14]);
  const icon: Record<string, string> = { armed: "🎯", cancel: "⌛", open: "🚀", skip: "⏭", close: "✓" };
  const detailOf = (kind: string, d: string | null) => {
    if (!d) return "";
    if (kind === "cancel") return t(`why_${["timeout", "sibling", "off"].includes(d) ? d : "timeout"}`);
    if (kind === "skip") return t(`skip_${d.startsWith("goal") ? "goal" : ["nosym", "noprice"].includes(d) ? d : "other"}`);
    return d;
  };

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <h2 className="font-display text-base font-bold text-chrome">📅 {t("nextTitle")}</h2>
        {!on ? (
          <p className="mt-2 text-sm text-brand-ink-dim">{t("off")}</p>
        ) : upcoming.length === 0 ? (
          <p className="mt-2 text-sm text-brand-ink-dim">{t("noNext")}</p>
        ) : (
          <ol className="mt-3 grid gap-1.5">
            {upcoming.map((e, i) => (
              <li key={`${e.date}-${e.country}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-brand-bg/40 px-3 py-2 text-xs">
                <span className="min-w-0">
                  <b className="text-brand-ink">{e.country}</b> <span className="text-brand-ink-dim">{e.title}</span>
                  <span className="block text-[10px] text-brand-ink-dim">
                    {t("willArm", { pair: pairs[e.country] })} · {e.impact === "High" ? t("high") : t("medium")}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-brand-accent">{when.format(new Date(e.date))}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
        <h2 className="font-display text-base font-bold text-chrome">🧾 {t("logTitle")}</h2>
        {!logs && <p className="mt-2 rounded-lg bg-amber-300/10 px-3 py-2 text-[11px] text-amber-200">⚠ {t("needRobot")}</p>}
        {events.length === 0 && trades.length === 0 ? (
          <p className="mt-2 text-sm text-brand-ink-dim">{t("empty")}</p>
        ) : (
          <ol className="mt-3 grid max-h-[420px] gap-1.5 overflow-y-auto pr-1">
            {events.map((ev) => (
              <li key={`e${ev.id}`} className="rounded-xl bg-brand-bg/40 px-3 py-2 text-xs">
                <p className="flex items-center justify-between gap-2">
                  <span className="font-bold text-brand-ink">
                    {icon[ev.kind] ?? "·"} {t(`k_${ev.kind}`)} {ev.symbol ? <span className="font-mono">{ev.symbol}</span> : null}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-brand-ink-dim">{when.format(ev.at)}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-brand-ink-dim">
                  {ev.evtAt ? t("forNews", { c: ev.currency ?? "", at: when.format(ev.evtAt) }) : ""} {detailOf(ev.kind, ev.detail)}
                </p>
              </li>
            ))}
            {trades.map((tr) => {
              const net = Number(tr.net);
              return (
                <li key={`t${tr.ticket}`} className="flex items-center justify-between gap-2 rounded-xl bg-brand-bg/40 px-3 py-2 text-xs">
                  <span className="font-bold text-brand-ink">
                    ✓ {t("k_close")} <span className="font-mono">{tr.symbol}</span> <span className="font-normal text-brand-ink-dim">{when.format(tr.closeAt)}</span>
                  </span>
                  <span className={`shrink-0 font-mono font-bold ${net >= 0 ? "text-brand-accent" : "text-red-300"}`}>
                    {net >= 0 ? "+" : "-"}
                    {nf.format(Math.abs(net))}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
