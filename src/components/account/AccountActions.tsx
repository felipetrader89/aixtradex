"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { PaymentMethods } from "@/components/payment/PaymentMethods";
import { rechargeMyPassAction, renewMyLicenseAction } from "@/app/actions/account";
import { siteConfig } from "@/lib/site-config";
import type { PublicPaymentMethod } from "@/lib/payment-methods";

const secondaryBtn =
  "inline-flex items-center justify-center rounded-full border border-brand-accent/40 px-5 py-2.5 text-sm font-semibold text-brand-ink transition-colors hover:border-brand-accent hover:text-brand-accent disabled:pointer-events-none disabled:opacity-40";

export function RenewButton({ licenseId, price, regular }: { licenseId: string; price: string; regular?: string }) {
  const t = useTranslations("Account");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  if (done) return <p className="text-xs text-brand-accent">{t("renewPending")}</p>;
  return (
    <div className="flex flex-col items-start gap-2">
    {regular && (
      <p className="text-xs font-semibold text-brand-accent">
        🔥 {t("renewPromo", { price, regular })}
      </p>
    )}
    <button
      type="button"
      className={secondaryBtn}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await renewMyLicenseAction(licenseId, locale);
          if (result.ok) setDone(true);
        })
      }
    >
      {t("renew", { price })}
    </button>
    </div>
  );
}

// Pedido pendente: abre as carteiras com a mensagem do Telegram já preenchida com o número do pedido.
export function PayOrder({
  code,
  amount,
  email,
  methods,
  exactAmount,
  createdAt,
}: {
  code: string;
  amount: string;
  email: string;
  methods: PublicPaymentMethod[];
  exactAmount?: string | null;
  createdAt?: string;
}) {
  const t = useTranslations("Account");
  const [open, setOpen] = useState(Boolean(exactAmount));
  const dmHref = `${siteConfig.telegramDmUrl}?text=${encodeURIComponent(t("dmPay", { code, amount, email }))}`;
  return (
    <div className="w-full">
      <button type="button" className={secondaryBtn} onClick={() => setOpen((v) => !v)}>
        {open ? t("hidePay") : t("pay")}
      </button>
      {open && (
        <div className="mt-4">
          <p className="mb-4 text-sm text-brand-ink-dim">
            {exactAmount ? t("payIntroAuto", { amount: exactAmount, code }) : t("payIntro", { amount, code })}
          </p>
          <PaymentMethods dmHref={dmHref} methods={methods} exactAmount={exactAmount} orderCode={code} createdAt={createdAt} poll />
        </div>
      )}
    </div>
  );
}

// Passe de teste: recarregar +1, +3 ou +7 dias (cria o pedido; o cliente paga em Pedidos).
export function PassRecharge({ licenseId, options }: { licenseId: string; options: { key: string; label: string }[] }) {
  const t = useTranslations("Account");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  if (done) return <p className="text-xs text-brand-accent">{t("passRechargePending")}</p>;
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          className={secondaryBtn}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await rechargeMyPassAction(licenseId, o.key, locale);
              if (result.ok) setDone(true);
            })
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
