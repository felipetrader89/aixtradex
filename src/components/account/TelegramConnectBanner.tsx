"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// 18/12 (Alesson: "colocar o aviso no painel e sumir quando eles clicarem em conectar e concluir"): faixa fina no topo do
// painel pra quem ainda não ligou o Telegram. Depois do toque no botão o painel se atualiza a cada 4 s por 3 min - assim que o
// bot confirma a ligação (users.tg_chat), o layout não desenha mais a faixa e ela some sozinha.
export function TelegramConnectBanner({ linkUrl, labels }: { linkUrl: string; labels: { title: string; body: string; button: string; waiting: string } }) {
  const router = useRouter();
  const [waiting, setWaiting] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  function watch() {
    setWaiting(true);
    if (timer.current) clearInterval(timer.current);
    const until = Date.now() + 180_000;
    timer.current = setInterval(() => {
      if (Date.now() > until) { if (timer.current) clearInterval(timer.current); setWaiting(false); return; }
      router.refresh();
    }, 4000);
  }
  return (
    <section aria-live="polite" className="mb-5 overflow-hidden rounded-2xl border border-sky-400/40 bg-gradient-to-r from-sky-500/15 via-brand-surface-2 to-brand-surface-2">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/20 text-xl" aria-hidden>✈️</span>
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-brand-ink">{labels.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-brand-ink-dim">{waiting ? labels.waiting : labels.body}</p>
          </div>
        </div>
        <a
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={watch}
          className="shrink-0 rounded-full bg-sky-400 px-5 py-2.5 text-center text-sm font-bold text-slate-950 hover:brightness-110"
        >
          {labels.button}
        </a>
      </div>
    </section>
  );
}
