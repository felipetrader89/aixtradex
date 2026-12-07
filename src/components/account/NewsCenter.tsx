"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { operateNewsAction } from "@/app/actions/strategies";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { NewsEvent } from "@/lib/news-center";

const FLAG: Record<string, string> = { USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧", JPY: "🇯🇵", AUD: "🇦🇺", NZD: "🇳🇿", CAD: "🇨🇦", CHF: "🇨🇭", CNY: "🇨🇳" };

export type RobotNews = { filter: boolean; before: number; after: number; medium: boolean; strategyOn: boolean; signalsFilter: boolean | null; nsPairs: Record<string, string>; armMin: number };

// CENTRAL DE NOTÍCIAS COM IA (2026-12-06): linha do tempo das próximas notícias (horário local + contagem), o plano da IA em cada
// notícia forte e o que o robô DESTA conta faz nela (pausa do filtro, estratégia de notícias, filtro dos sinais).
const noSub = () => () => {};
const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const utcTz = () => "UTC";

export function NewsCenter({ events, robot, login, base }: { events: NewsEvent[]; robot: RobotNews | null; login: string | null; base: string }) {
  const t = useTranslations("Portal.newsCenter");
  const locale = useLocale();
  const lang = locale === "en" || locale === "es" ? locale : "pt";
  const [now, setNow] = useState<number | null>(null);
  const [onlyHigh, setOnlyHigh] = useState(true);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const operate = (ccy: string) =>
    start(async () => {
      if (!login) return;
      setBusy(ccy);
      await operateNewsAction(login, ccy);
      setBusy(null);
      router.refresh();
    });
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  // 2026-12-07: servidor em UTC, navegador troca pro fuso de quem vê depois de montar (antes: erro #418 de montagem)
  const tz = useSyncExternalStore(noSub, localTz, utcTz);
  const day = new Intl.DateTimeFormat(locale, { weekday: "long", day: "2-digit", month: "2-digit", timeZone: tz });
  const hour = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const list = events.filter((e) => !onlyHigh || e.impact === "High");
  const groups: { label: string; items: NewsEvent[] }[] = [];
  for (const e of list) {
    const label = day.format(e.at);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(e);
    else groups.push({ label, items: [e] });
  }
  const until = (at: number) => {
    if (now == null) return "";
    const m = Math.round((at - now) / 60000);
    if (m <= -1) return t("released", { m: -m < 60 ? `${-m} min` : `${Math.round(-m / 60)} h` });
    if (m < 60) return t("inMin", { m: Math.max(m, 0) });
    if (m < 48 * 60) return t("inHours", { h: Math.floor(m / 60), m: m % 60 });
    return t("inDays", { d: Math.round(m / 1440) });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* o robô desta conta nas notícias */}
      <section className="rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-4 sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("robotTitle", { login: login ?? "-" })}</p>
        {robot ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-xs">
              <p className="font-bold text-brand-ink">{robot.filter ? `✅ ${t("filterOn")}` : `⚠ ${t("filterOff")}`}</p>
              <p className="mt-1 text-brand-ink-dim">{robot.filter ? t("filterHint", { b: robot.before, a: robot.after, m: robot.medium ? t("highMedium") : t("highOnly") }) : t("filterOffHint")}</p>
            </div>
            <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-xs">
              <p className="font-bold text-brand-ink">{robot.strategyOn ? `📰 ${t("stratOn")}` : `○ ${t("stratOff")}`}</p>
              <p className="mt-1 text-brand-ink-dim">{robot.strategyOn ? t("stratOnHint") : t("stratOffHint")}</p>
              <NextLink href={`${base}/accounts/${login}?e=news`} className="mt-1 inline-block font-semibold text-brand-accent hover:underline">
                {robot.strategyOn ? t("adjust") : t("turnOn")} →
              </NextLink>
            </div>
            <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-xs">
              <p className="font-bold text-brand-ink">📡 {t("signalsTitle")}</p>
              <p className="mt-1 text-brand-ink-dim">{robot.signalsFilter === false ? t("signalsOff") : t("signalsOn")}</p>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-brand-ink-dim">{t("noAccount")}</p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-brand-ink-dim">{t("legend")}</p>
        <div className="grid grid-cols-2 gap-1.5">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              onClick={() => setOnlyHigh(v)}
              aria-pressed={onlyHigh === v}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${onlyHigh === v ? "border-brand-accent/60 bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}
            >
              {v ? t("onlyHigh") : t("highAndMedium")}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 && <p className="rounded-2xl border border-dashed border-brand-hairline p-6 text-center text-sm text-brand-ink-dim">{t("empty")}</p>}

      {groups.map((g) => (
        <section key={g.label}>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-ink-dim">{g.label}</p>
          <ul className="grid gap-3">
            {g.items.map((e) => {
              const b = e.brief?.[lang] ?? e.brief?.en ?? null;
              const soon = now != null && e.at - now < 60 * 60_000 && e.at > now;
              return (
                <li key={e.key} className={`rounded-2xl border p-4 ${e.impact === "High" ? "border-red-400/40 bg-red-500/5" : "border-amber-400/30 bg-amber-400/5"} ${soon ? "shadow-[0_0_24px_rgba(248,113,113,0.25)]" : ""}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-brand-ink">
                        <span className="text-lg leading-none">{FLAG[e.country] ?? "🌍"}</span>
                        <span className="font-mono text-xs text-brand-ink-dim">{e.country}</span>
                        {e.title}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${e.impact === "High" ? "bg-red-500/20 text-red-300" : "bg-amber-400/20 text-amber-200"}`}>
                          {e.impact === "High" ? t("high") : t("medium")}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-brand-ink-dim">
                        {t("forecast")}: <b className="text-brand-ink">{e.forecast ?? "-"}</b> · {t("previous")}: <b className="text-brand-ink">{e.previous ?? "-"}</b>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-base font-extrabold text-brand-ink">{hour.format(e.at)}</p>
                      <p className={`text-[11px] font-semibold ${soon ? "text-red-300" : "text-brand-ink-dim"}`}>{until(e.at)}</p>
                    </div>
                  </div>
                  {b ? (
                    <div className="mt-3 grid gap-2 text-xs leading-relaxed md:grid-cols-2">
                      <p className="md:col-span-2 text-brand-ink">🧠 {b.what}</p>
                      <p className="rounded-xl bg-brand-accent/10 p-2.5 text-brand-ink">
                        <b className="text-brand-accent">▲ {t("ifUp")}</b> {b.up}
                      </p>
                      <p className="rounded-xl bg-red-500/10 p-2.5 text-brand-ink">
                        <b className="text-red-300">▼ {t("ifDown")}</b> {b.down}
                      </p>
                      <p className="md:col-span-2 rounded-xl border border-brand-hairline bg-brand-bg/40 p-2.5 text-brand-ink">
                        <b className="text-amber-200">🎯 {t("plan")}</b> {b.plan}
                      </p>
                      {b.pairs.length > 0 && (
                        <p className="md:col-span-2 flex flex-wrap gap-1.5">
                          {b.pairs.map((p) => (
                            <span key={p} className="rounded-md bg-brand-bg/70 px-2 py-0.5 font-mono text-[11px] font-bold text-brand-ink">
                              {p}
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                  ) : e.impact === "High" ? (
                    <p className="mt-3 text-xs text-brand-ink-dim">⏳ {t("preparing")}</p>
                  ) : null}
                  {/* 2026-12-06: operar esta notícia com a estratégia de notícias do robô */}
                  {e.impact === "High" && robot && login && (now == null || e.at > now) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-hairline pt-3">
                      {robot.strategyOn && robot.nsPairs[e.country] ? (
                        <p className="text-xs font-semibold text-brand-accent">⚡ {t("armed", { pair: robot.nsPairs[e.country], min: robot.armMin })}</p>
                      ) : ["USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD"].includes(e.country) ? (
                        <>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => operate(e.country)}
                            className="rounded-xl bg-amber-300 px-3.5 py-2 text-xs font-extrabold text-brand-bg shadow-[0_0_18px_rgba(252,211,77,0.3)] hover:brightness-110 disabled:opacity-50"
                          >
                            {busy === e.country ? t("arming") : `⚡ ${t("operate")}`}
                          </button>
                          <span className="text-[11px] text-brand-ink-dim">{t("operateHint", { ccy: e.country })}</span>
                        </>
                      ) : null}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="text-center text-[11px] text-brand-ink-dim">{t("risk")}</p>
    </div>
  );
}
