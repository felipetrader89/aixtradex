"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { GlowCard } from "@/components/brand/GlowCard";
import { CopyButton } from "@/components/ui/CopyButton";
import { orderStatusAction } from "@/app/actions/checkout";
import type { MethodKey, PublicPaymentMethod } from "@/lib/payment-methods";

// TELA DE PAGAMENTO (2026-11-30, pedido do Alesson antes do lançamento): escolha da forma em abas, QR Code do endereço,
// valor exato do pedido em destaque, tempo de reserva e status ao vivo ("aguardando" → "confirmado" sem recarregar).
// Usada no checkout e em Minha Conta → Pedidos. O valor exato é o que confirma sozinho (Binance ou carteira própria).

const RESERVE_MIN = 60;
const COIN: Partial<Record<MethodKey, string>> = { binancePay: "USDT", usdtTrc20: "USDT", usdtBep20: "USDT", usdtErc20: "USDT", usdc: "USDC" };
const NET: Partial<Record<MethodKey, string>> = { usdtTrc20: "TRC-20 (Tron)", usdtBep20: "BEP-20 (BNB Smart Chain)", usdtErc20: "ERC-20 (Ethereum)", usdc: "BASE" };

function mmss(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function PaymentBox({
  methods,
  amount,
  orderCode,
  createdAt,
  dmHref,
  poll = false,
}: {
  methods: PublicPaymentMethod[];
  amount: string;
  orderCode?: string;
  createdAt?: string;
  dmHref: string;
  poll?: boolean; // Minha Conta: a própria tela confere o pedido (no checkout quem confere é o fluxo)
}) {
  const t = useTranslations("Payment.box");
  const tp = useTranslations("Payment");
  const router = useRouter();
  const list = methods.filter((m) => m.auto && COIN[m.key]);
  const [key, setKey] = useState<MethodKey | undefined>(list[0]?.key);
  const method = list.find((m) => m.key === key) ?? list[0];
  const isPay = method?.key === "binancePay";
  const coin = method ? COIN[method.key]! : "USDT";

  // QR Code do endereço (gerado no navegador). Binance Pay usa o Pay ID, sem QR.
  const [qr, setQr] = useState<{ value: string; svg: string } | null>(null);
  const qrValue = method && !isPay ? method.value : "";
  useEffect(() => {
    if (!qrValue) return;
    let alive = true;
    QRCode.toString(qrValue, { type: "svg", margin: 1, width: 196, errorCorrectionLevel: "M", color: { dark: "#06110d", light: "#ffffff" } })
      .then((svg) => alive && setQr({ value: qrValue, svg }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [qrValue]);

  // relógio do tempo de reserva
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  const end = createdAt ? new Date(createdAt).getTime() + RESERVE_MIN * 60_000 : null;
  const left = end && now ? end - now : null;

  // status ao vivo (Minha Conta)
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    if (!poll || !orderCode || paid) return;
    const timer = setInterval(async () => {
      const status = await orderStatusAction(orderCode).catch(() => null);
      if (status === "paid") {
        setPaid(true);
        router.refresh();
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [poll, orderCode, paid, router]);

  if (!method) return null;

  if (paid) {
    return (
      <GlowCard className="border border-brand-accent/60 text-center">
        <p className="text-4xl">✅</p>
        <p className="mt-2 font-display text-xl font-bold text-chrome">{t("paidTitle")}</p>
        <p className="mt-1 text-sm text-brand-ink-dim">{t("paidBody")}</p>
      </GlowCard>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* valor + tempo */}
      <GlowCard className="border border-brand-accent/50 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-accent">{t("amountLabel")}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <span className="rounded-xl bg-brand-accent/10 px-4 py-2 font-mono text-3xl font-extrabold tracking-wide text-brand-accent">
            {amount} <span className="text-lg">{coin}</span>
          </span>
          <CopyButton value={amount} label={tp("copy")} copiedLabel={tp("copied")} />
        </div>
        {left !== null && (
          <p className={`mt-3 text-xs ${left > 0 ? "text-brand-ink-dim" : "text-amber-300"}`}>
            {left > 0 ? (
              <>
                ⏱ {t("reserved")} <span className="font-mono font-bold text-brand-ink">{mmss(left)}</span>
              </>
            ) : (
              t("expired")
            )}
          </p>
        )}
      </GlowCard>

      {/* formas de pagamento */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{t("choose")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {list.map((m) => {
            const on = m.key === method.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setKey(m.key)}
                aria-pressed={on}
                className={`relative rounded-xl border px-3 py-2.5 text-left transition ${
                  on ? "border-brand-accent bg-brand-accent/10 shadow-[0_0_18px_rgba(51,214,160,0.25)]" : "border-brand-hairline bg-brand-surface-2 hover:border-brand-accent/50"
                }`}
              >
                <span className="block text-sm font-bold text-brand-ink">{m.key === "binancePay" ? "Binance Pay" : COIN[m.key]}</span>
                <span className="block text-[11px] text-brand-ink-dim">{m.key === "binancePay" ? t("payShort") : NET[m.key]}</span>
                {m.key === "binancePay" && (
                  <span className="absolute -top-2 right-2 rounded-full bg-brand-accent px-1.5 py-0.5 text-[9px] font-bold uppercase text-brand-bg">{tp("recommended")}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* instruções da forma escolhida */}
      <GlowCard className="sm:!p-6">
        <div className={`grid gap-5 ${isPay ? "" : "sm:grid-cols-[208px_1fr] sm:items-start"}`}>
          {!isPay && (
            <div className="mx-auto flex h-[208px] w-[208px] items-center justify-center rounded-2xl bg-white p-1.5">
              {qr?.value === method.value ? (
                <span className="block h-[196px] w-[196px]" aria-label={t("qrAlt")} role="img" dangerouslySetInnerHTML={{ __html: qr.svg }} />
              ) : (
                <span className="h-[196px] w-[196px] animate-pulse rounded-xl bg-neutral-200" />
              )}
            </div>
          )}
          <ol className="flex flex-col gap-3 text-sm text-brand-ink">
            {isPay ? (
              <>
                <li>1. {t("pay1")}</li>
                <li>
                  2. {t("pay2")}
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-brand-bg px-3 py-1.5 font-mono text-base font-bold text-brand-accent">{method.value}</span>
                    <CopyButton value={method.value} label={tp("copy")} copiedLabel={tp("copied")} />
                  </span>
                </li>
                <li>3. {t("pay3", { amount, coin })}</li>
                <li className="text-xs text-brand-accent">{t("payNoFee")}</li>
              </>
            ) : (
              <>
                <li>1. {t("chain1", { coin, network: NET[method.key] ?? "" })}</li>
                <li>
                  2. {t("chain2")}
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="break-all rounded-lg bg-brand-bg px-3 py-1.5 font-mono text-xs text-brand-ink">{method.value}</span>
                    <CopyButton value={method.value} label={tp("copy")} copiedLabel={tp("copied")} />
                  </span>
                </li>
                <li>3. {t("chain3", { amount, coin })}</li>
                <li className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">⚠️ {t("chainWarn", { coin, network: NET[method.key] ?? "" })}</li>
              </>
            )}
          </ol>
        </div>
      </GlowCard>

      {/* status ao vivo */}
      <div className="flex items-center gap-3 rounded-xl border border-brand-hairline bg-brand-surface-2/70 px-4 py-3">
        <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-accent opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-accent" />
        </span>
        <div className="text-sm">
          <p className="font-semibold text-brand-ink">{t("waiting")}</p>
          <p className="text-xs text-brand-ink-dim">{t("waitingHint")}</p>
        </div>
      </div>

      <p className="text-center text-xs text-brand-ink-dim">
        <a href={dmHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-accent hover:underline">
          {t("help")}
        </a>
      </p>
    </div>
  );
}
