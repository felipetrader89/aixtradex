"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { countdown, useFounder, useNow } from "@/components/founder/useFounder";

// Faixa da oferta de fundador no topo de todas as páginas do site: preço, contagem regressiva e vagas restantes.
// Some sozinha quando a oferta acaba (prazo ou vagas). Antes de começar, mostra quanto falta pra abrir.
export function FounderBanner() {
  const t = useTranslations("Founder");
  const f = useFounder();
  const show = Boolean(f && (f.active || f.upcoming));
  const now = useNow(show);
  if (!f || !show || !now) return null;
  const target = new Date(f.active ? f.endsAt : f.startsAt).getTime();
  if (target <= now) return null;
  const c = countdown(target - now);

  return (
    <div className="founder-bar relative z-[60] border-b border-brand-accent/40 text-brand-bg">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-4 py-2 text-center text-[13px] font-semibold sm:justify-between">
        <p className="flex items-center gap-2">
          <span aria-hidden>🔥</span>
          {f.clientsOnly && <span className="rounded-full bg-brand-bg/20 px-2 py-0.5 text-[11px] font-bold uppercase">{t("clientsOnly")}</span>}
          <span className="hidden sm:inline">{t("banner", { lifetime: `US$${f.lifetime}`, monthly: `US$${f.monthly}` })}</span>
          <span className="sm:hidden">{t("bannerShort", { lifetime: `US$${f.lifetime}` })}</span>
        </p>
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums" aria-live="off">
            <span className="mr-1.5 font-sans text-[11px] font-bold uppercase opacity-80">{t(f.active ? "endsIn" : "startsIn")}</span>
            {c.d > 0 && `${c.d}d `}
            {c.h}h {c.m}m {c.s}s
          </span>
          {f.active && <span className="rounded-full bg-brand-bg/20 px-2 py-0.5 text-[11px] font-bold">{t("seatsLeft", { n: f.seatsLeft })}</span>}
          {f.active && (
            <Link href="/payment?plan=licenseLifetime" className="rounded-full bg-brand-bg px-3 py-1 text-[12px] font-bold text-brand-accent transition hover:brightness-125">
              {t("cta")}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
