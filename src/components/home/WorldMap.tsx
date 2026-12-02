"use client";

import { useEffect, useMemo, useState } from "react";
import { COUNTRY_POS, MAP_H, MAP_POINTS, MAP_W } from "@/lib/world-dots";
import { loadHomeData } from "./homeData";

// Mapa-múndi da Home (2026-12-02): pontos dos continentes e, acesos, os países com clientes (verde forte, pulsando)
// e os países de onde vieram visitas nos últimos 90 dias (verde fraco). Só o país, nada de pessoa.
export function WorldMap({ labels }: { labels: { clients: string; visits: string } }) {
  const [clients, setClients] = useState<string[]>([]);
  const [visits, setVisits] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    loadHomeData().then((d) => {
      if (!alive || !d) return;
      setClients(d.clientCountries.filter((c) => COUNTRY_POS[c]));
      setVisits(d.visitCountries.filter((c) => COUNTRY_POS[c] && !d.clientCountries.includes(c)));
    });
    return () => { alive = false; };
  }, []);

  const dots = useMemo(() => MAP_POINTS.split(" ").map((p) => p.split(",").map(Number) as [number, number]), []);

  return (
    <div>
      <svg viewBox={`-1 -1 ${MAP_W + 2} ${MAP_H + 2}`} className="world-map h-auto w-full" role="img" aria-label={`${labels.clients}: ${clients.length}`}>
        <g fill="rgba(143,160,172,0.28)">
          {dots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={0.36} />
          ))}
        </g>
        <g fill="rgba(51,214,160,0.55)">
          {visits.map((c) => {
            const [x, y] = COUNTRY_POS[c];
            return <circle key={c} cx={x} cy={y} r={0.6} />;
          })}
        </g>
        {clients.map((c, i) => {
          const [x, y] = COUNTRY_POS[c];
          return (
            <g key={c}>
              <circle className="map-pulse" cx={x} cy={y} r={0.9} fill="none" stroke="rgba(51,214,160,0.9)" strokeWidth={0.25} style={{ animationDelay: `${(i % 7) * 0.45}s` }} />
              <circle cx={x} cy={y} r={0.85} fill="#33d6a0" />
            </g>
          );
        })}
      </svg>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-brand-ink-dim">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-brand-accent" /> {labels.clients}: {clients.length || "—"}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-brand-accent/50" /> {labels.visits}: {clients.length + visits.length || "—"}
        </span>
      </div>
    </div>
  );
}
