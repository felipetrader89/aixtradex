"use client";

import { isTestMarket, CONNECTOR_TEST_METHODS } from "@/lib/signal-options";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveSignalSettingsAction } from "@/app/actions/signals";
import { ICON_MARKET, TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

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
  maxRiskPct: number;
  currencyGuard: boolean;
  dailyLossPct: number;
  dailyGoalPct: number;
  cbLosses: number;
  cbMinutes: number;
  maxSpreadPct: number;
  weekendClose: boolean;
  avoidRollover: boolean;
  maxHoldHours: number;
  partialPct: number;
  methods?: string[];
  symbols?: string[];
  online?: boolean;
};
// 2026-12-05: métodos do motor que o cliente pode escolher seguir (vazio = todos)
const METHODS = ["turtle", "pdhl", "fimathe", "impulse", "open", "sweep"] as const;
const METHOD_ICON: Record<string, string> = { fimathe: "📐", impulse: "⚡", turtle: "🐢", open: "🔔", sweep: "🧹", retest: "↩️", pdhl: "🥇" };
const MODES = ["tp1", "tp2", "tp3", "tp4", "tp5", "split12", "split123", "split1234", "split12345", "partial3", "partial5"] as const;
// proteções extras (0 = desligado) - mesmas listas que o servidor aceita
const PCT = [0, 1, 2, 3, 5, 8, 10];
const CB_N = [0, 2, 3, 4, 5];
const CB_M = [30, 60, 120, 240, 1440];
const SPREAD = [0, 10, 15, 20, 30];
const HOLD = [0, 4, 8, 12, 24, 48];
const PARTIAL = [25, 50, 75];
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
  maxRiskPct: 3,
  currencyGuard: true,
  dailyLossPct: 3,
  dailyGoalPct: 0,
  cbLosses: 3,
  cbMinutes: 120,
  maxSpreadPct: 15,
  weekendClose: true,
  avoidRollover: true,
  maxHoldHours: 12,
  partialPct: 50,
};
const field = "w-full rounded-xl border border-brand-hairline bg-brand-surface-2 px-3 py-2 text-sm text-brand-ink";

