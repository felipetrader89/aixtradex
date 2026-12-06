import Link from "next/link";
import type { NotifRow, NotifTone } from "@/lib/notification-report";

// Cartões das notificações (2026-12-06): faixa colorida à esquerda + brilho neon (verde no lucro, vermelho na perda).
// O mesmo visual nos sininhos (cliente e admin) e na página "Ver tudo" de cada um.
export const TONE_STRIP: Record<NotifTone, string> = {
  win: "border-[#33D6A0] bg-[#33D6A0]/[0.06] shadow-[inset_6px_0_16px_-10px_rgba(51,214,160,0.9)]",
  loss: "border-red-400 bg-red-400/[0.06] shadow-[inset_6px_0_16px_-10px_rgba(248,113,113,0.9)]",
  green: "border-[#33D6A0] bg-brand-surface-2/40",
  sky: "border-sky-400 bg-brand-surface-2/40",
  amber: "border-amber-300 bg-brand-surface-2/40",
  violet: "border-violet-400 bg-brand-surface-2/40",
  red: "border-red-500 bg-red-500/[0.06] shadow-[inset_6px_0_16px_-10px_rgba(239,68,68,0.9)]",
  dim: "border-brand-hairline bg-brand-surface-2/30",
};

export type TimelineLabels = { account: string; demo: string; real: string; empty: string; dayTotal: string; more?: string };
const MAX_ROWS = 500; // o resumo do topo conta tudo; a lista mostra as 500 mais recentes (página leve no celular)

export const notifMoney = (v: number, cur: string | null | undefined, locale: string) => {
  const n = Math.abs(v).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const s = v > 0 ? "+" : v < 0 ? "-" : "";
  return !cur || cur === "USD" ? `${s}$${n}` : `${s}${n} ${cur}`;
};
const money = notifMoney;

// linha do tempo agrupada por dia (no fuso de quem vê: tzo = Date.getTimezoneOffset do navegador, minutos)
export function NotifTimeline({ rows, locale, tzo, labels, linkBase = "" }: { rows: NotifRow[]; locale: string; tzo: number; labels: TimelineLabels; linkBase?: string }) {
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-brand-hairline px-4 py-10 text-center text-sm text-brand-ink-dim">{labels.empty}</p>;
  const shift = (iso: string) => new Date(new Date(iso).getTime() - tzo * 60_000);
  const dayFmt = new Intl.DateTimeFormat(locale, { weekday: "long", day: "2-digit", month: "long", timeZone: "UTC" });
  const hourFmt = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const days = new Map<string, NotifRow[]>();
  for (const r of rows.slice(0, MAX_ROWS)) {
    const d = shift(r.at).toISOString().slice(0, 10);
    if (!days.has(d)) days.set(d, []);
    days.get(d)!.push(r);
  }
  return (
    <div className="flex flex-col gap-5">
      {[...days.entries()].map(([d, list]) => {
        const tr = list.filter((r) => r.net != null);
        const net = tr.reduce((s, r) => s + (r.net ?? 0), 0);
        return (
          <section key={d}>
            <div className="sticky top-16 z-[5] mb-2 flex items-center justify-between gap-2 rounded-xl border border-brand-hairline bg-brand-bg/90 px-3 py-2 backdrop-blur">
              <p className="text-xs font-bold capitalize text-brand-ink">{dayFmt.format(new Date(`${d}T12:00:00Z`))}</p>
              <p className="text-[11px] text-brand-ink-dim">
                {list.length}
                {tr.length > 0 && (
                  <>
                    {" · "}
                    {labels.dayTotal}{" "}
                    <b className={`font-mono ${net >= 0 ? "text-brand-accent" : "text-red-300"}`}>{money(net, tr[0].currency, locale)}</b>
                  </>
                )}
              </p>
            </div>
            <ul className="grid gap-1.5 lg:grid-cols-2">
              {list.map((r) => {
                const inner = (
                  <>
                    <span className="mt-0.5 text-base leading-none">{r.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-brand-ink">
                        <span className={r.net != null ? "font-mono font-semibold" : "font-semibold"}>{r.title}</span>
                        {r.net != null && (
                          <>
                            {" · "}
                            <span className={`font-mono font-bold ${r.net >= 0 ? "text-brand-accent" : "text-red-400"}`}>{money(r.net, r.currency, locale)}</span>
                          </>
                        )}
                      </span>
                      {r.body && <span className="block truncate text-xs text-brand-ink-dim">{r.body}</span>}
                      {r.login && (
                        <span className="block text-[11px] text-brand-ink-dim">
                          {labels.account} {r.login} · <span className={r.demo ? "text-amber-300" : "text-brand-accent"}>{r.demo ? labels.demo : labels.real}</span>
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-brand-ink-dim">{hourFmt.format(shift(r.at))}</span>
                  </>
                );
                const cls = `flex gap-3 rounded-xl border-l-4 px-3 py-2.5 transition hover:brightness-125 ${TONE_STRIP[r.tone]}`;
                return (
                  <li key={r.key}>
                    {r.href ? (
                      <Link href={`${linkBase}${r.href}`} className={cls}>
                        {inner}
                      </Link>
                    ) : (
                      <div className={cls}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {rows.length > MAX_ROWS && labels.more && <p className="text-center text-xs text-brand-ink-dim">{labels.more.replace("{n}", String(MAX_ROWS)).replace("{total}", String(rows.length))}</p>}
    </div>
  );
}
