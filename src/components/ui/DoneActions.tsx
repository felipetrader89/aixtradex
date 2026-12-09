"use client";

import type { ReactNode } from "react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Confetti } from "@/components/ui/Confetti";

// FIM DE PASSO A PASSO (2026-12-08, regra do Alesson): todo "Parabéns" tem confete e SEMPRE os botões Dashboard e Sala de
// Operações - é ali que o cliente acompanha as operações. `extra` = botões próprios do passo a passo (ex.: Diário, Downloads).
export function DoneActions({ extra, confetti = true, small = false }: { extra?: ReactNode; confetti?: boolean; small?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("Portal.nav");
  const base = `/${locale}/account`;
  const pad = small ? "px-4 py-2 text-xs" : "px-5 py-2.5 text-sm";
  return (
    <>
      {confetti && <Confetti />}
      <div className="flex flex-wrap justify-center gap-2">
        <NextLink href={base} className={`rounded-full bg-brand-accent font-bold text-brand-bg hover:brightness-110 ${pad}`}>
          📊 {t("overview")}
        </NextLink>
        <NextLink href={`${base}/room`} className={`rounded-full border border-brand-accent/60 font-semibold text-brand-accent hover:bg-brand-accent/10 ${pad}`}>
          🏢 {t("room")}
        </NextLink>
        {extra}
      </div>
    </>
  );
}
