"use client";

import { useRef, useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { saveNewsStrategyAction, toggleNewsStrategyAction } from "@/app/actions/strategies";
import type { NewsStrategy } from "@/lib/robot-options";
import { TileBody, tileClass } from "@/components/ui/Tiles";
import { useNow } from "@/components/account/Countdown";

// ESTRATÉGIA DE NOTÍCIAS - PASSO A PASSO (2026-12-08). Ver src/app/[locale]/account/(paid)/news/page.tsx.
export type NewsCur = {
  code: string;
  pairs: { key: string; label: string }[];
  high: number;
  medium: number;
  next: { title: string; at: string; impact: string } | null;
};
type Profile = "safe" | "std" | "bold";
// perfis: distância das pendentes, stop e stop móvel (pontos; 10 pontos = 1 pip) - o "padrão" é o do teste de 30/11
const PROFILES: Record<Profile, Pick<NewsStrategy, "dist" | "stop" | "trailArm" | "trailDist" | "medium">> = {
  safe: { dist: 150, stop: 300, trailArm: 150, trailDist: 120, medium: false },
  std: { dist: 120, stop: 240, trailArm: 120, trailDist: 90, medium: true },
  bold: { dist: 100, stop: 200, trailArm: 100, trailDist: 60, medium: true },
};
// bandeira em emoji não aparece no Windows (sai "us", "eu") - símbolo da moeda
const FLAG: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", AUD: "A$", CAD: "C$", CHF: "₣", NZD: "NZ$" };

export function NewsWizard(p: {
  login: string;
  demo: boolean;
  robotOk: boolean;
  current: NewsStrategy | null;
  defaults: NewsStrategy;
  lots: number[];
  currencies: NewsCur[];
  links: { diary: string; center: string; downloads: string; home: string };
}) {
  const t = useTranslations("Portal.newsWiz");
  const locale = useLocale();
  const router = useRouter();
  const box = useRef<HTMLElement>(null);
  const on = Boolean(p.current?.on && Object.keys(p.current.pairs).length);
  const [editing, setEditing] = useState(!on);
  const [step, setStep] = useState(1);
  const [pairs, setPairs] = useState<Record<string, string>>(
    p.current && Object.keys(p.current.pairs).length ? (p.current.pairs as Record<string, string>) : { USD: "USDJPY" },
  );
  const guess: Profile = p.current ? (p.current.dist >= 150 ? "safe" : p.current.dist <= 100 ? "bold" : "std") : "std";
  const [profile, setProfile] = useState<Profile>(guess);
  const [lots, setLots] = useState<number>(p.current?.lots ?? p.defaults.lots);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();
  const sel = Object.keys(pairs);
  const curOf = (c: string) => p.currencies.find((x) => x.code === c);
  // data/hora no fuso do aparelho só depois de montar (no servidor sai vazio - senão o React acusa diferença na hidratação)
  const mounted = useNow(60_000) != null;
  const when = (iso: string) => (mounted ? new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "");
  const nextOfSel = sel
    .map((c) => curOf(c)?.next)
    .filter((x): x is NonNullable<NewsCur["next"]> => !!x)
    .sort((a, b) => a.at.localeCompare(b.at))[0];

  function go(n: number) {
    setStep(n);
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function toggleCur(c: NewsCur) {
    setPairs((v) => {
      const n = { ...v };
      if (n[c.code]) delete n[c.code];
      else n[c.code] = c.pairs[0]?.key ?? "";
      return n;
    });
  }
  function activate() {
    setErr(false);
    start(async () => {
      const base = p.current ?? p.defaults;
      const r = await saveNewsStrategyAction(p.login, { ...base, ...PROFILES[profile], lots, pairs, on: true }).catch(() => null);
      if (!r || !("ok" in r) || !r.ok) return setErr(true);
      setDone(true);
      setEditing(false);
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      router.refresh();
    });
  }
  function turnOff() {
    start(async () => {
      await toggleNewsStrategyAction(p.login, false).catch(() => null);
      setEditing(true);
      setStep(1);
      router.refresh();
    });
  }

  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";
  const btn = "rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:opacity-40";
  const ghost = "rounded-full border border-brand-hairline px-5 py-2.5 text-sm font-semibold text-brand-ink hover:border-brand-accent/60";

  return (
    <div className="flex flex-col gap-5">
      {!p.robotOk && <p className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">⚠️ {t("needRobot")} <NextLink href={p.links.downloads} className="font-bold underline">{t("download")}</NextLink></p>}

      {done && (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-brand-accent/50 bg-gradient-to-br from-brand-accent/15 via-brand-surface to-brand-surface p-6 text-center shadow-[0_0_40px_rgba(51,214,160,0.18)]">
          <span className="text-5xl">🎉</span>
          <h2 className="font-display text-2xl font-bold text-chrome">{t("doneTitle")}</h2>
          <p className="max-w-xl text-sm text-brand-ink">{t("doneText", { login: p.login })}</p>
          <ul className="flex w-full max-w-xl flex-col gap-1.5 text-left text-xs">
            {sel.map((c) => (
              <li key={c} className="rounded-xl bg-brand-surface-2/60 px-3 py-2 text-brand-ink">
                {FLAG[c]} {c} → <b>{curOf(c)?.pairs.find((x) => x.key === pairs[c])?.label ?? pairs[c]}</b>
              </li>
            ))}
            <li className="rounded-xl bg-brand-surface-2/60 px-3 py-2 text-brand-ink">
              ⚙️ {t(`prof.${profile}.title`)} · {t("lot", { v: lots })}
            </li>
          </ul>
          {nextOfSel && <p className="rounded-xl bg-brand-accent/10 px-4 py-2 text-xs text-brand-accent">⏰ {t("doneNext", { title: nextOfSel.title, when: when(nextOfSel.at) })}</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <NextLink href={p.links.diary} className={btn}>
              📒 {t("goDiary")}
            </NextLink>
            <NextLink href={p.links.center} className={ghost}>
              🧠 {t("goCenter")}
            </NextLink>
          </div>
        </section>
      )}

      {/* situação */}
      {on && !editing && !done && p.current && (
        <section className={`${card} border-brand-accent/40`}>
          <p className="flex items-center gap-2 text-sm font-bold text-brand-ink">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-accent opacity-60" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-accent" />
            </span>
            {t("onTitle", { login: p.login })}
          </p>
          <p className="mt-1 text-xs text-brand-ink-dim">
            {Object.entries(p.current.pairs)
              .map(([c, pair]) => `${FLAG[c] ?? ""} ${c} → ${pair}`)
              .join(" · ")}{" "}
            · {t("lot", { v: p.current.lots })}
          </p>
          {nextOfSel && <p className="mt-2 text-xs text-brand-accent">⏰ {t("doneNext", { title: nextOfSel.title, when: when(nextOfSel.at) })}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button type="button" onClick={() => { setEditing(true); go(1); }} className={tileClass(false)}>
              <TileBody icon="✏️" label={t("adjust")} />
            </button>
            <NextLink href={p.links.diary} className={tileClass(false)}>
              <TileBody icon="📒" label={t("goDiary")} />
            </NextLink>
            <NextLink href={p.links.center} className={tileClass(false)}>
              <TileBody icon="🧠" label={t("goCenter")} />
            </NextLink>
            <button type="button" disabled={pending} onClick={turnOff} className={tileClass(false)}>
              <TileBody icon="⏸️" label={t("off")} />
            </button>
          </div>
        </section>
      )}

      {editing && (
        <section ref={box} className={`${card} glow-border scroll-mt-24`}>
          <ol className="grid grid-cols-3 gap-1.5">
            {[t("s1"), t("s2"), t("s3")].map((s, i) => {
              const n = i + 1;
              const st = n < step ? "done" : n === step ? "now" : "next";
              return (
                <li key={n} className="flex min-w-0 flex-col items-center gap-1 text-center">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${st === "done" ? "bg-brand-accent text-brand-bg" : st === "now" ? "border-2 border-brand-accent text-brand-accent" : "border border-brand-hairline text-brand-ink-dim"}`}>
                    {st === "done" ? "✓" : n}
                  </span>
                  <span className={`w-full truncate text-[11px] ${st === "now" ? "font-semibold text-brand-ink" : "text-brand-ink-dim"}`}>{s}</span>
                </li>
              );
            })}
          </ol>

          {step === 1 && (
            <div className="mt-5 flex flex-col gap-3">
              <p className="text-sm text-brand-ink">{t("s1Hint")}</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {p.currencies.map((c) => {
                  const picked = !!pairs[c.code];
                  return (
                    <div key={c.code} className={`flex min-w-0 flex-col gap-2 rounded-2xl border p-3 ${picked ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-bg/40"}`}>
                      <button type="button" onClick={() => toggleCur(c)} className="flex items-center justify-between gap-2 text-left">
                        <span className="font-display text-base font-bold text-brand-ink">
                          {FLAG[c.code]} {c.code}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${picked ? "bg-brand-accent text-brand-bg" : "bg-brand-surface-2 text-brand-ink-dim"}`}>{picked ? `✓ ${t("on")}` : t("add")}</span>
                      </button>
                      <p className="text-[11px] text-brand-ink-dim">{c.high || c.medium ? t("week", { h: c.high, m: c.medium }) : t("weekNone")}</p>
                      {c.next && <p className="truncate text-[11px] text-brand-ink">⏰ {c.next.title} · {when(c.next.at)}</p>}
                      {picked && c.pairs.length > 1 && (
                        <select
                          value={pairs[c.code]}
                          onChange={(e) => setPairs((v) => ({ ...v, [c.code]: e.target.value }))}
                          className="rounded-lg border border-brand-hairline bg-brand-surface-2 px-2 py-1.5 text-xs text-brand-ink"
                        >
                          {c.pairs.map((x) => (
                            <option key={x.key} value={x.key}>
                              {t("pairIn", { pair: x.label })}
                            </option>
                          ))}
                        </select>
                      )}
                      {picked && c.pairs.length === 1 && <p className="text-[11px] text-brand-accent">{t("pairIn", { pair: c.pairs[0].label })}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="mt-5 flex flex-col gap-4">
              <p className="text-sm text-brand-ink">{t("s2Hint")}</p>
              <div className="grid gap-2 md:grid-cols-3">
                {(["safe", "std", "bold"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setProfile(k)} className={`flex flex-col gap-1.5 rounded-2xl border p-4 text-left ${profile === k ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-bg/40"}`}>
                    <span className="font-display text-base font-bold text-brand-ink">
                      {k === "safe" ? "🛡️" : k === "std" ? "⭐" : "🔥"} {t(`prof.${k}.title`)}
                    </span>
                    <span className="text-xs leading-relaxed text-brand-ink-dim">{t(`prof.${k}.text`)}</span>
                    <span className="text-[10px] text-brand-ink-dim">{t("profNums", { d: PROFILES[k].dist / 10, s: PROFILES[k].stop / 10 })}</span>
                  </button>
                ))}
              </div>
              <div>
                <p className="text-sm font-semibold text-brand-ink">{t("lotTitle")}</p>
                <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-9">
                  {p.lots.map((v) => (
                    <button key={v} type="button" onClick={() => setLots(v)} className={tileClass(lots === v)}>
                      <TileBody icon="" label={v.toLocaleString(locale)} />
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-brand-ink-dim">{p.demo ? t("lotHintDemo") : t("lotHint")}</p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="mt-5 flex flex-col gap-2 text-sm">
              <p className="text-xs text-brand-ink-dim">{t("s3Hint", { login: p.login })}</p>
              <ul className="flex flex-col gap-2">
                {sel.map((c) => (
                  <li key={c} className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">
                    {FLAG[c]} {t("reviewCur", { cur: c, pair: curOf(c)?.pairs.find((x) => x.key === pairs[c])?.label ?? pairs[c] })}
                  </li>
                ))}
                <li className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">⚙️ {t(`prof.${profile}.title`)} · {t("lot", { v: lots })}</li>
                <li className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">🧱 {t("reviewHow")}</li>
              </ul>
              {err && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{t("error")}</p>}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-brand-hairline pt-4">
            {step > 1 ? (
              <button type="button" onClick={() => go(step - 1)} className={ghost}>
                ← {t("back")}
              </button>
            ) : on ? (
              <button type="button" onClick={() => setEditing(false)} className={ghost}>
                {t("cancel")}
              </button>
            ) : (
              <span />
            )}
            {step < 3 ? (
              <button type="button" disabled={step === 1 && !sel.length} onClick={() => go(step + 1)} className={btn}>
                {t("next")} →
              </button>
            ) : (
              <button type="button" disabled={pending || !sel.length} onClick={activate} className={btn}>
                {pending ? "..." : `✅ ${t("activate")}`}
              </button>
            )}
          </div>
        </section>
      )}
      <p className="text-[11px] leading-relaxed text-brand-ink-dim">⚠️ {t("footer")}</p>
    </div>
  );
}
