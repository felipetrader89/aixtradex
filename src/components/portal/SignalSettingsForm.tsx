"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveSignalSettingsAction } from "@/app/actions/signals";

// Gerenciamento do Ai X Connector por conta MT4: quais alvos pegar, stop na entrada depois do TP1, risco, mercados e limites.
type S = {
  login: string;
  active: boolean;
  mode: string;
  breakEven: boolean;
  riskPct: number;
  fixedLot: number;
  markets: string[];
  maxOpen: number;
  maxDelayMin: number;
  newsFilter: boolean;
  newsMedium: boolean;
  newsBefore: number;
  newsAfter: number;
  trail: boolean;
  trailMode: string;
  online?: boolean;
};
const MODES = ["tp1", "tp2", "tp3", "tp4", "tp5", "split12", "split123", "split1234", "split12345"] as const;
const NEWS_MIN = [15, 30, 60];
const MARKETS = ["forex", "metals", "indices", "crypto", "stocks", "energy"] as const;
const RISKS = [0.25, 0.5, 1, 1.5, 2, 3];
const LOTS = [0.01, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1];
const DEF: Omit<S, "login"> = {
  active: true,
  mode: "split123",
  breakEven: true,
  riskPct: 1,
  fixedLot: 0,
  markets: [...MARKETS],
  maxOpen: 5,
  maxDelayMin: 10,
  newsFilter: true,
  newsMedium: false,
  newsBefore: 30,
  newsAfter: 30,
  trail: true,
  trailMode: "half",
};
const field = "w-full rounded-xl border border-brand-hairline bg-brand-surface-2 px-3 py-2 text-sm text-brand-ink";

