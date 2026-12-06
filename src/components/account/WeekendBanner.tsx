"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";

// AVISO DE FIM DE SEMANA (2026-12-05, pedido do Alesson: movimentar o painel no sábado e no domingo).
// Da sexta 21h UTC (forex fechou) até domingo 21h UTC: "sua corretora opera cripto no fim de semana? ligue uma estratégia de
// cripto ou os sinais de cripto". O robô e o Connector já deixam cripto operar no fim de semana (só fecham o resto na sexta).
// Fechar = some até o próximo fim de semana (guardado no aparelho).
function weekendKey(now: Date) {
  const d = now.getUTCDay();
  const h = now.getUTCHours();
  const on = (d === 5 && h >= 21) || d === 6 || (d === 0 && h < 21);
  if (!on) return null;
  const sat = new Date(now);
  sat.setUTCDate(now.getUTCDate() + (d === 5 ? 1 : d === 0 ? -1 : 0));
  return sat.toISOString().slice(0, 10);
}

export function WeekendBanner({ wizardHref }: { wizardHref: string }) {
  const t = useTranslations("Portal.weekend");
  const [key, setKey] = useState<string | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const k = weekendKey(new Date());
    if (!k) return;
    try {
      if (localStorage.getItem("aix_weekend_off") === k) return;
    } catch {
      /* sem armazenamento */
    }
    setKey(k);
  }, []);

  // 2026-12-06: na Mesa Pro (/tools) também não aparece - o espaço é do gráfico
  if (!key || pathname.endsWith("/weekend") || pathname.includes("/account/tools")) return null; // na própria página do passo a passo não repete
  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-400/15 via-brand-surface-2 to-brand-surface p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden="true">
          ₿
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-bold text-brand-ink">{t("title")}</p>
          <p className="mt-1 text-sm leading-relaxed text-brand-ink-dim">{t("body")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <NextLink href={wizardHref} className="rounded-full bg-amber-400 px-5 py-2 text-xs font-bold text-brand-bg hover:brightness-110">
              🚀 {t("cta")}
            </NextLink>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.setItem("aix_weekend_off", key);
            } catch {}
            setKey(null);
          }}
          className="h-7 w-7 shrink-0 rounded-full text-lg leading-none text-brand-ink-dim hover:text-brand-ink"
          aria-label={t("close")}
        >
          ×
        </button>
      </div>
    </section>
  );
}
