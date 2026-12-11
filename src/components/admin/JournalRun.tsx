"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { runJournalAction } from "@/app/actions/cortex";
import { adminBtnGhost } from "@/components/admin/ui";

// Diário do mercado: ler o dia de hoje agora (até este momento). À noite (21:20 UTC) a rotina refaz com o dia inteiro.
export function JournalRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="flex flex-wrap items-center gap-2">
      {msg && <span className="text-xs text-brand-ink-dim">{msg}</span>}
      <button
        type="button"
        disabled={pending}
        className={adminBtnGhost}
        onClick={() =>
          start(async () => {
            const r = await runJournalAction();
            setMsg(r.ok ? `Lendo: ${r.symbols.join(", ")} (cerca de 1 min por ativo - atualize a página).` : (r.error ?? "Não deu."));
            router.refresh();
          })
        }
      >
        {pending ? "⏳ Pedindo..." : "📓 Ler o dia de hoje agora"}
      </button>
    </span>
  );
}
