"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { tgNotifyAction, tgUnlinkAction } from "@/app/actions/profile";

// 17/12 (Alesson): CONECTAR TELEGRAM no Perfil - liga o Telegram ao cadastro (o bot reconhece o cliente) e os avisos do sininho
// (sinais, alvos, meta do dia, robô parado, plano vencendo) chegam também pelo Telegram.
export function TelegramCard({ linked, notify, linkUrl }: { linked: boolean; notify: boolean; linkUrl: string }) {
  const t = useTranslations("Portal.me.tg");
  const router = useRouter();
  const [on, setOn] = useState(notify);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-brand-ink">
          ✈️ Telegram {linked ? <span className="rounded bg-brand-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-accent">{t("linked")}</span> : null}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{linked ? t("linkedBody") : t("body")}</p>
        {linked && (
          <label className="mt-2 flex items-center gap-2 text-xs text-brand-ink">
            <input
              type="checkbox"
              checked={on}
              disabled={pending}
              onChange={(e) => {
                const v = e.target.checked;
                setOn(v);
                start(async () => {
                  await tgNotifyAction(v);
                  router.refresh();
                });
              }}
              className="h-4 w-4 accent-[#2ee6a6]"
            />
            {t("notify")}
          </label>
        )}
      </div>
      {linked ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await tgUnlinkAction();
              router.refresh();
            })
          }
          className="shrink-0 rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink-dim hover:border-red-400/60 hover:text-red-300"
        >
          {t("unlink")}
        </button>
      ) : (
        <a href={linkUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110">
          {t("connect")}
        </a>
      )}
    </div>
  );
}
