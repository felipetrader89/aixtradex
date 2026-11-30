"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createPriceAlertAction, deletePriceAlertAction } from "@/app/actions/price-alerts";
import { priceFmt } from "@/lib/market-assets";
import type { PriceAlertView } from "@/lib/price-alerts";

// Mesa Pro → alerta de preço do ativo escolhido: digitar um preço ou tocar num nível (resistência, suporte, máx./mín. de ontem).
// Quando o preço toca, avisa no sininho (som de sino) e no aparelho.
export function PriceAlerts({
  symbol,
  digits,
  price,
  levels,
  items,
  onChange,
}: {
  symbol: string;
  digits: number;
  price: number;
  levels: { label: string; v: number }[];
  items: PriceAlertView[];
  onChange: (items: PriceAlertView[]) => void;
}) {
  const t = useTranslations("Portal.tools");
  const locale = useLocale();
  const fmt = priceFmt(locale, digits);
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const mine = items.filter((a) => a.symbol === symbol);
  const active = mine.filter((a) => !a.triggeredAt);
  const hit = mine.filter((a) => a.triggeredAt);

  const create = (p: number) =>
    start(async () => {
      const r = await createPriceAlertAction(symbol, p);
      if (r.ok) {
        onChange(r.items);
        setValue("");
        setMsg({ ok: true, text: t("alertCreated", { price: fmt.format(p) }) });
      } else setMsg({ ok: false, text: t(`alertErr.${r.error}`) });
    });
  const remove = (id: number) =>
    start(async () => {
      const r = await deletePriceAlertAction(id);
      if (r.ok) onChange(r.items);
    });
  const typed = Number(value.replace(/\s/g, "").replace(",", "."));

  return (
    <section className="rounded-2xl border border-amber-300/25 bg-brand-surface/90 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200">🎯 {t("alertTitle")}</h3>
        <p className="text-[11px] text-brand-ink-dim">{t("alertNote")}</p>
      </div>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed > 0) create(typed);
        }}
      >
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={fmt.format(price)}
          aria-label={t("alertPrice")}
          className="w-36 rounded-xl border border-brand-hairline bg-brand-bg px-3 py-2 font-mono text-sm text-brand-ink outline-none focus:border-amber-300"
        />
        <button type="submit" disabled={pending || !(typed > 0)} className="rounded-full bg-amber-300 px-4 py-2 text-sm font-bold text-brand-bg disabled:opacity-50">
          {t("alertCreate")}
        </button>
        {levels.map((l) => (
          <button
            key={`${l.label}-${l.v}`}
            type="button"
            disabled={pending}
            onClick={() => create(l.v)}
            className="rounded-full border border-brand-hairline px-3 py-1.5 text-xs text-brand-ink-dim hover:border-amber-300/60 hover:text-brand-ink"
          >
            {l.label} <span className="font-mono">{fmt.format(l.v)}</span>
          </button>
        ))}
      </form>
      {msg && <p className={`mt-2 text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
      {(active.length > 0 || hit.length > 0) && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {active.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-full bg-amber-300/10 py-1 pl-3 pr-1 text-xs text-amber-100">
              {a.direction === "above" ? "▲" : "▼"} <span className="font-mono font-semibold">{fmt.format(a.price)}</span>
              <button type="button" onClick={() => remove(a.id)} aria-label={t("alertDelete")} className="rounded-full px-1.5 text-brand-ink-dim hover:bg-brand-bg hover:text-red-300">
                ✕
              </button>
            </li>
          ))}
          {hit.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-full bg-brand-accent/10 py-1 pl-3 pr-1 text-xs text-brand-accent">
              ✓ <span className="font-mono font-semibold">{fmt.format(a.price)}</span> {t("alertDone")}
              <button type="button" onClick={() => remove(a.id)} aria-label={t("alertDelete")} className="rounded-full px-1.5 text-brand-ink-dim hover:bg-brand-bg hover:text-red-300">
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
