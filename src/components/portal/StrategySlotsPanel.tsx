"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setSlotAction, type SlotView, type StrategyItem } from "@/app/actions/strategies";
import type { SlotKey } from "@/lib/robot-options";

// v7.9.6: até 3 estratégias rodando ao mesmo tempo nesta conta. A 1ª é a configuração desta página; a 2ª e a 3ª vêm de
// "Minhas estratégias". Cada uma tem o seu número mágico no robô e o resultado dela aparece separado aqui.
export type SlotStat = { n: number; w: number; net: number };

export function StrategySlotsPanel({
  login,
  initial,
  strategies,
  stats,
  enabled,
  currency,
}: {
  login: string;
  initial: SlotView[];
  strategies: StrategyItem[];
  stats: Record<string, SlotStat>; // "0" | "1" | "2" | "9"
  enabled: boolean;
  currency: string;
}) {
  const t = useTranslations("Portal.slots");
  const locale = useLocale();
  const [slots, setSlots] = useState(initial);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });

  const run = (key: SlotKey, id: number | null) =>
    start(async () => {
      const r = await setSlotAction(login, key, id);
      if (r.ok) {
        setSlots(r.slots);
        setMsg({ ok: true, text: id == null ? t("off", { n: key }) : r.skipped.length ? t("onSkipped", { n: key, pairs: r.skipped.join(", ") }) : t("on", { n: key }) });
      } else setMsg({ ok: false, text: t(`err.${r.error}`) });
    });

  const statLine = (k: string) => {
    const s = stats[k];
    if (!s || !s.n) return <span className="text-brand-ink-dim">{t("noTrades")}</span>;
    return (
      <span className="text-brand-ink-dim">
        {t("stat", { n: s.n, pct: Math.round((s.w / s.n) * 100) })} ·{" "}
        <b className={`font-mono ${s.net > 0 ? "text-brand-accent" : s.net < 0 ? "text-red-300" : "text-brand-ink"}`}>
          {nf.format(s.net)} {currency}
        </b>
      </span>
    );
  };

  return (
    <section className="rounded-2xl border border-brand-accent/30 bg-brand-surface/90 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-brand-accent">🧩 {t("title")}</h2>
        <span className="text-[11px] text-brand-ink-dim">{t("period")}</span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t("intro")}</p>
      {!enabled && <p className="mt-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("needRobot")}</p>}

      <ul className="mt-4 space-y-2">
        <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-brand-hairline bg-brand-bg/40 px-3.5 py-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-accent font-display text-sm font-extrabold text-brand-bg">1</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-brand-ink">{t("main")}</span>
            <span className="block text-xs">{statLine("0")}</span>
          </span>
          <span className="text-[11px] text-brand-ink-dim">{t("mainHint")}</span>
        </li>
        {(["2", "3"] as SlotKey[]).map((k) => {
          const s = slots.find((x) => x.key === k);
          const statKey = String(Number(k) - 1);
          return (
            <li key={k} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3.5 py-3 ${s ? "border-brand-accent/40 bg-brand-accent/5" : "border-dashed border-brand-hairline"}`}>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg font-display text-sm font-extrabold ${s ? "bg-brand-accent text-brand-bg" : "bg-brand-surface-2 text-brand-ink-dim"}`}>{k}</span>
              {s ? (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-brand-ink">{s.name}</span>
                    <span className="block font-mono text-[11px] text-brand-ink-dim">{s.symbols.join(" · ")}</span>
                    <span className="block text-xs">{statLine(statKey)}</span>
                  </span>
                  <button type="button" disabled={pending} onClick={() => run(k, null)} className="rounded-full border border-red-400/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-50">
                    {t("turnOff")}
                  </button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 text-sm text-brand-ink-dim">{t("empty")}</span>
                  {strategies.length ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <select
                        value={pick[k] ?? ""}
                        onChange={(e) => setPick((p) => ({ ...p, [k]: e.target.value }))}
                        className="max-w-[14rem] rounded-xl border border-brand-hairline bg-brand-bg px-3 py-1.5 text-sm text-brand-ink"
                        aria-label={t("choose")}
                      >
                        <option value="">{t("choose")}</option>
                        {strategies.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name} ({st.symbols.join(", ")})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={pending || !pick[k] || !enabled}
                        onClick={() => run(k, Number(pick[k]))}
                        className="rounded-full bg-brand-accent px-4 py-1.5 text-xs font-bold text-brand-bg disabled:opacity-50"
                      >
                        {t("turnOn")}
                      </button>
                    </span>
                  ) : (
                    <span className="text-xs text-brand-ink-dim">{t("noSaved")}</span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {stats["9"]?.n ? <p className="mt-2 text-xs">📰 {t("news")} · {statLine("9")}</p> : null}
      {msg && <p className={`mt-3 text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
      <p className="mt-3 text-[11px] leading-relaxed text-brand-ink-dim">{t("note")}</p>
    </section>
  );
}
