"use client";

import { useState, useTransition } from "react";
import { DoneActions } from "@/components/ui/DoneActions";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BankApply } from "@/components/portal/BankApply";
import {
  cryptoSignalsAction,
  type CryptoSignalMode,
} from "@/app/actions/signals";
import { enableWeekendDaysAction } from "@/app/actions/strategies";
import { symbolLabel } from "@/lib/robot-options";

type Strat = {
  id: string;
  name: string;
  desc: string;
  symbols: string[];
  others: string[];
};
type Sig = {
  id: number;
  symbol: string;
  side: number;
  status: string;
  entry: number;
  digits: number;
  pips: number | null;
  at: string;
};
export type CryptoStatus = {
  robotCrypto: { n: string; name: string | null; symbols: string[] }[]; // estratégias da conta que operam cripto
  weekendDays: boolean; // sábado e domingo ligados nos dias do robô
  robotState: "running" | "autotradingOff" | "inactive" | "waiting";
  onlyCrypto: boolean;
  otherMarkets: string[];
  seenMin: number | null; // minutos desde a última busca do Connector
  connVersion: string | null;
};
type Path = "robot" | "signals" | "both";
// 2026-12-12 (Alesson): a corretora da conta opera cripto? E no fim de semana? (lib/broker-crypto.ts)
export type BrokerCryptoInfo = {
  listed: boolean;
  company: string | null;
  crypto: string[];
  total: number;
  weekend: "yes" | "no" | "unknown";
} | null;

