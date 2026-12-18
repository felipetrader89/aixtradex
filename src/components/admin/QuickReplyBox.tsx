"use client";

import { useState } from "react";

// 17/12 (Alesson): RESPOSTAS PRONTAS no Atendimento - escolheu, o texto entra na caixa no idioma do cliente (dá pra editar antes de enviar)
export function QuickReplyBox({ replies, placeholder, className }: { replies: { key: string; label: string; text: string }[]; placeholder: string; className: string }) {
  const [text, setText] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {replies.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setText((t) => (t.trim() ? `${t.trim()}\n\n${r.text}` : r.text))}
            className="rounded-full border border-brand-hairline px-2.5 py-1 text-[11px] text-brand-ink-dim transition hover:border-brand-accent/60 hover:text-brand-accent"
            title={r.text}
          >
            ⚡ {r.label}
          </button>
        ))}
      </div>
      <textarea name="text" required rows={4} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className={className} />
    </div>
  );
}
