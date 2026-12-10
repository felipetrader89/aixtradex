"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cancelPriceOrderAction, createPriceOrderAction, listPriceOrdersAction, type PriceOrderView } from "@/app/actions/price-orders";
import { DoneActions } from "@/components/ui/DoneActions";

export type PaLevel = { key: string; v: number };

// OPERAR PREÇO / PRICE ACTION (2026-12-06, aprovado pelo Alesson). Embaixo do gráfico da Mesa Pro:
// 1) escolhe o nível (máx/mín/abertura/fechamento de ontem, máx/mín da semana, resistência/suporte da IA)
// 2) RETRAÇÃO (ordem limit: na máxima vende, no fundo compra) ou ROMPIMENTO (ordem stop: a favor da quebra)
// 3) stop pelo ATR (0,5x / 1x / 1,5x) além do nível; alvos pelas regras dos sinais (0,8R / 1,6R / 2,6R) ou à mão
// 4) risco % do saldo (ou lote fixo) e validade -> o robô v7.9.13 põe 3 pendentes (TP1/TP2/TP3) e sobe o stop pra entrada no TP1.
const R = [0.8, 1.6, 2.6];

export function PriceActionPanel({ login, symbol, digits, price, atr, levels }: { login: string | null; symbol: string; digits: number; price: number; atr: number | null; levels: PaLevel[] }) {
  const t = useTranslations("Portal.pa");
  const locale = useLocale();
  const [lv, setLv] = useState<PaLevel | null>(null);
  const [mode, setMode] = useState<"retrace" | "break">("retrace");
  const [mult, setMult] = useState(1);
  const [risk, setRisk] = useState(1);
  const [hours, setHours] = useState(24);
  const [manual, setManual] = useState<{ sl: string; tp1: string; tp2: string; tp3: string } | null>(null);
  const [orders, setOrders] = useState<PriceOrderView[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const nf = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }), [locale, digits]);

  useEffect(() => {
    if (!login) return;
    let alive = true;
    listPriceOrdersAction(login).then((o) => alive && setOrders(o.filter((x) => x.symbol === symbol)));
    return () => {
      alive = false;
    };
  }, [login, symbol]);

  // plano sugerido pro nível escolhido
  const plan = useMemo(() => {
    if (!lv) return null;
    const above = lv.v > price;
    // retração: acima = vende (limit) | abaixo = compra (limit); rompimento: acima = compra (stop) | abaixo = vende (stop)
    const side: 0 | 1 = mode === "retrace" ? (above ? 1 : 0) : above ? 0 : 1;
    const kind: 0 | 1 = mode === "retrace" ? 0 : 1;
    const d = (atr && atr > 0 ? atr : price * 0.003) * mult;
    const sl = side === 0 ? lv.v - d : lv.v + d;
    const dist = Math.abs(lv.v - sl);
    const tps = R.map((r) => (side === 0 ? lv.v + dist * r : lv.v - dist * r));
    return { side, kind, entry: lv.v, sl, tp1: tps[0], tp2: tps[1], tp3: tps[2] };
  }, [lv, mode, mult, atr, price]);

  const fin = plan
    ? {
        ...plan,
        sl: manual ? Number(manual.sl.replace(",", ".")) : plan.sl,
        tp1: manual ? Number(manual.tp1.replace(",", ".")) : plan.tp1,
        tp2: manual ? Number(manual.tp2.replace(",", ".")) : plan.tp2,
        tp3: manual ? Number(manual.tp3.replace(",", ".")) : plan.tp3,
      }
    : null;

  const send = () =>
    start(async () => {
      if (!login || !fin || !lv) return;
      const r = await createPriceOrderAction({ login, symbol, side: fin.side, kind: fin.kind, price: fin.entry, sl: fin.sl, tp1: fin.tp1, tp2: fin.tp2, tp3: fin.tp3, riskPct: risk, lots: 0, level: lv.key, hours });
      setMsg(r.ok ? { ok: true, text: t("sent") } : { ok: false, text: t(`err_${r.error ?? "values"}`) });
      if (r.ok) {
        setLv(null);
        setManual(null);
        listPriceOrdersAction(login).then((o) => setOrders(o.filter((x) => x.symbol === symbol)));
      }
    });
  const cancel = (id: number) =>
    start(async () => {
      if (!login) return;
      await cancelPriceOrderAction(id, login);
      setOrders((o) => o.map((x) => (x.id === id ? { ...x, status: "cancelled" } : x)));
    });

  const chip = (on: boolean) => `rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${on ? "border-brand-accent/60 bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`;

  return (
    <section className="rounded-2xl border border-amber-300/40 bg-gradient-to-b from-amber-300/5 to-brand-surface/90 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-200">⚡ {t("title")}</h3>
        <p className="text-[11px] text-brand-ink-dim">{t("intro")}</p>
      </div>

      {/* 1. nível */}
      <p className="mb-1.5 text-[11px] font-semibold text-brand-ink-dim">1. {t("pickLevel")}</p>
      <div className="mb-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {levels.map((l) => (
          <button key={l.key} type="button" onClick={() => (setLv(l), setManual(null), setMsg(null))} className={`${chip(lv?.key === l.key)} flex flex-col items-start`}>
            <span>{t(`lv_${l.key}`)}</span>
            <span className="font-mono text-[11px] opacity-80">{nf.format(l.v)}</span>
          </button>
        ))}
      </div>

      {lv && fin && (
        <>
          {/* 2. retração ou rompimento */}
          <p className="mb-1.5 text-[11px] font-semibold text-brand-ink-dim">2. {t("pickMode")}</p>
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {(["retrace", "break"] as const).map((m) => (
              <button key={m} type="button" onClick={() => (setMode(m), setManual(null))} className={`${chip(mode === m)} text-left`}>
                <b className="block">{t(`mode_${m}`)}</b>
                <span className="text-[10px] font-normal opacity-80">{t(`mode_${m}Hint`)}</span>
              </button>
            ))}
          </div>

          {/* 3. stop e alvos */}
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-brand-ink-dim">3. {t("stop")}</span>
            {[0.5, 1, 1.5].map((m) => (
              <button key={m} type="button" onClick={() => (setMult(m), setManual(null))} className={chip(mult === m && !manual)}>
                {m}× ATR
              </button>
            ))}
            <button type="button" onClick={() => setManual(manual ? null : { sl: String(fin.sl.toFixed(digits)), tp1: String(fin.tp1.toFixed(digits)), tp2: String(fin.tp2.toFixed(digits)), tp3: String(fin.tp3.toFixed(digits)) })} className={chip(Boolean(manual))}>
              ✎ {t("manual")}
            </button>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            <Box label={t(fin.side === 0 ? (fin.kind === 0 ? "buyLimit" : "buyStop") : fin.kind === 0 ? "sellLimit" : "sellStop")} value={nf.format(fin.entry)} tone={fin.side === 0 ? "text-sky-300" : "text-amber-300"} />
            {(["sl", "tp1", "tp2", "tp3"] as const).map((k) =>
              manual ? (
                <label key={k} className="rounded-xl border border-brand-hairline bg-brand-bg/50 p-2 text-[10px] uppercase text-brand-ink-dim">
                  {t(k)}
                  <input value={manual[k]} onChange={(e) => setManual({ ...manual, [k]: e.target.value })} inputMode="decimal" className="mt-0.5 w-full bg-transparent font-mono text-sm font-bold text-brand-ink outline-none" />
                </label>
              ) : (
                <Box key={k} label={k === "sl" ? t("sl") : `${t(k)} · ${R[Number(k.slice(2)) - 1]}R`} value={nf.format(fin[k])} tone={k === "sl" ? "text-red-300" : "text-brand-accent"} />
              ),
            )}
          </div>
          {/* 07/12: entrada colada no preço = a corretora recusa a pendente (distância mínima) ou ela dispara na hora */}
          {Math.abs(fin.entry - price) < (atr && atr > 0 ? atr * 0.15 : price * 0.0005) && (
            <p className="mb-3 rounded-xl border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">⚠ {t("tooClose")}</p>
          )}

          {/* 4. risco e validade */}
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-brand-ink-dim">4. {t("risk")}</span>
            {[0.5, 1, 2].map((r) => (
              <button key={r} type="button" onClick={() => setRisk(r)} className={chip(risk === r)}>
                {r}%
              </button>
            ))}
            <span className="ml-2 text-[11px] font-semibold text-brand-ink-dim">{t("valid")}</span>
            {[4, 24, 72, 0].map((h) => (
              <button key={h} type="button" onClick={() => setHours(h)} className={chip(hours === h)}>
                {h ? `${h} h` : t("noExpiry")}
              </button>
            ))}
          </div>
          <button type="button" disabled={pending || !login} onClick={send} className="w-full rounded-xl bg-amber-300 px-4 py-3 text-sm font-extrabold text-brand-bg shadow-[0_0_22px_rgba(252,211,77,0.3)] hover:brightness-110 disabled:opacity-50">
            {pending ? t("sending") : t("confirm")}
          </button>
          <p className="mt-2 text-[11px] text-brand-ink-dim">{t("howRobot")}</p>
        </>
      )}
      {/* 2026-12-10 (regra do Alesson): toda estratégia ativada termina com Parabéns + confete + Dashboard/Sala de Operações */}
      {msg?.ok && (
        <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-brand-accent/40 bg-brand-accent/10 p-3 text-center">
          <p className="text-sm font-bold text-brand-accent">🎉 {t("doneTitle")}</p>
          <p className="text-xs text-brand-ink">{msg.text}</p>
          <DoneActions small />
        </div>
      )}
      {msg && !msg.ok && <p className="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">{msg.text}</p>}

      {orders.length > 0 && (
        <div className="mt-4 border-t border-brand-hairline pt-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{t("myOrders")}</p>
          <ul className="grid gap-1.5">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-bg/50 px-3 py-2 text-xs">
                <span>
                  <b className={o.side === 0 ? "text-sky-300" : "text-amber-300"}>{t(o.side === 0 ? (o.kind === 0 ? "buyLimit" : "buyStop") : o.kind === 0 ? "sellLimit" : "sellStop")}</b> <span className="font-mono">{nf.format(o.price)}</span> · SL{" "}
                  <span className="font-mono">{nf.format(o.sl)}</span> · TP3 <span className="font-mono">{nf.format(o.tp3)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="rounded-full bg-brand-surface-2 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-ink-dim">{t(`st_${o.status}`)}</span>
                  {(o.status === "pending" || o.status === "sent") && (
                    <button type="button" onClick={() => cancel(o.id)} className="text-[11px] font-semibold text-red-300 hover:underline">
                      {t("cancel")}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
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
