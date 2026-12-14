"use client";

import { useRef, useState, useTransition } from "react";
import { DoneActions } from "@/components/ui/DoneActions";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { setupAccountAction, type SetupError } from "@/app/actions/setup";
import type { AccountLiveState } from "@/lib/account-stats";

// ASSISTENTE IA (2026-12-03): 5 passos pra ativar a conta escolhida no topo.
// 1 Sua conta (robô conectado?) · 2 O que usar (robô, sinais ou os dois) · 3 Perfil de risco · 4 Estratégia · 5 Revisar e ativar.

export type SetupProfile = { key: "conservative" | "moderate" | "aggressive"; risk: number; goal: number; loss: number };
export type SetupStrategy = {
  id: string;
  name: string;
  how: string;
  proof: string | null;
  risk: "low" | "medium" | "high";
  status: "live" | "research" | "demo" | "new";
  tf: string;
  symbols: { key: string; label: string }[];
  live: { n: number; winRate: number; pf: number | null } | null;
  m30?: { n: number; winRate: number; per001: number } | null; // 2026-12-08: últimos 30 dias, todas as contas
  featured?: boolean; // 2026-12-11: DESTAQUE (aprovada no teste)
};
type Use = "robot" | "signals" | "both";

type Props = {
  login: string;
  account: { login: string; company: string | null; server: string | null; demo: boolean; balance: string | null; currency: string | null; state: AccountLiveState; ea: string | null; other: boolean };
  connector: { active: boolean; online: boolean; version: string | null };
  current: { slot: string; name: string | null; pairs: string }[];
  signalsOn: boolean;
  profiles: SetupProfile[];
  fit: Record<SetupProfile["key"], readonly string[]>;
  strategies: SetupStrategy[];
  links: { downloads: string; guide: string; home: string; room: string; signals: string; bank: string; config: string };
  activeBank?: Record<string, string>; // 2026-12-10: estratégia do Ai X Estratégias -> vaga onde já está ativa
  preferSlot?: string; // 2026-12-10: vaga escolhida em Gerenciar estratégias (Escolher/Trocar da Estratégia N)
  preferBank?: string; // 2026-12-10: estratégia escolhida no Ai X Estratégias ("Usar esta estratégia")
};

const btn = "rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost = "rounded-full border border-brand-hairline px-5 py-2.5 text-sm font-semibold text-brand-ink transition hover:border-brand-accent/60";
const choice = (on: boolean) =>
  `flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${on ? "border-brand-accent bg-brand-accent/10 shadow-[0_0_24px_rgba(51,214,160,0.15)]" : "border-brand-hairline bg-brand-surface-2/40 hover:border-brand-accent/50"}`;

