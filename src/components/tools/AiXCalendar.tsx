"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toggleCalendarAlertAction } from "@/app/actions/calendar";
import type { CalRange, CalRow } from "@/lib/calendar";
import { useNow } from "@/components/account/Countdown";

const FLAG: Record<string, string> = { USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧", JPY: "🇯🇵", AUD: "🇦🇺", NZD: "🇳🇿", CAD: "🇨🇦", CHF: "🇨🇭", CNY: "🇨🇳", ALL: "🌍" };
const RANGES: CalRange[] = ["lastweek", "yesterday", "today", "tomorrow", "week", "nextweek", "month"];
const IMPACTS = ["High", "Medium", "Low", "Holiday"] as const;
const IMPACT_STYLE: Record<string, string> = { High: "bg-red-500", Medium: "bg-amber-400", Low: "bg-yellow-200/70", Holiday: "bg-slate-400" };

// Ai X CALENDAR (2026-12-06): o nosso calendário econômico (no lugar do widget de terceiros). Filtros rápidos (semana passada ...
// mês) e por data, moeda e impacto; horário no fuso de quem vê; selo quando a IA tem o plano da notícia; 🔔 alerta por evento
// (painel do cliente). Fonte: lib/calendar.ts.
const noSub = () => () => {};
const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const utcTz = () => "UTC";

export function AiXCalendar({ rows, range, date, alerts, basePath, newsHref }: { rows: CalRow[]; range: CalRange | null; date: string | null; alerts: Record<string, number> | null; basePath: string; newsHref?: string }) {
  const t = useTranslations("Calendar");
  const locale = useLocale();
  const router = useRouter();
  const [ccys, setCcys] = useState<string[]>([]);
  const [imp, setImp] = useState<string[]>(["High", "Medium"]);
  const [mine, setMine] = useState<Record<string, number>>(alerts ?? {});
  const [mins, setMins] = useState(15);
  const [pending, start] = useTransition();
  // 2026-12-07: o servidor desenha em UTC e o navegador troca pro fuso de quem vê depois de montar (antes dava erro #418 de montagem)
  const tz = useSyncExternalStore(noSub, localTz, utcTz);
  const day = new Intl.DateTimeFormat(locale, { weekday: "long", day: "2-digit", month: "2-digit", timeZone: tz });
  const hour = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const allCcy = useMemo(() => [...new Set(rows.map((r) => r.country))].sort(), [rows]);
  const list = rows.filter((r) => (!ccys.length || ccys.includes(r.country)) && (!imp.length || imp.includes(r.impact)));
  const groups: { label: string; items: CalRow[] }[] = [];
  for (const r of list) {
    const label = day.format(new Date(r.at));
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(r);
    else groups.push({ label, items: [r] });
  }
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const bell = (key: string) =>
    start(async () => {
      const r = await toggleCalendarAlertAction(key, mins);
      if (r.ok) setMine((m) => (r.on ? { ...m, [key]: mins } : Object.fromEntries(Object.entries(m).filter(([k]) => k !== key))));
    });
  const chip = (on: boolean) => `rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${on ? "border-brand-accent/60 bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`;
  const now = useNow(60_000) ?? 0; // relógio do aparelho (passou = apagado; menos de 1 h = destacado)

  return (
    <div className="flex flex-col gap-4">
      {/* filtros rápidos + data */}
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
        {RANGES.map((r) => (
          <NextLink key={r} href={`${basePath}?r=${r}`} className={`${chip(range === r && !date)} text-center`}>
            {t(`range.${r}`)}
          </NextLink>
        ))}
        <input
          type="date"
          aria-label={t("pickDate")}
          defaultValue={date ?? ""}
          onChange={(e) => e.target.value && router.push(`${basePath}?d=${e.target.value}`)}
          className="rounded-lg border border-brand-hairline bg-brand-bg px-2 py-1.5 text-xs text-brand-ink"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {IMPACTS.map((i) => (
          <button key={i} type="button" onClick={() => setImp((a) => toggle(a, i))} aria-pressed={imp.includes(i)} className={chip(imp.includes(i))}>
            <span className={`mr-1 inline-block h-2 w-2 rounded-full ${IMPACT_STYLE[i]}`} />
            {t(`impact.${i}`)}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-brand-hairline" />
        {allCcy.map((c) => (
          <button key={c} type="button" onClick={() => setCcys((a) => toggle(a, c))} aria-pressed={ccys.includes(c)} className={chip(ccys.includes(c))}>
            {FLAG[c] ?? "🏳️"} {c}
          </button>
        ))}
        {alerts && (
          <label className="ml-auto flex items-center gap-1.5 text-xs text-brand-ink-dim">
            🔔 {t("alertBefore")}
            <select value={mins} onChange={(e) => setMins(Number(e.target.value))} className="rounded-lg border border-brand-hairline bg-brand-bg px-2 py-1 text-xs text-brand-ink">
              {[5, 15, 30, 60].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {groups.length === 0 && <p className="rounded-2xl border border-dashed border-brand-hairline p-8 text-center text-sm text-brand-ink-dim">{t("empty")}</p>}

      {groups.map((g) => (
        <section key={g.label} className="overflow-hidden rounded-2xl border border-brand-hairline bg-brand-surface/80">
          <p className="border-b border-brand-hairline bg-brand-surface-2/60 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-ink">{g.label}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wide text-brand-ink-dim">
                  <th className="px-4 py-2">{t("time")}</th>
                  <th className="py-2">{t("currency")}</th>
                  <th className="py-2">{t("impactCol")}</th>
                  <th className="py-2">{t("event")}</th>
                  <th className="py-2 text-right">{t("actual")}</th>
                  <th className="py-2 text-right">{t("forecast")}</th>
                  <th className="py-2 text-right">{t("previous")}</th>
                  <th className="px-4 py-2 text-right" />
                </tr>
              </thead>
              <tbody>
                {g.items.map((r) => {
                  const at = Date.parse(r.at);
                  const past = at < now;
                  return (
                    <tr key={r.key} className={`border-t border-brand-hairline ${past ? "opacity-60" : ""} ${!past && at - now < 3_600_000 ? "bg-red-500/5" : ""}`}>
                      <td className="px-4 py-2.5 font-mono text-xs text-brand-ink">{r.title.includes("All Day") || r.impact === "Holiday" ? t("allDay") : hour.format(at)}</td>
                      <td className="py-2.5 text-xs font-bold text-brand-ink">
                        {FLAG[r.country] ?? "🏳️"} {r.country}
                      </td>
                      <td className="py-2.5">
                        <span className="flex gap-0.5" title={t(`impact.${r.impact}`)}>
                          {[0, 1, 2].map((i) => (
                            <span key={i} className={`h-3 w-1.5 rounded-sm ${(r.impact === "High" ? 3 : r.impact === "Medium" ? 2 : r.impact === "Low" ? 1 : 0) > i ? IMPACT_STYLE[r.impact] : "bg-brand-hairline"}`} />
                          ))}
                        </span>
                      </td>
                      <td className="py-2.5 pr-2 text-brand-ink">
                        {r.title}
                        {r.brief && newsHref && (
                          <NextLink href={newsHref} className="ml-2 rounded-md bg-brand-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-accent">
                            🧠 {t("aiPlan")}
                          </NextLink>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs font-bold text-brand-ink">{r.actual ?? "-"}</td>
                      <td className="py-2.5 text-right font-mono text-xs text-brand-ink-dim">{r.forecast ?? "-"}</td>
                      <td className="py-2.5 text-right font-mono text-xs text-brand-ink-dim">{r.previous ?? "-"}</td>
                      <td className="px-4 py-2.5 text-right">
                        {alerts && !past && (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => bell(r.key)}
                            title={mine[r.key] ? t("alertOn", { m: mine[r.key] }) : t("alertAdd")}
                            className={`rounded-lg px-2 py-1 text-sm ${mine[r.key] ? "bg-amber-300/20 text-amber-200" : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"}`}
                          >
                            {mine[r.key] ? "🔔" : "🔕"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="text-center text-[11px] text-brand-ink-dim">{t(alerts ? "note" : "noteLogin")}</p>
    </div>
  );
}
