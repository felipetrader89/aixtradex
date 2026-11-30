"use client";

import { useSyncExternalStore } from "react";
import { useLocale } from "next-intl";

// Período "14:00–14:30" no fuso do aparelho do cliente (o servidor desenha em UTC e o navegador troca pro horário local).
// Quando o período não é de hoje, mostra o dia na frente.
const noop = () => () => {};

export function LocalRange({ from, to, now }: { from: number; to: number; now: number }) {
  const locale = useLocale();
  const local = useSyncExternalStore(noop, () => true, () => false);
  const zone = local ? undefined : "UTC";
  const hm = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: zone });
  const dm = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: zone });
  const day = dm.format(from);
  const today = dm.format(now);
  return (
    <span className="font-mono tabular-nums">
      {day !== today && <span className="mr-1 text-brand-ink-dim">{day}</span>}
      {hm.format(from)}–{hm.format(to)}
      {!local && <span className="ml-1 text-[10px] text-brand-ink-dim">UTC</span>}
    </span>
  );
}

// Uma hora "14:30" (com o dia na frente quando não é hoje) no fuso do aparelho; no servidor sai em UTC.
export function LocalClock({ iso, now }: { iso: string; now: number }) {
  const locale = useLocale();
  const local = useSyncExternalStore(noop, () => true, () => false);
  const zone = local ? undefined : "UTC";
  const at = new Date(iso).getTime();
  const hm = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: zone });
  const dm = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: zone });
  return (
    <span className="tabular-nums">
      {dm.format(at) !== dm.format(now) && `${dm.format(at)} `}
      {hm.format(at)}
      {!local && " UTC"}
    </span>
  );
}
