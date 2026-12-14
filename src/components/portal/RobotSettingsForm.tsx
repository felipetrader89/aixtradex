"use client";

import NextLink from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { refreshBrokerSymbolsAction, saveRobotSettingsAction } from "@/app/actions/robot";
import { loadStrategyPairsAction } from "@/app/actions/strategies";
import { ENGINES, engText, engineDef, engineDefaults } from "@/lib/engines";
import { StrategyPanel } from "@/components/portal/StrategyPanel";
import type { StrategyItem } from "@/app/actions/strategies";
import {
  ADX_LEVELS,
  MAX_POSITIONS,
  NEWS_MINUTES,
  PCT_OPTIONS,
  RISK_PROFILES,
  PROFILE_LIMITS,
  RSI_PERIODS,
  RSI_TIMEFRAMES,
  ASSET_CATEGORIES,
  MAX_SYMBOLS,
  OTHER_ASSETS,
  isStandardSymbol,
  symbolLabel,
  type AssetCategory,
  DD_OPTIONS,
  ADX_PERIODS,
  ATR_BARS,
  ATR_MAX_RATIOS,
  ATR_MIN_RATIOS,
  ATR_PERIODS,
  AUTO_PIPS,
  MESA_LEVELS,
  MIN_RR_OPTIONS,
  FIXED_LOTS,
  EXIT_UNITS,
  EXIT_VALUE_MAX,
  HTF_RSI_LEVELS,
  LOT_PER_OPTIONS,
  V794_UNITS,
  type ExitUnit,
  FILTER_TFS,
  TIMEFRAMES,
  paramDef,
  tfLabel,
  hasValue,
  policyMax,
  type PairParams,
  type ParamKey,
  type PolicyValue,
  type RiskProfile,
  type RobotConfig,
  type RobotPolicy,
  SLOT_KEYS,
  slotOffsetOfKey,
  type SlotKey,
  CB_LOSSES,
  CB_MINUTES,
} from "@/lib/robot-options";

export type RobotFormValues = Omit<RobotConfig, "updatedAt">;
// v7.1: ativos da corretora que o robô listou (k = nome no portal, d = descrição, c = categoria, p = 1 pip em preço).
export type BrokerCatalog = { company: string | null; updatedAt: string; items: { k: string; d: string; c: AssetCategory; p: number }[] };

const field =
  "w-full rounded-xl border border-brand-hairline bg-brand-surface-2 px-3 py-2 text-sm text-brand-ink focus:border-brand-accent focus:outline-none";
const card = "panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5";
const h2 = "text-xs font-semibold uppercase tracking-wide text-brand-accent";

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-brand-accent" : "bg-brand-surface-2 ring-1 ring-brand-hairline"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5">
        <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
      </div>
      <div>
        <span className="block text-sm font-semibold text-brand-ink">{label}</span>
        {hint && <span className="block text-xs text-brand-ink-dim">{hint}</span>}
      </div>
    </div>
  );
}

// group = conteúdo é um grupo de botões (não um campo): vira <div role="group"> pra cada botão manter o próprio nome.
function Field({ label, children, hint, group }: { label: string; children: React.ReactNode; hint?: string; group?: boolean }) {
  const inner = (
    <>
      <span className="text-sm font-semibold text-brand-ink">{label}</span>
      {children}
      {hint && <span className="text-xs text-brand-ink-dim">{hint}</span>}
    </>
  );
  return group ? (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      {inner}
    </div>
  ) : (
    <label className="flex flex-col gap-1.5">{inner}</label>
  );
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
              on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim hover:text-brand-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// v7: valor em pips (ou velas). Vazio/"Automático" = 0 quando o parâmetro aceita automático.
function NumberField({
  value,
  onChange,
  min,
  max,
  auto,
  autoLabel,
  unit,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  auto?: boolean;
  autoLabel: string;
  unit: string;
  label: string;
}) {
  const [text, setText] = useState(value === 0 && auto ? "" : String(value));
  const isAuto = !!auto && value === 0;
  return (
    <div className="flex items-center gap-2">
      {auto && (
        <button
          type="button"
          aria-pressed={isAuto}
          onClick={() => {
            if (isAuto) {
              const v = Math.min(max, Math.max(min, Number(text) || min));
              setText(String(v));
              onChange(v);
            } else {
              setText("");
              onChange(0);
            }
          }}
          className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            isAuto ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim hover:text-brand-ink"
          }`}
        >
          {autoLabel}
        </button>
      )}
      {!isAuto && (
        <input
          type="number"
          inputMode="numeric"
          aria-label={label}
          min={min}
          max={max}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value);
            if (e.target.value !== "" && Number.isFinite(v)) onChange(Math.min(max, Math.max(min, Math.round(v))));
          }}
          onBlur={() => setText(String(value))}
          className={`${field} w-28`}
        />
      )}
      <span className="text-xs text-brand-ink-dim">{unit}</span>
    </div>
  );
}

// v7.8: valor em dinheiro da conta ou % do saldo (até 2 casas). Vazio/"Automático" = 0.
function ValueField({
  value,
  onChange,
  max,
  autoLabel,
  unit,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  max: number;
  autoLabel: string;
  unit: string;
  label: string;
}) {
  const [text, setText] = useState(value === 0 ? "" : String(value));
  const isAuto = value === 0;
  const fit = (v: number) => Math.min(max, Math.max(0.01, Math.round(v * 100) / 100));
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={isAuto}
        onClick={() => {
          if (isAuto) {
            const v = fit(Number(text) || 1);
            setText(String(v));
            onChange(v);
          } else {
            setText("");
            onChange(0);
          }
        }}
        className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
          isAuto ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim hover:text-brand-ink"
        }`}
      >
        {autoLabel}
      </button>
      {!isAuto && (
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          min={0.01}
          max={max}
          step={0.01}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value);
            if (e.target.value !== "" && Number.isFinite(v) && v > 0) onChange(fit(v));
          }}
          onBlur={() => setText(String(value))}
          className={`${field} w-28`}
        />
      )}
      <span className="text-xs text-brand-ink-dim">{unit}</span>
    </div>
  );
}

function TfChips({ value, options, onChange, minOne }: { value: number[]; options: number[]; onChange: (v: number[]) => void; minOne?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((tf) => {
        const on = value.includes(tf);
        return (
          <button
            key={tf}
            type="button"
            aria-pressed={on}
            onClick={() => {
              if (on && minOne && value.length === 1) return;
              onChange(on ? value.filter((x) => x !== tf) : options.filter((x) => x === tf || value.includes(x)));
            }}
            className={`min-w-12 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
              on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim"
            }`}
          >
            {tfLabel(tf)}
          </button>
        );
      })}
    </div>
  );
}

