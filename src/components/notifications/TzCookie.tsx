"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Guarda o fuso do navegador (minutos, Date.getTimezoneOffset) no cookie aix_tzo, pra "hoje/ontem/semana" do relatório
// das notificações valerem no relógio de quem vê. Se o servidor usou outro fuso, recarrega uma vez.
export function TzCookie({ current }: { current: number | null }) {
  const router = useRouter();
  useEffect(() => {
    const tzo = new Date().getTimezoneOffset();
    document.cookie = `aix_tzo=${tzo}; path=/; max-age=31536000; samesite=lax`;
    if (current !== tzo) router.refresh();
  }, [current, router]);
  return null;
}