export function SetupWizard(p: Props) {
  const t = useTranslations("Setup");
  const locale = useLocale();
  const router = useRouter();
  // 2026-12-08 (Alesson: "simplifique o passo a passo da estratégia"): o antigo passo 1 (sua conta) virou um quadro em cima do
  // primeiro passo; ficam 4 passos visíveis (O que usar · Perfil · Estratégia · Revisar). Internamente os números seguem 2..5.
  const [step, setStep] = useState(2);
  const bank0Raw = p.preferBank ? (p.strategies.find((x) => x.id === p.preferBank) ?? null) : null;
  // já ativa em OUTRA vaga = não vem marcada (o cliente vê o aviso na lista)
  const bank0 = bank0Raw && (!p.activeBank?.[bank0Raw.id] || p.activeBank[bank0Raw.id] === p.preferSlot) ? bank0Raw : null;
  const [use, setUse] = useState<Use | null>(bank0 ? "robot" : null);
  const [profile, setProfile] = useState<SetupProfile["key"] | null>(p.profiles.find((x) => x.key === "conservative")?.key ?? p.profiles[0]?.key ?? null);
  const [bankId, setBankId] = useState<string | null>(bank0?.id ?? null);
  const [symbols, setSymbols] = useState<string[]>(bank0 ? bank0.symbols.map((x) => x.key).slice(0, 4) : []);
  // 2026-12-08: lugar da estratégia - o primeiro vago (nunca vem marcado um ocupado)
  const freeSlots = p.current.filter((c) => !c.name).map((c) => c.slot);
  const [slot, setSlot] = useState<string | null>(p.preferSlot && p.current.some((c) => c.slot === p.preferSlot) ? p.preferSlot : (freeSlots[0] ?? null));
  const slotInfo = p.current.find((c) => c.slot === slot) ?? null;
  const [error, setError] = useState<SetupError | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const [showAll, setShowAll] = useState(false);
  const box = useRef<HTMLElement>(null);

  const robot = use === "robot" || use === "both";
  const signals = use === "signals" || use === "both";
  const prof = p.profiles.find((x) => x.key === profile) ?? null;
  const strat = p.strategies.find((s) => s.id === bankId) ?? null;
  const nf = (n: number, d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const pct = (n: number) => `${nf(n, n % 1 ? 1 : 0)}%`;
  const connected = p.account.state === "running";
  const hasSomething = p.current.some((c) => c.name) || p.signalsOn;

  const steps = [t("steps.use"), t("steps.profile"), signals && !robot ? t("steps.signals") : t("steps.strategy"), t("steps.review")];
  const canNext =
    step === 1 ? true : step === 2 ? use !== null : step === 3 ? prof !== null : step === 4 ? (!robot || (strat !== null && symbols.length > 0 && slot !== null)) : true;

  // troca de passo: volta pro topo do assistente (no celular o passo novo começava no meio da tela)
  function go(n: number) {
    setStep(n);
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  // passo 4 (2026-12-10, Alesson): JÁ ATIVADAS em cima (pra ver o que já tem), depois da MAIS ACERTIVA pra menos (acerto dos
  // últimos 30 dias que aparece no cartão; empate = mais operações), sem esconder nenhuma.
  const fitsProfile = (s: SetupStrategy) => (prof ? p.fit[prof.key].includes(s.risk) : true);
  const wr = (x: SetupStrategy) => (x.m30 && x.m30.n >= 1 ? x.m30.winRate : -1);
  const isOn = (x: SetupStrategy) => Boolean(p.activeBank?.[x.id]);
  const firstStrategy = !p.current.some((c) => c.name && c.slot !== slot);
  const ranked = [...p.strategies].sort(
    (a, b) => Number(isOn(b)) - Number(isOn(a)) || Number(!!b.featured) - Number(!!a.featured) || wr(b) - wr(a) || (b.m30?.n ?? 0) - (a.m30?.n ?? 0) || Number(fitsProfile(b)) - Number(fitsProfile(a)),
  );
  const shown = ranked;
  void showAll;

  function pickStrategy(s: SetupStrategy) {
    setBankId(s.id);
    setSymbols(s.symbols.map((x) => x.key).slice(0, 4));
  }
  function activate() {
    if (!use || !prof) return;
    setError(null);
    start(async () => {
      const r = await setupAccountAction(p.login, { robot, signals, profile: prof.key, bankId: robot ? bankId : null, symbols: robot ? symbols : [], slot: slot ?? undefined, replace: Boolean(slotInfo?.name) }).catch(() => ({ ok: false as const, error: "config" as SetupError }));
      if (!r.ok) return setError(r.error);
      setDone(true);
      router.refresh();
    });
  }

  if (done && prof) {
    return (
      <section className="glow-border flex flex-col items-center gap-4 rounded-2xl bg-brand-surface p-6 text-center sm:p-8">
        <span className="text-5xl">✅</span>
        <h2 className="font-display text-2xl font-bold text-chrome">{t("done.title")}</h2>
        <p className="max-w-xl text-sm text-brand-ink-dim">{t("done.text", { login: p.login })}</p>
        <ul className="flex w-full max-w-xl flex-col gap-2 text-left text-sm">
          {robot && strat && <li className="rounded-xl bg-brand-surface-2/60 px-4 py-3">🤖 {t("review.robot", { n: slot ?? "1", name: strat.name, pairs: strat.symbols.filter((x) => symbols.includes(x.key)).map((x) => x.label).join(", ") })}</li>}
          {signals && <li className="rounded-xl bg-brand-surface-2/60 px-4 py-3">📡 {t("review.signals", { risk: pct(prof.risk) })}</li>}
          <li className="rounded-xl bg-brand-surface-2/60 px-4 py-3">🛡️ {robot ? (firstStrategy ? t("review.limits", { goal: pct(prof.goal), loss: pct(prof.loss), risk: pct(prof.risk) }) : t("review.limitsKeep", { risk: pct(prof.risk) })) : t("review.signalRisk", { risk: pct(prof.risk) })}</li>
        </ul>
        <p className="max-w-xl text-xs text-brand-ink-dim">{signals && !p.connector.online ? t("done.connector") : t("done.next")}</p>
        <DoneActions
          extra={
            signals && !p.connector.online ? (
              <NextLink href={p.links.downloads} className={btnGhost}>
                {t("done.downloadConnector")}
              </NextLink>
            ) : null
          }
        />
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* como a conta está agora */}
      {hasSomething && (
        <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("now.title", { login: p.login })}</p>
          <ul className="mt-3 grid grid-cols-2 gap-2 text-sm lg:grid-cols-4">
            {p.current.map((c) => (
              <li key={c.slot} className="min-w-0 rounded-xl bg-brand-surface-2/50 px-3 py-2.5">
                <p className="text-[11px] text-brand-ink-dim">🤖 {t("now.slot", { n: c.slot })}</p>
                <p className={`truncate font-semibold ${c.name ? "text-brand-ink" : "text-brand-ink-dim"}`}>{c.name ?? t("now.empty")}</p>
                {c.pairs && <p className="truncate text-[11px] text-brand-ink-dim">{c.pairs}</p>}
              </li>
            ))}
            <li className="min-w-0 rounded-xl bg-brand-surface-2/50 px-3 py-2.5">
              <p className="text-[11px] text-brand-ink-dim">📡 Ai X Signals</p>
              <p className={`font-semibold ${p.signalsOn ? "text-brand-accent" : "text-brand-ink-dim"}`}>{p.signalsOn ? t("now.on") : t("now.off")}</p>
            </li>
          </ul>
          <p className="mt-3 text-xs text-brand-ink-dim">{t("now.hint")}</p>
        </section>
      )}

      <section ref={box} className="glow-border flex scroll-mt-24 flex-col gap-5 rounded-2xl bg-brand-surface p-4 sm:p-6">
        {/* trilha dos passos */}
        <ol className="grid grid-cols-4 gap-1.5">
          {steps.map((s, i) => {
            const n = i + 2;
            const state = n < step ? "done" : n === step ? "now" : "next";
            return (
              <li key={n} className="flex min-w-0 flex-col items-center gap-1 text-center">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                    state === "done" ? "bg-brand-accent text-brand-bg" : state === "now" ? "border-2 border-brand-accent text-brand-accent" : "border border-brand-hairline text-brand-ink-dim"
                  }`}
                >
                  {state === "done" ? "✓" : n - 1}
                </span>
                <span className={`hidden w-full truncate text-[11px] sm:block ${state === "now" ? "font-semibold text-brand-ink" : "text-brand-ink-dim"}`}>{s}</span>
              </li>
            );
          })}
        </ol>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("stepOf", { n: step - 1, total: 4 })}</p>
          <h2 className="mt-1 font-display text-xl font-bold text-brand-ink">{steps[step - 2]}</h2>
        </div>

        {/* PASSO 1 - conta */}
        {step === 2 && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-brand-surface-2/50 p-4">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${connected ? "bg-brand-accent shadow-[0_0_8px_var(--color-brand-accent)]" : "bg-amber-300"}`} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-mono text-lg font-bold text-brand-ink">
                  {p.account.login}
                  <span className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase ${p.account.demo ? "bg-orange-400/15 text-orange-300" : "bg-brand-accent/15 text-brand-accent"}`}>
                    {p.account.demo ? "Demo" : "Real"}
                  </span>
                </p>
                <p className="truncate text-xs text-brand-ink-dim">
                  {[p.account.company, p.account.server].filter(Boolean).join(" · ") || t("account.noData")}
                  {p.account.balance != null && ` · ${nf(Number(p.account.balance), 2)} ${p.account.currency ?? ""}`}
                </p>
              </div>
            </div>
            {p.account.other && <p className="text-xs text-brand-ink-dim">↑ {t("account.switch")}</p>}
            <div className={`rounded-2xl border p-4 text-sm ${connected ? "border-brand-accent/40 bg-brand-accent/5" : "border-amber-300/40 bg-amber-300/5"}`}>
              <p className={`font-semibold ${connected ? "text-brand-accent" : "text-amber-200"}`}>
                {connected ? `✓ ${t("account.running", { v: p.account.ea ?? "" })}` : `⚠️ ${t(`account.state.${p.account.state}`)}`}
              </p>
              {!connected && (
                <ol className="mt-3 flex list-decimal flex-col gap-1.5 pl-5 text-xs leading-relaxed text-brand-ink-dim">
                  <li>{t("account.how1")}</li>
                  <li>{t("account.how2")}</li>
                  <li>{t("account.how3")}</li>
                </ol>
              )}
              {!connected && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <NextLink href={p.links.downloads} className="rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg">
                    {t("account.download")}
                  </NextLink>
                  <NextLink href={p.links.guide} className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink">
                    {t("account.guide")}
                  </NextLink>
                  <button type="button" onClick={() => router.refresh()} className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink">
                    ↻ {t("account.check")}
                  </button>
                </div>
              )}
              {!connected && <p className="mt-3 text-[11px] text-brand-ink-dim">{t("account.canContinue")}</p>}
            </div>
          </div>
        )}

        {/* PASSO 2 - o que usar */}
        {step === 2 && (
          <div className="grid gap-3 md:grid-cols-3">
            {(["robot", "signals", "both"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setUse(k)} className={choice(use === k)}>
                <span className="text-2xl">{k === "robot" ? "🤖" : k === "signals" ? "📡" : "🤖📡"}</span>
                <span className="font-display text-base font-bold text-brand-ink">{t(`use.${k}.title`)}</span>
                <span className="text-xs leading-relaxed text-brand-ink-dim">{t(`use.${k}.text`)}</span>
                {k === "both" && <span className="mt-1 w-fit rounded-full bg-brand-accent/15 px-2 py-0.5 text-[10px] font-bold text-brand-accent">{t("use.recommended")}</span>}
              </button>
            ))}
          </div>
        )}

        {/* PASSO 3 - perfil */}
        {step === 3 && (
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 md:grid-cols-3">
              {p.profiles.map((x) => (
                <button key={x.key} type="button" onClick={() => setProfile(x.key)} className={choice(profile === x.key)}>
                  <span className="font-display text-base font-bold text-brand-ink">
                    {x.key === "conservative" ? "🛡️" : x.key === "moderate" ? "⚖️" : "🔥"} {t(`profile.${x.key}.title`)}
                  </span>
                  <span className="text-xs text-brand-ink-dim">{t(`profile.${x.key}.text`)}</span>
                  <span className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px]">
                    <span className="rounded-lg bg-brand-surface-2/70 px-1 py-1.5">
                      <b className="block text-sm text-brand-ink">{pct(x.risk)}</b>
                      {t("profile.risk")}
                    </span>
                    <span className="rounded-lg bg-brand-surface-2/70 px-1 py-1.5">
                      <b className="block text-sm text-brand-accent">{pct(x.goal)}</b>
                      {t("profile.goal")}
                    </span>
                    <span className="rounded-lg bg-brand-surface-2/70 px-1 py-1.5">
                      <b className="block text-sm text-red-300">{pct(x.loss)}</b>
                      {t("profile.loss")}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-xs text-brand-ink-dim">{t("profile.hint")}</p>
          </div>
        )}

        {/* PASSO 4 - estratégia (ou o resumo dos sinais) */}
        {step === 4 && robot && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-brand-ink-dim">{t("strategy.hint")}</p>
            {p.strategies.length === 0 && <p className="rounded-xl bg-amber-300/10 p-3 text-sm text-amber-100">{t("strategy.none")}</p>}
            <ul className="grid gap-3 lg:grid-cols-2">
              {shown.map((s) => {
                const on = bankId === s.id;
                const fits = fitsProfile(s);
                // 2026-12-10 (Alesson): já ativa em outra vaga = cor diferente + "Já adicionada" e não dá pra escolher de novo
                const usedIn = p.activeBank?.[s.id];
                const used = Boolean(usedIn && usedIn !== slot);
                return (
                  <li key={s.id} className="min-w-0">
                    <div className={used ? "flex w-full flex-col gap-1.5 rounded-2xl border border-dashed border-violet-400/50 bg-violet-400/5 p-4 text-left opacity-80" : choice(on)}>
                      <button type="button" disabled={used} onClick={() => pickStrategy(s)} className="flex w-full flex-col gap-1.5 text-left disabled:cursor-not-allowed">
                        {used && (
                          <span className="self-start rounded-full bg-violet-400 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-bg">✓ {t("strategy.alreadyIn", { n: usedIn! })}</span>
                        )}
                        {s.featured && !used && (
                          <span className="self-start rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-bg">⭐ {t("strategy.featured")}</span>
                        )}
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-bold text-brand-ink">{s.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              s.status === "live" ? "bg-brand-accent text-brand-bg" : s.status === "research" ? "bg-brand-accent/20 text-brand-accent" : s.status === "demo" ? "bg-sky-400/15 text-sky-300" : "bg-brand-surface-2 text-brand-ink-dim"
                            }`}
                          >
                            {t(`strategy.status.${s.status}`)}
                          </span>
                          {!fits && <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">{t("strategy.aboveProfile")}</span>}
                        </span>
                        <span className="text-[11px] text-brand-ink-dim">
                          {t(`strategy.risk.${s.risk}`)} · {s.tf}
                          {s.live && s.live.n >= 10 && ` · ${t("strategy.live", { n: s.live.n, win: nf(s.live.winRate), pf: s.live.pf == null ? "-" : nf(s.live.pf, 2) })}`}
                        </span>
                        {s.m30 && s.m30.n >= 1 && (
                          <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className={`rounded-full px-2 py-0.5 font-mono font-extrabold ${s.m30.winRate >= 0.6 ? "bg-brand-accent text-brand-bg" : s.m30.winRate >= 0.5 ? "bg-brand-accent/20 text-brand-accent" : "bg-amber-300/15 text-amber-200"}`}>
                              {Math.round(s.m30.winRate * 100)}% {t("strategy.hit")}
                            </span>
                            {s.m30.n < 5 && <span className="rounded-full bg-amber-300/15 px-2 py-0.5 font-bold text-amber-200">⚠ {t("strategy.fewTrades")}</span>}
                            <span className="text-brand-ink-dim">{t("strategy.m30", { n: s.m30.n, v: `${s.m30.per001 >= 0 ? "+" : "-"}$${nf(Math.abs(s.m30.per001), 2)}` })}</span>
                          </span>
                        )}
                        <span className={`text-xs leading-relaxed text-brand-ink-dim ${on ? "" : "line-clamp-2"}`}>{s.how}</span>
                        {on && s.proof && <span className="text-[11px] text-brand-accent">{s.proof}</span>}
                      </button>
                      {on && (
                        <div className="mt-2 border-t border-brand-hairline pt-3">
                          <p className="mb-2 text-[11px] font-semibold text-brand-ink">{t("strategy.pairs")}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {s.symbols.map((x) => {
                              const sel = symbols.includes(x.key);
                              return (
                                <button
                                  key={x.key}
                                  type="button"
                                  onClick={() => setSymbols((v) => (sel ? v.filter((k) => k !== x.key) : [...v, x.key]))}
                                  className={`rounded-full px-3 py-1 text-xs font-semibold ${sel ? "bg-brand-accent text-brand-bg" : "border border-brand-hairline text-brand-ink-dim"}`}
                                >
                                  {sel ? "✓ " : ""}
                                  {x.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {shown.length < ranked.length && (
              <button type="button" onClick={() => setShowAll(true)} className={`${btnGhost} self-center`}>
                {t("strategy.all", { n: ranked.length })}
              </button>
            )}
            {strat && (
              <div className="rounded-2xl border border-brand-accent/40 bg-brand-accent/5 p-4">
                <p className="text-sm font-semibold text-brand-ink">📍 {t("where.title")}</p>
                <p className="mt-1 text-xs text-brand-ink-dim">{freeSlots.length ? t("where.free") : t("where.full")}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {p.current.map((c) => {
                    const busy = !!c.name;
                    if (busy && freeSlots.length && slot !== c.slot) return null;
                    const sel = slot === c.slot;
                    return (
                      <button
                        key={c.slot}
                        type="button"
                        onClick={() => setSlot(c.slot)}
                        className={`min-w-0 rounded-xl border px-3 py-2 text-left text-xs ${
                          sel ? (busy ? "border-amber-300 bg-amber-300/15" : "border-brand-accent bg-brand-accent/15") : "border-brand-hairline bg-brand-surface-2/40"
                        }`}
                      >
                        <b className={sel ? (busy ? "text-amber-200" : "text-brand-accent") : "text-brand-ink"}>{t("now.slot", { n: c.slot })}</b>
                        <span className="block truncate text-[11px] text-brand-ink-dim">{busy ? `${t("where.replaces")} ${c.name}` : t("now.empty")}</span>
                      </button>
                    );
                  })}
                </div>
                {freeSlots.length > 0 && p.current.some((c) => c.name) && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] text-brand-ink-dim">{t("where.swap")}</summary>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {p.current
                        .filter((c) => c.name)
                        .map((c) => (
                          <button key={c.slot} type="button" onClick={() => setSlot(c.slot)} className={`min-w-0 rounded-xl border px-3 py-2 text-left text-xs ${slot === c.slot ? "border-amber-300 bg-amber-300/15" : "border-brand-hairline"}`}>
                            <b className="text-brand-ink">{t("now.slot", { n: c.slot })}</b>
                            <span className="block truncate text-[11px] text-amber-200">
                              {t("where.replaces")} {c.name}
                            </span>
                          </button>
                        ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        )}
        {step === 4 && !robot && prof && (
          <div className="flex flex-col gap-3 text-sm">
            <ul className="flex flex-col gap-2">
              {(["s1", "s2", "s3", "s4"] as const).map((k) => (
                <li key={k} className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">
                  {t(`signalsInfo.${k}`, { risk: pct(prof.risk) })}
                </li>
              ))}
            </ul>
            <p className={`rounded-xl px-4 py-3 text-xs ${p.connector.online ? "bg-brand-accent/10 text-brand-accent" : "bg-amber-300/10 text-amber-100"}`}>
              {p.connector.online ? `✓ ${t("signalsInfo.online", { v: p.connector.version ?? "" })}` : `⚠️ ${t("signalsInfo.offline")}`}
            </p>
          </div>
        )}

        {/* PASSO 5 - revisar */}
        {step === 5 && prof && (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-xs text-brand-ink-dim">{t("review.intro", { login: p.login })}</p>
            <ul className="flex flex-col gap-2">
              {robot && strat && (
                <li className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">
                  🤖 {t("review.robot", { n: slot ?? "1", name: strat.name, pairs: strat.symbols.filter((x) => symbols.includes(x.key)).map((x) => x.label).join(", ") })}
                  {slot && (
                    <span className={`mt-1 block text-xs font-semibold ${slotInfo?.name ? "text-amber-200" : "text-brand-accent"}`}>
                      📍 {slotInfo?.name ? t("where.reviewSwap", { n: slot, name: slotInfo.name }) : t("where.reviewFree", { n: slot })}
                    </span>
                  )}
                </li>
              )}
              {robot && <li className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">🛡️ {(firstStrategy ? t("review.limits", { goal: pct(prof.goal), loss: pct(prof.loss), risk: pct(prof.risk) }) : t("review.limitsKeep", { risk: pct(prof.risk) }))}</li>}
              {robot && <li className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">🧱 {t(bankId?.startsWith("v8-") ? "review.protectionsV8" : "review.protections")}</li>}
              {signals && <li className="rounded-xl bg-brand-surface-2/50 px-4 py-3 text-brand-ink">📡 {t("review.signals", { risk: pct(prof.risk) })}</li>}
            </ul>
            <p className="text-xs text-brand-ink-dim">
              {robot ? (slotInfo?.name ? t("review.keepReplace", { n: slot ?? "1", old: slotInfo.name }) : t("review.keepNew", { n: slot ?? "1" })) : t("review.keepSignals")}
            </p>
            {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{t(`error.${error}`)}</p>}
          </div>
        )}

        {/* navegação */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-hairline pt-4">
          {step > 2 ? (
            <button type="button" onClick={() => go(step - 1)} className={btnGhost} disabled={pending}>
              ← {t("back")}
            </button>
          ) : (
            <span />
          )}
          {step < 5 ? (
            <button type="button" onClick={() => go(step + 1)} disabled={!canNext} className={btn}>
              {t("next")} →
            </button>
          ) : (
            <button type="button" onClick={activate} disabled={pending} className={btn}>
              {pending ? t("activating") : `✓ ${t("activate")}`}
            </button>
          )}
        </div>
      </section>

      <p className="text-center text-xs text-brand-ink-dim">
        {t("advanced")}{" "}
        <NextLink href={p.links.bank} className="font-semibold text-brand-accent hover:underline">
          {t("bankName")}
        </NextLink>{" "}
        ·{" "}
        <NextLink href={p.links.config} className="font-semibold text-brand-accent hover:underline">
          {t("advancedConfig")}
        </NextLink>
      </p>
    </div>
  );
}
