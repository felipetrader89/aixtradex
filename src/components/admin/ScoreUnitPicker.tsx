"use client";

import { useState, useTransition } from "react";
import { saveScoreUnitAction } from "@/app/actions/signals";
import { tileClass, tileGrid, TileBody } from "@/components/ui/Tiles";
import type { ScoreUnit } from "@/lib/score-unit";

// Unidade do placar da Sala de Sinais (2026-12-09). Vale pra Sala de Sinais, telão da Sala de Operações, Home e página pública.
const OPTS: { k: ScoreUnit; icon: string; label: string; sub: string }[] = [
  { k: "r", icon: "⚖️", label: "R (vezes o risco)", sub: "+2,6R = ganhou 2,6 vezes o stop" },
  { k: "pips", icon: "📏", label: "Pips", sub: "+340 pips (como era antes)" },
  { k: "pts", icon: "🔢", label: "Pontos", sub: "+3.400 pts (1 pip = 10 pontos)" },
  { k: "usd", icon: "💵", label: "USD", sub: "US$100 de risco por sinal" },
];

export function ScoreUnitPicker({ initial }: { initial: ScoreUnit }) {
  const [unit, setUnit] = useState<ScoreUnit>(initial);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const pick = (k: ScoreUnit) => {
    if (k === unit || pending) return;
    const prev = unit;
    setUnit(k);
    setSaved(false);
    start(async () => {
      const r = await saveScoreUnitAction(k);
      if (r.ok) setSaved(true);
      else setUnit(prev);
    });
  };
  return (
    <section className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5 text-sm">
      <h2 className="font-display text-base font-bold text-brand-ink">Unidade do placar</h2>
      <p className="mt-1 text-brand-ink-dim">
        Como o resultado dos sinais aparece pros clientes: Sala de Sinais, telão da Sala de Operações, Home e página de Sinais. Os sinais continuam os mesmos, muda só a forma de contar.
      </p>
      <div className={`mt-3 ${tileGrid(4, 2)}`}>
        {OPTS.map((o) => (
          <button key={o.k} type="button" aria-pressed={unit === o.k} disabled={pending} onClick={() => pick(o.k)} className={tileClass(unit === o.k)}>
            <TileBody icon={o.icon} label={o.label} sub={o.sub} />
          </button>
        ))}
      </div>
      <p className="mt-2 min-h-4 text-xs text-brand-ink-dim">{pending ? "Salvando…" : saved ? "✓ Salvo. Os placares já mostram nessa unidade (até 1 minuto)." : ""}</p>
    </section>
  );
}