export function SignalSettingsForm({
  accounts,
  initialLogin,
  saved,
  defaults,
  symbolOptions = [],
}: {
  accounts: string[];
  initialLogin: string;
  saved: S[];
  /** 2026-12-05: ativos que a sala já deu (últimos 30 dias), com o mercado de cada um */
  symbolOptions?: { symbol: string; market: string }[];
  /** 2026-12-03: padrões do admin (Configurações → Ai X Signals); conta sem configuração abre com eles */
  defaults?: Omit<S, "login" | "online">;
}) {
  const t = useTranslations("Portal.signals");
  const base: Omit<S, "login"> = defaults ?? DEF;
  const [all, setAll] = useState(saved);
  const [login, setLogin] = useState(initialLogin);
  const cur = all.find((x) => x.login === login);
  const [v, setV] = useState<Omit<S, "login">>(cur ?? base);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<"mgmt" | "prot" | "markets">("mgmt");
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
              setV(all.find((x) => x.login === e.target.value) ?? base);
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

      {/* 2026-12-03 (Alesson): abas - no celular a página ficava comprida demais */}
      <div className="grid grid-cols-3 gap-1.5" role="tablist">
        {(["mgmt", "prot", "markets"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={tileClass(tab === k)}
          >
            <TileBody icon={{ mgmt: "🎯", prot: "🛡️", markets: "🌐" }[k]} label={t(`tab_${k}`)} />
          </button>
        ))}
      </div>

      {tab === "mgmt" && (
        <>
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
        {v.mode.startsWith("partial") && (
          <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-brand-ink">
            {t("partialLabel")}
            <select value={v.partialPct} onChange={(e) => set({ partialPct: Number(e.target.value) })} className={`${field} !w-auto`}>
              {PARTIAL.map((x) => (
                <option key={x} value={x}>
                  {x}%
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="mt-2 flex items-center gap-2 text-xs text-brand-ink">
          <input type="checkbox" checked={v.breakEven} onChange={(e) => set({ breakEven: e.target.checked })} className="h-4 w-4" />
          {t("beLabel")}
        </label>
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

        </>
      )}
      {tab === "prot" && (
        <>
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
              {(["be2", "full", "half"] as const).map((m) => (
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

      {/* Mais proteções (2026-12-02): todas ligadas por padrão; 0 / desligado é escolha do cliente */}
      <div className="rounded-xl border border-brand-hairline p-3">
        <p className="text-xs font-semibold text-brand-ink">{t("protTitle")}</p>
        <p className="mt-0.5 text-[11px] text-brand-ink-dim">{t("protHint")}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["maxRiskPct", PCT, "%"],
              ["dailyLossPct", PCT, "%"],
              ["dailyGoalPct", PCT, "%"],
              ["cbLosses", CB_N, ""],
              ["cbMinutes", CB_M, " min"],
              ["maxSpreadPct", SPREAD, "%"],
              ["maxHoldHours", HOLD, " h"],
            ] as const
          ).map(([k, list, unit]) => (
            <label key={k} className="flex flex-col gap-1 text-[11px] text-brand-ink-dim">
              {t(`p_${k}`)}
              <select value={v[k]} onChange={(e) => set({ [k]: Number(e.target.value) } as Partial<S>)} className={field}>
                {list.map((x) => (
                  <option key={x} value={x}>
                    {x === 0 ? t("off") : `${String(x).replace(".", ",")}${unit}`}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="mt-2 grid gap-1.5">
          {(["currencyGuard", "weekendClose", "avoidRollover"] as const).map((k) => (
            <label key={k} className="flex items-start gap-2 text-[11px] text-brand-ink">
              <input type="checkbox" checked={v[k]} onChange={(e) => set({ [k]: e.target.checked } as Partial<S>)} className="mt-0.5 h-4 w-4" />
              <span>{t(`p_${k}`)}</span>
            </label>
          ))}
        </div>
      </div>

        </>
      )}
      {tab === "markets" && (
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-semibold text-brand-ink">{t("marketsLabel")}</p>
          <div className={`mt-1.5 ${tileGrid(6, 3)}`}>
            {MARKETS.map((mk) => {
              const on = v.markets.includes(mk);
              return (
                <button key={mk} type="button" aria-pressed={on} onClick={() => set({ markets: on ? v.markets.filter((x) => x !== mk) : [...v.markets, mk] })} className={tileClass(on, "accent", true)}>
                  <TileBody icon={ICON_MARKET[mk]} label={t(`mk_${mk}`)} sub={isTestMarket(mk) ? t("testBadge") : undefined} />
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-amber-200/90">{t("testMarketsNote")}</p>
        </div>

        {/* 2026-12-05: quais métodos seguir (vazio = todos) */}
        <div>
          <p className="text-xs font-semibold text-brand-ink">{t("methodsLabel")}</p>
          <p className="text-[11px] text-brand-ink-dim">{t("methodsHint")}</p>
          <div className={`mt-1.5 ${tileGrid(6, 3)}`}>
            <button type="button" aria-pressed={!v.methods?.length} onClick={() => set({ methods: [] })} className={tileClass(!v.methods?.length, "sky", true)}>
              <TileBody icon="🌐" label={t("allMethods")} />
            </button>
            {METHODS.map((m) => {
              const on = Boolean(v.methods?.includes(m));
              return (
                <button key={m} type="button" aria-pressed={on} onClick={() => set({ methods: on ? (v.methods ?? []).filter((x) => x !== m) : [...(v.methods ?? []), m] })} className={tileClass(on, "sky", true)}>
                  <TileBody icon={METHOD_ICON[m]} label={t(`me_${m}`)} sub={CONNECTOR_TEST_METHODS.includes(m) ? t("testBadge") : undefined} />
                </button>
              );
            })}
          </div>
        </div>

        {/* 2026-12-05: quais ativos seguir (vazio = todos / automático) */}
        <div>
          <p className="text-xs font-semibold text-brand-ink">{t("symbolsLabel")}</p>
          <p className="text-[11px] text-brand-ink-dim">{t("symbolsHint")}</p>
          <div className={`mt-1.5 ${tileGrid(6, 3)}`}>
            <button type="button" aria-pressed={!v.symbols?.length} onClick={() => set({ symbols: [] })} className={tileClass(!v.symbols?.length, "sky", true)}>
              <TileBody icon="🤖" label={t("allSymbols")} />
            </button>
            {symbolOptions
              .filter((o) => v.markets.includes(o.market))
              .map((o) => {
                const on = Boolean(v.symbols?.includes(o.symbol));
                return (
                  <button key={o.symbol} type="button" aria-pressed={on} onClick={() => set({ symbols: on ? (v.symbols ?? []).filter((x) => x !== o.symbol) : [...(v.symbols ?? []), o.symbol] })} className={tileClass(on, "sky", true)}>
                    <TileBody icon={ICON_MARKET[o.market] ?? "•"} label={o.symbol} />
                  </button>
                );
              })}
          </div>
        </div>
      </div>
      )}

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
