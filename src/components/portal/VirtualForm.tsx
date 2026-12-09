"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createVirtualAction, restartVirtualAction, updateVirtualAction, type VirtualInput } from "@/app/actions/virtual";
import { ICON_MARKET, TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

// Criar / recomeçar a conta virtual do Ai X Signals (2026-12-05). Tudo em quadrados (regra do Alesson).
// 2026-12-08: ativos e métodos (vazio = todos) e editar sem perder o histórico (vale pros próximos sinais).
export type VirtualChoices = {
  symbols: { key: string; label: string; market: string; r?: number; n?: number }[];
  methods: { key: string; label: string; test: boolean; r?: number; n?: number }[];
  // 2026-12-08: ativo x método mais lucrativos dos últimos 30 dias (R = resultado em vezes o risco)
  top?: { symbol: string; method: string; label: string; n: number; winRate: number; r: number }[];
};
const BALANCES = [500, 1000, 5000, 10000, 50000];
const RISKS = [0.25, 0.5, 1, 1.5, 2, 3];
const MODES = ["split12345", "split123", "partial5", "partial3", "tp1", "tp2", "tp3", "tp5"];
const MARKETS = ["metals", "crypto", "indices", "stocks", "energy", "forex"];
const MODE_ICON: Record<string, string> = { split12345: "📊", split123: "📶", partial5: "🎯", partial3: "🎯", tp1: "1️⃣", tp2: "2️⃣", tp3: "3️⃣", tp5: "5️⃣" };

export function VirtualForm({ locale, initial, accountId, onDone, choices }: { locale: string; initial?: Partial<VirtualInput>; accountId?: number; onDone?: () => void; choices?: VirtualChoices }) {
  const t = useTranslations("Portal.virtual");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [v, setV] = useState<VirtualInput>({
    name: initial?.name ?? t("defaultName"),
    balance: initial?.balance ?? 1000,
    riskPct: initial?.riskPct ?? 1,
    mode: initial?.mode ?? "split12345",
    markets: initial?.markets ?? ["metals", "crypto", "indices", "stocks", "energy"],
    maxOpen: initial?.maxOpen ?? 5,
    partialPct: initial?.partialPct ?? 50,
    from: initial?.from ?? "30d",
    symbols: initial?.symbols ?? [],
    methods: initial?.methods ?? [],
    trailMode: initial?.trailMode ?? "half",
    newsFilter: initial?.newsFilter ?? false,
  });
  const fr = (r?: number) => (r == null ? "" : `${r >= 0 ? "+" : ""}${r.toFixed(1)}R`);
  // editar: manter o histórico (padrão) ou recomeçar do zero
  const [restart, setRestart] = useState(false);
  const showStart = !accountId || restart;
  const set = <K extends keyof VirtualInput>(k: K, val: VirtualInput[K]) => setV((x) => ({ ...x, [k]: val }));
  const money = (n: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  const submit = () =>
    start(async () => {
      setErr(null);
      const r = accountId ? (restart ? await restartVirtualAction(accountId, v) : await updateVirtualAction(accountId, v)) : await createVirtualAction(v);
      if (!r.ok) return setErr(t(r.error === "limit" ? "limit" : "invalid"));
      onDone?.();
      router.push(`/${locale}/account/signals/virtual?a=${r.id}`);
      router.refresh();
    });
  const label = (s: string) => <p className="mb-1.5 mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim first:mt-0">{s}</p>;

  return (
    <div>
      {label(t("name"))}
      <input value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={40} placeholder={t("namePh")} className="w-full rounded-xl border border-brand-hairline bg-brand-bg/60 px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-accent/60" />

      {accountId && (
        <>
          {label(t("editHow"))}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRestart(false)} className={tileClass(!restart, "accent", true)}>
              <TileBody icon="💾" label={t("keepHistory")} sub={t("keepHistorySub")} />
            </button>
            <button type="button" onClick={() => setRestart(true)} className={tileClass(restart, "sky", true)}>
              <TileBody icon="🔁" label={t("restartZero")} sub={t("restartZeroSub")} />
            </button>
          </div>
        </>
      )}
      {showStart && label(t("balance"))}
      {showStart && <div className={tileGrid(5, 3)}>
        {BALANCES.map((b) => (
          <button key={b} type="button" onClick={() => set("balance", b)} className={tileClass(v.balance === b, "accent", true)}>
            <TileBody icon="💵" label={money(b)} />
          </button>
        ))}
      </div>}

      {label(t("risk"))}
      <div className={tileGrid(6, 3)}>
        {RISKS.map((r) => (
          <button key={r} type="button" onClick={() => set("riskPct", r)} className={tileClass(v.riskPct === r, "accent", true)}>
            <TileBody icon={r <= 0.5 ? "🛡️" : r <= 1 ? "⚖️" : "🔥"} label={`${String(r).replace(".", locale === "en" ? "." : ",")}%`} sub={money((v.balance * r) / 100)} />
          </button>
        ))}
      </div>

      {label(t("mode"))}
      <div className={tileGrid(4, 2)}>
        {MODES.map((m) => (
          <button key={m} type="button" onClick={() => set("mode", m)} className={tileClass(v.mode === m, "sky", true)}>
            <TileBody icon={MODE_ICON[m]} label={t(`modes.${m}`)} />
          </button>
        ))}
      </div>
      {v.mode.startsWith("partial") && (
        <>
          {label(t("partial"))}
          <div className={tileGrid(3, 3)}>
            {[25, 50, 75].map((p) => (
              <button key={p} type="button" onClick={() => set("partialPct", p)} className={tileClass(v.partialPct === p, "sky", true)}>
                <TileBody label={`${p}%`} />
              </button>
            ))}
          </div>
        </>
      )}

      {label(t("markets"))}
      <div className={tileGrid(6, 3)}>
        {MARKETS.map((m) => {
          const on = v.markets.includes(m);
          return (
            <button key={m} type="button" onClick={() => set("markets", on ? v.markets.filter((x) => x !== m) : [...v.markets, m])} className={tileClass(on, "accent", true)}>
              <TileBody icon={ICON_MARKET[m]} label={t(`mk.${m}`)} sub={m === "forex" ? t("inTest") : undefined} />
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-brand-ink-dim">{t("testNote")}</p>

      {choices?.top && choices.top.length > 0 && (
        <div className="mt-4 rounded-2xl border border-brand-accent/30 bg-brand-accent/[0.06] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">🏆 {t("topTitle")}</p>
            <button
              type="button"
              onClick={() => {
                const best = choices.top!.slice(0, 3);
                setV((x) => ({ ...x, symbols: [...new Set(best.map((b) => b.symbol))], methods: [...new Set(best.map((b) => b.method))] }));
              }}
              className="rounded-full bg-brand-accent px-3 py-1 text-[11px] font-bold text-brand-bg hover:brightness-110"
            >
              {t("topUse")}
            </button>
          </div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {choices.top.map((c, i) => (
              <div key={c.symbol + c.method} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-brand-bg/50 px-2.5 py-1.5 text-xs">
                <span className="min-w-0 truncate text-brand-ink">
                  <b className="text-brand-accent">{i + 1}.</b> {c.label}
                </span>
                <span className="shrink-0 font-mono text-[11px]">
                  <b className={c.r >= 0 ? "text-brand-accent" : "text-red-300"}>{fr(c.r)}</b> · {Math.round(c.winRate * 100)}% · {c.n}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-brand-ink-dim">{t("topHint")}</p>
        </div>
      )}
      {choices && choices.symbols.length > 0 && (
        <>
          {label(t("assets"))}
          <p className="-mt-0.5 mb-1.5 text-[11px] text-brand-ink-dim">{v.symbols?.length ? t("assetsSome", { n: v.symbols.length }) : t("assetsAll")}</p>
          <div className="flex flex-wrap gap-1.5">
            {choices.symbols
              .filter((x) => v.markets.includes(x.market))
              .map((x) => {
                const on = !!v.symbols?.includes(x.key);
                return (
                  <button
                    key={x.key}
                    type="button"
                    onClick={() => set("symbols", on ? (v.symbols ?? []).filter((k) => k !== x.key) : [...(v.symbols ?? []), x.key])}
                    className={`rounded-full border px-2.5 py-1 font-mono text-xs ${on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`}
                  >
                    {on ? "✓ " : ""}
                    {x.label}
                    {x.n ? <span className={`ml-1 ${x.r != null && x.r >= 0 ? "text-brand-accent" : "text-red-300"}`}>{fr(x.r)}</span> : null}
                  </button>
                );
              })}
            {!!v.symbols?.length && (
              <button type="button" onClick={() => set("symbols", [])} className="rounded-full px-2.5 py-1 text-xs text-brand-accent underline-offset-2 hover:underline">
                {t("all")}
              </button>
            )}
          </div>
        </>
      )}
      {choices && choices.methods.length > 0 && (
        <>
          {label(t("methods"))}
          <p className="-mt-0.5 mb-1.5 text-[11px] text-brand-ink-dim">{v.methods?.length ? t("methodsSome", { n: v.methods.length }) : t("methodsAll")}</p>
          <div className={tileGrid(4, 2)}>
            {choices.methods.map((x) => {
              const on = !!v.methods?.includes(x.key);
              return (
                <button key={x.key} type="button" onClick={() => set("methods", on ? (v.methods ?? []).filter((k) => k !== x.key) : [...(v.methods ?? []), x.key])} className={tileClass(on, "accent", true)}>
                  <TileBody icon="🧭" label={x.label} sub={x.test ? t("inTest") : x.n ? `${fr(x.r)} · ${x.n} ${t("sigShort")}` : undefined} />
                </button>
              );
            })}
          </div>
        </>
      )}

      {label(t("trail"))}
      <div className={tileGrid(3, 3)}>
        {(["half", "full", "be2"] as const).map((m) => (
          <button key={m} type="button" onClick={() => set("trailMode", m)} className={tileClass(v.trailMode === m, "sky", true)}>
            <TileBody icon={m === "half" ? "½" : m === "full" ? "🎯" : "🛡️"} label={t(`trail_${m}`)} />
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-brand-ink-dim">{t(`trailHint_${v.trailMode ?? "half"}`)}</p>

      {label(t("newsF"))}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => set("newsFilter", true)} className={tileClass(!!v.newsFilter, "accent", true)}>
          <TileBody icon="📰" label={t("newsOn")} sub={t("newsOnSub")} />
        </button>
        <button type="button" onClick={() => set("newsFilter", false)} className={tileClass(!v.newsFilter, "accent", true)}>
          <TileBody icon="⚡" label={t("newsOff")} sub={t("newsOffSub")} />
        </button>
      </div>

      {label(t("maxOpen"))}
      <div className={tileGrid(6, 3)}>
        {[2, 3, 5, 8, 10, 20].map((m) => (
          <button key={m} type="button" onClick={() => set("maxOpen", m)} className={tileClass(v.maxOpen === m, "accent", true)}>
            <TileBody label={String(m)} />
          </button>
        ))}
      </div>

      {showStart && label(t("from"))}
      {showStart && <div className={tileGrid(3, 3)}>
        {(["30d", "7d", "now"] as const).map((f) => (
          <button key={f} type="button" onClick={() => set("from", f)} className={tileClass(v.from === f, "sky", true)}>
            <TileBody icon={f === "now" ? "▶️" : "⏪"} label={t(f === "now" ? "fromNow" : f === "7d" ? "from7" : "from30")} />
          </button>
        ))}
      </div>}
      {showStart && <p className="mt-1.5 text-[11px] text-brand-ink-dim">{t("fromHint")}</p>}

      {err && <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={submit} className="rounded-xl bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] transition hover:brightness-110 disabled:opacity-60">
          {pending ? "…" : accountId ? (restart ? t("save") : t("saveKeep")) : t("create")}
        </button>
        {onDone && (
          <button type="button" onClick={onDone} className="rounded-xl border border-brand-hairline px-4 py-2.5 text-sm text-brand-ink-dim hover:text-brand-ink">
            {t("cancel")}
          </button>
        )}
      </div>
    </div>
  );
}

// Botões da conta escolhida: recomeçar com ajustes novos (abre o formulário) e apagar (com confirmação)
export function VirtualControls({ locale, id, initial, choices, open = false }: { locale: string; id: number; initial: Partial<VirtualInput>; choices?: VirtualChoices; open?: boolean }) {
  const t = useTranslations("Portal.virtual");
  const router = useRouter();
  const [edit, setEdit] = useState(open);
  const [pending, start] = useTransition();
  if (edit)
    return (
      <div className="rounded-2xl border border-sky-400/30 bg-sky-400/5 p-4">
        <VirtualForm locale={locale} accountId={id} initial={{ ...initial, from: "now" }} onDone={() => setEdit(false)} choices={choices} />
      </div>
    );
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setEdit(true)} className="rounded-xl border border-sky-400/40 bg-sky-400/10 px-4 py-2 text-sm font-semibold text-sky-100 hover:bg-sky-400/20">
        ⚙️ {t("editCfg")}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(t("confirmRemove"))) return;
          start(async () => {
            const { deleteVirtualAction } = await import("@/app/actions/virtual");
            await deleteVirtualAction(id);
            router.push(`/${locale}/account/signals/virtual`);
            router.refresh();
          });
        }}
        className="rounded-xl border border-brand-hairline px-4 py-2 text-sm text-brand-ink-dim hover:border-red-400/50 hover:text-red-300"
      >
        🗑️ {t("remove")}
      </button>
    </div>
  );
}
