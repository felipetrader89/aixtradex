"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";

export type TrialInfo = { login: string; state: "waiting" | "running" | "ended"; endsAt: string | null; real: boolean };

// TESTE GRÁTIS (2026-12-06): faixa no topo do painel com o relógio do teste, aviso de conta real e o botão de assinar.
export function TrialBanner({ trial, buyHref, downloadsHref }: { trial: TrialInfo; buyHref: string; downloadsHref: string }) {
  const t = useTranslations("Portal.trialBanner");
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  const left = trial.endsAt && now != null ? Math.max(0, new Date(trial.endsAt).getTime() - now) : null;
  const h = left != null ? Math.floor(left / 3_600_000) : null;
  const leftText = h == null ? "" : h >= 24 ? t("leftDays", { d: Math.floor(h / 24), h: h % 24 }) : t("leftHours", { h: Math.max(h, 0), m: Math.floor((left! % 3_600_000) / 60_000) });
  const ended = trial.state === "ended";
  return (
    <section
      className={`mb-5 flex flex-col gap-3 overflow-hidden rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
        ended ? "border-amber-400/60 bg-gradient-to-r from-amber-400/15 via-brand-surface-2 to-brand-surface" : "border-brand-accent/50 bg-gradient-to-r from-brand-accent/15 via-brand-surface-2 to-brand-surface"
      }`}
    >
      <div className="min-w-0">
        <p className="font-display text-base font-extrabold text-brand-ink">
          🎁 {ended ? t("endedTitle") : trial.state === "waiting" ? t("waitingTitle") : t("runningTitle", { left: leftText })}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-brand-ink-dim">
          {ended ? t("endedBody") : trial.state === "waiting" ? t("waitingBody", { login: trial.login }) : t("runningBody", { login: trial.login })}
        </p>
        {trial.real && !ended && <p className="mt-1.5 text-xs font-semibold text-amber-300">⚠ {t("realWarn", { login: trial.login })}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {trial.state === "waiting" && (
          <NextLink href={downloadsHref} className="rounded-xl border border-brand-hairline px-4 py-2.5 text-sm font-semibold text-brand-ink hover:border-brand-accent/60">
            {t("download")}
          </NextLink>
        )}
        <NextLink href={buyHref} className="rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-extrabold text-brand-bg shadow-[0_0_20px_rgba(51,214,160,0.3)] hover:brightness-110">
          {t("buy")}
        </NextLink>
      </div>
    </section>
  );
}
