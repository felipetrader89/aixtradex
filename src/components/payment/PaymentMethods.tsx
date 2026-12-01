"use client";

import { useTranslations } from "next-intl";
import { GlowCard } from "@/components/brand/GlowCard";
import { CopyButton } from "@/components/ui/CopyButton";
import type { PublicPaymentMethod } from "@/lib/payment-methods";
import { PaymentBox } from "@/components/payment/PaymentBox";

// Carteiras cripto (as ligadas em Admin → Configurações → Carteiras) + botão do Telegram com a mensagem pronta.
// Com `exactAmount` (leitura automática da Binance ligada), mostra no topo o valor exato que confirma o pedido sozinho.
export function PaymentMethods({
  dmHref,
  methods,
  exactAmount,
  orderCode,
  createdAt,
  poll,
}: {
  dmHref: string;
  methods: PublicPaymentMethod[];
  exactAmount?: string | null;
  orderCode?: string;
  createdAt?: string;
  poll?: boolean;
}) {
  const t = useTranslations("Payment");
  // 2026-11-30: com valor exato (confirmação automática), a tela de pagamento completa: abas, QR Code, tempo e status ao vivo
  if (exactAmount && methods.some((m) => m.auto)) {
    return <PaymentBox methods={methods} amount={exactAmount} orderCode={orderCode} createdAt={createdAt} dmHref={dmHref} poll={poll} />;
  }
  // Moedas sem confirmação automática (BTC/ETH/LTC, se ligadas no admin) precisam de comprovante no Telegram.
  const hasManual = methods.some((m) => !m.auto);
  const telegramLabel = !exactAmount ? t("ctaTelegram") : hasManual ? t("auto.ctaTelegram") : t("auto.ctaHelp");
  return (
    <>
      {exactAmount && (
        <GlowCard className="mb-4 border border-brand-accent/50 text-center">
          <p className="font-display text-lg font-bold text-chrome">{t("auto.title", { amount: exactAmount })}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
            <span className="rounded-xl bg-brand-accent/10 px-4 py-2 font-mono text-2xl font-extrabold tracking-wide text-brand-accent">
              {exactAmount}
            </span>
            <CopyButton value={exactAmount} label={t("copy")} copiedLabel={t("copied")} />
          </div>
          <p className="mt-3 text-sm text-brand-ink-dim">{t("auto.body")}</p>
          <p className="mt-2 text-xs text-brand-ink-dim">⚠️ {t("auto.exactHint", { amount: exactAmount })}</p>
          {hasManual && <p className="mt-2 text-xs text-brand-ink-dim">{t("auto.otherCoins")}</p>}
        </GlowCard>
      )}

      <GlowCard className="mb-4 text-sm text-brand-ink-dim">
        <p>⚠️ {t("warning")}</p>
      </GlowCard>

      <div className="mb-8 flex flex-col gap-4">
        {methods.map(({ key, value, auto }) => (
          <GlowCard key={key} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-chrome">
                {t(`methods.${key}.label`)}
                {auto && exactAmount && (
                  <span className="rounded-full bg-brand-accent/15 px-2 py-0.5 font-body text-[10px] font-semibold uppercase tracking-wide text-brand-accent">
                    {t("auto.badge")}
                  </span>
                )}
                {key === "binancePay" && (
                  <span className="rounded-full bg-brand-accent px-2 py-0.5 font-body text-[10px] font-bold uppercase tracking-wide text-brand-bg">
                    {t("recommended")}
                  </span>
                )}
              </p>
              <p className="text-xs text-brand-ink-dim">{t(`methods.${key}.network`)}</p>
              {/* 2026-11-30: depósito vindo de fora da Binance cai na regra de identificação do remetente (nome, país e
                  número fiscal) e fica preso até ser respondido; entre contas Binance (Pay) não tem esse formulário */}
              {key === "binancePay" && <p className="mt-1 text-xs font-semibold text-brand-accent">{t("payHint")}</p>}
              <p className="mt-1 break-all font-mono text-xs text-brand-ink">{value}</p>
            </div>
            <CopyButton value={value} label={t("copy")} copiedLabel={t("copied")} />
          </GlowCard>
        ))}
      </div>

      <div className="flex justify-center">
        <a
          href={dmHref}
          target="_blank"
          rel="noopener noreferrer"
          className="cta-neon flex items-center gap-2 rounded-full bg-brand-surface px-6 py-3 text-center text-sm font-semibold text-brand-ink transition-colors duration-300 hover:text-brand-accent"
        >
          {telegramLabel}
        </a>
      </div>
    </>
  );
}
