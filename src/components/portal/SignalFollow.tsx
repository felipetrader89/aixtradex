"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { followSignalAction, unfollowSignalAction } from "@/app/actions/signals";
import { SIGNAL_MULTS } from "@/lib/signal-options";

// Ai X Signals: seguir / parar de seguir uma fonte numa conta MT4, com o multiplicador do lote.
export function SignalFollow({
  sourceId,
  accounts,
  initialLogin,
  following,
}: {
  sourceId: number;
  accounts: string[];
  initialLogin: string;
  following: { login: string; mult: number }[];
}) {
  const t = useTranslations("Portal.signals");
  const [list, setList] = useState(following);
  const [login, setLogin] = useState(initialLogin);
  const cur = list.find((x) => x.login === login);
  const [mult, setMult] = useState<number>(cur?.mult ?? 1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const follow = () =>
    start(async () => {
      const r = await followSignalAction(login, sourceId, mult);
      if (r.ok) {
        setList((l) => [...l.filter((x) => x.login !== login), { login, mult }]);
        setMsg({ ok: true, text: t("followed", { login }) });
      } else setMsg({ ok: false, text: t("error") });
    });
  const stop = () =>
    start(async () => {
      const r = await unfollowSignalAction(login, sourceId);
      if (r.ok) {
        setList((l) => l.filter((x) => x.login !== login));
        setMsg({ ok: true, text: t("stopped", { login }) });
      } else setMsg({ ok: false, text: t("error") });
    });

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-brand-ink-dim">
          {t("account")}
          <select
            value={login}
            onChange={(e) => {
              setLogin(e.target.value);
              setMult(list.find((x) => x.login === e.target.value)?.mult ?? 1);
              setMsg(null);
            }}
            className="w-full rounded-lg border border-brand-hairline bg-brand-surface-2 px-2 py-1.5 font-mono text-sm text-brand-ink"
          >
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
                {list.some((x) => x.login === a) ? " ✓" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-brand-ink-dim">
          {t("lot")}
          <select value={mult} onChange={(e) => setMult(Number(e.target.value))} className="w-full rounded-lg border border-brand-hairline bg-brand-surface-2 px-2 py-1.5 text-sm text-brand-ink">
            {SIGNAL_MULTS.map((m) => (
              <option key={m} value={m}>
                {String(m).replace(".", ",")}x
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={follow} className="rounded-full bg-brand-accent px-4 py-2 text-sm font-bold text-brand-bg disabled:opacity-50">
          {cur ? t("update") : t("follow")}
        </button>
        {cur && (
          <button type="button" disabled={pending} onClick={stop} className="rounded-full border border-red-400/40 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-50">
            {t("stop")}
          </button>
        )}
        {cur && <span className="text-[11px] font-semibold text-brand-accent">✓ {t("followingOn", { login, mult: String(cur.mult).replace(".", ",") })}</span>}
      </div>
      {msg && <p className={`text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">{t("lotNote")}</p>
    </div>
  );
}
