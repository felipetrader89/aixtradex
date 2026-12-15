"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { buyAddonAction } from "@/app/actions/addons";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { useNow } from "@/components/account/Countdown";

// LOJA DOS ADICIONAIS (2026-12-05): escolhe a licença, quantas estratégias/contas a mais, vê o total e compra.
// O pedido cai em Pedidos com o valor exato pra pagar em USDT/USDC (igual aos planos).
export type ShopLicense = {
  id: string;
  key: string;
  plan: "monthly" | "lifetime" | "trial";
  tier: "full" | "start" | "pro";
  slots: number;
  baseSlots: number;
  bonusSlots: number;
  extraSlots: number;
  extraUntil: string | null;
  maxAccounts: number;
  usedAccounts: number;
  extraAccounts: number;
  proUntil: string | null; // Vitalícia: ferramentas Pro até (2026-12-14)
};

function Meter({ total, filled, extra, max, color }: { total: number; filled: number; extra: number; max: number; color: string }) {
  return (
    <div className="flex flex-wrap gap-1" aria-hidden>
      {Array.from({ length: max }, (_, i) => {
        const on = i < total;
        const isExtra = i >= total - extra && i < total;
        const isNew = i >= total && i < total + filled;
        return (
          <span
            key={i}
            className={`h-3 w-3 rounded-[4px] transition-all duration-300 ${isNew ? "scale-110 animate-pulse" : ""}`}
            style={{ background: isNew ? color : on ? (isExtra ? `${color}aa` : color) : "rgba(255,255,255,0.08)", boxShadow: isNew || on ? `0 0 8px ${color}66` : undefined }}
          />
        );
      })}
    </div>
  );
}

