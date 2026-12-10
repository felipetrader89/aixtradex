"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createPriceOrderAction, cancelPriceOrderAction } from "@/app/actions/price-orders";
import { DoneActions } from "@/components/ui/DoneActions";
import { TileBody, tileClass } from "@/components/ui/Tiles";

// PRICE ACTION - PASSO A PASSO (2026-12-10). Ver src/app/[locale]/account/(paid)/price-action/page.tsx.
export type PaAsset = { symbol: string; name: string; pair: string; cls: string; digits: number; price: number; atr: number | null; levels: { key: string; v: number }[] };
export type PaActive = { id: number; symbol: string; level: string | null; side: number; kind: number; price: number };

const R = [0.8, 1.6, 2.6];
const MARKETS = [
  { key: "metal", icon: "🥇" },
  { key: "fx", icon: "💱" },
  { key: "index", icon: "📈" },
  { key: "crypto", icon: "🪙" },
  { key: "other", icon: "🛢️" },
] as const;
const LV_ICON: Record<string, string> = { pdh: "⬆️", pdl: "⬇️", pdo: "🔓", pdc: "🔒", pwh: "⏫", pwl: "⏬", res: "🧱", sup: "🟢" };

export function PriceActionWizard(p: { login: string; robotOk: boolean; assets: PaAsset[]; active: PaActive[]; max: number; links: { downloads: string; tools: string } }) {
  const t = useTranslations("Portal.paWiz");
  const tp = useTranslations("Portal.pa");
  const locale = useLocale();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(1);
  const markets = MARKETS.filter((m) => p.assets.some((a) => a.cls === m.key));
  const [market, setMarket] = useState<string>(markets[0]?.key ?? "fx");
  const [sym, setSym] = useState<string | null>(null);
  const [lvKey, setLvKey] = useState<string | null>(null);
  const [mode, setMode] = useState<"retrace" | "break">("retrace");
  const [mult, setMult] = useState(1);
  const [risk, setRisk] = useState(1);
  const [hours, setHours] = useState(24);
  const [done, setDone] = useState<null | { symbol: string; label: string; entry: string }>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [active, setActive] = useState(p.active);

  const asset = p.assets.find((a) => a.symbol === sym) ?? null;
  const lv = asset?.levels.find((l) => l.key === lvKey) ?? null;
  const nf = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: asset?.digits ?? 2, maximumFractionDigits: asset?.digits ?? 2 }), [locale, asset?.digits]);
  const isActive = (s: string, k: string) => active.some((o) => o.symbol === s && o.level === k);
  const full = active.length >= p.max;

  const plan = useMemo(() => {
    if (!asset || !lv) return null;
    const above = lv.v > asset.price;
    const side: 0 | 1 = mode === "retrace" ? (above ? 1 : 0) : above ? 0 : 1;
    const kind: 0 | 1 = mode === "retrace" ? 0 : 1;
    const d = (asset.atr && asset.atr > 0 ? asset.atr : asset.price * 0.003) * mult;
    const sl = side === 0 ? lv.v - d : lv.v + d;
    const dist = Math.abs(lv.v - sl);
    const tps = R.map((r) => (side === 0 ? lv.v + dist * r : lv.v - dist * r));
    return { side, kind, entry: lv.v, sl, tp1: tps[0], tp2: tps[1], tp3: tps[2] };
  }, [asset, lv, mode, mult]);
  const tooClose = !!(asset && plan && Math.abs(plan.entry - asset.price) < (asset.atr && asset.atr > 0 ? asset.atr * 0.15 : asset.price * 0.0005));
  const orderName = (side: number, kind: number) => tp(side === 0 ? (kind === 0 ? "buyLimit" : "buyStop") : kind === 0 ? "sellLimit" : "sellStop");

  function go(n: number) {
    setStep(n);
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function send() {
    if (!asset || !lv || !plan) return;
    setErr(null);
    start(async () => {
      const r = await createPriceOrderAction({ login: p.login, symbol: asset.symbol, side: plan.side, kind: plan.kind, price: plan.entry, sl: plan.sl, tp1: plan.tp1, tp2: plan.tp2, tp3: plan.tp3, riskPct: risk, lots: 0, level: lv.key, hours }).catch(() => ({ ok: false, error: "values" }));
      if (!r.ok) return setErr(tp(`err_${r.error ?? "values"}`));
      setActive((a) => [...a, { id: -Date.now(), symbol: asset.symbol, level: lv.key, side: plan.side, kind: plan.kind, price: plan.entry }]);
      setDone({ symbol: asset.symbol, label: `${orderName(plan.side, plan.kind)} · ${tp(`lv_${lv.key}`)}`, entry: nf.format(plan.entry) });
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      router.refresh();
    });
  }
  function again() {
    setDone(null);
    setSym(null);
    setLvKey(null);
    setStep(1);
  }
  function cancel(id: number) {
    start(async () => {
      if (id > 0) await cancelPriceOrderAction(id, p.login).catch(() => null);
      setActive((a) => a.filter((o) => o.id !== id));
      router.refresh();
    });
  }

  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";
  const btn = "rounded-full bg-violet-400 px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:opacity-40";
  const ghost = "rounded-full border border-brand-hairline px-5 py-2.5 text-sm font-semibold text-brand-ink hover:border-violet-400/60";
  const STEPS = [t("s1"), t("s2"), t("s3"), t("s4")];

  return (
    <div className="flex flex-col gap-5">
      {!p.robotOk && (
        <p className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">
          ⚠️ {tp("err_robot")}{" "}
          <NextLink href={p.links.downloads} className="font-bold underline">
            {t("download")}
          </NextLink>
        </p>
      )}

      {done && (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-violet-400/50 bg-gradient-to-br from-violet-400/15 via-brand-surface to-brand-surface p-6 text-center shadow-[0_0_40px_rgba(167,139,250,0.2)]">
          <span className="text-5xl">🎉</span>
          <h2 className="font-display text-2xl font-bold text-chrome">{t("doneTitle")}</h2>
          <p className="max-w-xl text-sm text-brand-ink">{t("doneText", { login: p.login })}</p>
          <p className="rounded-xl bg-brand-surface-2/60 px-4 py-2 text-sm text-brand-ink">
            🎯 <b>{done.symbol}</b> · {done.label} · <span className="font-mono">{done.entry}</span>
          </p>
          <DoneActions
            extra={
              !full ? (
                <button type="button" onClick={again} className={ghost}>
                  ➕ {t("another")}
                </button>
              ) : undefined
            }
          />
        </section>
      )}

      {/* o que já está ativo nesta conta (não ativar 2x) */}
      <section className={`${card} ${active.length ? "border-violet-400/40" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-brand-ink">🎯 {t("activeTitle", { login: p.login })}</p>
          <span className="rounded-full bg-violet-400/15 px-2.5 py-0.5 text-xs font-bold text-violet-200">{t("count", { n: active.length, max: p.max })}</span>
        </div>
        {active.length === 0 ? (
          <p className="mt-1 text-xs text-brand-ink-dim">{t("activeNone")}</p>
        ) : (
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {active.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 rounded-xl bg-brand-bg/50 px-3 py-2 text-xs">
                <span>
                  <b className="text-brand-ink">{o.symbol}</b> · <span className={o.side === 0 ? "text-sky-300" : "text-amber-300"}>{orderName(o.side, o.kind)}</span>
                  {o.level ? ` · ${tp(`lv_${o.level}`)}` : ""}
                </span>
                <button type="button" disabled={pending} onClick={() => cancel(o.id)} className="font-semibold text-red-300 hover:underline">
                  {tp("cancel")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {full && !done && <p className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">{t("full", { max: p.max })}</p>}

      {!done && !full && (
        <div ref={box} className={`${card} scroll-mt-24`}>
          {/* passos */}
          <ol className="mb-4 grid grid-cols-4 gap-1.5">
            {STEPS.map((s, i) => (
              <li key={s} className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-bold ${step === i + 1 ? "bg-violet-400 text-brand-bg" : step > i + 1 ? "bg-violet-400/20 text-violet-200" : "bg-brand-bg/50 text-brand-ink-dim"}`}>
                {i + 1}. {s}
              </li>
            ))}
          </ol>

          {step === 1 && (
            <>
              <h2 className="font-display text-lg font-bold text-chrome">{t("h1")}</h2>
              <p className="mb-3 text-xs text-brand-ink-dim">{t("p1")}</p>
              <div className="mb-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {markets.map((m) => (
                  <button key={m.key} type="button" onClick={() => setMarket(m.key)} className={tileClass(market === m.key, "accent", true)}>
                    <TileBody icon={m.icon} label={t(`mk_${m.key}`)} />
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {p.assets
                  .filter((a) => a.cls === market)
                  .map((a) => {
                    const n = active.filter((o) => o.symbol === a.symbol).length;
                    return (
                      <button key={a.symbol} type="button" onClick={() => (setSym(a.symbol), setLvKey(null))} className={tileClass(sym === a.symbol, "accent", true)}>
                        <TileBody label={a.name} sub={n ? t("hasActive", { n }) : a.pair} />
                      </button>
                    );
                  })}
              </div>
            </>
          )}

          {step === 2 && asset && (
            <>
              <h2 className="font-display text-lg font-bold text-chrome">{t("h2", { name: asset.name })}</h2>
              <p className="mb-3 text-xs text-brand-ink-dim">{t("p2", { price: nf.format(asset.price) })}</p>
              <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {asset.levels.map((l) => {
                  const on = isActive(asset.symbol, l.key);
                  return (
                    <button key={l.key} type="button" disabled={on} onClick={() => setLvKey(l.key)} className={`${tileClass(lvKey === l.key, "accent", true)} disabled:opacity-40`}>
                      <TileBody icon={LV_ICON[l.key]} label={tp(`lv_${l.key}`)} sub={on ? t("already") : nf.format(l.v)} />
                    </button>
                  );
                })}
              </div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{tp("pickMode")}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(["retrace", "break"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className={tileClass(mode === m, "accent", true)}>
                    <TileBody icon={m === "retrace" ? "↩️" : "🚀"} label={tp(`mode_${m}`)} sub={tp(`mode_${m}Hint`)} />
                  </button>
                ))}
              </div>
              {plan && (
                <p className="mt-3 rounded-xl bg-violet-400/10 px-3 py-2 text-xs text-violet-100">
                  👉 {orderName(plan.side, plan.kind)} {t("at")} <b className="font-mono">{nf.format(plan.entry)}</b>
                </p>
              )}
              {tooClose && <p className="mt-2 rounded-xl border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">⚠ {tp("tooClose")}</p>}
            </>
          )}

          {step === 3 && plan && (
            <>
              <h2 className="font-display text-lg font-bold text-chrome">{t("h3")}</h2>
              <p className="mb-3 text-xs text-brand-ink-dim">{t("p3")}</p>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{tp("stop")}</p>
              <div className="mb-3 grid grid-cols-3 gap-1.5">
                {[0.5, 1, 1.5].map((m) => (
                  <button key={m} type="button" onClick={() => setMult(m)} className={tileClass(mult === m, "accent", true)}>
                    <TileBody label={`${m}× ATR`} sub={t(m === 0.5 ? "stopTight" : m === 1 ? "stopStd" : "stopWide")} />
                  </button>
                ))}
              </div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{tp("risk")}</p>
              <div className="mb-3 grid grid-cols-3 gap-1.5">
                {[0.5, 1, 2].map((r) => (
                  <button key={r} type="button" onClick={() => setRisk(r)} className={tileClass(risk === r, "accent", true)}>
                    <TileBody label={`${r}%`} sub={t("ofBalance")} />
                  </button>
                ))}
              </div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{tp("valid")}</p>
              <div className="grid grid-cols-4 gap-1.5">
                {[4, 24, 72, 0].map((h) => (
                  <button key={h} type="button" onClick={() => setHours(h)} className={tileClass(hours === h, "accent", true)}>
                    <TileBody label={h ? `${h} h` : tp("noExpiry")} />
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 4 && asset && plan && lv && (
            <>
              <h2 className="font-display text-lg font-bold text-chrome">{t("h4")}</h2>
              <p className="mb-3 text-xs text-brand-ink-dim">{tp("howRobot")}</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                <Box label={orderName(plan.side, plan.kind)} value={nf.format(plan.entry)} tone={plan.side === 0 ? "text-sky-300" : "text-amber-300"} />
                <Box label={tp("sl")} value={nf.format(plan.sl)} tone="text-red-300" />
                <Box label={`${tp("tp1")} · 0,8R`} value={nf.format(plan.tp1)} tone="text-brand-accent" />
                <Box label={`${tp("tp2")} · 1,6R`} value={nf.format(plan.tp2)} tone="text-brand-accent" />
                <Box label={`${tp("tp3")} · 2,6R`} value={nf.format(plan.tp3)} tone="text-brand-accent" />
              </div>
              <ul className="mt-3 grid gap-1 text-xs text-brand-ink">
                <li>🎯 {asset.name} · {tp(`lv_${lv.key}`)} · {tp(`mode_${mode}`)}</li>
                <li>🛡️ {tp("risk")} {risk}% · {tp("valid")} {hours ? `${hours} h` : tp("noExpiry")}</li>
                <li>🖥️ {t("account", { login: p.login })}</li>
              </ul>
              {err && <p className="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">{err}</p>}
            </>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            {step > 1 ? (
              <button type="button" onClick={() => go(step - 1)} className={ghost}>
                ← {t("back")}
              </button>
            ) : (
              <span />
            )}
            {step < 4 ? (
              <button type="button" disabled={(step === 1 && !sym) || (step === 2 && !lv)} onClick={() => go(step + 1)} className={btn}>
                {t("next")} →
              </button>
            ) : (
              <button type="button" disabled={pending || !p.robotOk} onClick={send} className={btn}>
                {pending ? tp("sending") : `🚀 ${t("send")}`}
              </button>
            )}
          </div>
        </div>
      )}
      <p className="text-center text-[11px] text-brand-ink-dim">
        {t("chartHint")}{" "}
        <NextLink href={p.links.tools} className="font-semibold text-violet-300 hover:underline">
          {t("chartLink")} →
        </NextLink>
      </p>
    </div>
  );
}

function Box({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-brand-hairline bg-brand-bg/50 p-2">
      <p className="text-[10px] uppercase text-brand-ink-dim">{label}</p>
      <p className={`font-mono text-sm font-bold ${tone}`}>{value}</p>
    </div>
  );
}