export function SignalSettingsForm({ accounts, initialLogin, saved }: { accounts: string[]; initialLogin: string; saved: S[] }) {
  const t = useTranslations("Portal.signals");
  const [all, setAll] = useState(saved);
  const [login, setLogin] = useState(initialLogin);
  const cur = all.find((x) => x.login === login);
  const [v, setV] = useState<Omit<S, "login">>(cur ?? DEF);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<S>) => {
    setV((o) => ({ ...o, ...patch }));
    setMsg(null);
  };
  const lotMode = v.riskPct > 0 ? "risk" : "lot";

  function save() {
    start(async () => {
      const r = await saveSignalSettingsAction(login, { ...v, maxOpen: Number(v.maxOpen), maxDelayMin: Number(v.maxDelayMin) });
      if (r.ok) {
        setAll((a) => [...a.filter((x) => x.login !== login), { ...v, login, online: cur?.online }]);
        setMsg({ ok: true, text: t("saved") });
      } else setMsg({ ok: false, text: t(r.error === "invalid" ? "invalid" : "error") });
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-brand-ink-dim">
          {t("account")}
          <select
            value={login}
            onChange={(e) => {
              setLogin(e.target.value);
              setV(all.find((x) => x.login === e.target.value) ?? DEF);
              setMsg(null);
            }}
            className={`${field} font-mono`}
          >
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
                {all.some((x) => x.login === a && x.active) ? " ✓" : ""}
              </option>
            ))}
          </select>
        </label>
        {cur?.online ? <span className="text-xs font-semibold text-brand-accent">● {t("online")}</span> : cur ? <span className="text-xs text-amber-200">○ {t("offline")}</span> : null}
        <label className="flex items-center gap-2 text-sm font-semibold text-brand-ink">
          <input type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} className="h-4 w-4 accent-[var(--color-brand-accent)]" />
          {t("activeLabel")}
        </label>
      </div>

      <div>
        <p className="text-xs font-semibold text-brand-ink">{t("modeLabel")}</p>
        <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((mo) => (
            <button
              key={mo}
              type="button"
              onClick={() => set({ mode: mo })}
              aria-pressed={v.mode === mo}
              className={`rounded-xl border px-3 py-2 text-left text-xs ${v.mode === mo ? "border-brand-accent bg-brand-accent/15 text-brand-ink" : "border-brand-hairline text-brand-ink-dim"}`}
            >
              <span className="block font-semibold">{t(`mode_${mo}`)}</span>
              <span className="block text-[11px] text-brand-ink-dim">{t(`modeHint_${mo}`)}</span>
            </button>
          ))}
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs text-brand-ink">
          <input type="checkbox" checked={v.breakEven} onChange={(e) => set({ breakEven: e.target.checked })} className="h-4 w-4" />
          {t("beLabel")}
        </label>
      </div>

      {/* Proteções (2026-12-02): escada do stop pelos alvos e filtro de notícia */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-brand-hairline p-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-brand-ink">
            <input type="checkbox" checked={v.trail} onChange={(e) => set({ trail: e.target.checked })} className="h-4 w-4" />
            {t("trailLabel")}
          </label>
          <p className="mt-1 text-[11px] leading-relaxed text-brand-ink-dim">{t("trailHint")}</p>
          {v.trail && (
            <div className="mt-2 grid gap-1.5">
              {(["half", "full"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => set({ trailMode: m })}
                  aria-pressed={v.trailMode === m}
                  className={`rounded-xl border px-3 py-2 text-left text-xs ${v.trailMode === m ? "border-brand-accent bg-brand-accent/15 text-brand-ink" : "border-brand-hairline text-brand-ink-dim"}`}
                >
                  <span className="block font-semibold">{t(`trail_${m}`)}</span>
                  <span className="block text-[11px] text-brand-ink-dim">{t(`trailEx_${m}`)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-xl border border-brand-hairline p-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-brand-ink">
            <input type="checkbox" checked={v.newsFilter} onChange={(e) => set({ newsFilter: e.target.checked })} className="h-4 w-4" />
            {t("newsLabel")}
          </label>
          <p className="mt-1 text-[11px] leading-relaxed text-brand-ink-dim">{t("newsHint")}</p>
          {v.newsFilter && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-brand-ink-dim">
                {t("newsBefore")}
                <select value={v.newsBefore} onChange={(e) => set({ newsBefore: Number(e.target.value) })} className={field}>
                  {NEWS_MIN.map((x) => (
                    <option key={x} value={x}>
                      {x} min
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-brand-ink-dim">
                {t("newsAfter")}
                <select value={v.newsAfter} onChange={(e) => set({ newsAfter: Number(e.target.value) })} className={field}>
                  {NEWS_MIN.map((x) => (
                    <option key={x} value={x}>
                      {x} min
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 flex items-center gap-2 text-[11px] text-brand-ink">
                <input type="checkbox" checked={v.newsMedium} onChange={(e) => set({ newsMedium: e.target.checked })} className="h-4 w-4" />
                {t("newsMedium")}
              </label>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-brand-ink-dim">
          {t("sizeLabel")}
          <select
            value={lotMode === "risk" ? `r${v.riskPct}` : `l${v.fixedLot}`}
            onChange={(e) => {
              const x = e.target.value;
              if (x.startsWith("r")) set({ riskPct: Number(x.slice(1)), fixedLot: 0 });
              else set({ fixedLot: Number(x.slice(1)), riskPct: 0 });
            }}
            className={field}
          >
            <optgroup label={t("byRisk")}>
              {RISKS.map((r) => (
                <option key={`r${r}`} value={`r${r}`}>
                  {t("riskOpt", { n: String(r).replace(".", ",") })}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("byLot")}>
              {LOTS.map((l) => (
                <option key={`l${l}`} value={`l${l}`}>
                  {t("lotOpt", { n: String(l).replace(".", ",") })}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-brand-ink-dim">
            {t("maxOpen")}
            <select value={v.maxOpen} onChange={(e) => set({ maxOpen: Number(e.target.value) })} className={field}>
              {[1, 2, 3, 5, 8, 10, 15, 20].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-brand-ink-dim">
            {t("maxDelay")}
            <select value={v.maxDelayMin} onChange={(e) => set({ maxDelayMin: Number(e.target.value) })} className={field}>
              {[5, 10, 15, 30].map((x) => (
                <option key={x} value={x}>
                  {x} min
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-brand-ink">{t("marketsLabel")}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {MARKETS.map((mk) => {
            const on = v.markets.includes(mk);
            return (
              <button
                key={mk}
                type="button"
                aria-pressed={on}
                onClick={() => set({ markets: on ? v.markets.filter((x) => x !== mk) : [...v.markets, mk] })}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}
              >
                {t(`mk_${mk}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending || !v.markets.length} onClick={save} className="rounded-full bg-brand-accent px-6 py-2.5 text-sm font-bold text-brand-bg disabled:opacity-50">
          {pending ? t("saving") : t("save")}
        </button>
        {msg && <p className={`text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
      </div>
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("settingsNote")}</p>
    </div>
  );
}