export function AddonShop({
  locale,
  licenses,
  slotsOnSale,
  slotPrices,
  pack,
  accPrice,
  accRegular,
  launchEnds,
  proPrice,
  maxSlots,
}: {
  locale: string;
  licenses: ShopLicense[];
  slotsOnSale: boolean;
  slotPrices: number[];
  pack: { qty: number; price: number };
  accPrice: Record<ShopLicense["plan"], number>;
  accRegular: Record<ShopLicense["plan"], number>;
  launchEnds: string | null;
  proPrice: number;
  maxSlots: number;
}) {
  const t = useTranslations("Portal.addons");
  const router = useRouter();
  const [lid, setLid] = useState(licenses[0]?.id ?? "");
  const [slotQty, setSlotQty] = useState(licenses[0]?.extraSlots ?? 0);
  const [accQty, setAccQty] = useState(0);
  const [proQty, setProQty] = useState(1);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  // datas só depois de montar (servidor em UTC x aparelho no fuso do cliente = erro de hidratação)
  const now = useNow(60_000);
  const lic = licenses.find((l) => l.id === lid) ?? licenses[0];
  if (!lic) return <p className="text-sm text-brand-ink-dim">{t("noLicense")}</p>;
  const money = (n: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  const slotRoom = Math.max(0, maxSlots - lic.baseSlots);   // 2026-12-15: dá pra passar do limite do plano (até maxSlots)
  const accRoom = Math.max(0, 20 - lic.maxAccounts);
  const canAcc = lic.plan !== "trial";   // 2026-12-14: Start e Pro também compram conta extra
  const sp = (q: number) => slotPrices[q - 1] ?? q * 10;
  const ap = accPrice[lic.plan];
  const accReg = accRegular[lic.plan];
  const accPromo = ap < accReg;
  const fmtDate = (iso: string) => (now == null ? "" : new Date(iso).toLocaleDateString(locale));
  const proOn = lic?.proUntil && now != null ? new Date(lic.proUntil).getTime() > now : true;
  const buy = (kind: "slot" | "account" | "pro", qty: number) =>
    start(async () => {
      setErr(null);
      const r = await buyAddonAction(lic.id, kind, qty, locale);
      if (!r.ok) return setErr(t(`err_${r.error}`));
      router.push(`/${locale}/account/orders`);
      router.refresh();
    });
  const planName = (p: string) => t(`plan_${p}`);

  return (
    <div className="flex flex-col gap-5">
      {licenses.length > 1 && (
        <div>
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">{t("pickLicense")}</p>
          <div className={tileGrid(4, 2)}>
            {licenses.map((l) => (
              <button key={l.id} type="button" onClick={() => { setLid(l.id); setSlotQty(l.extraSlots); setAccQty(0); }} className={tileClass(l.id === lic.id, "accent", true)}>
                <TileBody icon={l.plan === "lifetime" ? "♾️" : l.plan === "monthly" ? "📅" : "🎫"} label={l.tier === "start" ? t("plan_start") : l.tier === "pro" ? t("plan_pro") : planName(l.plan)} sub={`${l.key.slice(0, 8)}…`} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2026-12-14 VITALÍCIA: ferramentas Pro (sala de sinais completa, Mesa Pro, Price Action, notícias) - 3 meses incluídos, depois mensal */}
      {lic.plan === "lifetime" && lic.proUntil && (
        <section id="pro" className="relative scroll-mt-24 overflow-hidden rounded-3xl border border-violet-300/40 bg-gradient-to-br from-violet-400/[0.12] via-brand-surface to-brand-bg p-5">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-400/20 blur-3xl" />
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 lg:max-w-md">
              <p className="text-4xl">♾️</p>
              <h2 className="mt-2 font-display text-xl font-extrabold text-chrome">{t("proTitle")}</h2>
              <p className="mt-1 text-sm text-brand-ink-dim">{t("proText", { price: money(proPrice) })}</p>
              <p className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-bold ${proOn ? "bg-violet-300/15 text-violet-200" : "bg-amber-300/15 text-amber-200"}`}>
                {proOn ? t("proUntil", { date: fmtDate(lic.proUntil) }) : t("proEnded", { date: fmtDate(lic.proUntil) })}
              </p>
              <ul className="mt-3 grid gap-1 text-sm text-brand-ink">
                {(t.raw("proItems") as string[]).map((it) => (
                  <li key={it} className="flex gap-2">
                    <span className="text-violet-300">✓</span>
                    {it}
                  </li>
                ))}
              </ul>
            </div>
            <div className="w-full lg:max-w-sm">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">{t("proHowLong")}</p>
              <div className={tileGrid(4, 2)}>
                {[1, 3, 6, 12].map((q) => (
                  <button key={q} type="button" onClick={() => setProQty(q)} className={tileClass(proQty === q, "violet", true)}>
                    <TileBody label={t("proMonths", { n: q })} sub={money(q * proPrice)} />
                  </button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-bg/60 p-3">
                <div>
                  <p className="text-xs text-brand-ink-dim">{t("proTotal", { n: proQty * 30 })}</p>
                  <p className="font-display text-2xl font-extrabold text-violet-200">{money(proQty * proPrice)}</p>
                </div>
                <button type="button" disabled={pending} onClick={() => buy("pro", proQty)} className="rounded-xl bg-violet-300 px-5 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(196,181,253,0.4)] transition hover:brightness-110 disabled:opacity-40">
                  {proOn ? t("proExtend") : t("proRenew")}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-brand-ink-dim">{t("proNote")}</p>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ESTRATÉGIAS EXTRAS */}
        <section className="relative overflow-hidden rounded-3xl border border-sky-400/30 bg-gradient-to-br from-sky-400/10 via-brand-surface to-brand-bg p-5">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky-400/20 blur-3xl" />
          <p className="text-4xl">🧠</p>
          <h2 className="mt-2 font-display text-xl font-extrabold text-chrome">{t("slotTitle")}</h2>
          <p className="mt-1 text-sm text-brand-ink-dim">{t("slotText")}</p>
          <p className="mt-3 text-xs text-brand-ink-dim">
            {t("youHave", { n: lic.slots })}
            {lic.extraSlots > 0 && lic.extraUntil && <span className="ml-1 text-sky-200">· {t("extraUntil", { n: lic.extraSlots, date: fmtDate(lic.extraUntil) })}</span>}
            {lic.bonusSlots > 0 && <span className="ml-1 text-amber-200">· {t("bonusForever", { n: lic.bonusSlots })}</span>}
          </p>
          <div className="mt-2">
            <Meter total={lic.slots} filled={slotQty} extra={lic.slots - lic.baseSlots} max={maxSlots} color="#38bdf8" />
          </div>
          {!slotsOnSale ? (
            <p className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">⏳ {t("slotSoon")}</p>
          ) : slotRoom === 0 ? (
            <p className="mt-4 text-xs text-brand-ink-dim">{t("slotMax")}</p>
          ) : (
            <>
              <p className="mb-1.5 mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">{t("howMany")}</p>
              <div className={tileGrid(5, 3)}>
                {Array.from({ length: slotRoom }, (_, i) => i + 1).map((q) => (
                  <button key={q} type="button" onClick={() => setSlotQty(q)} className={tileClass(slotQty === q, "sky", true)}>
                    <TileBody label={pack.qty > 0 && q === pack.qty ? `+${q} ⭐` : `+${q}`} sub={money(sp(q))} />
                  </button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-bg/60 p-3">
                <div>
                  <p className="text-xs text-brand-ink-dim">{t("total30")}</p>
                  <p className="font-display text-2xl font-extrabold text-sky-200">
                    {pack.qty > 0 && slotQty >= pack.qty && <span className="mr-2 text-sm font-medium text-brand-ink-dim line-through">{money(slotQty * 10)}</span>}
                    {money(slotQty ? sp(slotQty) : 0)}
                  </p>
                </div>
                <button type="button" disabled={!slotQty || pending} onClick={() => buy("slot", slotQty)} className="rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(56,189,248,0.4)] transition hover:brightness-110 disabled:opacity-40">
                  {t("buy")}
                </button>
              </div>
              {pack.qty > 0 && slotRoom >= pack.qty && <p className="mt-2 text-[11px] font-semibold text-sky-200">⭐ {t("packNote", { n: pack.qty, price: money(pack.price) })}</p>}
              <p className="mt-2 text-[11px] text-brand-ink-dim">{t("slotNote")}</p>
            </>
          )}
        </section>

        {/* CONTAS MT4 EXTRAS */}
        <section className="relative overflow-hidden rounded-3xl border border-brand-accent/30 bg-gradient-to-br from-brand-accent/10 via-brand-surface to-brand-bg p-5">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-accent/20 blur-3xl" />
          <p className="text-4xl">🖥️</p>
          <h2 className="mt-2 font-display text-xl font-extrabold text-chrome">{t("accTitle")}</h2>
          <p className="mt-1 text-sm text-brand-ink-dim">{lic.plan === "monthly" ? t("accTextMonthly") : t("accTextLifetime")}</p>
          {accPromo && launchEnds && (
            <p className="mt-2 inline-block rounded-full bg-amber-300/15 px-3 py-1 text-xs font-bold text-amber-200">
              🔥 {t("accLaunch", { price: money(ap), regular: money(accReg), date: fmtDate(launchEnds) })}
            </p>
          )}
          <p className="mt-3 text-xs text-brand-ink-dim">{t("accHave", { used: lic.usedAccounts, max: lic.maxAccounts })}</p>
          <div className="mt-2">
            <Meter total={lic.maxAccounts} filled={accQty} extra={lic.extraAccounts} max={20} color="#33d6a0" />
          </div>
          {!canAcc ? (
            <p className="mt-4 text-xs text-brand-ink-dim">{t("accTrial")}</p>
          ) : accRoom === 0 ? (
            <p className="mt-4 text-xs text-brand-ink-dim">{t("accMax")}</p>
          ) : (
            <>
              <p className="mb-1.5 mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">{t("howMany")}</p>
              <div className={tileGrid(5, 3)}>
                {Array.from({ length: Math.min(accRoom, 5) }, (_, i) => i + 1).map((q) => (
                  <button key={q} type="button" onClick={() => setAccQty(q)} className={tileClass(accQty === q, "accent", true)}>
                    <TileBody label={`+${q}`} sub={money(q * ap)} />
                  </button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-bg/60 p-3">
                <div>
                  <p className="text-xs text-brand-ink-dim">{lic.plan === "monthly" ? t("totalMonthly") : t("totalOnce")}</p>
                  <p className="font-display text-2xl font-extrabold text-brand-accent">
                    {accPromo && accQty > 0 && <span className="mr-2 text-sm font-medium text-brand-ink-dim line-through">{money(accQty * accReg)}</span>}
                    {money(accQty * ap)}
                  </p>
                </div>
                <button type="button" disabled={!accQty || pending} onClick={() => buy("account", accQty)} className="rounded-xl bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.4)] transition hover:brightness-110 disabled:opacity-40">
                  {t("buy")}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      {err && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}
      <p className="text-[11px] text-brand-ink-dim">{t("payNote")}</p>
    </div>
  );
}
