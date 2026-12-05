"use client";

import { useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BankApply } from "@/components/portal/BankApply";
import { enableCryptoSignalsAction } from "@/app/actions/signals";
import { symbolLabel } from "@/lib/robot-options";

type Strat = { id: string; name: string; desc: string; symbols: string[]; others: string[] };
type Sig = { id: number; symbol: string; side: number; status: string; entry: number; digits: number; pips: number | null; at: string };

// Passo a passo de cripto no fim de semana (2026-12-05): 1) robô, sinais ou os dois  2) estratégias de cripto / sinais de cripto.
export function CryptoWizard({
  accounts,
  login,
  strategies,
  running,
  recent,
  signalsOn,
  cryptoOn,
  strategiesHref,
  signalsHref,
}: {
  accounts: { login: string; label: string }[];
  login: string | null;
  strategies: Strat[];
  running: Sig[];
  recent: Sig[];
  signalsOn: boolean;
  cryptoOn: boolean;
  strategiesHref: string;
  signalsHref: string;
}) {
  const t = useTranslations("Portal.cryptoWiz");
  const locale = useLocale();
  const router = useRouter();
  const [path, setPath] = useState<"robot" | "signals" | "both" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const when = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";
  const showRobot = path === "robot" || path === "both";
  const showSignals = path === "signals" || path === "both";

  const turnOn = (only: boolean) =>
    start(async () => {
      if (!login) return;
      const r = await enableCryptoSignalsAction(login, only);
      setMsg(r.ok ? t(only ? "onOnly" : "onAdded") : t("error"));
      router.refresh();
    });

  const Step = ({ n, title }: { n: number; title: string }) => (
    <p className="flex items-center gap-2 font-display text-base font-bold text-brand-ink">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-sm font-extrabold text-brand-bg">{n}</span>
      {title}
    </p>
  );

  if (!login) return <p className="rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">{t("noAccount")}</p>;

  return (
    <div className="flex flex-col gap-5">
      <section className={`${card} border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-brand-surface-2 to-brand-surface`}>
        <Step n={1} title={t("step1")} />
        <p className="mt-1 text-sm text-brand-ink-dim">{t("step1Hint", { login })}</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {([
            ["robot", "🤖", t("pathRobot"), t("pathRobotHint")],
            ["signals", "📡", t("pathSignals"), t("pathSignalsHint")],
            ["both", "🚀", t("pathBoth"), t("pathBothHint")],
          ] as const).map(([k, icon, title, hint]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPath(k)}
              className={`flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition ${
                path === k ? "border-amber-400 bg-amber-400/15 shadow-[0_0_18px_rgba(251,191,36,0.25)]" : "border-brand-hairline bg-brand-bg/40 hover:border-amber-400/60"
              }`}
            >
              <span className="text-2xl" aria-hidden="true">
                {icon}
              </span>
              <span className="font-display text-base font-bold text-brand-ink">{title}</span>
              <span className="text-xs leading-snug text-brand-ink-dim">{hint}</span>
            </button>
          ))}
        </div>
      </section>

      {showRobot && (
        <section className={card}>
          <Step n={2} title={t("stepRobot")} />
          <p className="mt-1 text-sm text-brand-ink-dim">{t("stepRobotHint")}</p>
          {strategies.length === 0 ? (
            <p className="mt-3 text-sm text-brand-ink-dim">{t("noStrategies")}</p>
          ) : (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {strategies.map((s) => (
                <li key={s.id} className="flex flex-col gap-2 rounded-2xl border border-brand-accent/30 bg-brand-bg/40 p-4">
                  <p className="font-display text-base font-bold text-brand-ink">🤖 {s.name}</p>
                  <p className="text-xs leading-relaxed text-brand-ink-dim">{s.desc}</p>
                  <p className="font-mono text-[11px] text-brand-accent">{s.symbols.map(symbolLabel).join(" · ")}</p>
                  <BankApply bankId={s.id} accounts={accounts} initialLogin={login} suggested={s.symbols} others={s.others} />
                </li>
              ))}
            </ul>
          )}
          <NextLink href={strategiesHref} className="mt-3 inline-block text-xs font-semibold text-brand-accent hover:underline">
            {t("allStrategies")} →
          </NextLink>
        </section>
      )}

      {showSignals && (
        <section className={card}>
          <Step n={path === "both" ? 3 : 2} title={t("stepSignals")} />
          <p className="mt-1 text-sm text-brand-ink-dim">{t("stepSignalsHint")}</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-sky-300">{t("running")}</p>
              {running.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-hairline p-3 text-xs text-brand-ink-dim">{t("noRunning")}</p>
              ) : (
                <ul className="grid gap-1.5">
                  {running.map((s) => (
                    <li key={s.id} className="flex items-center justify-between rounded-xl bg-brand-surface-2 px-3 py-2 text-xs">
                      <span>
                        <b className={s.side === 0 ? "text-brand-accent" : "text-red-300"}>{s.side === 0 ? t("buy") : t("sell")}</b> <span className="font-mono">{s.symbol}</span> @ {s.entry.toFixed(s.digits)}
                      </span>
                      <span className="rounded-full bg-sky-400/15 px-2 py-0.5 font-bold text-sky-300">{s.status.toUpperCase()}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">{t("recent")}</p>
              <ul className="grid gap-1.5">
                {recent.map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-xl bg-brand-surface-2 px-3 py-2 text-xs">
                    <span>
                      <span className="font-mono">{s.symbol}</span> · {when.format(new Date(s.at))}
                    </span>
                    <span className={`font-mono font-bold ${(s.pips ?? 0) > 0 ? "text-brand-accent" : (s.pips ?? 0) < 0 ? "text-red-300" : "text-brand-ink"}`}>
                      {s.pips == null ? "-" : `${s.pips > 0 ? "+" : ""}${Math.round(s.pips)} pips`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl border border-sky-400/40 bg-sky-400/5 p-4">
              <p className="font-display text-base font-bold text-sky-200">📡 {t("connectorTitle")}</p>
              <p className="text-xs leading-relaxed text-brand-ink-dim">{cryptoOn ? t("statusOn") : signalsOn ? t("statusNoCrypto") : t("statusOff")}</p>
              <button type="button" disabled={pending} onClick={() => turnOn(false)} className="rounded-xl bg-sky-400 px-4 py-3 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-50">
                {t("addCrypto")}
              </button>
              <button type="button" disabled={pending} onClick={() => turnOn(true)} className="rounded-xl border border-sky-400/60 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-400/10 disabled:opacity-50">
                {t("onlyCrypto")}
              </button>
              <p className="text-[11px] text-brand-ink-dim">{t("onlyHint")}</p>
              {msg && <p className="text-xs font-semibold text-brand-accent">{msg}</p>}
              <NextLink href={signalsHref} className="text-xs font-semibold text-sky-300 hover:underline">
                {t("setup")} →
              </NextLink>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
