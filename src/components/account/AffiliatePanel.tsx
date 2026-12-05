"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { requestPayoutAction, saveWalletAction } from "@/app/actions/affiliate";
import type { AffiliateSummary } from "@/lib/affiliates";

type Rules = { l1: number; l2: number; l3: number; tiers: { min: number; extra: number }[]; hold: number; min: number };

// Painel do afiliado (2026-12-05): link + copiar/compartilhar, saldos, rede, regras, carteira e saque.
export function AffiliatePanel({ summary: s, link, rules, paused = false }: { summary: AffiliateSummary; link: string; rules: Rules; paused?: boolean }) {
  const t = useTranslations("Portal.aff");
  const locale = useLocale();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [network, setNetwork] = useState(s.network ?? "TRC20");
  const [address, setAddress] = useState(s.address ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const usd = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "short" });
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* sem área de transferência */
    }
  };
  const share = async () => {
    const text = t("shareText", { link });
    if (navigator.share) {
      try {
        await navigator.share({ text, url: link });
        return;
      } catch {
        /* cancelado */
      }
    }
    window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t("shareText", { link: "" }))}`, "_blank", "noopener");
  };
  const saveWallet = () =>
    start(async () => {
      const r = await saveWalletAction(network, address);
      setMsg({ ok: r.ok, text: r.ok ? t("walletSaved") : t("walletError") });
      if (r.ok) router.refresh();
    });
  const payout = () =>
    start(async () => {
      const r = await requestPayoutAction();
      setMsg({ ok: r.ok, text: r.ok ? t("payoutOk", { v: usd.format(r.amount ?? 0) }) : t(r.error === "min" ? "payoutMin" : r.error === "address" ? "payoutAddress" : "payoutError", { min: usd.format(rules.min) }) });
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-5">
      {/* link */}
      <section className="overflow-hidden rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/15 via-brand-surface-2 to-brand-surface p-4 sm:p-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("linkTitle")}</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <code className="min-w-0 flex-1 truncate rounded-xl border border-brand-hairline bg-brand-bg/60 px-3 py-3 font-mono text-sm text-brand-ink">{link}</code>
          <div className="flex gap-2">
            <button type="button" onClick={copy} className="flex-1 rounded-xl bg-brand-accent px-4 py-3 text-sm font-bold text-brand-bg hover:brightness-110 sm:flex-none">
              {copied ? t("copied") : t("copy")}
            </button>
            <button type="button" onClick={share} className="flex-1 rounded-xl border border-brand-accent/50 px-4 py-3 text-sm font-semibold text-brand-accent hover:bg-brand-accent/10 sm:flex-none">
              {t("share")}
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-brand-ink-dim">{t("linkHint", { code: s.code })}</p>
        {s.blocked && <p className="mt-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-300">{t("blocked")}</p>}
        {paused && <p className="mt-2 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("paused")}</p>}
      </section>

      {/* saldos */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([
          [t("available"), s.available, "text-brand-accent"],
          [t("holding"), s.holding, "text-amber-200"],
          [t("requested"), s.requested, "text-sky-300"],
          [t("paid"), s.paid, "text-brand-ink"],
        ] as const).map(([label, v, tone]) => (
          <div key={label} className={card}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{label}</p>
            <p className={`mt-1 font-display text-2xl font-bold ${tone}`}>{usd.format(v)}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* rede e regras */}
        <section className={card}>
          <h2 className="font-display text-base font-bold text-chrome">{t("networkTitle")}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {([
              [t("level", { n: 1 }), s.counts.l1, `${s.pct1}%`],
              [t("level", { n: 2 }), s.counts.l2, `${rules.l2}%`],
              [t("level", { n: 3 }), s.counts.l3, `${rules.l3}%`],
            ] as const).map(([l, n, p]) => (
              <div key={l} className="rounded-xl bg-brand-surface-2 px-2 py-3">
                <p className="text-[10px] uppercase text-brand-ink-dim">{l}</p>
                <p className="font-display text-xl font-bold text-brand-ink">{n}</p>
                <p className="text-xs font-bold text-brand-accent">{p}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-brand-ink-dim">
            {t("actives", { n: s.counts.active })} {s.nextTier ? t("nextTier", { n: s.nextTier.min - s.counts.active, extra: s.nextTier.extra }) : t("topTier")}
          </p>
          <ul className="mt-4 grid gap-1.5 text-xs leading-relaxed text-brand-ink">
            <li>✅ {t("rule1", { l1: rules.l1, l2: rules.l2, l3: rules.l3 })}</li>
            <li>📅 {t("rule2")}</li>
            <li>🚀 {t("rule3", { a: rules.tiers[0]?.min ?? 10, ea: rules.tiers[0]?.extra ?? 5, b: rules.tiers[1]?.min ?? 25, eb: rules.tiers[1]?.extra ?? 10 })}</li>
            <li>🧪 {t("rule4")}</li>
            <li>⏳ {t("rule5", { d: rules.hold, min: usd.format(rules.min) })}</li>
          </ul>
        </section>

        {/* carteira e saque */}
        <section className={card}>
          <h2 className="font-display text-base font-bold text-chrome">{t("walletTitle")}</h2>
          <p className="mt-1 text-xs text-brand-ink-dim">{t("walletHint")}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select value={network} onChange={(e) => setNetwork(e.target.value)} className="rounded-xl border border-brand-hairline bg-brand-bg px-3 py-2 text-sm text-brand-ink">
              <option value="TRC20">USDT · TRC20 (Tron)</option>
              <option value="BEP20">USDT · BEP20 (BNB Chain)</option>
            </select>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={network === "TRC20" ? "T..." : "0x..."}
              className="min-w-0 flex-1 rounded-xl border border-brand-hairline bg-brand-bg px-3 py-2 font-mono text-xs text-brand-ink"
            />
            <button type="button" disabled={pending} onClick={saveWallet} className="rounded-xl border border-brand-accent/50 px-4 py-2 text-sm font-semibold text-brand-accent hover:bg-brand-accent/10 disabled:opacity-50">
              {t("save")}
            </button>
          </div>
          <button
            type="button"
            disabled={pending || s.available < rules.min || !s.address}
            onClick={payout}
            className="mt-4 w-full rounded-xl bg-brand-accent px-4 py-3 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-40"
          >
            {t("payoutBtn", { v: usd.format(s.available) })}
          </button>
          <p className="mt-2 text-[11px] text-brand-ink-dim">{t("payoutHint", { min: usd.format(rules.min) })}</p>
          {msg && <p className={`mt-2 text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
        </section>
      </div>

      {/* indicados diretos e comissões */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <h2 className="font-display text-base font-bold text-chrome">{t("directsTitle")}</h2>
          {s.directs.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-brand-hairline p-4 text-sm text-brand-ink-dim">{t("directsEmpty")}</p>
          ) : (
            <ul className="mt-3 grid max-h-80 gap-1.5 overflow-y-auto">
              {s.directs.map((d, i) => (
                <li key={i} className="flex items-center justify-between rounded-xl bg-brand-surface-2 px-3 py-2 text-sm">
                  <span className="text-brand-ink">{d.name}</span>
                  <span className="text-xs text-brand-ink-dim">
                    {d.country ?? ""} {d.at ? `· ${date.format(new Date(d.at))}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={card}>
          <h2 className="font-display text-base font-bold text-chrome">{t("commTitle")}</h2>
          {s.commissions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-brand-hairline p-4 text-sm text-brand-ink-dim">{t("commEmpty")}</p>
          ) : (
            <ul className="mt-3 grid max-h-80 gap-1.5 overflow-y-auto">
              {s.commissions.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-brand-surface-2 px-3 py-2 text-xs">
                  <span className="min-w-0 text-brand-ink">
                    {t("level", { n: c.level })} · {t(`plan_${c.plan}`)} · {c.pct}% {t("of")} {usd.format(c.base)}
                    <span className="block text-[10px] text-brand-ink-dim">{date.format(new Date(c.at))}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <b className="block font-mono text-sm text-brand-accent">{usd.format(c.amount)}</b>
                    <span className="text-[10px] text-brand-ink-dim">{t(`st_${c.status}`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
