"use client";

import { useState, useSyncExternalStore } from "react";
import { fmtLeft, useNow } from "@/components/account/Countdown";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

export type TrialInfo = {
  login: string;
  // 2026-12-14 plano grátis sem prazo: waiting = robô ainda não conectou; week1 = 1ª semana (preço especial, endsAt = fim dela);
  // free = depois da 1ª semana. "ended" só sobra pra licença antiga.
  state: "waiting" | "week1" | "free" | "running" | "ended";
  endsAt: string | null;
  real: boolean;
  // 2026-12-06: checklist "Ative seu teste" (cada passo se marca sozinho)
  steps?: { download: boolean; connected: boolean; strategy: boolean; signals: boolean };
};

// TESTE GRÁTIS (2026-12-06): faixa no topo do painel. Métrica do 1º dia: quem ativou entrou no painel 1-3 min e saiu sem ligar o
// robô. Por isso, antes do robô conectar, a faixa vira um CHECKLIST com o próximo passo em destaque (baixar → instalar e ligar →
// escolher estratégias → ligar sinais); depois mostra o relógio, e no fim o convite pra assinar.
export function TrialBanner({ trial, buyHref, base }: { trial: TrialInfo; buyHref: string; base: string }) {
  const t = useTranslations("Portal.trialBanner");
  // 2026-12-06: relógio com segundos (seu teste expira em 2d 03:12:45)
  const now = useNow(1000);
  const left = trial.endsAt && now != null ? Math.max(0, new Date(trial.endsAt).getTime() - now) : null;
  const leftText = left == null ? "" : fmtLeft(left);
  const ended = trial.state === "ended";
  const week1 = trial.state === "week1" && left != null && left > 0;
  const s = trial.steps;
  const list = s
    ? [
        { key: "download", done: s.download, href: `${base}/downloads` },
        { key: "install", done: s.connected, href: `${base}/guide` },
        { key: "strategy", done: s.strategy, href: `${base}/strategies` },
        { key: "signals", done: s.signals, href: `${base}/signals#connector` },
      ]
    : [];
  const doneN = list.filter((x) => x.done).length;
  const complete = list.length > 0 && doneN === list.length;
  const doneKey = `aix_trial_done_${trial.login}`;
  const [closedNow, setClosedNow] = useState(false);
  const stored = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(doneKey) === "1";
      } catch {
        return false;
      }
    },
    () => true,
  );
  const hideDone = stored || closedNow;
  const setHideDone = (v: boolean) => setClosedNow(v);
  const next = list.find((x) => !x.done);
  // 2026-12-08: no Dashboard o passo a passo fica no quadro "Situação da conta" (um lugar só); a faixa mostra só o relógio
  const onDash = /^\/[a-z]{2}\/account\/?$/.test(usePathname() ?? "");
  return (
    <section
      className={`mb-5 overflow-hidden rounded-2xl border p-4 sm:p-5 ${
        ended ? "border-amber-400/60 bg-gradient-to-r from-amber-400/15 via-brand-surface-2 to-brand-surface" : "border-brand-accent/50 bg-gradient-to-r from-brand-accent/15 via-brand-surface-2 to-brand-surface"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-display text-base font-extrabold text-brand-ink">
            🎁 {ended ? t("endedTitle") : trial.state === "waiting" ? t("waitingTitle") : week1 ? t("week1Title", { left: leftText }) : t("freeTitle")}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-brand-ink-dim">
            {ended ? t("endedBody") : trial.state === "waiting" ? t("waitingBody", { login: trial.login }) : week1 ? t("week1Body") : t("freeBody", { login: trial.login })}
          </p>
          {trial.real && !ended && <p className="mt-1.5 text-xs font-semibold text-amber-300">⚠ {t("realWarn", { login: trial.login })}</p>}
        </div>
        <NextLink href={buyHref} className="shrink-0 self-start rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-extrabold text-brand-bg shadow-[0_0_20px_rgba(51,214,160,0.3)] hover:brightness-110 sm:self-center">
          {week1 ? t("week1Buy") : t("buy")}
        </NextLink>
      </div>

      {/* 2026-12-06 (Alesson: "sempre fica faltando a página de concluído"): os 4 passos feitos = tela de concluído */}
      {!ended && complete && !hideDone && (
        <div className="celebrate-pop relative mt-4 overflow-hidden rounded-2xl border border-brand-accent/60 bg-brand-accent/10 p-5 text-center">
          <span className="celebrate-shine" aria-hidden />
          <p className="text-4xl" aria-hidden>
            🎉
          </p>
          <p className="mt-2 font-display text-xl font-extrabold text-brand-ink">{t("doneTitle")}</p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-brand-ink-dim">{t("doneBody")}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <NextLink href={`${base}/room`} className="rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-extrabold text-brand-bg hover:brightness-110">
              {t("doneRoom")}
            </NextLink>
            <button
              type="button"
              onClick={() => {
                setHideDone(true);
                try {
                  localStorage.setItem(`aix_trial_done_${trial.login}`, "1");
                } catch {}
              }}
              className="rounded-xl border border-brand-hairline px-4 py-2.5 text-sm font-semibold text-brand-ink"
            >
              {t("doneClose")}
            </button>
          </div>
        </div>
      )}

      {!ended && !onDash && list.length > 0 && doneN < list.length && (
        <div className="mt-4 border-t border-brand-hairline pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-accent">{t("checkTitle")}</p>
            <p className="text-[11px] font-semibold text-brand-ink-dim">{t("checkProgress", { n: doneN, total: list.length })}</p>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-brand-bg/60">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-accent to-emerald-300 transition-all" style={{ width: `${(doneN / list.length) * 100}%` }} />
          </div>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {list.map((x, i) => {
              const isNext = next?.key === x.key;
              return (
                <li key={x.key}>
                  <NextLink
                    href={x.href}
                    className={`flex h-full items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                      x.done
                        ? "border-brand-accent/40 bg-brand-accent/10 text-brand-ink-dim"
                        : isNext
                          ? "border-amber-300/70 bg-amber-300/10 text-brand-ink shadow-[0_0_18px_rgba(252,211,77,0.18)]"
                          : "border-brand-hairline bg-brand-bg/40 text-brand-ink-dim"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        x.done ? "bg-brand-accent text-brand-bg" : isNext ? "bg-amber-300 text-brand-bg" : "border border-brand-hairline"
                      }`}
                    >
                      {x.done ? "✓" : i + 1}
                    </span>
                    <span className="min-w-0">
                      <b className={`block text-[13px] ${x.done ? "line-through decoration-brand-accent/60" : ""}`}>{t(`step_${x.key}`)}</b>
                      <span className="mt-0.5 block leading-snug">{t(`step_${x.key}Hint`)}</span>
                      {isNext && <span className="mt-1 inline-block font-bold text-amber-200">{t("doNow")} →</span>}
                    </span>
                  </NextLink>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
