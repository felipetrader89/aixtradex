"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Recarrega os dados da página (server components) a cada X segundos, só com a aba visível.
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => !document.hidden && router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
