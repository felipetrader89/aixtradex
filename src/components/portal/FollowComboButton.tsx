"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { followSignalComboAction } from "@/app/actions/signals";

// Ranking → "Seguir" uma combinação ativo + método do Ai X Signals na conta do topo; já seguindo = selo "Seguindo".
export function FollowComboButton({ login, symbol, method, following, test }: { login: string | null; symbol: string; method: string; following: boolean; test: boolean }) {
  const t = useTranslations("Portal.ranking");
  const router = useRouter();
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();
  if (test) return <span className="shrink-0 rounded bg-amber-300/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-200">{t("sigTest")}</span>;
  if (following || done)
    return <span className="shrink-0 rounded-full bg-brand-accent/15 px-2 py-0.5 text-[10px] font-bold text-brand-accent">✓ {t("following")}</span>;
  if (!login) return null;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await followSignalComboAction(login, symbol, method);
          if (r.ok) {
            setDone(true);
            router.refresh();
          } else setErr(true);
        })
      }
      className="shrink-0 rounded-full border border-brand-accent/50 px-2.5 py-0.5 text-[10px] font-bold text-brand-accent hover:bg-brand-accent/10"
      title={t("followHint", { login })}
    >
      {pending ? "..." : err ? "!" : `+ ${t("follow")}`}
    </button>
  );
}
