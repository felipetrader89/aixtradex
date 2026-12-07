"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { copyRankedConfigAction } from "@/app/actions/strategies";

// Ranking → copia a configuração pro par da conta escolhida no topo do painel, liga o par e salva (o robô pega em até 30 s).
// 2026-12-07: watch = configuração ainda em observação (menos de 30 operações) - copia igual, mas avisa pra testar numa demo antes.
export function CopyRankedButton({ login, symbol, fp, watch }: { login: string | null; symbol: string; fp: string; watch?: { n: number; of: number } }) {
  const t = useTranslations("Portal.ranking");
  const tr = useTranslations("Portal.robot");
  const [ask, setAsk] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!login) return <p className="text-xs text-brand-ink-dim">{t("noAccount")}</p>;

  const go = () =>
    start(async () => {
      const r = await copyRankedConfigAction(login, symbol, fp);
      setAsk(false);
      if (r.ok) setMsg({ ok: true, text: t("copied", { login }) });
      else setMsg({ ok: false, text: r.error === "pair" ? t("noPair") : r.error === "denied" || r.error === "notFound" ? t("failed") : tr(`errors.${r.error}`) });
    });

  return (
    <div className="flex flex-col gap-2">
      {ask ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {watch && <span className="w-full rounded-lg bg-amber-300/10 px-2.5 py-1.5 text-amber-200">⚠️ {t("watchWarn", { n: watch.n, of: watch.of })}</span>}
          <span className="text-brand-ink-dim">{t("confirm", { login, pair: symbol })}</span>
          <button type="button" disabled={pending} onClick={go} className="rounded-full bg-brand-accent px-3 py-1.5 font-bold text-brand-bg">
            {pending ? "..." : t("yes")}
          </button>
          <button type="button" onClick={() => setAsk(false)} className="rounded-full border border-brand-hairline px-3 py-1.5 text-brand-ink-dim">
            {t("cancel")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setMsg(null);
            setAsk(true);
          }}
          className={`rounded-full px-4 py-2 text-xs font-bold transition hover:brightness-110 ${watch ? "border border-sky-400/50 bg-sky-400/10 text-sky-100" : "bg-brand-accent text-brand-bg"}`}
        >
          {watch ? "🧪" : "⚡"} {t(watch ? "copyWatch" : "copy", { login })}
        </button>
      )}
      {msg && <p className={`text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
    </div>
  );
}
