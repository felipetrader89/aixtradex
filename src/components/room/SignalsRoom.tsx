import NextLink from "next/link";
import { fmtScore, type ScoreUnit } from "@/lib/score-unit";
import { useLocale, useTranslations } from "next-intl";
import { DeskScene, shirtOf } from "@/components/room/TradingRoom";
import { symbolLabel } from "@/lib/robot-options";

export type RoomSignalFull = {
  id: number;
  symbol: string;
  side: number;
  status: string;
  method: string | null;
  entry: string;
  sl: string;
  tps: number[];
  digits: number;
  createdAt: string;
  test?: boolean; // mercado em teste (moedas): aparece na sala, o Connector não executa
};
export type PipBoard = { net: number; closed: number; wins: number; real?: number };
export type ClosedSig = { id: number; symbol: string; side: number; status: string; pips: number };
export type MineOpen = { ticket: number; signalId: number | null; symbol: string; side: number; lots: number; profit: number; currency: string | null };

// Sala de Sinais (2026-12-02): telão com o placar em pips, uma mesa (analista animado) pra cada sinal em andamento com a escada
// TP1..TP5 acendendo e os últimos sinais encerrados. Mesmo visual da Sala de Operações, num cenário de sala tecnológica.
export function SignalsRoom({
  running,
  day,
  week,
  month,
  closed,
  signalsHref,
  mine = [],
  login,
  unit = "pips",
}: {
  unit?: ScoreUnit; // 2026-12-09: unidade do placar (Admin → Ai X Signals); "pips" do ClosedSig já vem convertido
  mine?: MineOpen[]; // 2026-12-03: ordens de sinal abertas AGORA nesta conta (Connector 3.4)
  login?: string;
  running: RoomSignalFull[];
  day: PipBoard;
  week: PipBoard;
  month: PipBoard;
  closed: ClosedSig[];
  signalsHref: string;
}) {
  const t = useTranslations("Portal.roomSig");
  const locale = useLocale();
  const when = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");
  const pips = (v: number) => fmtScore(v, unit, locale);
  const board = (label: string, b: PipBoard) => (
    // celular: um embaixo do outro (nome à esquerda, valor à direita); computador: 3 lado a lado
    <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-400/30 bg-[#06111d]/80 px-3 py-2.5 shadow-[inset_0_0_20px_rgba(56,189,248,0.08)] sm:block sm:text-center">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300">{label}</p>
        <p className="text-[10px] text-brand-ink-dim sm:hidden">{t("boardLine", { n: b.closed, w: b.wins })}</p>
      </div>
      <div className="shrink-0 text-right sm:text-center">
        <p className={`font-mono text-lg font-extrabold sm:text-2xl ${tone(b.net)}`}>{pips(b.net)}</p>
        {b.real != null && b.closed > 0 && (
          <p className="text-[10px] text-brand-ink-dim" title={t("realHint")}>
            {t("real")} <b className={`font-mono ${tone(b.real)}`}>{pips(b.real)}</b>
          </p>
        )}
      </div>
      <p className="hidden text-[10px] text-brand-ink-dim sm:block">{t("boardLine", { n: b.closed, w: b.wins })}</p>
    </div>
  );
  return (
    <div className="flex flex-col gap-5">
      {/* telão */}
      <section className="room-wall relative overflow-hidden rounded-2xl border border-sky-400/30 p-4 sm:p-5">
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
              <span className="live-dot" aria-hidden /> {t("wall")}
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("title")}</h2>
            <p className="mt-0.5 text-xs text-brand-ink-dim">{t("intro")}</p>
          </div>
          <NextLink href={signalsHref} className="rounded-full border border-sky-400/50 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-400/10">
            {t("open")} →
          </NextLink>
        </div>
        <div className="relative mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          {board(t("today"), day)}
          {board(t("week"), week)}
          {board(t("month"), month)}
        </div>
        {/* letreiro com os sinais em andamento */}
        {running.length > 0 && (
          <div className="relative mt-3 overflow-hidden rounded-lg border border-sky-400/20 bg-[#06111d] py-1.5">
            <div className="ticker-track flex w-max gap-8 whitespace-nowrap font-mono text-[11px] text-sky-200" style={{ animationDuration: `${Math.max(20, running.length * 8)}s` }}>
              {[...running, ...running].map((s, i) => (
                <span key={`${s.id}-${i}`}>
                  <b className={s.side === 0 ? "text-brand-accent" : "text-red-300"}>{s.side === 0 ? t("buy") : t("sell")}</b> {symbolLabel(s.symbol)} @ {Number(s.entry).toFixed(s.digits)} · {s.status === "open" ? t("waiting") : `${s.status.toUpperCase()} ✓`}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2026-12-03: o que o Connector abriu nesta conta agora */}
      <section className="rounded-2xl border border-sky-400/30 bg-brand-surface p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-sky-300">{t("mineTitle", { login: login ?? "" })}</p>
        {mine.length ? (
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {mine.map((o) => (
              <li key={o.ticket} className="flex items-center justify-between gap-2 rounded-lg bg-brand-surface-2 px-3 py-1.5 text-xs">
                <span className="font-mono">
                  <span className={o.side === 0 ? "text-brand-accent" : "text-red-300"}>{o.side === 0 ? "▲" : "▼"}</span> {symbolLabel(o.symbol)}{" "}
                  <span className="text-brand-ink-dim">· {o.lots.toFixed(2)}{o.signalId ? ` · #${o.signalId}` : ""}</span>
                </span>
                <span className={`font-mono font-bold ${tone(o.profit)}`}>
                  {o.profit > 0 ? "+" : ""}
                  {o.profit.toFixed(2)}
                  {o.currency ? ` ${o.currency}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-brand-ink-dim">{t("mineEmpty")}</p>
        )}
      </section>

      {/* mesas: uma por sinal em andamento */}
      {running.length ? (
        <ul className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {running.map((s) => {
            const level = s.status.startsWith("tp") ? Number(s.status.slice(2)) : 0;
            return (
              <li key={s.id} className="panel-card rounded-2xl border border-sky-400/25 bg-brand-surface p-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="font-mono text-sm font-bold text-brand-ink">
                    <span className={s.side === 0 ? "text-brand-accent" : "text-red-300"}>{s.side === 0 ? "▲" : "▼"}</span> {symbolLabel(s.symbol)}
                    {s.test && (
                      <span title={t("testHint")} className="ml-1.5 rounded bg-amber-300/15 px-1 text-[9px] font-bold uppercase text-amber-200">
                        {t("testBadge")}
                      </span>
                    )}
                  </span>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${level ? "bg-brand-accent/20 text-brand-accent" : "bg-sky-400/15 text-sky-300"}`}>
                    {level ? `TP${level} ✓` : t("waiting")}
                  </span>
                </div>
                <div className="mt-1 overflow-hidden rounded-xl bg-[#10243a]">
                  <DeskScene state={level ? "goal" : "analyzing"} shirt={shirtOf(s.symbol)} />
                </div>
                {/* escada dos alvos */}
                <div className="mt-2 px-1">
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-red-300">SL</span>
                    <span className="rounded bg-brand-surface-2 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-ink">E</span>
                    {s.tps.map((tp, i) => (
                      <span
                        key={i}
                        title={tp.toFixed(s.digits)}
                        className={`flex-1 rounded px-1 py-0.5 text-center font-mono text-[9px] font-bold ${i < level ? "bg-brand-accent text-brand-bg" : "bg-brand-surface-2 text-brand-ink-dim"}`}
                      >
                        TP{i + 1}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1.5 flex justify-between text-[10px] text-brand-ink-dim">
                    <span>
                      {t("entry")} <b className="font-mono text-brand-ink">{Number(s.entry).toFixed(s.digits)}</b> · SL <b className="font-mono text-red-300">{Number(s.sl).toFixed(s.digits)}</b>
                    </span>
                    <span>
                      {s.method ? (t.has(`me_${s.method}`) ? t(`me_${s.method}`) : s.method) : ""} · {when.format(new Date(s.createdAt))} UTC
                    </span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-sky-400/30 px-4 py-6 text-center text-sm text-brand-ink-dim">{t("empty")}</p>
      )}

      {closed.length > 0 && (
        <section className="rounded-2xl border border-brand-hairline bg-brand-surface p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">{t("closedTitle")}</p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {closed.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-brand-surface-2 px-3 py-1.5 text-xs">
                <span className="font-mono">
                  <span className={c.side === 0 ? "text-brand-accent" : "text-red-300"}>{c.side === 0 ? "▲" : "▼"}</span> {symbolLabel(c.symbol)}{" "}
                  <span className="text-brand-ink-dim">· {c.status.toUpperCase()}</span>
                </span>
                <span className={`font-mono font-bold ${tone(c.pips)}`}>{pips(c.pips)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
