"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// 17/12 (Alesson): o comprovante abre numa JANELA na mesma tela (não em outra aba) - foto ou PDF - com botão Fechar (e Esc).
export function ReceiptButton({ orderId, code, className = "" }: { orderId: string; code?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pdf, setPdf] = useState(false);
  const src = `/api/admin/orders/receipt/${orderId}`;
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Esc fecha SÓ o comprovante (na fase de captura, antes da ficha do cliente que também fecha no Esc)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", esc, true);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`text-brand-accent hover:underline ${className}`}>
        📎 comprovante
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-3 sm:p-6" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
            <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-brand-hairline bg-brand-bg shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between gap-3 border-b border-brand-hairline px-4 py-3">
                <p className="text-sm font-bold text-brand-ink">📎 Comprovante{code ? ` · ${code}` : ""}</p>
                <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-brand-accent/50 px-4 py-1.5 text-xs font-semibold text-brand-accent hover:bg-brand-accent/10">
                  ✕ Fechar
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto bg-black/40 p-3">
                {pdf ? (
                  <iframe src={src} title="Comprovante" className="h-[75vh] w-full rounded-lg bg-white" />
                ) : (
                  // foto: aparece inteira; se não for foto (PDF), troca pro leitor de PDF
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="Comprovante" onError={() => setPdf(true)} className="mx-auto max-h-[75vh] w-auto rounded-lg object-contain" />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
