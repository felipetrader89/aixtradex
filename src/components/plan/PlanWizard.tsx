"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { activatePlanAction, analyzePlanAction, resetPlanAction, applyPlanDefaultsAction } from "@/app/actions/plan";
import { symbolLabel } from "@/lib/robot-options";
import {
  PLAN_MAX_PAIRS,
  PLAN_PERIODS,
  TRADE_TARGETS,
  tradeTargetPct,
  type TradeTarget,
  planMinDays,
  planQuick,
  type PlanPeriod,
  PLAN_PROFILES,
  PLAN_TARGET_RATE,
  autoCandidates,
  evaluateAuto,
  evaluatePlan,
  suggestGoal,
  suggestPairGoal,
  testDaysOnly,
  PLAN_MIN_TEST_DAYS,
  type PairAnalysis,
  type PairSeries,
  type PlanEval,
  type PlanProfile,
} from "@/lib/plan-math";
import type { AccountLiveState } from "@/lib/account-stats";

export type WizardPlan = {
  mode: "auto" | "manual";
  profile: PlanProfile;
  goalPct: number;
  lossPct: number;
  pairGoals: Record<string, number>;
  useAi: string[];
  status: "draft" | "analyzing" | "ready" | "active";
  summary: { at: string; pairs: { symbol: string; goal: number }[]; added: string[]; removed: string[]; note?: string } | null;
  activatedAt: string | null;
  period: PlanPeriod;
  tradeTarget: TradeTarget;
};

type Props = {
  login: string;
  // a conta é a escolhida no seletor do topo do painel
  account: { login: string; state: AccountLiveState; company: string | null; level: number | null };
  preselected: string[];
  forexClosed: boolean;
  plan: WizardPlan | null;
  analyses: PairAnalysis[];
  goalOptions: number[];
  lossOptions: number[];
  pairGoalOptions: number[];
  symbols: { key: string; std: boolean; crypto: boolean }[];
  enabled: string[];
  pairRisk: Record<string, number>;
  profileRisk: Record<string, number>;
  days: number[];
  links: { config: string; downloads: string; guide: string; start: string; home: string; room: string };
};

const chip = (on: boolean) =>
  `rounded-xl border px-3 py-2 text-sm font-semibold transition ${
    on ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline bg-brand-surface-2 text-brand-ink-dim hover:text-brand-ink"
  }`;
const btn = "rounded-xl bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost = "rounded-xl border border-brand-hairline px-4 py-2.5 text-sm font-semibold text-brand-ink-dim transition hover:text-brand-ink";
const select = "rounded-lg border border-brand-hairline bg-brand-surface-2 px-2.5 py-1.5 font-mono text-sm text-brand-ink";
const box = "rounded-2xl border border-brand-hairline bg-brand-surface-2/60 p-4";

const total = (o: Record<string, number>) => Math.round(Object.values(o).reduce((s, v) => s + v, 0) * 100) / 100;

