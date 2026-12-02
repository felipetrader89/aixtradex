import { useLocale, useTranslations } from "next-intl";
import { deskState, type DeskState } from "@/components/room/TradingRoom";
import type { RoomPair } from "@/lib/room";

// Telão das salas de estratégia (2026-12-02, mesmo cenário da Sala de Sinais): nome da sala, resultado de hoje/7/30 dias em
// dinheiro, acerto e um letreiro com o que cada analista está fazendo agora.
export function StrategyWall({
  title,
  today,
  week,
  month,
  trades,
  winRate,
  pairs,
  online,
  dayStart,
  marketClosed,
  currency,
  calendar = false,
}: {
  calendar?: boolean; // conta toda: semana e mês do calendário (estratégia: 7 e 30 dias corridos)
  title: string;
  today: number;
  week: number;
  month: number;
  trades: number | null;
  winRate: number | null;
  pairs: RoomPair[];
  online: boolean;
  dayStart: number;
  marketClosed: boolean;
  currency: string | null;
}) {
  const t = useTranslations("Portal.roomWall");
  const tr = useTranslations("Portal.room");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v: number) => `${v < 0 ? "-" : v > 0 ? "+" : ""}${nf.format(Math.abs(v))}${currency ? ` ${currency}` : ""}`;
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");
  const desks = pairs.filter((p) => p.active).map((p) => ({ p, state: deskState(p, online, dayStart, marketClosed) as DeskState }));
  const working = desks.filter((d) => d.state === "analyzing").length;
  const board = (label: string, v: number) => (
    // celular: um embaixo do outro (nome à esquerda, valor à direita); computador: 3 lado a lado
    <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-accent/30 bg-[#06111d]/80 px-3 py-2.5 shadow-[inset_0_0_20px_rgba(51,214,160,0.08)] sm:block sm:text-center">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-accent">{label}</p>
      <p className={`shrink-0 font-mono text-lg font-extrabold sm:text-xl ${tone(v)}`}>{money(v)}</p>
    </div>
  );
  return (
    <section className="room-wall room-wall-green relative mb-5 overflow-hidden rounded-2xl border border-brand-accent/30 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">
            <span className="live-dot" aria-hidden /> {t("wall")}
          </p>
          <h2 className="mt-1 truncate font-display text-xl font-extrabold text-chrome">{title}</h2>
          <p className="mt-0.5 text-xs text-brand-ink-dim">{t("intro", { n: desks.length, w: working })}</p>
        </div>
        {trades != null && (
          <div className="flex gap-2 text-center">
            <div className="rounded-xl border border-brand-hairline bg-[#06111d]/70 px-3 py-1.5">
              <p className="font-display text-lg font-extrabold text-chrome">{trades}</p>
              <p className="text-[10px] text-brand-ink-dim">{t("trades")}</p>
            </div>
            <div className="rounded-xl border border-brand-hairline bg-[#06111d]/70 px-3 py-1.5">
              <p className="font-display text-lg font-extrabold text-chrome">{winRate != null && trades ? `${Math.round(winRate * 100)}%` : "-"}</p>
              <p className="text-[10px] text-brand-ink-dim">{t("hit")}</p>
            </div>
          </div>
        )}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        {board(t("today"), today)}
        {board(t(calendar ? "weekCal" : "week"), week)}
        {board(t(calendar ? "monthCal" : "month"), month)}
      </div>
      {desks.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-lg border border-brand-accent/20 bg-[#06111d] py-1.5">
          <div className="ticker-track flex w-max gap-8 whitespace-nowrap font-mono text-[11px] text-brand-ink" style={{ animationDuration: `${Math.max(20, desks.length * 7)}s` }}>
            {[...desks, ...desks].map(({ p, state }, i) => (
              <span key={`${p.symbol}-${i}`}>
                <b className="text-brand-accent">{p.symbol}</b> · {tr(`state.${state}`)}
                {p.todayOps > 0 && <span className={tone(p.today)}> · {money(p.today)}</span>}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