function Step({ n, title }: { n?: number; title: string }) {
  return (
    <p className="flex items-center gap-2 font-display text-base font-bold text-brand-ink">
      {n ? (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-sm font-extrabold text-brand-bg">
          {n}
        </span>
      ) : null}
      {title}
    </p>
  );
}
function Check({ size = 28 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="wiz-check shrink-0 text-brand-accent"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M7 12.5l3.2 3.2L17 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function Dot({ warn }: { warn?: boolean }) {
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-extrabold ${warn ? "border-amber-400 text-amber-300" : "border-brand-hairline text-brand-ink-dim"}`}
      aria-hidden="true"
    >
      {warn ? "!" : ""}
    </span>
  );
}

// Passo a passo de cripto no fim de semana (2026-12-05).
// 2026-12-06 (Alesson): mostra a situação REAL da conta no topo. O que já está ligado aparece com ✓ e só oferece ajustar ou
// desligar - voltar aqui não pode parecer que nada foi feito. O passo 1 (escolher) só aparece quando nada está ligado.
export function CryptoWizard({
  accounts,
  login,
  occupied,
  maxSlots,
  strategies,
  running,
  recent,
  signalsOn,
  cryptoOn,
  status,
  broker,
  strategiesHref,
  signalsHref,
  manageHref,
  downloadsHref,
}: {
  accounts: { login: string; label: string }[];
  login: string | null;
  occupied?: string[];
  maxSlots?: number;
  strategies: Strat[];
  running: Sig[];
  recent: Sig[];
  signalsOn: boolean;
  cryptoOn: boolean;
  status: CryptoStatus;
  broker?: BrokerCryptoInfo;
  strategiesHref: string;
  signalsHref: string;
  manageHref: string;
  downloadsHref: string;
}) {
  const t = useTranslations("Portal.cryptoWiz");
  const tc = useTranslations("Portal.robot");
  const locale = useLocale();
  const router = useRouter();
  const [path, setPath] = useState<Path | null>(null);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const when = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const card =
    "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";

  const robotOn = status.robotCrypto.length > 0;
  const connLive = status.seenMin != null && status.seenMin <= 10;
  // ligado = está na configuração; "bom" = está de fato funcionando (dias liberados + robô conectado / Connector conectado)
  const robotDaysOk = robotOn && status.weekendDays;
  const robotGood = robotDaysOk && status.robotState === "running";
  const sigReady = cryptoOn;
  const sigGood = sigReady && connLive;
  // corretora sem cripto ou sem cripto no fim de semana: nada abre - não pode dizer "tudo pronto"
  const brokerBlocks = Boolean(
    broker?.listed && (broker.total === 0 || broker.weekend === "no"),
  );
  const allReady =
    !brokerBlocks &&
    (robotOn || sigReady) && (!robotOn || robotGood) && (!sigReady || sigGood);
  const nothingOn = !robotOn && !sigReady;
  const showRobot = path === "robot" || path === "both";
  const showSignals = path === "signals" || path === "both";

  const ago = (m: number) =>
    m < 2
      ? t("agoNow")
      : m < 60
        ? t("agoMin", { n: m })
        : m < 2880
          ? t("agoH", { n: Math.round(m / 60) })
          : t("agoD", { n: Math.round(m / 1440) });

  const done = (text: string, ok = true) => {
    setFlash({ ok, text });
    if (ok) setPath(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    router.refresh();
  };
  const signals = (mode: CryptoSignalMode) =>
    start(async () => {
      if (!login) return;
      const r = await cryptoSignalsAction(login, mode);
      if (!r.ok) return done(t("error"), false);
      done(
        t(
          mode === "remove"
            ? "doneRemoved"
            : mode === "only"
              ? "doneOnly"
              : mode === "restore"
                ? "doneRestore"
                : "doneAdded",
        ),
      );
    });
  const weekendDays = (afterApply = false) =>
    start(async () => {
      if (!login) return;
      const r = await enableWeekendDaysAction(login);
      if (!r.ok) return done(t("error"), false);
      done(t(afterApply ? "doneRobot" : "doneDays"));
    });
  const open = (p: Path) => {
    setPath(p);
    setFlash(null);
    requestAnimationFrame(() =>
      document
        .getElementById("crypto-step")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  const btnMain =
    "rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-bold text-brand-bg transition hover:brightness-110 disabled:opacity-50";
  const btnGhost =
    "rounded-xl border border-brand-hairline px-4 py-2.5 text-sm font-semibold text-brand-ink transition hover:border-brand-accent/60 disabled:opacity-50";

  if (!login)
    return (
      <p className="rounded-2xl border border-dashed border-brand-hairline p-5 text-sm text-brand-ink-dim">
        {t("noAccount")}
      </p>
    );

  const robotLine =
    status.robotState === "running" ? (
      <span className="text-brand-accent">● {t("robotLive")}</span>
    ) : status.robotState === "autotradingOff" ? (
      <span className="text-amber-300">⚠ {t("robotAutoOff")}</span>
    ) : (
      <span className="text-amber-300">⚠ {t("robotNotLive")}</span>
    );
  const connLine = connLive ? (
    <span className="text-brand-accent">
      ● {t("connLive", { ago: ago(status.seenMin ?? 0) })}
      {status.connVersion
        ? ` · ${t("connVer", { v: status.connVersion })}`
        : ""}
    </span>
  ) : status.seenMin == null ? (
    <span className="text-amber-300">
      ⚠ {t("connNever")}{" "}
      <NextLink href={downloadsHref} className="font-semibold underline">
        {t("connDownload")}
      </NextLink>
    </span>
  ) : (
    <span className="text-amber-300">
      ⚠ {t("connStale", { ago: ago(status.seenMin) })}
    </span>
  );
  const modeLabel = status.onlyCrypto
    ? t("modeOnly")
    : t("modeMix", {
        list: status.otherMarkets.map((m) => tc(`cats.${m}`)).join(", "),
      });

  return (
    <div className="flex flex-col gap-5">
      {/* SITUAÇÃO DA CONTA - sempre no topo */}
      <section
        className={`${card} relative overflow-hidden ${allReady ? "border-brand-accent/50 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface" : ""}`}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">
          {t("statusTitle", { login })}
        </p>

        {allReady && (
          <div key="all" className="celebrate-pop mt-3 flex items-center gap-3">
            <Check size={44} />
            <div>
              <p className="font-display text-xl font-extrabold text-brand-ink">
                {t("allReady")}
              </p>
              <p className="text-sm text-brand-ink-dim">{t("allReadyHint")}</p>
            </div>
          </div>
        )}

        {flash && (
          <p
            role="status"
            className={`celebrate-pop mt-3 rounded-xl px-4 py-3 text-sm font-semibold ${flash.ok ? "bg-brand-accent/15 text-brand-accent" : "bg-red-400/15 text-red-300"}`}
          >
            {flash.ok ? "✓ " : "⚠ "}
            {flash.text}
          </p>
        )}
        {flash?.ok && flash.text !== t("doneRemoved") && (
          <div className="mt-3">
            <DoneActions small />
          </div>
        )}

        {/* CORRETORA: opera cripto? abre no fim de semana? */}
        {broker && (
          <div
            className={`mt-4 flex items-start gap-3 rounded-2xl border p-4 ${!broker.listed ? "border-brand-hairline bg-brand-bg/40" : broker.total === 0 || broker.weekend === "no" ? "border-amber-400/50 bg-amber-400/10" : broker.weekend === "yes" ? "border-brand-accent/50 bg-brand-accent/10" : "border-brand-hairline bg-brand-bg/40"}`}
          >
            {broker.listed && broker.total > 0 && broker.weekend === "yes" ? (
              <Check />
            ) : (
              <Dot warn={broker.listed && (broker.total === 0 || broker.weekend === "no")} />
            )}
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-brand-ink">
                🏦{" "}
                {!broker.listed
                  ? t("brokerUnknownTitle")
                  : broker.total === 0
                    ? t("brokerNoTitle")
                    : t("brokerYesTitle", { n: broker.total })}
              </p>
              {broker.company && (
                <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{broker.company}</p>
              )}
              {broker.listed && broker.total > 0 && (
                <p className="mt-1 font-mono text-xs text-brand-accent">
                  {broker.crypto.join(" · ")}
                  {broker.total > broker.crypto.length ? ` +${broker.total - broker.crypto.length}` : ""}
                </p>
              )}
              <p className="mt-1 text-xs text-brand-ink-dim">
                {!broker.listed
                  ? t("brokerUnknownHint")
                  : broker.total === 0
                    ? t("brokerNoHint")
                    : broker.weekend === "yes"
                      ? t("brokerWeekendYes")
                      : broker.weekend === "no"
                        ? t("brokerWeekendNo")
                        : t("brokerWeekendUnknown")}
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {/* ROBÔ */}
          <div
            key={`r-${robotGood}-${robotOn}`}
            className={`flex flex-col gap-2 rounded-2xl border p-4 ${robotGood ? "border-brand-accent/50 bg-brand-accent/10" : robotOn ? "border-amber-400/50 bg-amber-400/10" : "border-brand-hairline bg-brand-bg/40"}`}
          >
            <div className="flex items-center gap-3">
              {robotGood ? <Check /> : <Dot warn={robotOn} />}
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-brand-ink">
                  🤖{" "}
                  {robotDaysOk
                    ? t("robotOnTitle")
                    : robotOn
                      ? t("robotDaysTitle")
                      : t("robotOffTitle")}
                </p>
                <p className="text-xs text-brand-ink-dim">
                  {robotDaysOk
                    ? t("robotOnHint")
                    : robotOn
                      ? t("robotDaysHint")
                      : t("robotOffHint")}
                </p>
              </div>
            </div>
            {robotOn && (
              <ul className="flex flex-col gap-1 pl-10 text-xs">
                {status.robotCrypto.map((s) => (
                  <li key={s.n} className="text-brand-ink">
                    <b>{s.name || t("slotN", { n: s.n })}</b> ·{" "}
                    <span className="font-mono text-brand-accent">
                      {s.symbols.map(symbolLabel).join(" · ")}
                    </span>
                  </li>
                ))}
                <li className="text-[11px]">{robotLine}</li>
              </ul>
            )}
            <div className="flex flex-wrap gap-2 pl-10">
              {robotOn && !status.weekendDays && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => weekendDays()}
                  className={btnMain}
                >
                  {pending ? t("saving") : t("robotDaysFix")}
                </button>
              )}
              {robotOn ? (
                <button
                  type="button"
                  onClick={() => open("robot")}
                  className={btnGhost}
                >
                  {t("adjust")}
                </button>
              ) : nothingOn ? null : (
                <button
                  type="button"
                  onClick={() => open("robot")}
                  className={btnMain}
                >
                  {t("turnOn")}
                </button>
              )}
            </div>
          </div>

          {/* SINAIS */}
          <div
            key={`s-${sigGood}-${sigReady}`}
            className={`flex flex-col gap-2 rounded-2xl border p-4 ${sigGood ? "border-brand-accent/50 bg-brand-accent/10" : sigReady ? "border-amber-400/50 bg-amber-400/10" : "border-brand-hairline bg-brand-bg/40"}`}
          >
            <div className="flex items-center gap-3">
              {sigGood ? <Check /> : <Dot warn={sigReady} />}
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-brand-ink">
                  📡 {sigReady ? t("sigOnTitle") : t("sigOffTitle")}
                </p>
                <p className="text-xs text-brand-ink-dim">
                  {sigReady
                    ? modeLabel
                    : signalsOn
                      ? t("statusNoCrypto")
                      : t("sigOffHint")}
                </p>
              </div>
            </div>
            {sigReady && <p className="pl-10 text-[11px]">{connLine}</p>}
            <div className="flex flex-wrap gap-2 pl-10">
              {sigReady ? (
                <button
                  type="button"
                  onClick={() => open("signals")}
                  className={btnGhost}
                >
                  {t("adjust")}
                </button>
              ) : nothingOn ? null : (
                <button
                  type="button"
                  onClick={() => open("signals")}
                  className={btnMain}
                >
                  {t("turnOn")}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PASSO 1 - só quando nada está ligado */}
      {nothingOn && (
        <section
          className={`${card} border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-brand-surface-2 to-brand-surface`}
        >
          <Step n={1} title={t("step1")} />
          <p className="mt-1 text-sm text-brand-ink-dim">
            {t("step1Hint", { login })}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(
              [
                ["robot", "🤖", t("pathRobot"), t("pathRobotHint")],
                ["signals", "📡", t("pathSignals"), t("pathSignalsHint")],
                ["both", "🚀", t("pathBoth"), t("pathBothHint")],
              ] as const
            ).map(([k, icon, title, hint]) => (
              <button
                key={k}
                type="button"
                onClick={() => open(k)}
                className={`flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition ${
                  path === k
                    ? "border-amber-400 bg-amber-400/15 shadow-[0_0_18px_rgba(251,191,36,0.25)]"
                    : "border-brand-hairline bg-brand-bg/40 hover:border-amber-400/60"
                }`}
              >
                <span className="text-2xl" aria-hidden="true">
                  {icon}
                </span>
                <span className="font-display text-base font-bold text-brand-ink">
                  {title}
                </span>
                <span className="text-xs leading-snug text-brand-ink-dim">
                  {hint}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div id="crypto-step" className="scroll-mt-24" />

      {showRobot && (
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <Step
              n={nothingOn ? 2 : undefined}
              title={robotOn ? t("adjustRobotTitle") : t("stepRobot")}
            />
            <button
              type="button"
              onClick={() => setPath(null)}
              className="text-xs font-semibold text-brand-ink-dim hover:text-brand-ink"
            >
              ✕ {t("close")}
            </button>
          </div>
          <p className="mt-1 text-sm text-brand-ink-dim">
            {robotOn ? t("robotAdjustHint") : t("stepRobotHint")}
          </p>
          {robotOn && (
            <NextLink
              href={manageHref}
              className={`${btnGhost} mt-3 inline-block`}
            >
              {t("manageStrategies")} →
            </NextLink>
          )}
          {strategies.length === 0 ? (
            <p className="mt-3 text-sm text-brand-ink-dim">
              {t("noStrategies")}
            </p>
          ) : (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {strategies.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-col gap-2 rounded-2xl border border-brand-accent/30 bg-brand-bg/40 p-4"
                >
                  <p className="font-display text-base font-bold text-brand-ink">
                    🤖 {s.name}
                  </p>
                  <p className="text-xs leading-relaxed text-brand-ink-dim">
                    {s.desc}
                  </p>
                  <p className="font-mono text-[11px] text-brand-accent">
                    {s.symbols.map(symbolLabel).join(" · ")}
                  </p>
                  <BankApply
                    bankId={s.id}
                    accounts={accounts}
                    initialLogin={login}
                    suggested={s.symbols}
                    others={s.others}
                    occupied={occupied}
                    maxSlots={maxSlots}
                    onApplied={() => weekendDays(true)}
                  />
                </li>
              ))}
            </ul>
          )}
          <NextLink
            href={strategiesHref}
            className="mt-3 inline-block text-xs font-semibold text-brand-accent hover:underline"
          >
            {t("allStrategies")} →
          </NextLink>
        </section>
      )}

      {showSignals && (
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <Step
              n={nothingOn ? (path === "both" ? 3 : 2) : undefined}
              title={sigReady ? t("adjustSignalsTitle") : t("stepSignals")}
            />
            <button
              type="button"
              onClick={() => setPath(null)}
              className="text-xs font-semibold text-brand-ink-dim hover:text-brand-ink"
            >
              ✕ {t("close")}
            </button>
          </div>
          <p className="mt-1 text-sm text-brand-ink-dim">
            {t("stepSignalsHint")}
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-sky-300">
                {t("running")}
              </p>
              {running.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-hairline p-3 text-xs text-brand-ink-dim">
                  {t("noRunning")}
                </p>
              ) : (
                <ul className="grid gap-1.5">
                  {running.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between rounded-xl bg-brand-surface-2 px-3 py-2 text-xs"
                    >
                      <span>
                        <b
                          className={
                            s.side === 0 ? "text-brand-accent" : "text-red-300"
                          }
                        >
                          {s.side === 0 ? t("buy") : t("sell")}
                        </b>{" "}
                        <span className="font-mono">{s.symbol}</span> @{" "}
                        {s.entry.toFixed(s.digits)}
                      </span>
                      <span className="rounded-full bg-sky-400/15 px-2 py-0.5 font-bold text-sky-300">
                        {s.status.toUpperCase()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">
                {t("recent")}
              </p>
              <ul className="grid gap-1.5">
                {recent.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-xl bg-brand-surface-2 px-3 py-2 text-xs"
                  >
                    <span>
                      <span className="font-mono">{s.symbol}</span> ·{" "}
                      {when.format(new Date(s.at))}
                    </span>
                    <span
                      className={`font-mono font-bold ${(s.pips ?? 0) > 0 ? "text-brand-accent" : (s.pips ?? 0) < 0 ? "text-red-300" : "text-brand-ink"}`}
                    >
                      {s.pips == null
                        ? "-"
                        : `${s.pips > 0 ? "+" : ""}${Math.round(s.pips)} pips`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {sigReady ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-brand-accent/50 bg-brand-accent/5 p-4">
                <div className="flex items-center gap-3">
                  <Check />
                  <div>
                    <p className="font-display text-base font-bold text-brand-ink">
                      {t("sigOnTitle")}
                    </p>
                    <p className="text-xs text-brand-ink-dim">{modeLabel}</p>
                  </div>
                </div>
                <p className="text-[11px]">{connLine}</p>
                <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">
                  {t("adjustLabel")}
                </p>
                {status.onlyCrypto ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => signals("restore")}
                    className={btnGhost}
                  >
                    {t("switchMix")}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => signals("only")}
                    className={btnGhost}
                  >
                    {t("switchOnly")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => signals("remove")}
                  className="rounded-xl border border-red-400/40 px-4 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-400/10 disabled:opacity-50"
                >
                  {t("removeCrypto")}
                </button>
                <NextLink
                  href={signalsHref}
                  className="text-xs font-semibold text-sky-300 hover:underline"
                >
                  {t("setup")} →
                </NextLink>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl border border-sky-400/40 bg-sky-400/5 p-4">
                <p className="font-display text-base font-bold text-sky-200">
                  📡 {t("connectorTitle")}
                </p>
                <p className="text-xs leading-relaxed text-brand-ink-dim">
                  {signalsOn ? t("statusNoCrypto") : t("statusOff")}
                </p>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => signals("add")}
                  className="rounded-xl bg-sky-400 px-4 py-3 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-50"
                >
                  {pending ? t("saving") : t("addCrypto")}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => signals("only")}
                  className="rounded-xl border border-sky-400/60 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-400/10 disabled:opacity-50"
                >
                  {t("onlyCrypto")}
                </button>
                <p className="text-[11px] text-brand-ink-dim">
                  {t("onlyHint")}
                </p>
                <NextLink
                  href={signalsHref}
                  className="text-xs font-semibold text-sky-300 hover:underline"
                >
                  {t("setup")} →
                </NextLink>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
