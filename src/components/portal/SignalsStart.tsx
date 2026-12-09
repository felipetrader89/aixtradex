"use client";

import { useEffect, useState, useTransition } from "react";
import { DoneActions } from "@/components/ui/DoneActions";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { followCustomSignalsAction, followSignalsAction } from "@/app/actions/signals";
import { ICON_MARKET, TileBody, tileClass } from "@/components/ui/Tiles";

export type StartAccount = {
  login: string;
  label: string;
  demo: boolean;
  active: boolean;
  mode: string | null;
  riskPct: number | null;
  fixedLot: number | null;
  markets: string[];
  seenMin: number | null; // minutos desde a última busca do Connector
  connVersion: string | null;
  outdated: boolean;
  open: number; // ordens do Connector abertas agora
};
export type StartCombo = { symbol: string; method: string; label: string; signals: number; winRate: number; r: number };
export type FollowOption = {
  key: string; // house | v<id> | rec
  icon: string;
  title: string;
  mode: string;
  riskPct: number;
  markets: string[];
  maxOpen: number;
  since: string | null;
  stats: { profitPct: number; trades: number; winRate: number; maxDd: number } | null;
};

function Check() {
  return (
    <svg viewBox="0 0 24 24" width={28} height={28} className="wiz-check shrink-0 text-brand-accent" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function Dot({ warn, n }: { warn?: boolean; n?: number }) {
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-extrabold ${warn ? "border-amber-400 text-amber-300" : "border-brand-hairline text-brand-ink-dim"}`}
      aria-hidden="true"
    >
      {warn ? "!" : (n ?? "")}
    </span>
  );
}
function StepTitle({ n, title, done }: { n: number; title: string; done?: boolean }) {
  return (
    <p className="flex items-center gap-2 font-display text-base font-bold text-brand-ink">
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold ${done ? "bg-brand-accent text-brand-bg" : "bg-amber-400 text-brand-bg"}`}>{done ? "✓" : n}</span>
      {title}
    </p>
  );
}

