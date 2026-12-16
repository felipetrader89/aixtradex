"use client";

import { useTransition } from "react";
import { logContactAction } from "@/app/actions/contact";

// 16/12: abre o WhatsApp/Telegram com a mensagem pronta e já anota na ficha que você tentou contato por ali.
export function ContactButtons({ userId, whatsapp, telegram, text }: { userId: string; whatsapp: string | null; telegram: string | null; text: string }) {
  const [pending, start] = useTransition();
  const open = (channel: "whatsapp" | "telegram", href: string) => {
    window.open(href, "_blank", "noopener,noreferrer");
    start(async () => {
      await logContactAction(userId, channel);
    });
  };
  const copy = () => navigator.clipboard?.writeText(text).catch(() => {});
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {whatsapp ? (
          <button type="button" disabled={pending} onClick={() => open("whatsapp", whatsapp)} className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-emerald-950 hover:brightness-110">
            WhatsApp com mensagem pronta
          </button>
        ) : (
          <span className="rounded-xl border border-dashed border-brand-hairline px-4 py-2 text-xs text-brand-ink-dim">Sem telefone pro WhatsApp</span>
        )}
        {telegram && (
          <button type="button" disabled={pending} onClick={() => open("telegram", telegram)} className="rounded-xl border border-sky-400/50 px-4 py-2 text-sm font-semibold text-sky-200 hover:bg-sky-400/10">
            Telegram pelo número
          </button>
        )}
        <button type="button" onClick={copy} className="rounded-xl border border-brand-hairline px-4 py-2 text-sm font-semibold text-brand-ink hover:border-brand-accent/60">
          Copiar mensagem
        </button>
      </div>
      <p className="rounded-xl border border-brand-hairline bg-brand-surface-2 p-3 text-xs leading-relaxed text-brand-ink-dim">{text}</p>
      <p className="text-[11px] text-brand-ink-dim">O Telegram pelo número só abre se o cliente deixar ser encontrado pelo telefone. Cada clique fica anotado no histórico abaixo.</p>
    </div>
  );
}
