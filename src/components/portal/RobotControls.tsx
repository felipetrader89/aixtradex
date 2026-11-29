"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { robotCommandAction } from "@/app/actions/remote";
import type { RemoteState } from "@/lib/remote";

// Controle do robô pelo painel (robô v7.9.3+): pausar/retomar e fechar todas as ordens. O robô executa em até ~30 s.
export function RobotControls({ login, state, openOrders }: { login: string; state: RemoteState; openOrders: number }) {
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
