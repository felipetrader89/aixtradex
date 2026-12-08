"use client";

import { useState, useTransition } from "react";
import type { SlotKey } from "@/lib/robot-options";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { applyBankStrategyAction } from "@/app/actions/strategies";

// Banco de estratégias: escolhe a conta, a Estratégia 1/2/3 e os pares, e aplica (já salva; o robô pega em até 30 s).
export function BankApply({
  bankId,
  accounts,
  initialLogin,
  suggested,
  others,
  maxSlots = 3,
  onApplied,
}: {
  maxSlots?: number;
  onApplied?: () => void; // 2026-12-06: o passo a passo de cripto atualiza a situação da conta depois de aplicar
  bankId: string;
  accounts: { login: string; label: string }[];
  initialLogin: string;
  suggested: string[];
  others: string[];
}) {
  const t = useTranslations("Portal.bank");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [login, setLogin] = useState(initialLogin);
  const [slot, setSlot] = useState<string>("2");
  const [pairs, setPairs] = useState<string[]>(suggested.slice(0, 3));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const toggle = (s: string) => setPairs((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 self-start rounded-full bg-brand-accent px-5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110"
      >
        {t("apply")}
      </button>
    );

  const chip = (s: string) => (
    <button
      key={s}
      type="button"
      onClick={() => toggle(s)}
      aria-pressed={pairs.includes(s)}
      className={`rounded-full border px-2.5 py-1 font-mono text-xs ${
        pairs.includes(s) ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim"
      }`}
    >
      {s}
    </button>
  );

  function apply() {
    start(async () => {
      const r = await applyBankStrategyAction(login, bankId, slot as "1" | SlotKey, pairs);
      if (r.ok) onApplied?.();
      if (r.ok)
        setMsg({
          ok: true,
          text: r.skipped.length
            ? t("appliedSkipped", { pairs: r.applied.join(", "), skipped: r.skipped.join(", "), n: slot })
            : t("applied", { pairs: r.applied.join(", "), n: slot }),
        });
      else setMsg({ ok: false, text: t(r.error === "symbols" ? "errSymbols" : r.error === "robot" ? "errRobot" : "errGeneric") });
    });
  }

  return (
    <div className="mt-1 flex flex-col gap-3 rounded-xl border border-brand-accent/40 bg-brand-bg/50 p-3">
      {accounts.length > 1 && (
        <label className="flex flex-col gap-1 text-xs text-brand-ink-dim">
          {t("account")}
          <select
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            className="w-full rounded-xl border border-brand-hairline bg-brand-surface-2 px-3 py-2 text-sm text-brand-ink"
          >
            {accounts.map((a) => (
              <option key={a.login} value={a.login}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-col gap-1 text-xs text-brand-ink-dim">
        {t("slot")}
        <div className={`grid gap-1.5 ${maxSlots > 3 ? "grid-cols-5" : "grid-cols-3"}`}>
          {Array.from({ length: maxSlots }, (_, i) => String(i + 1)).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSlot(k)}
              aria-pressed={slot === k}
              className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${
                slot === k ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim"
              }`}
            >
              {t("slotPick", { n: k })}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5 text-xs text-brand-ink-dim">
        {t("pairsPick")}
        <div className="flex flex-wrap gap-1.5">{suggested.map(chip)}</div>
        <details>
          <summary className="cursor-pointer text-[11px] text-brand-accent">{t("morePairs")}</summary>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{others.map(chip)}</div>
        </details>
      </div>
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("applyNote")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending || !pairs.length} onClick={apply} className="rounded-full bg-brand-accent px-5 py-2 text-sm font-bold text-brand-bg disabled:opacity-50">
          {pending ? t("applying") : t("applyBtn")}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-2 text-xs text-brand-ink-dim hover:text-brand-ink">
          {t("cancel")}
        </button>
      </div>
      {msg && (
        <p className={`text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>
          {msg.text}{" "}
          {msg.ok && (
            <NextLink href={`/${locale}/account/accounts/${login}`} className="underline">
              {t("openConfig")}
            </NextLink>
          )}
        </p>
      )}
    </div>
  );
}
