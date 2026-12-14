"use client";

import { fmtLeft, useNow } from "@/components/account/Countdown";

// 2026-12-14: relógio da 1ª SEMANA do plano grátis (preço especial dentro do painel) - "4d 03:12:45"
export function Week1Clock({ until, className = "" }: { until: string; className?: string }) {
  const now = useNow(1000);
  const left = now == null ? null : Math.max(0, new Date(until).getTime() - now);
  return <span className={`font-mono tabular-nums ${className}`}>{left == null ? "--:--:--" : fmtLeft(left)}</span>;
}
