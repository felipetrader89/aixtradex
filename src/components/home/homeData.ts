"use client";

// Busca compartilhada de /api/public/home: estatísticas, vitrine do Ai X Signals e mapa usam o mesmo pedido (1 por minuto no máximo).
export type HomeData = {
  signals: {
    report: { unit?: import("@/lib/score-unit").ScoreUnit; signals: number; closed: number; won: number; lost: number; net: number; wins: number; losses: number; tp1: number; tp2: number; tp3: number; tp4?: number; tp5?: number };
    recent: { id: number; symbol: string; side: number; status: string; pips: number; closedAt: string }[];
  } | null;
  clientCountries: string[];
  visitCountries: string[];
};

let inflight: { at: number; p: Promise<HomeData | null> } | null = null;

export function loadHomeData(): Promise<HomeData | null> {
  if (inflight && Date.now() - inflight.at < 60_000) return inflight.p;
  const p = fetch("/api/public/home", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<HomeData>) : null))
    .catch(() => null);
  inflight = { at: Date.now(), p };
  return p;
}
