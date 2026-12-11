"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCortexAction } from "@/app/actions/cortex";
import { adminBtnGhost } from "@/components/admin/ui";

// Ai X CORTEX: ficha em branco (quando o admin quer escrever a estratégia à mão).
export function CortexNew() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      {err && <span className="text-[11px] text-red-300">{err}</span>}
      <button
        type="button"
        disabled={pending}
        className={adminBtnGhost}
        onClick={() => {
          const name = window.prompt("Nome da estratégia:");
          if (!name) return;
          start(async () => {
            const r = await createCortexAction(name);
            if (!r.ok || !r.id) return setErr(r.error ?? "Não deu pra criar.");
            router.push(`/admin/cortex/${r.id}`);
          });
        }}
      >
        ✍️ Ficha em branco
      </button>
    </span>
  );
}