export function PlanWizard(props: Props) {
  const { login, account, plan, analyses } = props;
  const t = useTranslations("Plan");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const startStep = plan?.status === "analyzing" ? 4 : plan?.status === "ready" || plan?.status === "active" ? 5 : 1;
  const [step, setStep] = useState(startStep);
  // leitura terminou (ou o plano foi ativado) enquanto o cliente estava no passo 4: vai pra revisão / tela de sucesso
  const shown = (plan?.status === "ready" || plan?.status === "active") && step === 4 ? 5 : step;
  const [mode, setMode] = useState<"auto" | "manual">(plan?.mode ?? "auto");
  const [profile, setProfile] = useState<PlanProfile>(plan?.profile ?? "moderate");
  const [goal, setGoal] = useState(plan?.goalPct ?? PLAN_PROFILES.moderate.goal);
  const [loss, setLoss] = useState(plan?.lossPct ?? PLAN_PROFILES.moderate.loss);
  const [pairGoals, setPairGoals] = useState<Record<string, number>>(plan?.mode === "manual" ? plan.pairGoals : {});
  const [params, setParams] = useState<"keep" | "default">("keep");
  const [period, setPeriod] = useState<PlanPeriod>(plan?.period ?? "1m");
  const [tradeTarget, setTradeTarget] = useState<TradeTarget>(plan?.tradeTarget ?? "auto");
  // plano ativo: abre na tela de sucesso; "Ver detalhes" mostra a revisão (pra alterar metas)
  const [details, setDetails] = useState(false);

  // Passo 1: pares. Fim de semana (forex e ouro fechados) → começa só com as criptos, e o cliente confirma ao avançar.
  const cryptoKeys = props.symbols.filter((s) => s.crypto).map((s) => s.key);
  const cryptoDefault = (() => {
    const on = props.enabled.filter((s) => cryptoKeys.includes(s));
    if (on.length) return on;
    const main = ["BTCUSD", "ETHUSD"].filter((k) => cryptoKeys.includes(k));
    return main.length ? main : cryptoKeys.slice(0, 2);
  })();
  const weekendCrypto = props.forexClosed && cryptoKeys.length > 0;
  const [onlyCrypto, setOnlyCrypto] = useState(weekendCrypto && startStep === 1);
  const [picked, setPicked] = useState<string[]>(onlyCrypto ? cryptoDefault : props.preselected);

  useEffect(() => {
    if (plan?.status !== "analyzing") return;
    const id = setInterval(() => router.refresh(), 6000);
    return () => clearInterval(id);
  }, [plan?.status, router]);

  const oldRobot = account?.level != null && account.level < 3; // robô conectado, mas anterior à v7.4
  const robotOk = (account?.state === "running" || account?.state === "autotradingOff") && !oldRobot;
  const sumPairs = total(pairGoals);
  const manualOk = Object.keys(pairGoals).length > 0 && Math.abs(sumPairs - goal) < 1e-6;
  const steps = [t("steps.pairs"), t("steps.mode"), t("steps.goal"), mode === "manual" ? t("steps.params") : t("steps.analyze"), t("steps.review")];

  const fail = (code: string) => setError(t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.generic"));

  // meta geral mudou: no manual, a divisão entre os pares acompanha
  function changeGoal(v: number) {
    setGoal(v);
    if (mode === "manual") setPairGoals(splitGoal(v, picked));
  }

  function pickProfile(p: PlanProfile) {
    setProfile(p);
    if (p !== "custom") {
      changeGoal(PLAN_PROFILES[p].goal);
      setLoss(PLAN_PROFILES[p].loss);
    }
  }

  function analyze() {
    setError(null);
    start(async () => {
      try {
      if (mode === "manual" && params === "default") {
        const d = await applyPlanDefaultsAction(login, Object.keys(pairGoals));
        if (!d.ok) return fail(d.error);
      }
      const r = await analyzePlanAction(login, {
        mode,
        profile,
        goalPct: goal,
        lossPct: loss,
        pairGoals: mode === "manual" ? pairGoals : {},
        symbols: mode === "auto" ? picked : undefined,
        period,
        tradeTarget,
      });
      if (!r.ok) return fail(r.error);
      setStep(4);
      router.refresh();
      } catch {
        staleReload(setError, t("errors.stale"));
      }
    });
  }

  // Manual: a meta de cada par começa dividida igual entre os pares marcados no passo 1.
  function toGoals() {
    if (mode === "manual") setPairGoals(splitGoal(goal, picked));
    setStep(3);
  }

  function restart() {
    setError(null);
    start(async () => {
      const r = await resetPlanAction(login);
      if (!r.ok) return fail(r.error);
      setStep(1);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* barra dos passos */}
      <ol className="grid grid-cols-5 gap-1.5">
        {steps.map((label, i) => {
          const n = i + 1;
          const state = n < shown ? "done" : n === shown ? "now" : "next";
          return (
            <li key={label} className="flex flex-col gap-1.5">
              <span className={`h-1.5 rounded-full ${state === "next" ? "bg-brand-hairline" : "bg-brand-accent"} ${state === "now" ? "animate-pulse" : ""}`} />
              <span className={`text-[11px] leading-tight ${state === "now" ? "font-bold text-brand-ink" : "text-brand-ink-dim"}`}>
                <span className="font-mono">{n}.</span> <span className="hidden sm:inline">{label}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="-mt-2 text-sm font-semibold text-brand-ink sm:hidden">
        {shown}. {steps[shown - 1]}
      </p>

      {error && <p className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      {/* plano que está valendo no robô enquanto o cliente refaz ou revisa (só some quando ativar outro) */}
      {plan?.activatedAt && plan.status !== "active" && <PlanInUse plan={plan} />}

      {shown === 1 && (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-xl font-extrabold text-chrome">{t("pairs.title")}</h2>
          <div className={box}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-sm text-brand-ink">
                <span className="text-brand-ink-dim">{t("pairs.account")}</span> <span className="font-mono font-bold">{login}</span>
                {account.company ? <span className="text-brand-ink-dim"> · {account.company}</span> : null}
              </p>
              <p className="text-xs text-brand-ink-dim">{t("pairs.switchHint")}</p>
            </div>
            <div className="mt-2">
              {oldRobot && (
                <p className="text-sm text-amber-300">
                  ⚠ {t("account.oldRobot")}{" "}
                  <a href={props.links.downloads} className="font-semibold text-brand-accent hover:underline">
                    {t("account.downloads")} →
                  </a>
                </p>
              )}
              {account.state === "running" && !oldRobot && <p className="text-sm text-brand-accent">✓ {t("account.running")}</p>}
              {account.state === "autotradingOff" && <p className="text-sm text-amber-300">⚠ {t("account.autotradingOff")}</p>}
              {!robotOk && !oldRobot && (
                <div className="flex flex-col gap-3 text-sm text-brand-ink">
                  <p className="text-amber-300">⚠ {t("account.offline")}</p>
                  <ol className="ml-5 list-decimal space-y-1 text-brand-ink-dim">
                    <li>
                      {t("account.how1")}{" "}
                      <a href={props.links.downloads} className="font-semibold text-brand-accent hover:underline">
                        {t("account.downloads")} →
                      </a>
                    </li>
                    <li>{t("account.how2")}</li>
                    <li>
                      {t("account.how3")}{" "}
                      <a href={props.links.guide} className="font-semibold text-brand-accent hover:underline">
                        {t("account.guide")} →
                      </a>
                    </li>
                  </ol>
                  <button type="button" onClick={() => router.refresh()} className={`${btnGhost} self-start`}>
                    ↻ {t("account.check")}
                  </button>
                </div>
              )}
            </div>
          </div>

          {weekendCrypto ? (
            <div className="rounded-2xl border border-sky-400/40 bg-sky-500/10 p-4 text-sm">
              <p className="font-semibold text-sky-200">🌙 {t("pairs.weekendTitle")}</p>
              <p className="mt-1 text-brand-ink-dim">{t(onlyCrypto ? "pairs.weekendText" : "pairs.weekendAll")}</p>
              <button
                type="button"
                className="mt-2 text-sm font-semibold text-brand-accent hover:underline"
                onClick={() => {
                  setPicked(onlyCrypto ? props.preselected : cryptoDefault);
                  setOnlyCrypto(!onlyCrypto);
                }}
              >
                {t(onlyCrypto ? "pairs.weekendPrepare" : "pairs.weekendCrypto")} →
              </button>
            </div>
          ) : props.forexClosed ? (
            <p className="rounded-2xl border border-sky-400/40 bg-sky-500/10 p-4 text-sm text-brand-ink-dim">🌙 {t("pairs.weekendNoCrypto")}</p>
          ) : null}

          <PairPicker symbols={props.symbols} picked={picked} setPicked={setPicked} closed={props.forexClosed} />

          <p className="text-xs text-brand-ink-dim">{t("account.version")}</p>
          <div className="flex justify-end">
            <button type="button" className={btn} disabled={!robotOk || !picked.length} onClick={() => setStep(2)}>
              {onlyCrypto ? t("pairs.okCrypto") : t("next")} →
            </button>
          </div>
        </section>
      )}

      {shown === 2 && (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-xl font-extrabold text-chrome">{t("mode.title")}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {(["auto", "manual"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-2xl border p-5 text-left transition ${mode === m ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-surface-2/60 hover:border-brand-ink-dim"}`}
              >
                <p className="flex items-center justify-between gap-2 font-display text-lg font-extrabold text-brand-ink">
                  {t(`mode.${m}`)}
                  {m === "auto" && <span className="rounded-full bg-brand-accent/15 px-2 py-0.5 text-[11px] font-bold text-brand-accent">{t("mode.recommended")}</span>}
                </p>
                <p className="mt-2 text-sm text-brand-ink-dim">{t(`mode.${m}Text`)}</p>
              </button>
            ))}
          </div>
          <Nav back={() => setStep(1)} next={toGoals} label={t("next")} backLabel={t("back")} />
        </section>
      )}

      {shown === 3 && (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-xl font-extrabold text-chrome">{t("goal.title")}</h2>
          <div className="grid gap-2 sm:grid-cols-4">
            {(["conservative", "moderate", "aggressive", "custom"] as const).filter((p) => p === "custom" || p in props.profileRisk).map((p) => (
              <button key={p} type="button" onClick={() => pickProfile(p)} className={`${chip(profile === p)} text-left`}>
                <span className="block">{t(`profiles.${p}`)}</span>
                <span className="mt-0.5 block text-[11px] font-normal opacity-80">
                  {p === "custom"
                    ? t("profiles.customHint")
                    : t("profiles.hint", { goal: PLAN_PROFILES[p].goal, loss: PLAN_PROFILES[p].loss, risk: props.profileRisk[p] })}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-5">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-brand-ink">{t("goal.goal")}</span>
              <select className={select} value={goal} onChange={(e) => changeGoal(Number(e.target.value))}>
                {props.goalOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-brand-ink">{t("goal.loss")}</span>
              <select className={select} value={loss} onChange={(e) => setLoss(Number(e.target.value))}>
                {props.lossOptions.map((v) => (
                  <option key={v} value={v}>
                    {v === 0 ? t("goal.lossOff") : `-${v}%`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-brand-ink-dim">{t("goal.explain")}</p>
          <TargetPicker value={tradeTarget} onChange={setTradeTarget} pairGoal={mode === "manual" && picked.length ? Math.max(...picked.map((s) => pairGoals[s] ?? 0)) : goal / Math.max(1, picked.length)} />

          {mode === "manual" && (
            <ManualPairs
              picked={picked}
              options={props.pairGoalOptions}
              goal={goal}
              pairGoals={pairGoals}
              setPairGoals={setPairGoals}
            />
          )}
          <Nav back={() => setStep(2)} next={() => setStep(4)} label={t("next")} backLabel={t("back")} disabled={mode === "manual" && !manualOk} />
        </section>
      )}

      {shown === 4 && (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-xl font-extrabold text-chrome">{mode === "manual" ? t("params.title") : t("analyze.title")}</h2>
          {plan?.status === "analyzing" ? (
            <Progress analyses={analyses} />
          ) : (
            <>
              {mode === "manual" ? (
                <div className="flex flex-col gap-2">
                  {(["keep", "default"] as const).map((p) => (
                    <label key={p} className={`${box} flex cursor-pointer items-start gap-3`}>
                      <input type="radio" className="mt-1 accent-[var(--color-brand-accent)]" checked={params === p} onChange={() => setParams(p)} />
                      <span>
                        <span className="block text-sm font-semibold text-brand-ink">{t(`params.${p}`)}</span>
                        <span className="block text-xs text-brand-ink-dim">{t(`params.${p}Text`)}</span>
                      </span>
                    </label>
                  ))}
                  <a href={props.links.config} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-accent hover:underline">
                    ⚙ {t("params.open")} ↗
                  </a>
                </div>
              ) : (
                <p className="text-sm text-brand-ink-dim">{t("analyze.text")}</p>
              )}
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold text-brand-ink">{t("period.title")}</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {PLAN_PERIODS.map((p) => (
                    <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={`${chip(period === p)} text-left`}>
                      <span className="flex items-center justify-between gap-2">
                        {t(`period.options.${p}.label`)}
                        {p === "1m" && <span className="rounded-full bg-brand-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-accent">{t("mode.recommended")}</span>}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-normal opacity-80">{t(`period.options.${p}.hint`)}</span>
                    </button>
                  ))}
                </div>
                {planQuick(period) && <p className="text-xs text-amber-300">⚠ {t("period.quickWarn")}</p>}
              </div>
              <p className="text-xs text-brand-ink-dim">{t(`period.time.${period}`)}</p>
              <Nav back={() => setStep(3)} next={analyze} label={pending ? t("analyze.sending") : t("analyze.start")} backLabel={t("back")} disabled={pending} />
            </>
          )}
        </section>
      )}

      {shown === 5 && plan && plan.status === "active" && !details && (
        <ActivePanel {...props} plan={plan} onDetails={() => setDetails(true)} restart={restart} busy={pending} />
      )}
      {shown === 5 && plan && (plan.status === "ready" || (plan.status === "active" && details)) && (
        <Review
          key={`${plan.status}-${plan.activatedAt}`}
          {...props}
          plan={plan}
          restart={restart}
          busy={pending}
          onActivated={() => {
            setDetails(false);
            setStep(5);
          }}
          onBack={plan.status === "active" ? () => setDetails(false) : undefined}
        />
      )}
      {shown === 5 && (!plan || plan.status === "draft") && (
        <button type="button" className={btnGhost} onClick={() => setStep(1)}>
          ← {t("back")}
        </button>
      )}
    </div>
  );
}

// Alvo de cada operação: o da IA (padrão) ou uma fração da meta do par, em % do saldo.
function TargetPicker({ value, onChange, pairGoal }: { value: TradeTarget; onChange: (v: TradeTarget) => void; pairGoal: number }) {
  const t = useTranslations("Plan");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return (
    <div className={`${box} flex flex-col gap-2`}>
      <p className="text-sm font-semibold text-brand-ink">{t("target.title")}</p>
      <div className="grid gap-2 sm:grid-cols-4">
        {TRADE_TARGETS.map((k) => {
          const pct = tradeTargetPct(k, pairGoal);
          return (
            <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`${chip(value === k)} text-left`}>
              <span className="block">{t(`target.options.${k}`)}</span>
              <span className="mt-0.5 block text-[11px] font-normal opacity-80">{pct == null ? t("target.autoHint") : t("target.pctHint", { pct: nf.format(pct) })}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-brand-ink-dim">{t(value === "auto" ? "target.explainAuto" : "target.explain")}</p>
    </div>
  );
}

// O portal foi atualizado com a página aberta (a ação antiga não existe mais): avisa e recarrega a página.
function staleReload(setError: (v: string) => void, text: string) {
  setError(text);
  setTimeout(() => window.location.reload(), 1800);
}

function PlanInUse({ plan }: { plan: WizardPlan }) {
  const t = useTranslations("Plan");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(plan.activatedAt!));
  const pairs = (plan.summary?.pairs ?? []).map((p) => `${symbolLabel(p.symbol)} ${nf.format(p.goal)}%`).join(" · ");
  return (
    <div className="rounded-2xl border border-brand-accent/40 bg-brand-accent/10 p-3.5 text-sm">
      {/* hora no fuso de quem vê: o servidor (UTC) e o navegador escrevem diferente - sem aviso de diferença */}
      <p className="font-semibold text-brand-accent" suppressHydrationWarning>✓ {t("inUse.title", { when })}</p>
      <p className="mt-0.5 text-brand-ink">{pairs || t("inUse.noPairs")}</p>
      <p className="mt-1 text-xs text-brand-ink-dim">{t("inUse.text")}</p>
    </div>
  );
}

function Nav({ back, next, label, backLabel, disabled }: { back: () => void; next: () => void; label: string; backLabel: string; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <button type="button" className={btnGhost} onClick={back}>
        ← {backLabel}
      </button>
      <button type="button" className={btn} onClick={next} disabled={disabled}>
        {label} →
      </button>
    </div>
  );
}

// Divide a meta igual entre os pares (em passos de 0,5%; cada par fica com pelo menos 0,5%).
function splitGoal(goal: number, keys: string[]) {
  const next: Record<string, number> = {};
  if (!keys.length) return next;
  const units = Math.round(goal / 0.5);
  const base = Math.floor(units / keys.length);
  keys.forEach((k, i) => (next[k] = Math.max(1, base + (i < units - base * keys.length ? 1 : 0)) * 0.5));
  return next;
}

// Passo 1: os pares que a IA vai ler. Ouro e forex, criptos e (num menu) os outros ativos da corretora.
function PairPicker({
  symbols,
  picked,
  setPicked,
  closed,
}: {
  symbols: { key: string; std: boolean; crypto: boolean }[];
  picked: string[];
  setPicked: (v: string[]) => void;
  closed: boolean;
}) {
  const t = useTranslations("Plan");
  const [extra, setExtra] = useState("");
  const full = picked.length >= PLAN_MAX_PAIRS;
  const toggle = (k: string) => setPicked(picked.includes(k) ? picked.filter((x) => x !== k) : full ? picked : [...picked, k]);
  const std = symbols.filter((s) => s.std);
  const crypto = symbols.filter((s) => s.crypto);
  const others = symbols.filter((s) => !s.std && !s.crypto);
  const othersOn = others.filter((s) => picked.includes(s.key));
  const othersOff = others.filter((s) => !picked.includes(s.key));

  const chipFor = (k: string, open: boolean) => {
    const on = picked.includes(k);
    return (
      <button
        key={k}
        type="button"
        aria-pressed={on}
        disabled={!on && full}
        onClick={() => toggle(k)}
        className={`${chip(on)} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-40`}
      >
        <span className="flex items-center gap-2">
          <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${on ? "border-brand-accent bg-brand-accent text-brand-bg" : "border-brand-hairline"}`}>
            {on ? "✓" : ""}
          </span>
          {symbolLabel(k)}
        </span>
        {closed && !open && <span className="text-[10px] font-normal opacity-70">{t("pairs.closedTag")}</span>}
      </button>
    );
  };
  const group = (title: string, list: { key: string; crypto: boolean }[]) =>
    list.length > 0 && (
      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{title}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{list.map((s) => chipFor(s.key, s.crypto))}</div>
      </div>
    );

  return (
    <div className={`${box} flex flex-col gap-4`}>
      {group(t("pairs.groupForex"), std)}
      {group(t("pairs.groupCrypto"), crypto)}
      {others.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{t("pairs.groupOther")}</p>
          {othersOn.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{othersOn.map((s) => chipFor(s.key, false))}</div>}
          {othersOff.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select className={select} value={extra} onChange={(e) => setExtra(e.target.value)}>
                <option value="">{t("goal.addOther")}</option>
                {othersOff.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.key}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={btnGhost}
                disabled={!extra || full}
                onClick={() => {
                  if (!extra) return;
                  setPicked([...picked, extra]);
                  setExtra("");
                }}
              >
                + {t("goal.add")}
              </button>
            </div>
          )}
        </div>
      )}
      <p className={`text-sm font-semibold ${picked.length ? "text-brand-ink" : "text-amber-300"}`}>
        {picked.length ? t("pairs.count", { n: picked.length, max: PLAN_MAX_PAIRS }) : t("pairs.none")}
      </p>
    </div>
  );
}

function ManualPairs({
  picked,
  options,
  goal,
  pairGoals,
  setPairGoals,
}: {
  picked: string[];
  options: number[];
  goal: number;
  pairGoals: Record<string, number>;
  setPairGoals: (v: Record<string, number>) => void;
}) {
  const t = useTranslations("Plan");
  const sum = total(pairGoals);
  const count = Object.keys(pairGoals).length;

  return (
    <div className={`${box} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-brand-ink">{t("goal.pairsTitle")}</p>
        <button type="button" className="text-xs font-semibold text-brand-accent hover:underline" onClick={() => setPairGoals(splitGoal(goal, picked))}>
          {t("goal.split")}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {picked.map((s) => (
          <div key={s} className="flex items-center justify-between gap-2 rounded-xl border border-brand-accent/60 bg-brand-accent/5 px-3 py-2">
            <span className="text-sm font-semibold text-brand-ink">{symbolLabel(s)}</span>
            <select className={select} value={pairGoals[s] ?? options[0]} onChange={(e) => setPairGoals({ ...pairGoals, [s]: Number(e.target.value) })}>
              {options.map((v) => (
                <option key={v} value={v}>
                  {v}%
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <p className={`text-sm font-semibold ${Math.abs(sum - goal) < 1e-6 && count ? "text-brand-accent" : "text-amber-300"}`}>
        {t("goal.sum", { sum, goal })}
        {count > 0 &&
          Math.abs(sum - goal) >= 1e-6 &&
          (sum < goal ? ` · ${t("goal.missing", { v: Math.round((goal - sum) * 100) / 100 })}` : ` · ${t("goal.over", { v: Math.round((sum - goal) * 100) / 100 })}`)}
      </p>
    </div>
  );
}

function Progress({ analyses }: { analyses: PairAnalysis[] }) {
  const t = useTranslations("Plan");
  const done = analyses.filter((a) => a.status !== "pending" && a.status !== "running").length;
  return (
    <div className={`${box} flex flex-col gap-3`}>
      <p className="text-sm font-semibold text-brand-ink">{t("analyze.progress", { done, total: analyses.length })}</p>
      <div className="h-2 overflow-hidden rounded-full bg-brand-hairline">
        <div className="h-full bg-brand-accent transition-all" style={{ width: `${analyses.length ? (done / analyses.length) * 100 : 0}%` }} />
      </div>
      <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
        {analyses.map((a) => (
          <li key={a.symbol} className="flex items-center justify-between gap-2 rounded-lg bg-brand-surface/60 px-3 py-1.5">
            <span className="font-semibold text-brand-ink">{symbolLabel(a.symbol)}</span>
            <span className={a.status === "done" ? "text-brand-accent" : a.status === "running" ? "text-brand-ink" : a.status === "pending" ? "text-brand-ink-dim" : "text-red-300"}>
              {t(`analyze.status.${a.status}`)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-brand-ink-dim">{t("analyze.wait")}</p>
    </div>
  );
}

function Review({
  plan,
  analyses,
  pairRisk,
  profileRisk,
  days,
  pairGoalOptions,
  goalOptions,
  login,
  links,
  restart,
  busy,
  onActivated,
  onBack,
}: Props & { plan: WizardPlan; restart: () => void; busy: boolean; onActivated: () => void; onBack?: () => void }) {
  const t = useTranslations("Plan");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [goal, setGoal] = useState(plan.goalPct);
  const [custom, setCustom] = useState<Record<string, number> | null>(plan.mode === "auto" && plan.status === "active" ? plan.pairGoals : null);
  const [pg, setPg] = useState<Record<string, number>>(plan.pairGoals);
  const [useAi, setUseAi] = useState<string[]>(plan.useAi);
  const [target, setTarget] = useState<TradeTarget>(plan.tradeTarget);
  // plano ativo abre só pra conferir (fim do passo a passo); "Alterar metas" libera a edição
  const [editing, setEditing] = useState(plan.status !== "active");
  const loss = plan.lossPct;
  const riskOf = (s: string) => profileRisk[plan.profile] ?? pairRisk[s] ?? 1;
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const pctTxt = (v: number, signed = false) => `${signed && v > 0 ? "+" : ""}${nf.format(v)}%`;
  const hasDaily = analyses.some((a) => a.daily);
  const minDays = planMinDays(plan.period);

  const cands = useMemo(() => autoCandidates(analyses, (s) => profileRisk[plan.profile] ?? pairRisk[s] ?? 1, days, plan.period), [analyses, plan.profile, profileRisk, pairRisk, days, plan.period]);
  // v7.5: a chance é medida nos DIAS DE TESTE (a IA escolheu a combinação sem olhar esses dias); o mês inteiro fica só como referência.
  const split = Math.max(0, ...analyses.map((a) => a.split || 0));
  const evalOn = (test: boolean): { alloc: Record<string, number>; ev: PlanEval | null } => {
    const cut = <T extends PairSeries>(p: T) => (test ? testDaysOnly(p, split) : p);
    if (plan.mode === "auto") {
      if (custom)
        return {
          alloc: custom,
          ev: evaluatePlan(
            cands.filter((c) => custom[c.symbol]).map((c) => ({ ...cut(c), goal: custom[c.symbol] })),
            total(custom),
            loss,
            days
          ),
        };
      return evaluateAuto(cands.map(cut), goal, loss, days);
    }
    const sims = Object.entries(pg).flatMap(([s, g]) => {
      const a = analyses.find((x) => x.symbol === s);
      const ser = useAi.includes(s) ? a?.best : a?.cur;
      return ser ? [{ ...cut(ser), risk: riskOf(s), goal: g }] : [];
    });
    return { alloc: pg, ev: sims.length ? evaluatePlan(sims, total(pg), loss, days) : null };
  };
  const onTest = evalOn(true);
  const onAll = evalOn(false);
  const useTest = split > 0 && !!onTest.ev && onTest.ev.days >= PLAN_MIN_TEST_DAYS;
  const { alloc, ev } = useTest ? onTest : onAll;
  const evAll = onAll.ev;
  const sug = useMemo(
    () => (plan.mode === "auto" ? suggestGoal(useTest ? cands.map((c) => testDaysOnly(c, split)) : cands, loss, days) : null),
    [plan.mode, cands, loss, days, useTest, split]
  );
  const goalNow = total(alloc);
  const rate = ev && ev.days ? ev.hitDays / ev.days : 0;
  const tone = rate >= PLAN_TARGET_RATE ? "text-brand-accent" : rate >= 0.4 ? "text-amber-300" : "text-red-300";

  function activate() {
    setError(null);
    start(async () => {
      const r = await activatePlanAction(login, { pairGoals: alloc, useAi: plan.mode === "manual" ? useAi : [], tradeTarget: target }).catch(() => null);
      if (!r) {
        staleReload(setError, t("errors.stale"));
        return;
      }
      if (!r.ok) {
        setError(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.generic"));
        return;
      }
      setEditing(false);
      onActivated();
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    });
  }

  const excluded = analyses.filter((a) => plan.mode === "auto" && !alloc[a.symbol]);
  const reason = (a: PairAnalysis) =>
    a.status !== "done" ? t(`analyze.status.${a.status}`) : !a.full ? t("review.why.noFull") : !a.daily ? t("review.why.noDaily") : a.days < minDays ? t("review.why.short", { days: a.days }) : !a.validated && !planQuick(plan.period) ? t("review.why.notValidated") : t("review.why.weak");

  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-xl font-extrabold text-chrome">{plan.status === "active" ? t("review.activeTitle") : t("review.title")}</h2>
      {error && <p className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      {plan.status === "active" && (
        <div className="rounded-2xl border border-brand-accent/40 bg-brand-accent/10 p-4 text-sm text-brand-ink">
          <p className="font-display text-lg font-extrabold text-brand-accent">✓ {t("review.doneTitle")}</p>
          <p className="mt-1">{t(plan.mode === "auto" ? "review.activeAuto" : "review.activeManual")}</p>
          <p className="mt-1 text-brand-ink-dim">{t("review.doneNext")}</p>
          {plan.summary?.note === "none" && <p className="mt-1 text-amber-300">{t("review.noneToday")}</p>}
          {plan.summary && (plan.summary.added.length > 0 || plan.summary.removed.length > 0) && (
            <p className="mt-1 text-xs text-brand-ink-dim">
              {plan.summary.added.length > 0 && t("review.added", { list: plan.summary.added.map(symbolLabel).join(", ") })}{" "}
              {plan.summary.removed.length > 0 && t("review.removed", { list: plan.summary.removed.map(symbolLabel).join(", ") })}
            </p>
          )}
        </div>
      )}

      {planQuick(plan.period) && hasDaily && <p className={`${box} text-sm text-amber-300`}>⚠ {t("period.quickReview")}</p>}

      {!hasDaily ? (
        <p className={`${box} text-sm text-amber-300`}>⚠ {t("review.needsV74")}</p>
      ) : !ev || !ev.days || (plan.mode === "auto" && !Object.keys(alloc).length) ? (
        <p className={`${box} text-sm text-amber-300`}>⚠ {t(plan.mode === "auto" ? "review.noPairs" : "review.noData")}</p>
      ) : (
        <div className={`${box} flex flex-col gap-3`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink-dim">{t("review.chanceTitle")}</p>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className={`font-display text-5xl font-extrabold ${tone}`}>{Math.round(rate * 100)}%</p>
            <p className="pb-1.5 text-sm text-brand-ink">
              {t(useTest ? "review.chanceTest" : "review.chance", { hit: ev.hitDays, days: ev.days, goal: nf.format(goalNow) })}
            </p>
          </div>
          {useTest && evAll && evAll.days > ev.days && (
            <p className="-mt-1 text-xs text-brand-ink-dim">{t("review.chanceRef", { hit: evAll.hitDays, days: evAll.days })}</p>
          )}
          {!useTest && split > 0 && <p className="-mt-1 text-xs text-amber-300">{t("review.chanceFew")}</p>}
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Metric label={t("review.positive")} value={`${ev.positiveDays}/${ev.days}`} />
            <Metric label={t("review.lossDays")} value={`${ev.lossDays}/${ev.days}`} />
            <Metric label={t("review.avg")} value={pctTxt(ev.avgPct, true)} />
            <Metric label={t("review.worst")} value={pctTxt(ev.worstPct, true)} />
          </div>
          {editing && plan.mode === "auto" && sug && Math.abs(sug.goal - goalNow) > 1e-6 && (
            <p className="text-sm text-brand-ink">
              💡 {t("review.suggest", { goal: nf.format(sug.goal), rate: Math.round(sug.rate * 100) })}{" "}
              <button
                type="button"
                className="font-semibold text-brand-accent hover:underline"
                onClick={() => {
                  setCustom(null);
                  setGoal(sug.goal);
                }}
              >
                {t("review.useSuggest")}
              </button>
            </p>
          )}
          {plan.mode === "auto" && !sug && <p className="text-sm text-amber-300">{t("review.noSuggest")}</p>}
          <p className="text-[11px] text-brand-ink-dim">{t("review.disclaimer")}</p>
        </div>
      )}

      {hasDaily && plan.mode === "auto" && Object.keys(alloc).length > 0 && ev && (
        <div className={`${box} flex flex-col gap-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-brand-ink">{t("review.pairsAuto")}</p>
            {!editing ? null : custom ? (
              <button type="button" className="text-xs font-semibold text-brand-accent hover:underline" onClick={() => setCustom(null)}>
                {t("review.autoSplit")}
              </button>
            ) : (
              <button type="button" className="text-xs font-semibold text-brand-accent hover:underline" onClick={() => setCustom({ ...alloc })}>
                {t("review.adjust")}
              </button>
            )}
          </div>
          <ul className="flex flex-col gap-1.5">
            {ev.pairs.map((p) => (
              <li key={p.symbol} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-surface/60 px-3 py-2 text-sm">
                <span className="font-semibold text-brand-ink">{symbolLabel(p.symbol)}</span>
                <span className="text-xs text-brand-ink-dim">
                  {t("review.pairHit", { hit: p.hitDays, days: p.days })}
                  {(() => {
                    const ms = analyses.find((a) => a.symbol === p.symbol)?.bestCfg?.ms;
                    return ms !== undefined && t.has(`review.mesaLevels.${ms}`) ? ` · ${t("review.mesaLevel", { level: t(`review.mesaLevels.${ms}`) })}` : "";
                  })()}
                </span>
                {editing ? (
                  <span className="flex items-center gap-1.5">
                    <select className={select} value={alloc[p.symbol]} onChange={(e) => setCustom({ ...(custom ?? alloc), [p.symbol]: Number(e.target.value) })}>
                      {pairGoalOptions.map((v) => (
                        <option key={v} value={v}>
                          {v}%
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="text-xs text-red-300 hover:underline"
                      onClick={() => {
                        const next = { ...(custom ?? alloc) };
                        delete next[p.symbol];
                        setCustom(next);
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ) : (
                  <span className="font-mono font-bold text-brand-accent">{nf.format(alloc[p.symbol])}%</span>
                )}
              </li>
            ))}
          </ul>
          {!custom && editing && (
            <label className="mt-1 flex items-center gap-2 text-sm text-brand-ink">
              {t("review.goalTotal")}
              <select className={select} value={goal} onChange={(e) => setGoal(Number(e.target.value))}>
                {goalOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </label>
          )}
          {excluded.length > 0 && (
            <p className="mt-1 text-xs text-brand-ink-dim">
              {t("review.excluded")}: {excluded.map((a) => `${symbolLabel(a.symbol)} (${reason(a)})`).join(" · ")}
            </p>
          )}
          {excluded.some((a) => a.daily && a.days < minDays) && <p className="text-xs text-amber-300">💡 {t("review.historyTip")}</p>}
        </div>
      )}

      {hasDaily && plan.mode === "manual" && (
        <div className={`${box} flex flex-col gap-2`}>
          <p className="text-sm font-semibold text-brand-ink">{t("review.pairsManual")}</p>
          <fieldset disabled={!editing} className="contents">
          <ul className="flex flex-col gap-2">
            {Object.keys(pg).map((s) => {
              const a = analyses.find((x) => x.symbol === s);
              const one = (ser: PairAnalysis["cur"]) => (ser ? evaluatePlan([{ ...ser, risk: riskOf(s), goal: pg[s] }], 0, 0, days).pairs[0] : null);
              const mine = one(a?.cur ?? null);
              const ai = a?.bestCfg ? one(a?.best ?? null) : null;
              const hint = a?.cur ? suggestPairGoal(useAi.includes(s) && a.best ? a.best : a.cur, riskOf(s), days) : null;
              const on = useAi.includes(s);
              return (
                <li key={s} className="flex flex-col gap-2 rounded-lg bg-brand-surface/60 px-3 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-brand-ink">{symbolLabel(s)}</span>
                    <select className={select} value={pg[s]} onChange={(e) => setPg({ ...pg, [s]: Number(e.target.value) })}>
                      {pairGoalOptions.map((v) => (
                        <option key={v} value={v}>
                          {v}%
                        </option>
                      ))}
                    </select>
                  </div>
                  {!a || a.status !== "done" ? (
                    <p className="text-xs text-red-300">{a ? t(`analyze.status.${a.status}`) : "-"}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={chip(!on)} onClick={() => setUseAi(useAi.filter((x) => x !== s))}>
                        {t("review.mine")} · {mine ? t("review.pairHit", { hit: mine.hitDays, days: mine.days }) : "-"}
                      </button>
                      {ai && (
                        <button type="button" className={chip(on)} onClick={() => setUseAi([...useAi.filter((x) => x !== s), s])}>
                          ✨ {t("review.ai")} · {t("review.pairHit", { hit: ai.hitDays, days: ai.days })}
                          {a.validated ? " ✓" : ""}
                        </button>
                      )}
                    </div>
                  )}
                  {a && a.daily && a.days < minDays && <p className="text-[11px] text-amber-300">⚠ {t("review.why.short", { days: a.days })} · {t("review.historyTip")}</p>}
                  {hint != null && hint !== pg[s] && <p className="text-[11px] text-brand-ink-dim">💡 {t("review.pairSuggest", { goal: nf.format(hint) })}</p>}
                </li>
              );
            })}
          </ul>
          </fieldset>
          <p className="text-xs text-brand-ink-dim">{t("review.manualTotal", { goal: nf.format(goalNow) })}</p>
        </div>
      )}

      {editing && hasDaily && Object.keys(alloc).length > 0 && (
        <TargetPicker value={target} onChange={setTarget} pairGoal={Math.max(...Object.values(alloc))} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={btnGhost} onClick={restart} disabled={busy || pending}>
          ↺ {t("review.restart")}
        </button>
        {editing ? (
          <div className="flex flex-wrap gap-2">
            {plan.status === "active" && (
              <button
                type="button"
                className={btnGhost}
                onClick={() => {
                  setEditing(false);
                  setCustom(plan.mode === "auto" ? plan.pairGoals : null);
                  setPg(plan.pairGoals);
                  setUseAi(plan.useAi);
                  setGoal(plan.goalPct);
                }}
              >
                {t("review.cancel")}
              </button>
            )}
            <button type="button" className={btn} onClick={activate} disabled={pending || !hasDaily || !Object.keys(alloc).length || (!!ev && !ev.days)}>
              {pending ? t("review.activating") : plan.status === "active" ? t("review.update") : t("review.activate")}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnGhost} onClick={() => setEditing(true)}>
              ✎ {t("review.edit")}
            </button>
            {onBack ? (
              <button type="button" className={btn} onClick={onBack}>
                ← {t("done.back")}
              </button>
            ) : (
              <a href={links.home} className={btn}>
                {t("review.finish")} →
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// Tela de sucesso do plano ativo: o que o Assistente está fazendo, com que metas, e pra onde ir agora.
function ActivePanel({
  plan,
  login,
  account,
  symbols,
  forexClosed,
  links,
  onDetails,
  restart,
  busy,
}: Props & { plan: WizardPlan; onDetails: () => void; restart: () => void; busy: boolean }) {
  const t = useTranslations("Plan");
  const locale = useLocale();
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const pairs = Object.entries(plan.pairGoals);
  const crypto = new Set(symbols.filter((s) => s.crypto).map((s) => s.key));
  const waiting = forexClosed && pairs.some(([s]) => !crypto.has(s));
  const when = plan.activatedAt ? new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(plan.activatedAt)) : null;
  const facts: { label: string; value: string }[] = [
    { label: t("done.goal"), value: `${nf.format(plan.goalPct)}%` },
    { label: t("done.loss"), value: plan.lossPct > 0 ? `-${nf.format(plan.lossPct)}%` : t("goal.lossOff") },
    { label: t("done.profile"), value: t(`profiles.${plan.profile}`) },
    { label: t("done.mode"), value: t(`mode.${plan.mode}`) },
  ];
  const targetText = plan.tradeTarget === "auto" ? t("target.options.auto") : t(`target.options.${plan.tradeTarget}`);

  return (
    <section className="flex flex-col gap-5">
      <div className="relative overflow-hidden rounded-2xl border border-brand-accent/40 bg-gradient-to-br from-brand-accent/15 via-brand-surface-2/60 to-transparent p-6 text-center sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-accent text-brand-bg shadow-[0_0_40px_rgba(51,214,160,0.45)]">
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">{t("done.eyebrow")}</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold text-chrome sm:text-3xl">{t("done.title")}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-brand-ink-dim">
          {t("done.text", { login: account.company ? `${login} · ${account.company}` : login })}
        </p>
        {when && <p className="mt-2 text-[11px] text-brand-ink-dim" suppressHydrationWarning>{t("done.when", { when })}</p>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {facts.map((f) => (
          <Metric key={f.label} label={f.label} value={f.value} />
        ))}
      </div>

      <div className={`${box} flex flex-col gap-3`}>
        <p className="text-sm font-semibold text-brand-ink">{t("done.pairs")}</p>
        <div className="flex flex-wrap gap-2">
          {pairs.map(([s, g]) => {
            const tp = tradeTargetPct(plan.tradeTarget, g);
            return (
              <span key={s} className="inline-flex items-center gap-2 rounded-xl border border-brand-accent/50 bg-brand-accent/10 px-3 py-1.5 text-sm font-semibold text-brand-ink">
                {symbolLabel(s)}
                <span className="font-mono text-brand-accent">{nf.format(g)}%</span>
                {tp != null && <span className="text-[11px] font-normal text-brand-ink-dim">{t("target.perTrade", { pct: nf.format(tp) })}</span>}
              </span>
            );
          })}
        </div>
        {plan.summary && (plan.summary.added.length > 0 || plan.summary.removed.length > 0) && (
          <p className="text-xs text-brand-ink-dim">
            {plan.summary.added.length > 0 && t("review.added", { list: plan.summary.added.map(symbolLabel).join(", ") })}{" "}
            {plan.summary.removed.length > 0 && t("review.removed", { list: plan.summary.removed.map(symbolLabel).join(", ") })}
          </p>
        )}
        <ul className="flex flex-col gap-1.5 text-sm text-brand-ink-dim">
          <li>⏱ {t("done.config")}</li>
          <li>🎯 {t("target.doneLine", { target: targetText })}</li>
          <li>🔄 {t(plan.mode === "auto" ? "done.auto" : "done.manual")}</li>
          {waiting && <li className="text-sky-200">🌙 {t("done.weekend")}</li>}
          {planQuick(plan.period) && <li className="text-amber-300">⚠ {t("done.quick")}</li>}
          {plan.summary?.note === "none" && <li className="text-amber-300">⚠ {t("review.noneToday")}</li>}
        </ul>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <button type="button" className="font-semibold text-brand-accent hover:underline" onClick={onDetails}>
            {t("done.details")}
          </button>
          <button type="button" className="text-brand-ink-dim hover:text-brand-ink disabled:opacity-40" onClick={restart} disabled={busy}>
            ↺ {t("review.restart")}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={links.home} className={btnGhost}>
            {t("done.dashboard")}
          </a>
          <a href={links.room} className={btn}>
            {t("done.room")} →
          </a>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-brand-surface/60 p-2.5">
      <p className="text-[11px] text-brand-ink-dim">{label}</p>
      <p className="mt-0.5 font-mono font-bold text-brand-ink">{value}</p>
    </div>
  );
}
