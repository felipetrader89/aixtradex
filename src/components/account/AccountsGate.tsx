"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AccountIdSlots } from "@/components/payment/AccountIdSlots";
import { updateMyAccountsAction } from "@/app/actions/account";
import { logoutAction } from "@/app/actions/auth";

export type GateLicense = { id: string; plan: "monthly" | "lifetime" | "trial"; max: number; need: number; logins: string[] };

// "Cadastre suas contas MT4" (2026-12-05, pedido do Alesson): depois do nome e sobrenome, o painel só abre quando cada
// licença ativa tem o mínimo de contas MT4 - Mensal/Passe pelo menos 1, Vitalícia pelo menos 2 (nunca mais que as vagas).
// As contas já salvas aparecem travadas aqui (trocar conta continua sendo em Licenças, com a regra de troca).
export function AccountsGate({ locale, email, licenses, brand }: { locale: string; email: string; licenses: GateLicense[]; brand: React.ReactNode }) {
  const t = useTranslations("Portal.profile");
  const ta = useTranslations("Account");
  const router = useRouter();
  const [ids, setIds] = useState<Record<string, string[]>>(() => Object.fromEntries(licenses.map((l) => [l.id, l.logins])));
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    for (const l of licenses) {
      const got = (ids[l.id] ?? []).filter(Boolean).length;
      if (got < l.need) return setError(t("mt4Missing", { n: l.need - got }));
    }
    setError(null);
    start(async () => {
      for (const l of licenses) {
        const r = await updateMyAccountsAction(l.id, (ids[l.id] ?? []).filter(Boolean)).catch(() => null);
        if (!r) return setError(t("error"));
        if (!r.ok) return setError(ta(`accountErrors.${r.error}`, { max: l.max, logins: r.logins?.join(", ") ?? "" }));
      }
      router.refresh();
    });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-bg px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">{brand}</div>
        <form onSubmit={submit} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-6 shadow-2xl backdrop-blur-sm">
          <h1 className="text-center font-display text-2xl font-extrabold text-chrome">{t("mt4Title")}</h1>
          <p className="mt-2 text-center text-sm text-brand-ink-dim">{t("mt4Intro")}</p>
          <p className="mt-1 truncate text-center text-xs text-brand-ink-dim" title={email}>
            {email}
          </p>

          {licenses.map((l) => (
            <div key={l.id} className="mt-5 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
              <p className="text-sm font-bold text-brand-ink">
                {l.plan === "lifetime" ? "♾️ " : l.plan === "trial" ? "🎟️ " : "📅 "}
                {t(`mt4Need_${l.plan}`, { n: l.need, max: l.max })}
              </p>
              <div className="-mt-4">
                <AccountIdSlots
                  max={l.max}
                  ids={ids[l.id] ?? []}
                  onChange={(next) => setIds((cur) => ({ ...cur, [l.id]: next }))}
                  lockedIds={l.logins}
                  lockedText={t("mt4Locked")}
                />
              </div>
            </div>
          ))}

          {error && <p className="mt-4 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="mt-6 w-full rounded-xl bg-brand-accent px-4 py-3 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? t("saving") : t("mt4Save")}
          </button>
          <p className="mt-4 text-center text-xs text-brand-ink-dim">{t("mt4Why")}</p>
        </form>
        <form action={logoutAction} className="mt-4 text-center">
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="text-xs text-brand-ink-dim hover:text-red-300">
            {t("logout")}
          </button>
        </form>
      </div>
    </main>
  );
}
