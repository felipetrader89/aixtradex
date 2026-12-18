"use client";

import { useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { fmtLeft, useNow } from "@/components/account/Countdown";
import { saveAccountGoalAction, saveAccountLossAction, saveMaxRiskAction } from "@/app/actions/account-prefs";
import type { AccountStatus } from "@/lib/account-status";
import { symbolLabel } from "@/lib/robot-options";

type Tone = "on" | "warn" | "off" | "bad";

// bolinha de status: verde pulsando = ligado e funcionando; amarela = ligado mas falta algo; cinza = desligado (opcional)
export function StatusDot({ tone }: { tone: Tone }) {
  const c = tone === "on" ? "bg-brand-accent" : tone === "warn" ? "bg-amber-300" : tone === "bad" ? "bg-red-400" : "bg-brand-ink-dim/50";
  return (
    <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
      {tone === "on" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-accent opacity-60" />}
      <span className={`relative inline-flex h-3 w-3 rounded-full ${c}`} />
    </span>
  );
}

// SITUAÇÃO DA CONTA (2026-12-08): o que está ligado nesta conta, numa olhada, e o próximo passo com o passo a passo certo.
export function AccountStatusCard({ s, base }: { s: AccountStatus; base: string }) {
  const t = useTranslations("Portal.status");
  const locale = useLocale();
  const now = useNow(1000);
  // datas e horas só no navegador (fuso do cliente; no servidor o fuso é UTC e o React acusa diferença na hidratação)
  const dateF = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
  const hmF = new Intl.DateTimeFormat(locale, { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const date = { format: (d: Date) => (now == null ? "" : dateF.format(d)) };
  const hm = { format: (d: Date) => (now == null ? "" : hmF.format(d)) };
  const pf = (v: number, d = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

  // passos obrigatórios: plano ativo, robô conectado, 1ª estratégia
  const robotOk = s.setup.online;
  const stratOk = s.strategies.n > 0;
  const done = [s.plan.active, robotOk, stratOk].filter(Boolean).length;
  const pct = Math.round((done / 3) * 100);

  type Line = { key: string; tone: Tone; title: string; sub?: string; href?: string; cta?: string; next?: boolean };
  const lines: Line[] = [];

  // 1) plano
  const left = s.plan.endsAt && now != null ? Math.max(0, new Date(s.plan.endsAt).getTime() - now) : null;
  if (!s.plan.active) lines.push({ key: "plan", tone: "bad", title: t("planOff"), href: `${base}/licenses`, cta: t("renew") });
  else if (s.plan.trial)
    lines.push({
      key: "plan",
      tone: s.plan.trialWaiting ? "warn" : "on",
      title: s.plan.trialWaiting ? t("trialWaiting") : t("trialOn"),
      sub: s.plan.trialWaiting ? t("trialWaitingSub") : left != null ? t("trialLeft", { left: fmtLeft(left) }) : undefined,
    });
  else
    lines.push({
      key: "plan",
      tone: "on",
      title: t(s.plan.kind === "lifetime" ? "planLifetime" : s.plan.kind === "monthly" ? "planMonthly" : "planPass"),
      sub: s.plan.endsAt ? t("planUntil", { date: date.format(new Date(s.plan.endsAt)) }) : t("planForever"),
    });

  // 2) robô
  if (robotOk) lines.push({ key: "robot", tone: "on", title: t("robotOn"), sub: s.setup.ea ? s.setup.ea.match(/v[\d.]+/)?.[0] : undefined });
  else if (s.setup.connected) lines.push({ key: "robot", tone: "warn", title: t("robotOffline"), sub: t("robotOfflineSub"), href: `${base}/guide`, cta: t("seeHow") });
  else if (s.setup.downloaded) lines.push({ key: "robot", tone: "warn", title: t("robotInstall"), sub: t("robotInstallSub"), href: `${base}/guide`, cta: t("stepByStep") });
  else lines.push({ key: "robot", tone: "warn", title: t("robotDownload"), sub: t("robotDownloadSub"), href: `${base}/downloads`, cta: t("download") });

  // 3) estratégias
  if (stratOk && robotOk)
    lines.push({ key: "strat", tone: "on", title: t("stratOn", { n: s.strategies.n }), href: `${base}/strategies`, cta: t("manage") });
  else if (stratOk) lines.push({ key: "strat", tone: "warn", title: t("stratWaitRobot", { n: s.strategies.n }), href: `${base}/strategies`, cta: t("manage") });
  else lines.push({ key: "strat", tone: "warn", title: t("stratNone"), sub: t("stratNoneSub"), href: `${base}/start`, cta: t("stepByStep") });

  // 4) sala de sinais (opcional)
  if (s.signals.active && s.signals.online)
    lines.push({ key: "sig", tone: "on", title: t("sigOn"), sub: `Ai X Connector${s.signals.version ? ` v${s.signals.version.replace(/^v/i, "")}` : ""}`, href: `${base}/signals`, cta: t("seeSignals") });
  else if (s.signals.active) lines.push({ key: "sig", tone: "warn", title: t("sigWait"), sub: t("sigWaitSub"), href: `${base}/signals/start`, cta: t("stepByStep") });
  else lines.push({ key: "sig", tone: "off", title: t("sigOff"), sub: t("optional"), href: `${base}/signals/start`, cta: t("activate") });

  // 5) notícias (opcional)
  const lastTxt = s.news.last ? t(`nev_${s.news.last.kind}`, { sym: s.news.last.symbol ?? "", when: hm.format(new Date(s.news.last.at)) }) : null;
  if (s.news.on && s.news.robotOk)
    lines.push({
      key: "news",
      tone: "on",
      title: t("newsOn", { c: s.news.currencies.join(", ") }),
      sub: [s.news.next ? t("newsNext", { c: s.news.next.country, title: s.news.next.title, when: hm.format(new Date(s.news.next.at)) }) : t("newsNoNext"), lastTxt].filter(Boolean).join(" · "),
      href: `${base}/news`,
      cta: t("manage"),
    });
  else if (s.news.on) lines.push({ key: "news", tone: "warn", title: t("newsOld"), sub: t("newsOldSub"), href: `${base}/downloads`, cta: t("download") });
  else lines.push({ key: "news", tone: "off", title: t("newsOff"), sub: t("optional"), href: `${base}/news`, cta: t("activate") });

  const nextKey = !s.plan.active ? "plan" : !robotOk ? "robot" : !stratOk ? "strat" : null;
  for (const l of lines) l.next = l.key === nextKey;

  return (
    <section className="min-w-0 rounded-2xl border border-brand-accent/40 bg-gradient-to-br from-brand-accent/[0.08] via-brand-surface to-brand-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-accent">
          {t("title")} · <span className="font-mono text-brand-ink">{s.login}</span>
          {s.company ? <span className="font-normal normal-case tracking-normal text-brand-ink-dim"> · {s.company}</span> : null}
          <span className={`ml-2 rounded px-1.5 py-0.5 text-[9px] ${s.demo ? "bg-sky-400/15 text-sky-200" : "bg-amber-300/15 text-amber-200"}`}>{s.demo ? "DEMO" : "REAL"}</span>
        </p>
        <p className={`text-xs font-bold ${pct === 100 ? "text-brand-accent" : "text-amber-200"}`}>{pct === 100 ? `✓ ${t("setupDone")}` : t("setupPct", { pct })}</p>
      </div>
      {pct < 100 && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-bg/60">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-brand-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}

      <ul className="mt-3 grid grid-cols-1 gap-1">
        {lines.map((l) => (
          <li
            key={l.key}
            className={`flex min-w-0 items-center gap-3 rounded-lg border px-3 py-1.5 ${
              l.next ? "border-amber-300/70 bg-amber-300/10 shadow-[0_0_18px_rgba(252,211,77,0.15)]" : "border-brand-hairline bg-brand-bg/30"
            }`}
          >
            <StatusDot tone={l.tone} />
            <p className="min-w-0 flex-1 truncate text-sm">
              <span className={`font-bold ${l.tone === "off" ? "text-brand-ink-dim" : "text-brand-ink"}`}>{l.title}</span>
              {l.sub && <span className="text-xs text-brand-ink-dim"> - {l.sub}</span>}
            </p>
            {l.href && l.cta && (
              <NextLink
                href={l.href}
                className={`shrink-0 rounded-lg px-3 py-1 text-xs font-bold transition ${
                  l.next ? "bg-amber-300 text-brand-bg hover:brightness-110" : l.tone === "on" ? "text-brand-accent hover:underline" : "border border-brand-hairline text-brand-ink hover:border-brand-accent/60"
                }`}
              >
                {l.next ? `${t("doNow")} →` : l.cta}
              </NextLink>
            )}
          </li>
        ))}
      </ul>

      <GoalBar s={s} pf={pf} />
      <LossBar s={s} pf={pf} />
      <RiskBox s={s} base={base} pf={pf} />
    </section>
  );
}

// 18/12 (Alesson, banca de 100/200): quanto UMA operação pode tirar da conta, em dinheiro e % do saldo, com o lote que o robô usa.
// O robô arredonda pro lote mínimo (0,01): com saldo pequeno, ouro/prata/índices arriscam bem mais que o % escolhido.
function RiskBox({ s, base, pf }: { s: AccountStatus; base: string; pf: (v: number, d?: number) => string }) {
  const t = useTranslations("Portal.status");
  const locale = useLocale();
  // proteção de banca pequena (18/12): estado aqui pra marcar os ativos que ficariam travados na lista
  const [guard, setGuard] = useState(s.guard.pct);
  const r = s.risk;
  if (!r) return null;
  const money = (v: number) => new Intl.NumberFormat(locale, { style: "currency", currency: /^[A-Z]{3}$/.test(r.currency) ? r.currency : "USD", maximumFractionDigits: v < 10 ? 2 : 0 }).format(v);
  const worst = r.pairs[0].pct;
  // saldo alto: "0,0%" parece erro - mostra "<0,1%"
  const pctTxt = (v: number) => (v < 0.1 ? `<${pf(0.1)}%` : `${pf(v)}%`);
  const pctArg = worst < 0.1 ? `<${pf(0.1)}` : pf(worst);
  const tone: Tone = r.level === "high" ? "bad" : r.level === "warn" ? "warn" : "on";
  const title = r.level === "high" ? t("riskHigh", { pct: pctArg }) : r.level === "warn" ? t("riskWarn", { pct: pctArg }) : t("riskOk", { pct: pctArg });
  const locked = (p: { pct: number }) => s.guard.available && guard > 0 && p.pct > guard;
  // a lista já vem do maior risco pro menor: os travados ficam em cima
  const shown = r.pairs.slice(0, 8);
  return (
    <div className={`mt-3 rounded-xl border p-3 ${r.level === "high" ? "border-red-400/50 bg-red-400/[0.06]" : r.level === "warn" ? "border-amber-300/40 bg-amber-300/[0.05]" : "border-brand-hairline bg-brand-bg/30"}`}>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">
        {t("riskTitle")}
        {r.sim && <span className="ml-2 rounded bg-sky-400/15 px-1.5 py-0.5 text-[9px] normal-case tracking-normal text-sky-200">simulação do admin</span>}
      </p>
      <p className="mt-1 flex items-center gap-2 text-sm font-bold text-brand-ink">
        <StatusDot tone={tone} />
        {title}
      </p>
      <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {shown.map((p) => (
          <li key={p.symbol} className="min-w-0 rounded-lg border border-brand-hairline bg-brand-surface/60 px-2 py-1.5">
            <p className="truncate text-xs font-semibold text-brand-ink">{symbolLabel(p.symbol)}</p>
            <p className={`font-mono text-sm font-bold ${p.pct > 10 ? "text-red-300" : p.pct > 3 ? "text-amber-200" : "text-brand-accent"}`}>
              {money(p.money)} · {pctTxt(p.pct)}
            </p>
            <p className="truncate text-[10px] text-brand-ink-dim">
              {locked(p) ? (
                <span className="font-bold text-sky-200">🔒 {t("guardLocked")}</span>
              ) : (
                <>
                  {t("riskLot", { lots: pf(p.lots, 2) })} {p.forced ? `(${t("riskMin")})` : ""}
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
      {r.level !== "ok" && <p className="mt-2 text-xs leading-relaxed text-brand-ink">{r.level === "high" ? t("riskTip") : t("riskWarnTip", { ok: 3 })}</p>}
      {s.guard.available && <GuardRow s={s} guard={guard} setGuard={setGuard} nLocked={r.pairs.filter((p) => p.pct > guard).length} />}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-brand-ink-dim">{t("riskBalance", { money: money(r.balance) })}</p>
        {r.level !== "ok" && (
          <NextLink href={`${base}/strategies`} className="rounded-lg border border-brand-hairline px-3 py-1 text-xs font-bold text-brand-ink transition hover:border-brand-accent/60">
            {t("riskAdjust")} →
          </NextLink>
        )}
      </div>
    </div>
  );
}

// PROTEÇÃO DE BANCA PEQUENA (18/12, Alesson: opcional, o cliente liga): o robô v7.9.24+ não abre operação que arriscaria mais
// que o % escolhido do saldo. Desligada por padrão.
const GUARD_CHOICES = [5, 10, 15, 20, 30];
function GuardRow({ s, guard, setGuard, nLocked }: { s: AccountStatus; guard: number; setGuard: (v: number) => void; nLocked: number }) {
  const t = useTranslations("Portal.status");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  const on = guard > 0;
  const choose = (v: number) => {
    const before = guard;
    setGuard(v);
    setErr(false);
    start(async () => {
      const res = await saveMaxRiskAction(s.login, v).catch(() => ({ ok: false }));
      if (!res.ok) {
        setGuard(before);
        setErr(true);
        return;
      }
      router.refresh();
    });
  };
  return (
    <div className={`mt-3 rounded-lg border p-2.5 ${on ? "border-sky-400/40 bg-sky-400/[0.06]" : "border-brand-hairline bg-brand-surface/40"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-brand-ink">
          <StatusDot tone={on ? (s.guard.robotOk ? "on" : "warn") : "off"} />
          🛡️ {t("guardTitle")}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          disabled={pending}
          onClick={() => choose(on ? 0 : 10)}
          className={`rounded-lg border px-3 py-1 text-xs font-bold transition disabled:opacity-60 ${
            on ? "border-brand-hairline bg-brand-surface text-brand-ink hover:border-red-400/60" : "border-brand-accent bg-brand-accent text-brand-bg hover:brightness-110"
          }`}
        >
          {on ? t("guardTurnOff") : t("guardTurnOn")}
        </button>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-brand-ink">{on ? t("guardOn", { pct: guard }) : t("guardOff")}</p>
      {on && (
        <>
          <p className="mt-2 text-[11px] font-semibold text-brand-ink-dim">{t("guardLimit")}</p>
          <div className="mt-1 grid grid-cols-5 gap-1" role="radiogroup" aria-label={t("guardLimit")}>
            {GUARD_CHOICES.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={guard === v}
                disabled={pending}
                onClick={() => choose(v)}
                className={`rounded-lg border py-1.5 text-xs font-bold transition ${
                  guard === v ? "border-sky-400 bg-sky-400 text-brand-bg" : "border-brand-hairline bg-brand-surface text-brand-ink hover:border-sky-400/60"
                }`}
              >
                {v}%
              </button>
            ))}
          </div>
          <p className={`mt-2 text-[11px] font-semibold ${nLocked > 0 ? "text-sky-200" : "text-brand-accent"}`}>
            {nLocked > 0 ? t("guardBlocked", { n: nLocked }) : t("guardNone")}
          </p>
          {!s.guard.robotOk && <p className="mt-1 text-[11px] font-semibold text-amber-200">⚠ {t("guardNeedRobot")}</p>}
        </>
      )}
      {err && <p className="mt-1 text-[11px] font-semibold text-red-300">{t("guardError")}</p>}
    </div>
  );
}

function GoalBar({ s, pf }: { s: AccountStatus; pf: (v: number, d?: number) => string }) {
  const t = useTranslations("Portal.status");
  const router = useRouter();
  const [goal, setGoal] = useState(s.goal.pct);
  const [pending, start] = useTransition();
  const today = s.goal.today;
  const reached = today != null && goal > 0 && today >= goal;
  const fill = today == null || goal <= 0 ? 0 : Math.max(0, Math.min(100, (today / goal) * 100));
  const choose = (v: number) => {
    setGoal(v);
    start(async () => {
      await saveAccountGoalAction(s.login, v);
      router.refresh();
    });
  };
  return (
    <div className="mt-3 rounded-xl border border-brand-hairline bg-brand-bg/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-brand-ink">
          <StatusDot tone={reached ? "on" : goal <= 0 ? "off" : "warn"} />
          {reached ? t("goalReached") : t("goalTitle")}
        </p>
        <p className="font-mono text-sm font-bold">
          <span className={today == null ? "text-brand-ink-dim" : today >= 0 ? "text-brand-accent" : "text-red-300"}>
            {today == null ? "-" : `${today >= 0 ? "+" : ""}${pf(today, 2)}%`}
          </span>
          <span className="text-brand-ink-dim"> / {goal <= 0 ? t("limitOff") : `${goal}%`}</span>
        </p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-brand-bg/70">
        <div className={`h-full rounded-full transition-all ${reached ? "bg-brand-accent" : "bg-gradient-to-r from-brand-accent-dark to-brand-accent"}`} style={{ width: `${fill}%` }} />
      </div>
      <div className="mt-2.5 grid grid-cols-5 gap-1 sm:grid-cols-10" role="radiogroup" aria-label={t("goalTitle")}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={goal === v}
            disabled={pending}
            onClick={() => choose(v)}
            className={`rounded-lg border py-1.5 text-xs font-bold transition ${
              goal === v ? "border-brand-accent bg-brand-accent text-brand-bg" : "border-brand-hairline bg-brand-surface text-brand-ink hover:border-brand-accent/60"
            }`}
          >
            {v}%
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-brand-ink-dim">
        {t("goalHint")} {!s.goal.custom && t("goalDefault", { pct: s.goal.pct, kind: s.demo ? "demo" : "real" })}
      </p>
      {(!s.goal.robotOk || !s.goal.connOk) && (
        <p className="mt-1 text-[11px] font-semibold text-amber-200">
          ⚠ {!s.goal.robotOk && t("goalNeedRobot")} {!s.goal.connOk && t("goalNeedConn")}
        </p>
      )}
    </div>
  );
}

// 2026-12-10 (Alesson): LIMITE DE PERDA DO DIA DA CONTA - espelho da meta: bateu, fecha o robô e o Connector e para até amanhã
function LossBar({ s, pf }: { s: AccountStatus; pf: (v: number, d?: number) => string }) {
  const t = useTranslations("Portal.status");
  const locale = useLocale();
  const router = useRouter();
  const [loss, setLoss] = useState(s.loss.pct);
  const [pending, start] = useTransition();
  const today = s.goal.today;
  const hit = today != null && loss > 0 && today <= -loss;
  const fill = today == null || today >= 0 || loss <= 0 ? 0 : Math.max(0, Math.min(100, (-today / loss) * 100));
  const choose = (v: number) => {
    setLoss(v);
    start(async () => {
      await saveAccountLossAction(s.login, v);
      router.refresh();
    });
  };
  return (
    <div className="mt-2 rounded-xl border border-brand-hairline bg-brand-bg/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-brand-ink">
          <StatusDot tone={hit ? "bad" : loss <= 0 ? "off" : "warn"} />
          {hit ? t("lossHit") : t("lossTitle")}
        </p>
        <p className="font-mono text-sm font-bold">
          <span className={today == null ? "text-brand-ink-dim" : today >= 0 ? "text-brand-accent" : "text-red-300"}>
            {today == null ? "-" : `${today >= 0 ? "+" : ""}${pf(today, 2)}%`}
          </span>
          <span className="text-brand-ink-dim"> / {loss <= 0 ? t("limitOff") : `-${loss}%`}</span>
        </p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-brand-bg/70">
        <div className="h-full rounded-full bg-gradient-to-r from-red-500/70 to-red-400 transition-all" style={{ width: `${fill}%` }} />
      </div>
      <div className="mt-2.5 grid grid-cols-5 gap-1 sm:grid-cols-10" role="radiogroup" aria-label={t("lossTitle")}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={loss === v}
            disabled={pending}
            onClick={() => choose(v)}
            className={`rounded-lg border py-1.5 text-xs font-bold transition ${
              loss === v ? "border-red-400 bg-red-400 text-brand-bg" : "border-brand-hairline bg-brand-surface text-brand-ink hover:border-red-400/60"
            }`}
          >
            -{v}%
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-brand-ink-dim">
        {t("lossHint")} {!s.loss.custom && t("lossDefault", { pct: s.loss.pct, kind: s.demo ? "demo" : "real" })}
      </p>
      {/* 2026-12-10 (Alesson: "pausou com 3% e eu tinha escolhido 10%"): o limite de CADA estratégia é outro - mostrar aqui */}
      {s.loss.strategyPct > 0 && (
        <p className="mt-1 text-[11px] leading-relaxed text-amber-200">
          ⓘ {t("lossStrategy", { pct: pf(s.loss.strategyPct, s.loss.strategyPct % 1 ? 1 : 0) })}{" "}
          <a href={`/${locale}/account/accounts/${s.login}`} className="font-semibold underline">
            {t("lossStrategyLink")}
          </a>
        </p>
      )}
      {!s.loss.robotOk && <p className="mt-1 text-[11px] font-semibold text-amber-200">⚠ {t("lossNeedRobot")}</p>}
    </div>
  );
}
