"use client";

import { useEffect, useState } from "react";
import { CountUp } from "./CountUp";
import { loadHomeData } from "./homeData";

// Faixa de números da Home (2026-12-02): membros do grupo, vitórias do robô nas últimas 24 h, países com clientes e anos no forex.
// Todos reais: membros da página pública do Telegram, vitórias das operações fechadas, países do cadastro de quem tem licença.
export function HomeStats({ members, years, locale, labels }: { members: number; years: number; locale: string; labels: { members: string; wins: string; countries: string; years: string } }) {
  const [wins, setWins] = useState<number | null>(null);
  const [countries, setCountries] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/public/wins", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { count24h?: number } | null) => { if (alive && d) setWins(d.count24h ?? 0); })
      .catch(() => {});
    loadHomeData().then((d) => { if (alive && d) setCountries(new Set([...d.clientCountries, ...d.visitCountries]).size); });
    return () => { alive = false; };
  }, []);

  const items: { label: string; value: number | null; suffix?: string }[] = [
    { label: labels.members, value: members, suffix: "+" },
    { label: labels.wins, value: wins },
    { label: labels.countries, value: countries },
    { label: labels.years, value: years },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-brand-hairline bg-brand-hairline md:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="stat-tile flex flex-col items-center justify-center bg-brand-surface px-3 py-5 text-center sm:py-7">
          <span className="font-display text-3xl font-extrabold text-chrome sm:text-4xl">
            {it.value == null ? "—" : <CountUp value={it.value} locale={locale} suffix={it.suffix} />}
          </span>
          <span className="mt-1.5 text-[12px] leading-snug text-brand-ink-dim sm:text-sm">{it.label}</span>
        </div>
      ))}
    </div>
  );
}
