"use client";

import { useState, useTransition } from "react";
import { logContactAction } from "@/app/actions/contact";

// 16/12: abre o WhatsApp/Telegram com a mensagem pronta e já anota na ficha que você tentou contato por ali.
// 18/12: + botão pelo @ do Telegram (ficha → Cadastro) e o link assinado pra o cliente ligar o Telegram à conta
export function ContactButtons({ userId, whatsapp, telegram, text, tgUsername, tgLinkUrl, tgLinked }: { userId: string; whatsapp: string | null; telegram: string | null; text: string; tgUsername?: string | null; tgLinkUrl?: string; tgLinked?: boolean }) {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    if (!tgLinkUrl) return;
    navigator.clipboard?.writeText(tgLinkUrl).then(() => setCopied(true), () => setCopied(false));
  };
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
        {tgUsername && (
          <button type="button" disabled={pending} onClick={() => open("telegram", `https://t.me/${tgUsername}`)} className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-bold text-sky-950 hover:brightness-110">
            Telegram @{tgUsername}
          </button>
        )}
        {telegram && !tgUsername && (
          <button type="button" disabled={pending} onClick={() => open("telegram", telegram)} className="rounded-xl border border-sky-400/50 px-4 py-2 text-sm font-semibold text-sky-200 hover:bg-sky-400/10">
            Telegram pelo número
          </button>
        )}
        <button type="button" onClick={copy} className="rounded-xl border border-brand-hairline px-4 py-2 text-sm font-semibold text-brand-ink hover:border-brand-accent/60">
          Copiar mensagem
        </button>
      </div>
      <p className="rounded-xl border border-brand-hairline bg-brand-surface-2 p-3 text-xs leading-relaxed text-brand-ink-dim">{text}</p>
      <p className="text-[11px] text-brand-ink-dim">
        {tgUsername ? "O botão do Telegram abre a conversa com o @ do cadastro." : "O Telegram pelo número só abre se o cliente deixar ser encontrado pelo telefone; com o @ na aba Cadastro aparece o botão direto."} Cada clique fica anotado no histórico abaixo.
      </p>
      {tgLinkUrl && (
        <div className="rounded-xl border border-sky-400/30 bg-sky-400/5 p-3 text-xs leading-relaxed text-brand-ink-dim">
          <p className="font-semibold text-sky-200">{tgLinked ? "✓ Telegram ligado à conta (avisos, entrar pelo Telegram e grupo de clientes)" : "Ligar o Telegram à conta do cliente"}</p>
          {!tgLinked && (
            <p className="mt-1">
              Mande este link pro cliente: quando ele abrir, o Telegram dele fica ligado à conta - recebe os avisos no Telegram, entra no painel pelo Telegram e entra no grupo de clientes. É o mesmo do botão “Conectar Telegram” do Perfil dele. Só mande pro próprio cliente.
            </p>
          )}
          {!tgLinked && (
            <button type="button" onClick={copyLink} className="mt-2 rounded-lg border border-sky-400/50 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-400/10">
              {copied ? "✓ Link copiado" : "Copiar o link de ligar o Telegram"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
