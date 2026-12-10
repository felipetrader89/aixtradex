"use client";

import { useState, useTransition } from "react";
import { DoneActions } from "@/components/ui/DoneActions";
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
  occupied,
  preferSlot,
}: {
  maxSlots?: number;
  // 2026-12-08 (Alesson): lugares já ocupados nesta conta ("1".."10") e o lugar escolhido no quadro de cima (?slot=N).
  // O formulário mostra só as vagas (ou só o lugar escolhido) - nunca vem marcado um lugar ocupado.
  occupied?: string[];
  preferSlot?: string;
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
  // a conta é a do seletor do topo do painel (não pergunta de novo)
  const login = initialLogin;
  void accounts;
  const all = Array.from({ length: maxSlots }, (_, i) => String(i + 1));
  const busy = new Set(occupied ?? []);
  const free = all.filter((k) => !busy.has(k));
  const [slot, setSlot] = useState<string>(preferSlot ?? (occupied ? (free[0] ?? "1") : "2"));
  const [showBusy, setShowBusy] = useState(false);
  const [pairs, setPairs] = useState<string[]>(suggested.slice(0, 3));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const toggle = (s: string) => setPairs((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  // 2026-12-10 (Alesson): ativar estratégia = SEMPRE o passo a passo completo (Assistente) até o Parabéns, em qualquer vaga
  if (!open)
    return (
      <NextLink
        href={`/${locale}/account/start?bank=${bankId}${preferSlot ? `&slot=${preferSlot}` : ""}`}
        className="mt-1 self-start rounded-full bg-brand-accent px-5 py-2 text-sm font-bold text-brand-bg transition hover:brightness-110"
      >
        {t("apply")}
      </NextLink>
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

  function slotBtn(k: string, swap: boolean) {
    return (
      <button
        key={k}
        type="button"
        onClick={() => setSlot(k)}
        aria-pressed={slot === k}
        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${
          slot === k ? (swap ? "border-amber-300 bg-amber-300/15 text-amber-200" : "border-brand-accent bg-brand-accent/15 text-brand-accent") : "border-brand-hairline text-brand-ink-dim"
        }`}
      >
        {t("slotPick", { n: k })}
        {swap && <span className="block text-[9px] font-normal opacity-80">{t("replaces")}</span>}
      </button>
    );
  }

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
      {preferSlot ? (
        <p className="rounded-lg border border-brand-accent/40 bg-brand-accent/10 px-3 py-2 text-xs font-semibold text-brand-accent">
          🎯 {t(busy.has(preferSlot) ? "goesToSwap" : "goesTo", { n: preferSlot })}
        </p>
      ) : (
        <div className="flex flex-col gap-1 text-xs text-brand-ink-dim">
          {occupied ? (free.length ? t("freeSlots") : t("noFree")) : t("slot")}
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {(occupied ? (free.length ? free : all) : all).map((k) => slotBtn(k, occupied ? !free.length : false))}
          </div>
          {occupied && free.length > 0 && busy.size > 0 && (
            <>
              <button type="button" onClick={() => setShowBusy((v) => !v)} className="self-start text-[11px] text-brand-ink-dim underline-offset-2 hover:underline">
                {t("swapInstead")}
              </button>
              {showBusy && <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">{all.filter((k) => busy.has(k)).map((k) => slotBtn(k, true))}</div>}
            </>
          )}
        </div>
      )}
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
      {msg?.ok && (
        <div className="rounded-xl border border-brand-accent/40 bg-brand-accent/10 p-3 text-center">
          <p className="mb-2 text-sm font-bold text-brand-accent">🎉 {t("congrats")}</p>
          <DoneActions small />
        </div>
      )}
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
