"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

// Horário do robô da conta (Mesa Pro → Sessões): o portal guarda em hora da corretora (início incluído, fim excluído);
// aqui vira o horário do aparelho do cliente, com os dias da semana e se o robô está dentro do horário agora.
export function RobotSchedule({ startHour, endHour, days, gmt, login }: { startHour: number; endHour: number; days: number[]; gmt: number; login: string }) {
  const t = useTranslations("Portal.tools");
  const tw = useTranslations("Portal.robot.weekdays");
  const locale = useLocale();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const hm = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const dm = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" });
  // hora da corretora → instante UTC no dia de hoje da corretora
  const brokerNow = (now ?? 0) + gmt * 1000;
  const bDay = Math.floor(brokerNow / 86_400_000);
  const at = (h: number) => (bDay * 86_400_000 + h * 3_600_000) - gmt * 1000;
  const weekday = new Date(brokerNow).getUTCDay();
  const bHour = new Date(brokerNow).getUTCHours();
  const inside = now != null && days.includes(weekday) && bHour >= startHour && bHour < endHour;
  const fullDay = startHour === 0 && endHour >= 24;

  return (
    <div className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-5">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("schedTitle", { login })}</h3>
      <div className="flex flex-wrap items-center gap-4">
        <p className="font-mono text-2xl font-bold tabular-nums text-brand-ink">
          {now == null ? "—" : fullDay ? t("schedAllDay") : `${hm.format(at(startHour))} – ${hm.format(at(endHour))}`}
          {now != null && !fullDay && dm.format(at(startHour)) !== dm.format(at(endHour)) && <sup className="ml-1 text-xs text-brand-ink-dim">{t("nextDay")}</sup>}
        </p>
        {now != null && (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${inside ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
            <span className={`h-2 w-2 rounded-full ${inside ? "animate-pulse bg-brand-accent" : "bg-brand-ink-dim"}`} />
            {t(inside ? "schedInside" : "schedOutside")}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-brand-ink-dim">{t("schedBroker", { a: String(startHour).padStart(2, "0"), b: String(Math.min(endHour, 24)).padStart(2, "0") })}</p>
      <ul className="mt-4 flex flex-wrap gap-1.5">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <li key={d} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${days.includes(d) ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-bg/60 text-brand-ink-dim line-through"}`}>
            {tw(`d${d}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}
