"use client";

import { useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { robotCommandAction } from "@/app/actions/remote";
import type { RemoteState } from "@/lib/remote";

// Controle do robô pelo painel (robô v7.9.3+): pausar/retomar e fechar todas as ordens. O robô executa em até ~30 s.
// 2026-12-09 (Alesson): com roomHref = uma linha só no Dashboard: ● Operando | ⏸ Pausar | 📺 Acompanhar (Sala de Operações)
export function RobotControls({ login, state, openOrders, roomHref }: { login: string; state: RemoteState; openOrders: number; roomHref?: string }) {
  const t = useTranslations("Portal.control");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState(false);
  const closing = state.pending.some((p) => p.action === "closeall");

  function send(action: "pause" | "resume" | "closeall") {
    setError(false);
    start(async () => {
      const r = await robotCommandAction(login, action);
      if (!r.ok) setError(true);
      setConfirm(false);
      router.refresh();
    });
  }

  if (roomHref)
    return (
      <div className="flex flex-col gap-2">
        {/* 2026-12-09 (Alesson): em cima Operando | Pausar; embaixo Acompanhar | Fechar ordem aberta */}
        <div className="grid grid-cols-2 gap-1.5">
          <span
            className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold ${
              state.paused ? "bg-amber-400/15 text-amber-300" : "bg-brand-accent/15 text-brand-accent"
            }`}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${state.paused ? "bg-amber-400" : "live-dot"}`} />
            <span className="truncate">{state.pausePending ? t("sending") : state.paused ? t("pausedShort") : t("runningShort")}</span>
          </span>
          <button
            type="button"
            disabled={pending || !state.capable}
            onClick={() => send(state.paused ? "resume" : "pause")}
            className={`rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              state.paused ? "border-brand-accent/50 text-brand-accent hover:bg-brand-accent/10" : "border-amber-400/50 text-amber-200 hover:bg-amber-400/10"
            }`}
          >
            {state.paused ? `▶ ${t("resume")}` : `⏸ ${t("pauseShort")}`}
          </button>
          <NextLink
            href={roomHref}
            className={`flex items-center justify-center gap-1.5 rounded-lg border border-brand-accent/40 px-2 py-2 text-xs font-semibold text-brand-accent transition hover:bg-brand-accent/10 ${
              openOrders > 0 ? "" : "col-span-2"
            }`}
          >
            <span aria-hidden>📺</span> <span className="truncate">{t("follow")}</span>
          </NextLink>
          {openOrders > 0 && !confirm && (
            <button
              type="button"
              disabled={pending || closing || !state.capable}
              onClick={() => setConfirm(true)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-red-400/40 px-2 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
            >
              <span aria-hidden>✖️</span> <span className="truncate">{closing ? t("closing") : t("closeShort", { count: openOrders })}</span>
            </button>
          )}
          {openOrders > 0 && confirm && (
            <span className="flex items-center justify-center gap-1.5">
              <button type="button" disabled={pending} onClick={() => send("closeall")} className="flex-1 rounded-lg bg-red-500/80 px-2 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50">
                {t("yes")}
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="flex-1 rounded-lg border border-brand-hairline px-2 py-2 text-xs text-brand-ink-dim">
                {t("no")}
              </button>
            </span>
          )}
        </div>
        {openOrders > 0 && confirm && <p className="text-right text-[11px] text-red-200">{t("confirm", { count: openOrders })}</p>}
        {!state.capable && <p className="text-[11px] text-amber-300">{t("needsUpdate")}</p>}
        {state.paused && <p className="text-[11px] text-brand-ink-dim">{t("pausedHint")}</p>}
        {error && <p className="text-[11px] text-red-300">{t("error")}</p>}
      </div>
    );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
            state.paused ? "bg-amber-400/15 text-amber-300" : "bg-brand-accent/15 text-brand-accent"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${state.paused ? "bg-amber-400" : "animate-pulse bg-brand-accent"}`} />
          {state.paused ? t("paused") : t("running")}
          {state.pausePending && <span className="font-normal opacity-80">· {t("sending")}</span>}
        </span>
        <button
          type="button"
          disabled={pending}
          onClick={() => send(state.paused ? "resume" : "pause")}
          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
            state.paused ? "border-brand-accent/50 text-brand-accent hover:bg-brand-accent/10" : "border-amber-400/50 text-amber-200 hover:bg-amber-400/10"
          }`}
        >
          {state.paused ? `▶ ${t("resume")}` : `⏸ ${t("pause")}`}
        </button>
        {openOrders > 0 &&
          (confirm ? (
            <span className="flex items-center gap-1.5">
              <span className="text-xs text-red-200">{t("confirm", { count: openOrders })}</span>
              <button type="button" disabled={pending} onClick={() => send("closeall")} className="rounded-xl bg-red-500/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50">
                {t("yes")}
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="rounded-xl border border-brand-hairline px-3 py-1.5 text-xs text-brand-ink-dim">
                {t("no")}
              </button>
            </span>
          ) : (
            <button
              type="button"
              disabled={pending || closing}
              onClick={() => setConfirm(true)}
              className="rounded-xl border border-red-400/40 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
            >
              ✕ {closing ? t("closing") : t("closeAll", { count: openOrders })}
            </button>
          ))}
      </div>
      {!state.capable && <p className="text-[11px] text-amber-300">{t("needsUpdate")}</p>}
      {state.paused && <p className="text-[11px] text-brand-ink-dim">{t("pausedHint")}</p>}
      {error && <p className="text-[11px] text-red-300">{t("error")}</p>}
    </div>
  );
}

// "Fechar esta ordem" no cartão da ordem ao vivo.
export function CloseOrderButton({ login, ticket, sent }: { login: string; ticket: number; sent: boolean }) {
  const t = useTranslations("Portal.control");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  if (sent) return <span className="text-[11px] text-amber-300">{t("closingOne")}</span>;
  return confirm ? (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await robotCommandAction(login, "close", ticket);
            setConfirm(false);
            router.refresh();
          })
        }
        className="rounded-lg bg-red-500/80 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-500 disabled:opacity-50"
      >
        {t("closeNow")}
      </button>
      <button type="button" onClick={() => setConfirm(false)} className="rounded-lg border border-brand-hairline px-2.5 py-1 text-[11px] text-brand-ink-dim">
        {t("no")}
      </button>
    </span>
  ) : (
    <button type="button" onClick={() => setConfirm(true)} className="rounded-lg border border-red-400/40 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/10">
      ✕ {t("closeOne")}
    </button>
  );
}