// v7.1: ativos da corretora (o robô manda a lista) separados como na corretora: Forex, Metais, Cripto, Índices...
function BrokerAssets({
  login,
  broker,
  enabled,
  onToggle,
}: {
  login: string;
  broker: BrokerCatalog | null;
  enabled: string[];
  onToggle: (k: string, on: boolean) => void;
}) {
  const t = useTranslations("Portal.robot");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const counts = useMemo(() => {
    const m = new Map<AssetCategory, number>();
    for (const i of broker?.items ?? []) m.set(i.c, (m.get(i.c) ?? 0) + 1);
    return m;
  }, [broker]);
  const cats = ASSET_CATEGORIES.filter((c) => counts.get(c));
  const [cat, setCat] = useState<AssetCategory | "on">(cats[0] ?? "forex");
  const [refresh, setRefresh] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const query = q.trim().toUpperCase();
  const list = (broker?.items ?? []).filter((i) =>
    query ? i.k.toUpperCase().includes(query) || i.d.toUpperCase().includes(query) : cat === "on" ? enabled.includes(i.k) : i.c === cat
  );
  const LIMIT = 120;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="mt-4 rounded-xl border border-brand-hairline bg-brand-surface-2/40">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span>
          <span className="block text-sm font-semibold text-brand-ink">{t("brokerTitle")}</span>
          <span className="block text-xs text-brand-ink-dim">
            {broker ? t("brokerCount", { n: broker.items.length, broker: broker.company ?? "-" }) : t("brokerNone")}
          </span>
        </span>
        <span className="text-brand-accent" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-brand-hairline p-4">
          {!broker ? (
            <p className="text-sm text-brand-ink-dim">{t("brokerNoneHint")}</p>
          ) : (
            <>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("brokerSearch")}
                aria-label={t("brokerSearch")}
                className={field}
              />
              {!query && (
                <div className="flex flex-wrap gap-1.5">
                  {[...cats, "on" as const].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={cat === c}
                      onClick={() => setCat(c)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        cat === c ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"
                      }`}
                    >
                      {c === "on" ? `${t("brokerOn")} (${enabled.length})` : `${t(`cats.${c}`)} (${counts.get(c)})`}
                    </button>
                  ))}
                </div>
              )}
              <ul className="grid max-h-[420px] gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {list.slice(0, LIMIT).map((i) => {
                  const on = enabled.includes(i.k);
                  return (
                    <li key={i.k} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${on ? "border-brand-accent/50 bg-brand-accent/10" : "border-brand-hairline"}`}>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm font-bold ${on ? "text-brand-accent" : "text-brand-ink"}`}>{symbolLabel(i.k)}</span>
                        <span className="block truncate text-[11px] text-brand-ink-dim">{i.d || "-"}</span>
                      </span>
                      <Switch checked={on} onChange={(x) => onToggle(i.k, x)} label={`${t("tradeThis")} ${i.k}`} />
                    </li>
                  );
                })}
              </ul>
              {list.length > LIMIT && <p className="text-xs text-brand-ink-dim">{t("brokerMore", { n: LIMIT, total: list.length })}</p>}
              {!list.length && <p className="text-xs text-brand-ink-dim">{t("brokerEmpty")}</p>}
              <div className="flex flex-wrap items-center gap-3 text-xs text-brand-ink-dim">
                <span>{t("brokerUpdated", { date: date.format(new Date(broker.updatedAt)) })}</span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await refreshBrokerSymbolsAction(login);
                      setRefresh(r.ok ? t("brokerRefreshSent") : t("errors.denied"));
                    })
                  }
                  className="font-semibold text-brand-accent hover:underline disabled:opacity-50"
                >
                  {t("brokerRefresh")}
                </button>
                {refresh && <span role="status">{refresh}</span>}
              </div>
              <p className="text-xs text-brand-ink-dim">{t("brokerHint")}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function RobotSettingsForm({
  login,
  initial,
  symbols: allSymbols,
  policy,
  defaultPair,
  allowCustom,
  broker,
  strategies = [],
  v794 = false,
  version = null,
  slotStats = {},
  slotsEnabled = true,
  currency = "USD",
  initialTab = "1",
  maxSlots = 3,
  newsHref,
  newsOn = null,
  bankTemplates = {},
}: {
  bankTemplates?: Record<string, Record<string, PairParams>>; // aba ("1".."10") -> receita do Ai X Estratégias por ativo
  login: string;
  initial: RobotFormValues;
  broker: BrokerCatalog | null;
  symbols: string[];
  policy: RobotPolicy | null; // null = admin (vê e escolhe tudo)
  defaultPair: PairParams;
  allowCustom: boolean;
  strategies?: StrategyItem[];
  v794?: boolean; // robô da conta é v7.9.4+ (entende lote pelo saldo, RSI do tempo maior e valor por 0,01)
  version?: string | null; // hora da última gravação quando a página abriu (null = nunca salva)
  slotStats?: Record<string, { n: number; w: number; net: number }>; // "0" = estratégia 1, "1" = 2, "2" = 3, "9" = notícias
  slotsEnabled?: boolean; // robô da conta é v7.9.6+ (roda até 3 estratégias)
  currency?: string;
  initialTab?: string; // 2026-12-05: o "Ajustar" de cada estratégia abre na aba dela
  maxSlots?: number; // 2026-12-05 (adicionais): quantas estratégias esta conta pode usar (licença + robô v7.9.12)
  newsHref?: string; // aba "Notícias" = tela própria da estratégia de notícias
  newsOn?: boolean | null; // null = nunca salva pelo portal
}) {
  const t = useTranslations("Portal.robot");
  const locale = useLocale();
  const [v, setV] = useState<RobotFormValues>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const tab0: "1" | SlotKey = initialTab && initialTab !== "1" && initial.slots?.[initialTab as SlotKey] ? (initialTab as SlotKey) : "1";
  const [editing, setEditing] = useState<string>((tab0 === "1" ? initial.symbols[0] : initial.slots?.[tab0]?.symbols[0]) ?? initial.symbols[0] ?? allSymbols[0]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [ver, setVer] = useState<string | null>(version);
  const [stale, setStale] = useState(false);
  const dirty = JSON.stringify(v) !== saved;
  // 2026-12-01: até 3 estratégias na conta, cada uma com os seus pares e ajustes. A aba escolhida é a que a tela mostra;
  // o resto da conta (horário, dias, notícias, rebaixamento, metas do dia) é um só e fica na Estratégia 1.
  const [active, setActive] = useState<"1" | SlotKey>(tab0);
  const slotKey = active === "1" ? null : active;
  const slot = slotKey ? v.slots?.[slotKey] : undefined;
  const curSymbols = slotKey ? (slot?.symbols ?? []) : v.symbols;
  const curPairs = slotKey ? (slot?.pairs ?? {}) : v.pairs;
  const [savedPick, setSavedPick] = useState("");

  // Permissões do admin: o que aparece e quais opções o cliente pode escolher.
  const show = (k: ParamKey) => !policy || policy[k].show;
  const allowed = <T extends PolicyValue>(k: ParamKey, list: readonly T[]): T[] =>
    policy ? list.filter((o) => hasValue(policy[k].allow, o)) : [...list];
  const locked = (k: ParamKey) => !!policy && policy[k].allow.length < 2; // só uma opção liberada: aparece, mas não muda
  const anyShown = (...keys: ParamKey[]) => keys.some(show);
  // Faixa que o admin liberou (pips, velas).
  const lim = (k: ParamKey) => {
    const r = paramDef(k).range!;
    return policy ? { min: Number(policy[k].allow[0]), max: Number(policy[k].allow[1]), auto: r.auto } : { min: r.min, max: r.max, auto: r.auto };
  };
  // os 8 de sempre (os que o admin liberou) + os outros ativos da corretora que a conta ligou
  const otherOk = show("symbols") && (!policy || hasValue(policy.symbols.allow, OTHER_ASSETS));
  const symbols = [
    ...new Set([
      ...(show("symbols") ? allSymbols.filter((s) => allowed("symbols", allSymbols).includes(s) || initial.symbols.includes(s)) : initial.symbols),
      ...initial.symbols.filter((s) => !isStandardSymbol(s)),
      ...curSymbols.filter((s) => !isStandardSymbol(s)),
    ]),
  ];
  const brokerItem = (k: string) => broker?.items.find((i) => i.k === k);

  const set = <K extends keyof RobotFormValues>(k: K, value: RobotFormValues[K]) => {
    setV((old) => ({ ...old, [k]: value }));
    setStatus(null);
  };
  // muda os pares/ajustes da estratégia da aba (1 = a configuração de sempre; 2 e 3 = v.slots)
  const updateCur = (fn: (cur: { symbols: string[]; pairs: Record<string, PairParams> }) => { symbols: string[]; pairs: Record<string, PairParams> }) => {
    setV((old) => {
      if (!slotKey) {
        const next = fn({ symbols: old.symbols, pairs: old.pairs });
        return { ...old, symbols: next.symbols, pairs: next.pairs };
      }
      const sl = old.slots?.[slotKey];
      if (!sl) return old;
      const next = fn({ symbols: sl.symbols, pairs: sl.pairs });
      return { ...old, slots: { ...old.slots, [slotKey]: { ...sl, symbols: next.symbols, pairs: next.pairs } } };
    });
    setStatus(null);
  };
  const newPair = () => ({ ...defaultPair, zoneTfs: [...defaultPair.zoneTfs], zoneLines: [...defaultPair.zoneLines] });
  // 2026-12-10 (Alesson): par NOVO na aba = receita da estratégia da aba (não o padrão genérico, nem os ajustes de outra estratégia).
  // Estratégia do Ai X Estratégias -> os ajustes dela pra esse ativo + o tamanho da posição e a meta/limite dos outros pares da aba.
  // Estratégia própria -> copia um par da mesma aba (saídas em pips só valem entre ativos parecidos: ouro x resto volta ao padrão).
  const PIP_KEYS = ["beTrigger", "beOffset", "trailStart", "trailDistance", "trailStep", "profitPips", "lossPips"] as const;
  const pairForTab = (sym: string, cur: { symbols: string[]; pairs: Record<string, PairParams> }): PairParams => {
    const refSym = cur.symbols.find((x) => cur.pairs[x]);
    const ref = refSym ? cur.pairs[refSym] : undefined;
    const sizing = ref ? { riskProfile: ref.riskProfile, riskPct: ref.riskPct, fixedLot: ref.fixedLot, lotPer: ref.lotPer, goalPct: ref.goalPct, lossPct: ref.lossPct } : {};
    const tpl = bankTemplates[active]?.[sym];
    if (tpl) return { ...tpl, zoneTfs: [...tpl.zoneTfs], zoneLines: [...tpl.zoneLines], ...sizing };
    if (!ref || !refSym) return newPair();
    const copy: PairParams = { ...ref, zoneTfs: [...ref.zoneTfs], zoneLines: [...ref.zoneLines] };
    if ((refSym === "XAUUSD") !== (sym === "XAUUSD")) for (const k of PIP_KEYS) (copy as Record<string, unknown>)[k] = defaultPair[k];
    return copy;
  };
  const setPair = (sym: string, patch: Partial<PairParams>) =>
    updateCur((c) => ({ symbols: c.symbols, pairs: { ...c.pairs, [sym]: { ...(c.pairs[sym] ?? pairForTab(sym, c)), ...patch } } }));
  const toggleSymbol = (s: string, on: boolean) => {
    if (on && !curSymbols.includes(s) && curSymbols.length >= MAX_SYMBOLS) {
      setStatus({ ok: false, text: t("maxSymbols", { n: MAX_SYMBOLS }) });
      return;
    }
    updateCur((c) => {
      const list = on ? [...new Set([...symbols, s])].filter((x) => x === s || c.symbols.includes(x)) : c.symbols.filter((x) => x !== s);
      const pairs = c.pairs[s] ? c.pairs : { ...c.pairs, [s]: pairForTab(s, c) };
      return { symbols: list, pairs };
    });
  };
  // aba: liga/desliga a estratégia 2 ou 3
  const startSlot = (k: SlotKey, from: "blank" | "copy") => {
    setV((old) => ({
      ...old,
      slots: {
        ...old.slots,
        [k]: {
          name: t("stratName", { n: k }),
          strategyId: null,
          symbols: [],
          pairs: from === "copy" ? Object.fromEntries(old.symbols.map((s) => [s, { ...old.pairs[s] }])) : {},
        },
      },
    }));
    setStatus(null);
  };
  const loadSaved = (k: SlotKey, id: number) =>
    start(async () => {
      const r = await loadStrategyPairsAction(login, id);
      if (!r.ok) {
        setStatus({ ok: false, text: t("stratLoadError") });
        return;
      }
      setV((old) => ({ ...old, slots: { ...old.slots, [k]: { name: r.name.slice(0, 40), strategyId: id, symbols: r.symbols, pairs: r.pairs } } }));
      setEditing(r.symbols[0]);
      setStatus({ ok: true, text: t("stratLoaded", { name: r.name }) });
    });
  const stopSlot = (k: SlotKey) => {
    if (!window.confirm(t("stratTurnOffConfirm", { n: k }))) return;
    setV((old) => {
      const next = { ...old.slots };
      delete next[k];
      return { ...old, slots: next };
    });
    setStatus(null);
  };
  const pickTab = (tab: "1" | SlotKey) => {
    setActive(tab);
    const list = tab === "1" ? v.symbols : (v.slots?.[tab]?.symbols ?? []);
    setEditing(list[0] ?? v.symbols[0] ?? allSymbols[0]);
  };
  // pares ligados em mais de uma estratégia (o robô v7.9.7 deixa só uma posição por par na conta)
  const strategyLists: Record<string, string[]> = { "1": v.symbols, ...Object.fromEntries(SLOT_KEYS.map((k) => [k, v.slots?.[k]?.symbols ?? []])) };
  const overlap = curSymbols.filter((s) => Object.entries(strategyLists).some(([k, list]) => k !== active && list.includes(s)));

  const pct = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });
  const pctLabel = (o: number) => (o === 0 ? t("off") : `${pct(o)}%`);
  const profileList: RiskProfile[] = [
    ...allowed("riskProfile", ["conservative", "moderate", "aggressive"] as RiskProfile[]),
    ...(allowCustom ? (["custom"] as RiskProfile[]) : []),
  ];
  // 2026-11-27: o perfil liga junto a meta e o limite do dia do par e desliga a recuperação (o que o admin liberar)
  const profilePatch = (pr: RiskProfile, value: number): Partial<PairParams> => {
    const patch: Partial<PairParams> = { riskProfile: pr, riskPct: value };
    if (pr === "custom") return patch;
    const lim = PROFILE_LIMITS[pr];
    if (allowed("goalPct", [lim.goal]).length) patch.goalPct = lim.goal;
    if (allowed("lossPct", [lim.loss]).length) patch.lossPct = lim.loss;
    if (allowed("recovery", [false]).length) patch.recovery = false;
    return patch;
  };
  const riskOf = (p: PairParams) => (p.riskProfile === "custom" ? p.riskPct : RISK_PROFILES[p.riskProfile]);
  const ddCap = policy ? policyMax(policy.ddPct) : 100;
  const ddOptions = useMemo(() => {
    const list: number[] = policy ? DD_OPTIONS.filter((o) => hasValue(policy.ddPct.allow, o)) : [...DD_OPTIONS];
    if (!list.includes(v.ddPct)) list.push(v.ddPct);
    return list.sort((a, b) => a - b);
  }, [policy, v.ddPct]);

  const p = curPairs[editing] ?? defaultPair;
  const editingOn = curSymbols.includes(editing);

  // v7.8: unidade das saídas (pips, valor ou % do saldo)
  const unitOptions = (k: "exitUnit" | "mgmtUnit") =>
    allowed(k, EXIT_UNITS)
      .filter((u) => v794 || !V794_UNITS.includes(u) || u === p[k])
      .map((u) => ({ value: u, label: t(u === "pips" ? "unitPips" : u === "money" ? "unitMoney" : u === "per001" ? "unitPer001" : "unitPct") }));
  const unitHint = (u: ExitUnit) => (u === "money" ? t("unitHintMoney") : u === "pct" ? t("unitHintPct") : undefined);
  type PipKey = "profitPips" | "lossPips" | "beTrigger" | "beOffset" | "trailStart" | "trailDistance" | "trailStep";
  type ValueKey = "profitValue" | "lossValue" | "beTriggerValue" | "beOffsetValue" | "trailStartValue" | "trailDistanceValue" | "trailStepValue";
  const exitField = (k: PipKey, vk: ValueKey, unit: ExitUnit, pipsHint: string, extra?: string) =>
    unit === "pips" ? (
      <Field label={t(k)} hint={pipsHint} group>
        <NumberField
          key={`${k}-${editing}`}
          value={p[k]}
          onChange={(x) => setPair(editing, { [k]: x } as Partial<PairParams>)}
          {...lim(k)}
          autoLabel={t("auto")}
          unit="pips"
          label={t(k)}
        />
      </Field>
    ) : (
      <Field
        label={t(k)}
        hint={[
          unit === "pct" ? t("valueHintPct", { max: pct(EXIT_VALUE_MAX.pct) }) : unit === "per001" ? t("valueHintPer001") : t("valueHintMoney", { max: pct(EXIT_VALUE_MAX.money) }),
          extra,
        ]
          .filter(Boolean)
          .join(" ")}
        group
      >
        <ValueField
          key={`${vk}-${unit}-${editing}`}
          value={p[vk] ?? 0}
          max={EXIT_VALUE_MAX[unit]}
          onChange={(x) => setPair(editing, { [vk]: x } as Partial<PairParams>)}
          autoLabel={t("auto")}
          unit={unit === "pct" ? "%" : unit === "per001" ? "$/0,01" : "$"}
          label={t(k)}
        />
      </Field>
    );

  function save() {
    const empty = SLOT_KEYS.find((k) => v.slots?.[k] && !v.slots[k]!.symbols.length);
    if (empty) {
      setActive(empty);
      setStatus({ ok: false, text: t("stratNeedPairs", { n: empty }) });
      return;
    }
    start(async () => {
      const result = await saveRobotSettingsAction(login, v, ver);
      if (result.ok) {
        setVer(result.version);
        setSaved(JSON.stringify(v));
        setStatus({ ok: true, text: t("saved") });
      } else {
        if (result.error === "stale") setStale(true);
        setStatus({ ok: false, text: t(`errors.${result.error}`) });
      }
    });
  }

  function copyToAll() {
    updateCur((c) => ({ symbols: c.symbols, pairs: { ...c.pairs, ...Object.fromEntries(symbols.map((s) => [s, { ...(c.pairs[editing] ?? newPair()) }])) } }));
    setStatus({ ok: true, text: t("copied", { pair: symbolLabel(editing) }) });
  }

  const nfMoney = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const statOf = (k: string) => {
    const st = slotStats[k];
    if (!st?.n) return t("stratNoTrades");
    return t("stratStat", { n: st.n, pct: Math.round((st.w / st.n) * 100), net: `${nfMoney.format(st.net)} ${currency}` });
  };
  const tabs: ("1" | SlotKey)[] = ["1", ...SLOT_KEYS.filter((k) => Number(k) <= maxSlots || Boolean(v.slots?.[k]))];

  return (
    <div className="flex flex-col gap-5">
      {/* ===== ABAS DAS ESTRATÉGIAS (2026-12-01) ===== */}
      <section className={card}>
        <h2 className={h2}>🧩 {t("stratTabs")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("stratTabsHint")}</p>
        <div role="tablist" className={`mt-3 grid gap-2 ${tabs.length > 3 ? "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" : newsHref ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
          {tabs.map((k) => {
            const on = k === "1" || Boolean(v.slots?.[k]);
            const count = k === "1" ? v.symbols.length : (v.slots?.[k]?.symbols.length ?? 0);
            const sel = active === k;
            const name = k === "1" ? v.name1 || t("stratName", { n: 1 }) : (v.slots?.[k]?.name ?? t("stratName", { n: k }));
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={sel}
                onClick={() => pickTab(k)}
                className={`min-w-0 rounded-xl border px-2.5 py-2.5 text-left transition sm:px-3 ${
                  sel ? "border-brand-accent bg-brand-accent/15 shadow-[0_0_14px_rgba(51,214,160,0.25)]" : on ? "border-brand-accent/40 bg-brand-surface-2" : "border-dashed border-brand-hairline bg-brand-bg/40"
                }`}
              >
                <span className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-1.5">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${on ? "bg-brand-accent text-brand-bg" : "bg-brand-surface-2 text-brand-ink-dim"}`}>{k}</span>
                  <span className={`line-clamp-2 break-words text-xs font-bold leading-tight sm:text-sm ${sel ? "text-brand-accent" : "text-brand-ink"}`}>{name.replace(/\//g, "/" + String.fromCharCode(8203)) /* quebra depois da barra, nunca no meio da palavra */}</span>
                </span>
                <span className={`mt-1 block truncate text-[11px] ${on ? "text-brand-accent" : "text-brand-ink-dim"}`}>
                  {on ? t("stratOn", { n: count }) : t("stratOff")}
                </span>
                <span className="mt-0.5 hidden truncate text-[11px] text-brand-ink-dim sm:block">{statOf(String(slotOffsetOfKey(k)))}</span>
              </button>
            );
          })}
          {newsHref && (
            <NextLink
              href={newsHref}
              className={`min-w-0 rounded-xl border px-2.5 py-2.5 text-left transition hover:border-amber-400/60 sm:px-3 ${
                newsOn ? "border-amber-400/50 bg-amber-400/10" : "border-dashed border-brand-hairline bg-brand-bg/40"
              }`}
            >
              <span className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-1.5">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs ${newsOn ? "bg-amber-400 text-brand-bg" : "bg-brand-surface-2"}`}>📰</span>
                <span className="line-clamp-2 break-words text-xs font-bold leading-tight text-brand-ink sm:text-sm">{t("newsTab")}</span>
              </span>
              <span className={`mt-1 block truncate text-[11px] ${newsOn ? "text-amber-200" : "text-brand-ink-dim"}`}>{newsOn ? t("newsTabOn") : t("newsTabOff")}</span>
              <span className="mt-0.5 hidden truncate text-[11px] text-brand-ink-dim sm:block">{statOf("9")}</span>
            </NextLink>
          )}
        </div>
        {slotKey && !slotsEnabled && <p className="mt-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("stratNeedRobot")}</p>}
        {!slotKey && v.symbols.length > 0 && (
          <label className="mt-3 flex min-w-0 flex-col gap-1 text-xs text-brand-ink-dim">
            {t("stratNameLabel")}
            <input value={v.name1 ?? ""} maxLength={40} placeholder={t("stratName", { n: 1 })} onChange={(e) => set("name1", e.target.value)} className={field} />
          </label>
        )}
        {slotKey && slot && (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-brand-ink-dim">
              {t("stratNameLabel")}
              <input
                value={slot.name}
                maxLength={40}
                onChange={(e) => setV((old) => ({ ...old, slots: { ...old.slots, [slotKey]: { ...old.slots![slotKey]!, name: e.target.value } } }))}
                className={field}
              />
            </label>
            <button type="button" onClick={() => stopSlot(slotKey)} className="rounded-full border border-red-400/40 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-400/10">
              {t("stratTurnOff")}
            </button>
          </div>
        )}
        {overlap.length > 0 && <p className="mt-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("stratOverlap", { pairs: overlap.map(symbolLabel).join(", ") })}</p>}
      </section>

      {slotKey && !slot ? (
        <section className={`${card} flex flex-col gap-4`}>
          <div>
            <h2 className="text-lg font-bold text-brand-ink">{t("stratEmptyTitle", { n: slotKey })}</h2>
            <p className="mt-1 text-sm text-brand-ink-dim">{t("stratEmptyHint")}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => startSlot(slotKey, "copy")} className="rounded-xl border border-brand-accent/50 bg-brand-accent/10 px-4 py-3 text-left text-sm font-semibold text-brand-ink hover:border-brand-accent">
              {t("stratStartCopy")}
              <span className="mt-0.5 block text-xs font-normal text-brand-ink-dim">{t("stratStartCopyHint")}</span>
            </button>
            <button type="button" onClick={() => startSlot(slotKey, "blank")} className="rounded-xl border border-brand-hairline bg-brand-surface-2 px-4 py-3 text-left text-sm font-semibold text-brand-ink hover:border-brand-accent/50">
              {t("stratStartBlank")}
              <span className="mt-0.5 block text-xs font-normal text-brand-ink-dim">{t("stratStartBlankHint")}</span>
            </button>
          </div>
          {strategies.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select value={savedPick} onChange={(e) => setSavedPick(e.target.value)} className={`${field} max-w-xs`} aria-label={t("stratStartSaved")}>
                <option value="">{t("stratStartSaved")}</option>
                {strategies.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.symbols.join(", ")})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!savedPick || pending}
                onClick={() => loadSaved(slotKey, Number(savedPick))}
                className="rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg disabled:opacity-50"
              >
                {t("stratUse")}
              </button>
            </div>
          )}
        </section>
      ) : (
      <>
      {!slotKey && (
      <StrategyPanel
        login={login}
        values={v}
        initial={strategies}
        onApplied={(nv, nver) => {
          const next = nv as RobotFormValues;
          if (nver) setVer(nver);
          setStale(false);
          setV(next);
          setSaved(JSON.stringify(next));
          if (!next.symbols.includes(editing)) setEditing(next.symbols[0] ?? editing);
        }}
      />
      )}
      {/* ===== PARES ===== */}
      <section className={card}>
        <h2 className={h2}>{t("symbols")}</h2>
        <p className="mt-1 text-xs text-brand-ink-dim">{t("symbolsHint")}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {symbols.map((s) => {
            const on = curSymbols.includes(s);
            const sel = s === editing;
            const sp = curPairs[s] ?? defaultPair;
            return (
              <div
                key={s}
                className={`flex items-stretch overflow-hidden rounded-xl border transition ${
                  sel
                    ? "border-brand-accent shadow-[0_0_14px_rgba(51,214,160,0.25)]"
                    : on
                      ? "border-brand-accent/50"
                      : "border-brand-hairline"
                } ${on ? "bg-brand-accent/10" : "bg-brand-surface-2"}`}
              >
                <button
                  type="button"
                  onClick={() => setEditing(s)}
                  aria-pressed={sel}
                  className="flex min-w-0 flex-1 flex-col items-start px-3 py-2.5 text-left"
                >
                  <span className={`max-w-full truncate text-sm font-bold ${on ? "text-brand-accent" : "text-brand-ink-dim"}`}>{symbolLabel(s)}</span>
                  <span className="max-w-full truncate text-[11px] text-brand-ink-dim">
                    {on ? t("pairSummary", { risk: pct(riskOf(sp)), goal: sp.goalPct ? `${pct(sp.goalPct)}%` : "-" }) : t("pairOff")}
                  </span>
                </button>
                {show("symbols") && (
                  <div className="flex items-center pr-2.5">
                    <Switch checked={on} onChange={(x) => toggleSymbol(s, x)} label={`${t("tradeThis")} ${symbolLabel(s)}`} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-brand-ink-dim">{t("clickPair")}</p>
        {otherOk && (
          <BrokerAssets
            login={login}
            broker={broker}
            enabled={curSymbols}
            onToggle={(k, on) => {
              toggleSymbol(k, on);
              if (on) setEditing(k);
            }}
          />
        )}
      </section>

      {/* ===== AJUSTES DO PAR ===== */}
      <section className={`${card} flex flex-col gap-6 ring-1 ring-brand-accent/30`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-brand-ink">{t("editing", { pair: symbolLabel(editing) })}</h2>
            {!isStandardSymbol(editing) && brokerItem(editing) && (
              <p className="mt-0.5 text-xs text-brand-ink-dim">
                {brokerItem(editing)!.d} · {t("pipInfo", { pip: brokerItem(editing)!.p })}
              </p>
            )}
          </div>
          {show("symbols") && <Toggle checked={editingOn} onChange={(x) => toggleSymbol(editing, x)} label={t("tradeThis")} />}
        </div>

        {show("riskProfile") && (
        <div>
          <h3 className={h2}>{t("risk")}</h3>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("riskHint")}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            {profileList.map((pr) => {
              const on = p.riskProfile === pr;
              const value = pr === "custom" ? p.riskPct : RISK_PROFILES[pr];
              return (
                <button
                  key={pr}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPair(editing, profilePatch(pr, value))}
                  className={`rounded-xl border p-3 text-left transition ${
                    on ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-surface-2 hover:border-brand-accent/40"
                  }`}
                >
                  <span className={`block text-sm font-bold ${on ? "text-brand-accent" : "text-brand-ink"}`}>{t(`profiles.${pr}`)}</span>
                  <span className="mt-1 block text-[11px] text-brand-ink-dim">
                    {pr === "custom"
                      ? t("profileDesc", { pct: pct(value) })
                      : t("profileDescFull", { pct: pct(value), goal: pct(PROFILE_LIMITS[pr].goal), loss: pct(PROFILE_LIMITS[pr].loss) })}
                  </span>
                </button>
              );
            })}
          </div>
          {p.riskProfile === "custom" && (
            <label className="mt-3 flex items-center gap-2 text-sm text-brand-ink-dim">
              {t("customPct")}
              <input
                type="number"
                min={0.01}
                max={10}
                step={0.01}
                value={p.riskPct}
                onChange={(e) => setPair(editing, { riskPct: Number(e.target.value) })}
                className={`${field} !w-24`}
              />
            </label>
          )}
          {show("fixedLot") && (
            <div className="mt-4 max-w-xs">
              <Field label={t("fixedLot")} hint={t("fixedLotHint")}>
                <select
                  value={p.fixedLot ?? 0}
                  disabled={locked("fixedLot")}
                  onChange={(e) => setPair(editing, { fixedLot: Number(e.target.value) })}
                  className={field}
                >
                  {allowed("fixedLot", FIXED_LOTS).map((o) => (
                    <option key={o} value={o}>
                      {o === 0 ? t("fixedLotRisk") : o.toLocaleString(locale, { minimumFractionDigits: 2 })}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          {show("lotPer") && (v794 || (p.lotPer ?? 0) > 0) && (
            <div className="mt-4 max-w-xs">
              <Field label={t("lotPer")} hint={t("lotPerHint")}>
                <select
                  value={p.lotPer ?? 0}
                  disabled={locked("lotPer")}
                  onChange={(e) => setPair(editing, { lotPer: Number(e.target.value) })}
                  className={field}
                >
                  {allowed("lotPer", LOT_PER_OPTIONS).map((o) => (
                    <option key={o} value={o}>
                      {o === 0 ? t("lotPerOff") : t("lotPerValue", { v: o.toLocaleString(locale) })}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
        </div>
        )}

        {anyShown("goalPct", "lossPct") && (
        <div className="grid gap-5 sm:grid-cols-2">
          {show("goalPct") && (
          <Field label={t("pairGoal")}>
            <select value={p.goalPct} onChange={(e) => setPair(editing, { goalPct: Number(e.target.value) })} className={field}>
              {allowed("goalPct", PCT_OPTIONS).map((o) => (
                <option key={o} value={o}>
                  {pctLabel(o)}
                </option>
              ))}
            </select>
          </Field>
          )}
          {show("lossPct") && (
          <Field label={t("pairLoss")}>
            <select value={p.lossPct} onChange={(e) => setPair(editing, { lossPct: Number(e.target.value) })} className={field}>
              {allowed("lossPct", PCT_OPTIONS).map((o) => (
                <option key={o} value={o}>
                  {pctLabel(o)}
                </option>
              ))}
            </select>
          </Field>
          )}
          <p className="-mt-2 text-xs text-brand-ink-dim sm:col-span-2">{t("pairGoalHint")}</p>
        </div>
        )}

        {show("direction") && (
        <Field label={t("direction")} group>
          <Segmented
            value={p.direction}
            onChange={(x) => setPair(editing, { direction: x })}
            options={allowed("direction", [0, 1, 2]).map((d) => ({ value: d, label: t(`directions.d${d}`) }))}
          />
        </Field>
        )}

        {anyShown("recovery", "recoveryLevels", "recoveryOpposite") && (
        <div className="flex flex-col gap-4 rounded-xl bg-brand-surface-2/60 p-4">
          {show("recovery") && (
            <Toggle
              checked={p.recovery}
              onChange={(x) => setPair(editing, { recovery: x })}
              label={t("recovery")}
              hint={t("recoveryHint")}
              disabled={locked("recovery")}
            />
          )}
          {p.recovery && anyShown("recoveryLevels", "recoveryOpposite") && (
            <div className="grid gap-4 sm:grid-cols-2">
              {show("recoveryLevels") && (
              <Field label={t("levels")}>
                <select value={p.recoveryLevels} onChange={(e) => setPair(editing, { recoveryLevels: Number(e.target.value) })} className={field}>
                  {allowed("recoveryLevels", Array.from({ length: 10 }, (_, i) => i + 1)).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
              )}
              {show("recoveryOpposite") && (
              <Field label={t("recoveryDir")} group>
                <Segmented
                  value={p.recoveryOpposite ? 1 : 0}
                  onChange={(x) => setPair(editing, { recoveryOpposite: x === 1 })}
                  options={allowed("recoveryOpposite", [false, true]).map((o) => ({
                    value: o ? 1 : 0,
                    label: t(o ? "recoveryDirs.opposite" : "recoveryDirs.same"),
                  }))}
                />
              </Field>
              )}
            </div>
          )}
        </div>
        )}

        {anyShown("rsiZone", "rsiPeriod", "rsiTf", "breakout", "pending") && (
        <div>
          <h3 className={h2}>{t("strategy")}</h3>
          {/* v7.9.9: motor de entrada (o método que decide a direção) */}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {/* 2026-12-03: o admin decide se o cliente vê o motor e quais motores pode escolher (Configurações → Robô) */}
            {show("engine") && (
              <Field label={t("engine")} hint={engText(engineDef(p.engine).desc, locale)}>
                <select
                  value={p.engine ?? 0}
                  onChange={(e) => setPair(editing, engineDefaults(Number(e.target.value)))}
                  className={field}
                  disabled={locked("engine")}
                >
                  {ENGINES.filter((en) => !policy || ((hasValue(policy.engine.allow, en.id) && !en.adminOnly) || en.id === (p.engine ?? 0))).map((en) => (
                    <option key={en.id} value={en.id}>
                      {engText(en.name, locale)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {show("engine") && engineDef(p.engine).params.map((ep) => (
              <Field key={ep.key} label={engText(ep.label, locale)}>
                <select value={p[ep.key] ?? ep.def} onChange={(e) => setPair(editing, { [ep.key]: Number(e.target.value) } as Partial<PairParams>)} className={field}>
                  {ep.options.map((o) => (
                    <option key={o.v} value={o.v}>
                      {engText(o.label, locale)}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
          {(p.engine ?? 0) >= 2 && <p className="mt-2 text-[11px] text-brand-ink-dim">{t("engineNote")}</p>}
          {(p.engine ?? 0) < 2 && anyShown("rsiZone", "rsiPeriod", "rsiTf") && (
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            {show("rsiZone") && (
            <Field label={t("rsiZone")} hint={t("rsiZoneHint")}>
              <select value={p.rsiZone} onChange={(e) => setPair(editing, { rsiZone: Number(e.target.value) })} className={field}>
                {allowed("rsiZone", Array.from({ length: 10 }, (_, i) => i)).map((i) => (
                  <option key={i} value={i}>{`RSI ${50 - 5 * i}-${50 + 5 * i}`}</option>
                ))}
              </select>
            </Field>
            )}
            {show("rsiPeriod") && (
            <Field label={t("rsiPeriod")}>
              <select value={p.rsiPeriod} onChange={(e) => setPair(editing, { rsiPeriod: Number(e.target.value) })} className={field}>
                {allowed("rsiPeriod", RSI_PERIODS).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            )}
            {show("rsiTf") && (
            <Field label={t("rsiTf")}>
              <select value={p.rsiTf} onChange={(e) => setPair(editing, { rsiTf: Number(e.target.value) })} className={field}>
                {allowed("rsiTf", RSI_TIMEFRAMES).map((n) => (
                  <option key={n} value={n}>{`M${n}`}</option>
                ))}
              </select>
            </Field>
            )}
            {show("htfRsi") && (v794 || (p.htfRsi ?? 0) > 0) && (
            <Field label={t("htfRsi")} hint={t("htfRsiHint")}>
              <select value={p.htfRsi ?? 0} disabled={locked("htfRsi")} onChange={(e) => setPair(editing, { htfRsi: Number(e.target.value) })} className={field}>
                {allowed("htfRsi", HTF_RSI_LEVELS).map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? t("htfRsiOff") : `${100 - n}/${n}`}
                  </option>
                ))}
              </select>
            </Field>
            )}
          </div>
          )}
          {anyShown("breakout", "pending") && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {show("breakout") && (p.engine ?? 0) < 2 && (
            <Field label={t("logic")} group>
              <Segmented
                value={p.breakout ? 1 : 0}
                onChange={(x) => setPair(editing, { breakout: x === 1 })}
                options={allowed("breakout", [false, true]).map((o) => ({ value: o ? 1 : 0, label: t(o ? "logics.breakout" : "logics.reversal") }))}
              />
            </Field>
            )}
            {show("pending") && (
            <Field label={t("entry")} group>
              <Segmented
                value={p.pending ? 1 : 0}
                onChange={(x) => setPair(editing, { pending: x === 1 })}
                options={allowed("pending", [true, false]).map((o) => ({ value: o ? 1 : 0, label: t(o ? "entries.pending" : "entries.market") }))}
              />
            </Field>
            )}
          </div>
          )}
        </div>
        )}

        {anyShown("mesa", "minRR") && (
        <div>
          <h3 className={h2}>{t("mesa.title")}</h3>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("mesa.intro")}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {show("mesa") && (
            <Field label={t("mesa.rigor")} hint={t(`mesa.rigorHint${p.mesa ?? 0}`)}>
              <select value={p.mesa ?? 0} onChange={(e) => setPair(editing, { mesa: Number(e.target.value) })} className={field}>
                {allowed("mesa", MESA_LEVELS).map((n) => (
                  <option key={n} value={n}>
                    {t(`mesa.levels.${n}`)}
                  </option>
                ))}
              </select>
            </Field>
            )}
            {show("minRR") && (p.mesa ?? 0) > 0 && (
            <Field label={t("mesa.minRR")} hint={t("mesa.minRRHint")}>
              <select value={p.minRR ?? 1.5} onChange={(e) => setPair(editing, { minRR: Number(e.target.value) })} className={field}>
                {allowed("minRR", MIN_RR_OPTIONS).map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? t("mesa.noMin") : `${String(n).replace(".", ",")}x`}
                  </option>
                ))}
              </select>
            </Field>
            )}
          </div>
        </div>
        )}

        {anyShown("atr", "atrTf", "atrPeriod", "atrBars", "atrMin", "atrMax", "adx", "adxTf", "adxPeriod", "adxLevel", "adxRising") && (
        <div>
          <h3 className={h2}>{t("filters")}</h3>
          <div className="mt-3 grid gap-5 sm:grid-cols-2">
            {anyShown("atr", "atrTf", "atrPeriod", "atrBars", "atrMin", "atrMax") && (
            <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
              {show("atr") && (
                <Toggle checked={p.atr} onChange={(x) => setPair(editing, { atr: x })} label={t("atr")} hint={t("atrHint")} disabled={locked("atr")} />
              )}
              {p.atr && (
                <div className="grid grid-cols-2 gap-3">
                  {show("atrTf") && (
                    <Field label={t("atrTf")}>
                      <select value={p.atrTf} onChange={(e) => setPair(editing, { atrTf: Number(e.target.value) })} className={field}>
                        {allowed("atrTf", FILTER_TFS).map((n) => (
                          <option key={n} value={n}>{tfLabel(n)}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {show("atrPeriod") && (
                    <Field label={t("atrPeriod")}>
                      <select value={p.atrPeriod} onChange={(e) => setPair(editing, { atrPeriod: Number(e.target.value) })} className={field}>
                        {allowed("atrPeriod", ATR_PERIODS).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {show("atrBars") && (
                    <Field label={t("atrBars")}>
                      <select value={p.atrBars} onChange={(e) => setPair(editing, { atrBars: Number(e.target.value) })} className={field}>
                        {allowed("atrBars", ATR_BARS).map((n) => (
                          <option key={n} value={n}>{t("candles", { n })}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {show("atrMin") && (
                    <Field label={t("atrMin")}>
                      <select value={p.atrMin} onChange={(e) => setPair(editing, { atrMin: Number(e.target.value) })} className={field}>
                        {allowed("atrMin", ATR_MIN_RATIOS).filter((n) => n < p.atrMax).map((n) => (
                          <option key={n} value={n}>{`${pct(n)}x`}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {show("atrMax") && (
                    <Field label={t("atrMax")}>
                      <select value={p.atrMax} onChange={(e) => setPair(editing, { atrMax: Number(e.target.value) })} className={field}>
                        {allowed("atrMax", ATR_MAX_RATIOS).filter((n) => n > p.atrMin).map((n) => (
                          <option key={n} value={n}>{`${pct(n)}x`}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                </div>
              )}
            </div>
            )}
            {anyShown("adx", "adxTf", "adxPeriod", "adxLevel", "adxRising") && (
            <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
              {show("adx") && (
                <Toggle checked={p.adx} onChange={(x) => setPair(editing, { adx: x })} label={t("adx")} hint={t("adxHint")} disabled={locked("adx")} />
              )}
              {p.adx && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {show("adxTf") && (
                      <Field label={t("adxTf")}>
                        <select value={p.adxTf} onChange={(e) => setPair(editing, { adxTf: Number(e.target.value) })} className={field}>
                          {allowed("adxTf", FILTER_TFS).map((n) => (
                            <option key={n} value={n}>{tfLabel(n)}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                    {show("adxPeriod") && (
                      <Field label={t("adxPeriod")}>
                        <select value={p.adxPeriod} onChange={(e) => setPair(editing, { adxPeriod: Number(e.target.value) })} className={field}>
                          {allowed("adxPeriod", ADX_PERIODS).map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                    {show("adxLevel") && (
                      <Field label={t("adxLevel")}>
                        <select value={p.adxLevel} onChange={(e) => setPair(editing, { adxLevel: Number(e.target.value) })} className={field}>
                          {allowed("adxLevel", ADX_LEVELS).map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                  </div>
                  {show("adxRising") && (
                    <Toggle checked={p.adxRising} onChange={(x) => setPair(editing, { adxRising: x })} label={t("adxRising")} disabled={locked("adxRising")} />
                  )}
                </>
              )}
            </div>
            )}
          </div>
        </div>
        )}

        {anyShown("zones", "zonesMode", "zoneTfs", "zoneLines", "zoneCandles", "zoneTolerance") && (
        <div>
          <h3 className={h2}>{t("zonesTitle")}</h3>
          <div className="mt-3 flex flex-col gap-4">
            {show("zones") && (
              <Toggle checked={p.zones} onChange={(x) => setPair(editing, { zones: x })} label={t("zones")} hint={t("zonesHint")} disabled={locked("zones")} />
            )}
            {p.zones && (
              <>
                {show("zonesMode") && (
                  <Field label={t("zonesMode")} group>
                    <Segmented
                      value={p.zonesMode}
                      onChange={(x) => setPair(editing, { zonesMode: x })}
                      options={allowed("zonesMode", [2, 1, 0]).map((m) => ({ value: m, label: t(`zonesModes.m${m}`) }))}
                    />
                  </Field>
                )}
                {show("zoneTfs") && (
                  <Field label={t("zoneTfs")} group>
                    <TfChips value={p.zoneTfs} options={allowed("zoneTfs", TIMEFRAMES)} minOne onChange={(x) => setPair(editing, { zoneTfs: x })} />
                  </Field>
                )}
                {show("zoneLines") && (
                  <Field label={t("zoneLines")} hint={t("zoneLinesHint")} group>
                    <TfChips
                      value={p.zoneLines.filter((x) => p.zoneTfs.includes(x))}
                      options={allowed("zoneLines", TIMEFRAMES).filter((x) => p.zoneTfs.includes(x))}
                      onChange={(x) => setPair(editing, { zoneLines: x })}
                    />
                  </Field>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {show("zoneCandles") && (
                    <Field label={t("zoneCandles")} hint={t("zoneCandlesHint", { min: lim("zoneCandles").min, max: lim("zoneCandles").max })} group>
                      <NumberField
                        key={`zc-${editing}`}
                        value={p.zoneCandles}
                        onChange={(x) => setPair(editing, { zoneCandles: x })}
                        {...lim("zoneCandles")}
                        autoLabel={t("auto")}
                        unit={t("candlesUnit")}
                        label={t("zoneCandles")}
                      />
                    </Field>
                  )}
                  {show("zoneTolerance") && (
                    <Field label={t("zoneTolerance")} hint={t("pipsHint", { ...lim("zoneTolerance"), auto: AUTO_PIPS.zoneTolerance })} group>
                      <NumberField
                        key={`zt-${editing}`}
                        value={p.zoneTolerance}
                        onChange={(x) => setPair(editing, { zoneTolerance: x })}
                        {...lim("zoneTolerance")}
                        autoLabel={t("auto")}
                        unit="pips"
                        label={t("zoneTolerance")}
                      />
                    </Field>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        )}

        {/* ===== SEGURANÇA DO PAR (v7.9.8): disjuntor e horário do par ===== */}
        {anyShown("circuitLosses", "circuitMinutes", "pairStartHour", "pairEndHour") && (
        <div>
          <h3 className={h2}>🛡️ {t("safety")}</h3>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("safetyHint")}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {anyShown("circuitLosses", "circuitMinutes") && (
              <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
                {show("circuitLosses") && (
                  <Field label={t("circuit")} hint={t("circuitHint")}>
                    <select value={p.circuitLosses ?? 0} disabled={locked("circuitLosses")} onChange={(e) => setPair(editing, { circuitLosses: Number(e.target.value) })} className={field}>
                      {allowed("circuitLosses", CB_LOSSES).map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? t("off") : t("circuitN", { n })}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {show("circuitMinutes") && (p.circuitLosses ?? 0) > 0 && (
                  <Field label={t("circuitPause")}>
                    <select value={p.circuitMinutes ?? 60} disabled={locked("circuitMinutes")} onChange={(e) => setPair(editing, { circuitMinutes: Number(e.target.value) })} className={field}>
                      {allowed("circuitMinutes", CB_MINUTES).map((n) => (
                        <option key={n} value={n}>
                          {n >= 1440 ? t("pause24h") : n >= 60 ? t("pauseHours", { n: n / 60 }) : t("pauseMin", { n })}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            )}
            {anyShown("pairStartHour", "pairEndHour") && (
              <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
                <p className="text-sm font-semibold text-brand-ink">{t("pairHours")}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("pairFrom")}>
                    <select value={p.pairStartHour ?? 0} disabled={locked("pairStartHour")} onChange={(e) => setPair(editing, { pairStartHour: Number(e.target.value) })} className={field}>
                      {Array.from({ length: 24 }, (_, h) => h).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, "0")}:00
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t("pairTo")}>
                    <select value={p.pairEndHour ?? 24} disabled={locked("pairEndHour")} onChange={(e) => setPair(editing, { pairEndHour: Number(e.target.value) })} className={field}>
                      {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, "0")}:00
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <p className="text-[11px] leading-relaxed text-brand-ink-dim">
                  {(p.pairStartHour ?? 0) === 0 && (p.pairEndHour ?? 24) === 24
                    ? t("pairHoursAll")
                    : t("pairHoursBr", { a: String(((p.pairStartHour ?? 0) + 21) % 24).padStart(2, "0"), b: String(((p.pairEndHour ?? 24) + 21) % 24).padStart(2, "0") })}
                </p>
              </div>
            )}
          </div>
        </div>
        )}

        {anyShown("profitClose", "profitPips", "lossClose", "lossPips", "breakEven", "beTrigger", "beOffset", "trailing", "trailStart", "trailDistance", "trailStep") && (
        <div>
          <h3 className={h2}>{t("exits")}</h3>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("exitsHint")}</p>
          {anyShown("exitUnit", "mgmtUnit") && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {show("exitUnit") && (
                <Field label={t("exitUnit")} hint={unitHint(p.exitUnit ?? "pips")} group>
                  <Segmented value={p.exitUnit ?? "pips"} options={unitOptions("exitUnit")} onChange={(x) => setPair(editing, { exitUnit: x })} />
                </Field>
              )}
              {show("mgmtUnit") && (
                <Field label={t("mgmtUnit")} hint={unitHint(p.mgmtUnit ?? "pips")} group>
                  <Segmented value={p.mgmtUnit ?? "pips"} options={unitOptions("mgmtUnit")} onChange={(x) => setPair(editing, { mgmtUnit: x })} />
                </Field>
              )}
            </div>
          )}
          <div className="mt-3 grid gap-5 sm:grid-cols-2">
            {anyShown("profitClose", "profitPips") && (
            <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
              {show("profitClose") && (
                <Toggle checked={p.profitClose} onChange={(x) => setPair(editing, { profitClose: x })} label={t("profitClose")} disabled={locked("profitClose")} />
              )}
              {p.profitClose && show("profitPips") && (
                exitField("profitPips", "profitValue", p.exitUnit ?? "pips", t("pipsHint", { ...lim("profitPips"), auto: AUTO_PIPS.profitPips }))
              )}
            </div>
            )}
            {anyShown("lossClose", "lossPips") && (
            <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
              {show("lossClose") && (
                <Toggle checked={p.lossClose} onChange={(x) => setPair(editing, { lossClose: x })} label={t("lossClose")} hint={t("lossCloseHint")} disabled={locked("lossClose")} />
              )}
              {show("lossPips") && (
                exitField("lossPips", "lossValue", p.exitUnit ?? "pips", t("lossPipsHint", { ...lim("lossPips"), auto: AUTO_PIPS.lossPips }), (p.fixedLot ?? 0) > 0 ? undefined : t("lossValueHint"))
              )}
            </div>
            )}
            {anyShown("breakEven", "beTrigger", "beOffset") && (
            <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
              {show("breakEven") && (
                <Toggle checked={p.breakEven} onChange={(x) => setPair(editing, { breakEven: x })} label={t("breakEven")} hint={t("breakEvenHint")} disabled={locked("breakEven")} />
              )}
              {p.breakEven && (
                <>
                  {show("beTrigger") && (
                    exitField("beTrigger", "beTriggerValue", p.mgmtUnit ?? "pips", t("pipsHint", { ...lim("beTrigger"), auto: AUTO_PIPS.beTrigger }))
                  )}
                  {show("beOffset") && (
                    exitField("beOffset", "beOffsetValue", p.mgmtUnit ?? "pips", t("pipsHint", { ...lim("beOffset"), auto: AUTO_PIPS.beOffset }))
                  )}
                </>
              )}
            </div>
            )}
            {anyShown("trailing", "trailStart", "trailDistance", "trailStep") && (
            <div className="flex flex-col gap-3 rounded-xl bg-brand-surface-2/40 p-4">
              {show("trailing") && (
                <Toggle checked={p.trailing} onChange={(x) => setPair(editing, { trailing: x })} label={t("trailing")} hint={t("trailingHint")} disabled={locked("trailing")} />
              )}
              {p.trailing && (
                <>
                  {show("trailStart") && (
                    exitField("trailStart", "trailStartValue", p.mgmtUnit ?? "pips", t("pipsHint", { ...lim("trailStart"), auto: AUTO_PIPS.trailStart }))
                  )}
                  {show("trailDistance") && (
                    exitField("trailDistance", "trailDistanceValue", p.mgmtUnit ?? "pips", t("pipsHint", { ...lim("trailDistance"), auto: AUTO_PIPS.trailDistance }))
                  )}
                  {show("trailStep") && (
                    exitField("trailStep", "trailStepValue", p.mgmtUnit ?? "pips", t("pipsHint", { ...lim("trailStep"), auto: AUTO_PIPS.trailStep }))
                  )}
                </>
              )}
            </div>
            )}
          </div>
        </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-brand-hairline pt-4">
          <button
            type="button"
            onClick={copyToAll}
            className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink hover:border-brand-accent/50"
          >
            {t("copyAll")}
          </button>
          <button
            type="button"
            onClick={() => setPair(editing, { ...defaultPair })}
            className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink-dim hover:text-brand-ink"
          >
            {t("resetPair")}
          </button>
        </div>
      </section>

      </>
      )}

      {slotKey ? (
        <p className="rounded-2xl border border-brand-hairline bg-brand-surface/70 px-4 py-3 text-xs text-brand-ink-dim">ℹ️ {t("stratAccountNote")}</p>
      ) : (
      <>
      {/* ===== CONTA (TODOS OS PARES) ===== */}
      <section className={`${card} flex flex-col gap-5`}>
        <div>
          <h2 className={h2}>{t("account")}</h2>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("accountHint")}</p>
        </div>
        {anyShown("maxPositions", "ddPct", "dailyGoalPct", "dailyLossPct") && (
        <div className="grid gap-5 sm:grid-cols-2">
          {show("maxPositions") && (
          <Field label={t("maxPositions")}>
            <select value={v.maxPositions} onChange={(e) => set("maxPositions", Number(e.target.value))} className={field}>
              {allowed("maxPositions", Array.from({ length: MAX_POSITIONS }, (_, i) => i + 1)).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          )}
          {show("ddPct") && (
          <Field label={t("dd")} hint={t("ddHint", { cap: ddCap })}>
            <select value={v.ddPct} onChange={(e) => set("ddPct", Number(e.target.value))} className={field}>
              {ddOptions.map((o) => (
                <option key={o} value={o}>
                  {pctLabel(o)}
                </option>
              ))}
            </select>
          </Field>
          )}
          {show("dailyGoalPct") && (
          <Field label={t("goal")}>
            <select value={v.dailyGoalPct} onChange={(e) => set("dailyGoalPct", Number(e.target.value))} className={field}>
              {allowed("dailyGoalPct", PCT_OPTIONS).map((o) => (
                <option key={o} value={o}>
                  {pctLabel(o)}
                </option>
              ))}
            </select>
          </Field>
          )}
          {show("dailyLossPct") && (
          <Field label={t("loss")}>
            <select value={v.dailyLossPct} onChange={(e) => set("dailyLossPct", Number(e.target.value))} className={field}>
              {allowed("dailyLossPct", PCT_OPTIONS).map((o) => (
                <option key={o} value={o}>
                  {pctLabel(o)}
                </option>
              ))}
            </select>
          </Field>
          )}
          {anyShown("dailyGoalPct", "dailyLossPct") && <p className="-mt-2 text-xs text-brand-ink-dim sm:col-span-2">{t("goalHint")}</p>}
        </div>
        )}

        {anyShown("startHour", "endHour", "days") && (
        <div className="grid gap-5 sm:grid-cols-2">
          {anyShown("startHour", "endHour") && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-brand-ink">{t("hours")}</span>
            <div className="flex items-center gap-2 text-sm text-brand-ink-dim">
              {t("from")}
              <select
                value={v.startHour}
                onChange={(e) => set("startHour", Number(e.target.value))}
                disabled={!show("startHour")}
                className={`${field} disabled:opacity-60`}
              >
                {(show("startHour") ? allowed("startHour", Array.from({ length: 24 }, (_, h) => h)) : [v.startHour]).map((h) => (
                  <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>
                ))}
              </select>
              {t("to")}
              <select
                value={v.endHour}
                onChange={(e) => set("endHour", Number(e.target.value))}
                disabled={!show("endHour")}
                className={`${field} disabled:opacity-60`}
              >
                {(show("endHour") ? allowed("endHour", Array.from({ length: 24 }, (_, h) => h + 1)) : [v.endHour]).map((h) => (
                  <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>
                ))}
              </select>
            </div>
          </div>
          )}
          {show("days") && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-brand-ink">{t("days")}</span>
            <div className="flex flex-wrap gap-1.5">
              {allowed("days", [1, 2, 3, 4, 5, 6, 0]).map((d) => {
                const on = v.days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("days", on ? v.days.filter((x) => x !== d) : [...v.days, d].sort())}
                    className={`min-w-11 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                      on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim"
                    }`}
                  >
                    {t(`weekdays.d${d}`)}
                  </button>
                );
              })}
            </div>
          </div>
          )}
        </div>
        )}

        {/* 2026-12-11: só o admin vê até o robô v7.9.20 ser publicado pra todos (aí tirar o "policy === null") */}
        {policy === null && anyShown("startHour", "endHour", "days") && (
        <div className="rounded-xl bg-brand-surface-2/60 p-4">
          <Toggle
            checked={v.weekendClose !== false}
            onChange={(x) => set("weekendClose", x)}
            label={t("weekendClose")}
            hint={t("weekendCloseHint")}
          />
        </div>
        )}

        {anyShown("newsFilter", "newsMedium", "newsBefore", "newsAfter", "newsClose") && (
        <div className="flex flex-col gap-4 rounded-xl bg-brand-surface-2/60 p-4">
          {show("newsFilter") && (
            <Toggle
              checked={v.newsFilter}
              onChange={(x) => set("newsFilter", x)}
              label={t("news")}
              hint={t("newsHint")}
              disabled={locked("newsFilter")}
            />
          )}
          {v.newsFilter && (
            <>
              {show("newsMedium") && (
                <Toggle checked={v.newsMedium} onChange={(x) => set("newsMedium", x)} label={t("newsMedium")} disabled={locked("newsMedium")} />
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                {show("newsBefore") && (
                <Field label={t("newsBefore")}>
                  <select value={v.newsBefore} onChange={(e) => set("newsBefore", Number(e.target.value))} className={field}>
                    {allowed("newsBefore", NEWS_MINUTES).map((n) => (
                      <option key={n} value={n}>
                        {t("minutes", { n })}
                      </option>
                    ))}
                  </select>
                </Field>
                )}
                {show("newsAfter") && (
                <Field label={t("newsAfter")}>
                  <select value={v.newsAfter} onChange={(e) => set("newsAfter", Number(e.target.value))} className={field}>
                    {allowed("newsAfter", NEWS_MINUTES).map((n) => (
                      <option key={n} value={n}>
                        {t("minutes", { n })}
                      </option>
                    ))}
                  </select>
                </Field>
                )}
                {show("newsClose") && (
                <Field label={t("newsClose")}>
                  <select value={v.newsClose} onChange={(e) => set("newsClose", Number(e.target.value))} className={field}>
                    {allowed("newsClose", [3, 1, 2, 0]).map((c) => (
                      <option key={c} value={c}>
                        {t(`newsCloses.c${c}`)}
                      </option>
                    ))}
                  </select>
                </Field>
                )}
              </div>
            </>
          )}
        </div>
        )}
      </section>

      {/* ===== BACKTEST ===== */}
      <section className={`${card} flex flex-col gap-3`}>
        <h2 className={h2}>{t("backtest")}</h2>
        <p className="text-sm text-brand-ink-dim">{t("backtestHint")}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-brand-ink-dim">
          <li>{t("backtestAuto")}</li>
          <li>{t("backtestManual")}</li>
          <li>{t("backtestPair")}</li>
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={`/api/robot/config/${login}`}
            className="rounded-full border border-brand-accent/60 px-4 py-2 text-xs font-semibold text-brand-accent hover:bg-brand-accent/10"
          >
            {t("backtestDownload")}
          </a>
          {dirty && <span className="text-xs text-amber-300">{t("backtestSaveFirst")}</span>}
        </div>
      </section>

      </>
      )}

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-4 rounded-2xl border border-brand-hairline bg-brand-bg/85 p-3 backdrop-blur">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="btn-glow rounded-full bg-brand-accent px-6 py-2.5 text-sm font-bold text-brand-bg disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        {status ? (
          <p role="status" className={`text-sm font-semibold ${status.ok ? "text-brand-accent" : "text-red-300"}`}>
            {status.text}
          </p>
        ) : (
          dirty && <p className="text-sm text-amber-300">{t("unsaved")}</p>
        )}
        {stale && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full border border-brand-accent px-4 py-2 text-sm font-semibold text-brand-accent hover:bg-brand-accent/10"
          >
            {t("reload")}
          </button>
        )}
      </div>
    </div>
  );
}