// ATIVAR A SALA DE SINAIS (2026-12-07): passo a passo com a situação real da conta no topo.
// 1 conta MT4 → 2 como seguir (conta da casa / conta virtual / padrão recomendado; personalizar = formulário completo da sala)
// → 3 instalar o Ai X Connector. Enquanto a sala está ligada e o Connector ainda não conectou, a tela se atualiza sozinha.
export function SignalsStart({
  accounts,
  login: login0,
  options,
  combos = [],
  preselect,
  download,
  roomHref,
  customHref,
  virtualHref,
  ordersHref,
  accountsHref,
}: {
  accounts: StartAccount[];
  login: string | null;
  options: FollowOption[];
  combos?: StartCombo[];
  preselect: string | null;
  download: { href: string; version: string } | null;
  roomHref: string;
  customHref: string;
  virtualHref: string;
  ordersHref: string;
  accountsHref: string;
}) {
  const t = useTranslations("Portal.sigStart");
  const tv = useTranslations("Portal.virtual");
  const ts = useTranslations("Portal.signals");
  const locale = useLocale();
  const router = useRouter();
  // a conta é a do seletor do topo do painel (2026-12-08: o passo 'escolha a conta' saiu)
  const login = login0;
  const [pick, setPick] = useState<string | null>(preselect ?? options[0]?.key ?? null);
  const [changing, setChanging] = useState(Boolean(preselect));
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  // personalizar no próprio passo a passo + tela de parabéns
  const [picked, setPicked] = useState<string[]>(combos.slice(0, 3).map((c) => `${c.symbol}|${c.method}`));
  const [cMode, setCMode] = useState("split123");
  const [cRisk, setCRisk] = useState(0.5);
  const [done, setDone] = useState<{ name: string; lines: string[] } | null>(null);
  const [pending, start] = useTransition();
  const acc = accounts.find((a) => a.login === login) ?? null;
  const live = acc?.seenMin != null && acc.seenMin <= 10;
  const ready = Boolean(acc?.active && live);
  const showFollow = Boolean(acc && (!acc.active || changing));
  const chosen = options.find((o) => o.key === pick) ?? null;

  // sala ligada e Connector ainda não conectou: atualiza a cada 15 s (por até 30 min) pra o ✓ aparecer sozinho
  useEffect(() => {
    if (!acc?.active || live) return;
    let n = 0;
    const id = window.setInterval(() => {
      if (++n > 120) return window.clearInterval(id);
      router.refresh();
    }, 15000);
    return () => window.clearInterval(id);
  }, [acc?.active, live, router]);

  if (!acc)
    return (
      <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5 text-sm text-amber-100">
        {t("noAccount")}{" "}
        <NextLink href={accountsHref} className="font-bold underline">
          {t("addAccount")}
        </NextLink>
      </div>
    );

  const pctFmt = (v: number) => `${v > 0 ? "+" : ""}${v.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const ago = (m: number) => (m < 2 ? t("agoNow") : m < 60 ? t("agoMin", { n: m }) : m < 2880 ? t("agoH", { n: Math.round(m / 60) }) : t("agoD", { n: Math.round(m / 1440) }));
  const follow = () =>
    start(async () => {
      if (!chosen || !login) return;
      const src = chosen.key === "house" ? "house" : chosen.key === "rec" ? "rec" : Number(chosen.key.slice(1));
      const r = await followSignalsAction(login, src);
      if (r.ok) {
        setChanging(false);
        setFlash(null);
        setDone({ name: chosen.title, lines: [`${tv(`modes.${chosen.mode}`)} · ${t("risk", { v: chosen.riskPct })}`, chosen.markets.map((m) => ICON_MARKET[m] ?? m).join(" ")] });
      } else setFlash({ ok: false, text: t("error") });
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    });
  const followCustom = () =>
    start(async () => {
      if (!login) return;
      const list = combos.filter((c) => picked.includes(`${c.symbol}|${c.method}`));
      const r = await followCustomSignalsAction(login, { combos: list.map((c) => ({ symbol: c.symbol, method: c.method })), mode: cMode, riskPct: cRisk, fixedLot: 0 });
      if (r.ok) {
        setChanging(false);
        setFlash(null);
        setDone({ name: t("customTitle"), lines: [list.map((c) => c.label).join(" · "), `${tv(`modes.${cMode}`)} · ${t("risk", { v: cRisk })}`] });
      } else setFlash({ ok: false, text: t("error") });
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    });
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";

  // linhas da situação (✓ / ! / vazio)
  const rows: { ok: boolean; warn: boolean; title: string; sub: string }[] = [
    {
      ok: acc.active,
      warn: false,
      title: acc.active ? t("st1On") : t("st1Off"),
      sub: acc.active
        ? `${acc.mode ? tv(`modes.${acc.mode}`) : ""} · ${acc.fixedLot ? t("lot", { v: acc.fixedLot }) : t("risk", { v: acc.riskPct ?? 0 })}`
        : t("st1OffSub"),
    },
    {
      ok: live && !acc.outdated,
      warn: (acc.active && !live) || (live && acc.outdated),
      title: live ? (acc.outdated ? t("st2Old", { v: acc.connVersion ?? "" }) : t("st2On", { v: acc.connVersion ?? "" })) : t("st2Off"),
      sub: live ? ago(acc.seenMin ?? 0) : acc.seenMin != null ? t("st2Seen", { when: ago(acc.seenMin) }) : t("st2Never"),
    },
    {
      ok: ready && acc.open > 0,
      warn: false,
      title: acc.open > 0 ? t("st3Open", { n: acc.open }) : t("st3Wait"),
      sub: ready ? t("st3Sub") : t("st3Pending"),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {flash && (
        <p className={`rounded-2xl border p-4 text-sm font-semibold ${flash.ok ? "border-brand-accent/40 bg-brand-accent/10 text-brand-accent" : "border-red-400/40 bg-red-500/10 text-red-200"}`}>
          {flash.ok ? "✅ " : "⚠️ "}
          {flash.text}
        </p>
      )}

      {done && (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-brand-accent/50 bg-gradient-to-br from-brand-accent/15 via-brand-surface to-brand-surface p-6 text-center shadow-[0_0_40px_rgba(51,214,160,0.18)]">
          <span className="text-5xl">🎉</span>
          <h2 className="font-display text-2xl font-bold text-chrome">{t("doneTitle")}</h2>
          <p className="max-w-xl text-sm text-brand-ink">{t("doneText", { login: acc.login, name: done.name })}</p>
          <ul className="flex w-full max-w-xl flex-col gap-1.5 text-left text-xs">
            {done.lines.filter(Boolean).map((l, i) => (
              <li key={i} className="rounded-xl bg-brand-surface-2/60 px-3 py-2 text-brand-ink">
                ✓ {l}
              </li>
            ))}
          </ul>
          <p className={`max-w-xl rounded-xl px-4 py-2 text-xs ${live && !acc.outdated ? "bg-brand-accent/10 text-brand-accent" : "bg-amber-300/10 text-amber-100"}`}>
            {live && !acc.outdated ? t("doneLive") : t("doneConn")}
          </p>
          <DoneActions
            extra={
              <>
                <NextLink href={roomHref} className="rounded-full border border-brand-hairline px-5 py-2.5 text-sm font-semibold text-brand-ink">
                  📡 {t("goRoom")}
                </NextLink>
                <button type="button" onClick={() => setDone(null)} className="rounded-full px-4 py-2.5 text-sm text-brand-ink-dim hover:text-brand-ink">
                  {t("doneClose")}
                </button>
              </>
            }
          />
        </section>
      )}

      {/* situação real da conta */}
      <section className={`${card} ${ready ? "border-brand-accent/40 shadow-[0_0_30px_rgba(51,214,160,0.10)]" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink-dim">
            {t("statusTitle")} · <span className="font-mono text-brand-ink">{acc.login}</span>
            {acc.demo && <span className="ml-2 rounded bg-sky-400/15 px-1.5 py-0.5 text-[10px] text-sky-200">DEMO</span>}
          </p>
          {ready && <span className="rounded-full bg-brand-accent/15 px-3 py-1 text-xs font-bold text-brand-accent">● {t("allReady")}</span>}
        </div>
        <ul className="mt-3 grid gap-2 md:grid-cols-3">
          {rows.map((r, i) => (
            <li key={i} className={`flex items-start gap-3 rounded-xl p-3 ${r.ok ? "bg-brand-accent/[0.07]" : r.warn ? "bg-amber-400/[0.07]" : "bg-brand-surface-2"}`}>
              {r.ok ? <Check /> : <Dot warn={r.warn} n={i + 1} />}
              <span className="min-w-0">
                <span className={`block text-sm font-bold ${r.ok ? "text-brand-ink" : r.warn ? "text-amber-100" : "text-brand-ink"}`}>{r.title}</span>
                <span className="block text-[11px] leading-snug text-brand-ink-dim">{r.sub}</span>
              </span>
            </li>
          ))}
        </ul>
        {ready && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <NextLink href={roomHref} className={tileClass(false)}>
              <TileBody icon="📡" label={t("goRoom")} />
            </NextLink>
            <NextLink href={ordersHref} className={tileClass(false)}>
              <TileBody icon="🎯" label={t("goOrders")} />
            </NextLink>
            <button type="button" onClick={() => setChanging(true)} className={tileClass(changing, "sky")}>
              <TileBody icon="🔁" label={t("change")} />
            </button>
            <NextLink href={customHref} className={tileClass(false)}>
              <TileBody icon="⚙️" label={t("custom")} />
            </NextLink>
          </div>
        )}
        {acc.active && !ready && !changing && (
          <button type="button" onClick={() => setChanging(true)} className="mt-3 text-xs font-semibold text-brand-accent hover:underline">
            🔁 {t("change")}
          </button>
        )}
      </section>

      {/* passo 2: como seguir */}
      {showFollow && (
        <section className={card}>
          <StepTitle n={1} title={t("step2")} />
          <p className="mt-1 text-xs text-brand-ink-dim">{t("step2Hint")}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {options.map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => setPick(o.key)}
                aria-pressed={pick === o.key}
                className={`flex flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${pick === o.key ? "border-brand-accent bg-brand-accent/10 shadow-[0_0_24px_rgba(51,214,160,0.15)]" : "border-brand-hairline bg-brand-bg/40 hover:border-brand-accent/40"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-brand-ink">
                    {o.icon} {o.title}
                  </span>
                  {o.stats && o.stats.trades > 0 && (
                    <span className={`font-mono text-sm font-extrabold ${o.stats.profitPct >= 0 ? "text-brand-accent" : "text-red-300"}`}>{pctFmt(o.stats.profitPct)}</span>
                  )}
                </span>
                <span className="text-[11px] text-brand-ink-dim">
                  {o.stats
                    ? o.stats.trades > 0
                      ? t("optStats", { n: o.stats.trades, w: Math.round(o.stats.winRate * 100), dd: (o.stats.maxDd * 100).toFixed(1), date: o.since ? new Date(o.since).toLocaleDateString(locale, { timeZone: "UTC" }) : "-" })
                      : t("optNew")
                    : t("recSub")}
                </span>
                <span className="mt-1 flex flex-wrap gap-1 text-[10px]">
                  <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-semibold text-sky-100">{tv(`modes.${o.mode}`)}</span>
                  <span className="rounded bg-brand-accent/15 px-1.5 py-0.5 font-semibold text-brand-accent">{t("risk", { v: o.riskPct })}</span>
                  <span className="rounded bg-brand-surface-2 px-1.5 py-0.5 text-brand-ink-dim">{o.markets.map((m) => ICON_MARKET[m] ?? "").join(" ")}</span>
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPick("custom")}
              aria-pressed={pick === "custom"}
              className={`flex flex-col justify-center gap-1 rounded-2xl border p-4 text-left transition ${pick === "custom" ? "border-brand-accent bg-brand-accent/10 shadow-[0_0_24px_rgba(51,214,160,0.15)]" : "border-dashed border-brand-hairline hover:border-brand-accent/40"}`}
            >
              <span className="font-display text-sm font-bold text-brand-ink">🛠️ {t("custom")}</span>
              <span className="text-[11px] text-brand-ink-dim">{t("customSub2")}</span>
            </button>
          </div>
          <p className="mt-3 text-[11px] text-brand-ink-dim">
            🧪 {t("virtualHint")}{" "}
            <NextLink href={virtualHref} className="font-semibold text-brand-accent hover:underline">
              {t("virtualOpen")}
            </NextLink>
          </p>
          {pick === "custom" && (
            <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-brand-accent/30 bg-brand-accent/[0.05] p-4">
              <div>
                <p className="text-sm font-bold text-brand-ink">1 · {t("cPick")}</p>
                <p className="text-[11px] text-brand-ink-dim">{t("cPickHint")}</p>
                {combos.length ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {combos.map((c) => {
                      const k = `${c.symbol}|${c.method}`;
                      const on = picked.includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setPicked((v) => (on ? v.filter((x) => x !== k) : [...v, k]))}
                          className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left ${on ? "border-brand-accent bg-brand-accent/15" : "border-brand-hairline bg-brand-bg/40"}`}
                        >
                          <span className="min-w-0">
                            <span className={`block truncate text-xs font-bold ${on ? "text-brand-accent" : "text-brand-ink"}`}>
                              {on ? "✓ " : ""}
                              {c.label}
                            </span>
                            <span className="block text-[10px] text-brand-ink-dim">{t("cStats", { n: c.signals, r: c.r.toLocaleString(locale, { maximumFractionDigits: 1 }) })}</span>
                          </span>
                          <span className="shrink-0 font-mono text-sm font-extrabold text-brand-accent">{Math.round(c.winRate * 100)}%</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-amber-100">{t("cNone")}</p>
                )}
              </div>
              <div>
                <p className="text-sm font-bold text-brand-ink">2 · {t("cMode")}</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(["tp1", "split123", "split12345", "partial3"] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setCMode(m)} className={tileClass(cMode === m)}>
                      <TileBody icon={m === "tp1" ? "🎯" : m === "partial3" ? "✂️" : m === "split123" ? "📈" : "🚀"} label={tv(`modes.${m}`)} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-bold text-brand-ink">3 · {t("cRisk")}</p>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {[0.25, 0.5, 1, 1.5, 2].map((v) => (
                    <button key={v} type="button" onClick={() => setCRisk(v)} className={tileClass(cRisk === v)}>
                      <TileBody icon={v <= 0.5 ? "🛡️" : v <= 1 ? "⚖️" : "🔥"} label={`${v.toLocaleString(locale)}%`} />
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-brand-ink-dim">{t("cRiskHint")}</p>
              </div>
              <div className="flex flex-col gap-2 border-t border-brand-hairline pt-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-brand-ink-dim">{t("cKeep")}</p>
                <button type="button" disabled={pending || !picked.length} onClick={followCustom} className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:opacity-50">
                  {pending ? "..." : `✅ ${t("cActivate")}`}
                </button>
              </div>
            </div>
          )}
          {chosen && (
            <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-brand-accent/30 bg-brand-accent/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-brand-ink">
                {t("confirm", { login: acc.login, name: chosen.title })}
                <span className="block text-[11px] text-brand-ink-dim">{chosen.key === "rec" ? t("keepNoteRec") : t("keepNote")}</span>
              </p>
              <button type="button" disabled={pending} onClick={follow} className="shrink-0 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:opacity-60">
                {pending ? "..." : `✅ ${acc.active ? t("apply") : t("turnOn")}`}
              </button>
            </div>
          )}
        </section>
      )}

      {/* passo 3: Connector */}
      {acc.active && (
        <section className={card}>
          <StepTitle n={2} title={t("step3")} done={live && !acc.outdated} />
          {live && !acc.outdated ? (
            <p className="mt-2 text-sm text-brand-ink">{t("connOk", { v: acc.connVersion ?? "" })}</p>
          ) : (
            <>
              <p className="mt-1 text-xs text-brand-ink-dim">{acc.outdated ? t("connOld", { v: acc.connVersion ?? "", nv: download?.version ?? "" }) : t("step3Hint")}</p>
              <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                <div className="flex flex-col gap-2 rounded-2xl bg-brand-bg/50 p-4">
                  <p className="text-4xl">🔌</p>
                  <p className="font-display text-base font-bold text-chrome">Ai X Connector {download?.version ?? ""}</p>
                  <p className="text-[11px] text-brand-ink-dim">{t("connWhat")}</p>
                  {download && (
                    <a href={download.href} className="mt-1 rounded-full bg-brand-accent px-5 py-2.5 text-center text-sm font-bold text-brand-bg hover:brightness-110">
                      ⬇ {ts("download", { v: download.version })}
                    </a>
                  )}
                </div>
                <ol className="grid gap-2">
                  {(["i1", "i2", "i3", "i4", "i5"] as const).map((k, i) => (
                    <li key={k} className="flex gap-3 rounded-xl bg-brand-surface-2 px-3 py-2.5 text-xs leading-relaxed text-brand-ink">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 text-[11px] font-extrabold text-brand-accent">{i + 1}</span>
                      <span>{t(`inst.${k}`)}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="mt-3 flex items-center gap-2 text-xs text-amber-100">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-300" /> {t("waiting")}
              </p>
            </>
          )}
        </section>
      )}

      <p className="text-[11px] leading-relaxed text-brand-ink-dim">⚠️ {t("footer")}</p>
    </div>
  );
}
