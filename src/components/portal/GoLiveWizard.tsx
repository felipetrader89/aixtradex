"use client";

import { useRef, useState } from "react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { DoneActions } from "@/components/ui/DoneActions";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

export type GoLiveAccount = { login: string; server: string | null; company: string | null; demo: boolean | null; broker: string | null; running: boolean };
type Broker = { slug: string; name: string; link: string; ib: string };

// tipo de conta de spread baixo de cada parceira (nome usado pela própria corretora)
const ACCOUNT_TYPE: Record<string, string> = { exness: "Raw Spread / Zero", fpmarkets: "Raw", tickmill: "Raw", vantage: "Raw ECN" };

const btn = "inline-flex items-center justify-center gap-1.5 rounded-full bg-brand-accent px-5 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110";
const ghost = "inline-flex items-center justify-center gap-1.5 rounded-full border border-brand-accent/60 px-5 py-2.5 text-sm font-semibold text-brand-accent hover:bg-brand-accent/10";

// 16/12 (Alesson): da demo pra conta real numa corretora parceira, em 6 passos com a situação real da conta em cada um.
export function GoLiveWizard({
  accounts,
  paid,
  tierName,
  brokers,
  links,
}: {
  accounts: GoLiveAccount[];
  paid: boolean;
  tierName: string | null;
  brokers: Broker[];
  links: { plans: string; licenses: string; downloads: string; guide: string; strategies: string };
}) {
  const t = useTranslations("Portal.goLive");
  const real = accounts.filter((a) => a.demo === false);
  const livePartner = real.find((a) => a.broker && a.running) ?? null;
  const liveOther = real.find((a) => !a.broker && a.running) ?? null;
  const partnerAny = accounts.find((a) => a.broker) ?? null;
  const done = [Boolean(partnerAny), real.length > 0, real.length > 0, paid, real.length > 0, Boolean(livePartner)];
  const first = done.findIndex((d) => !d);
  const [step, setStep] = useState(first < 0 ? 5 : first);
  const [copied, setCopied] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const go = (n: number) => {
    setStep(n);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const copy = (b: Broker) => {
    try {
      void navigator.clipboard.writeText(b.ib);
    } catch {}
    setCopied(b.slug);
    setTimeout(() => setCopied(null), 1800);
  };
  const ICON = ["🤝", "🏦", "💵", "💳", "📝", "🤖"];
  const list = (keys: string[]) => (
    <ol className="mt-4 space-y-2.5">
      {keys.map((k, i) => (
        <li key={k} className="flex gap-3 text-sm leading-relaxed text-brand-ink">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 text-xs font-bold text-brand-accent">{i + 1}</span>
          <span>{t(k)}</span>
        </li>
      ))}
    </ol>
  );
  const ok = (text: string) => <p className="mt-4 rounded-xl border border-brand-accent/40 bg-brand-accent/10 px-4 py-3 text-sm font-semibold text-brand-ink">{text}</p>;

  return (
    <div ref={top} className="flex scroll-mt-24 flex-col gap-5">
      {livePartner && (
        <section className="rounded-2xl border border-brand-accent/50 bg-gradient-to-br from-brand-accent/15 to-brand-surface p-6 text-center">
          <p className="text-4xl" aria-hidden>
            🎉
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-chrome">{t("doneH")}</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-brand-ink">{t("doneP", { login: livePartner.login, broker: livePartner.broker ?? "" })}</p>
          <div className="mt-5">
            <DoneActions />
          </div>
        </section>
      )}

      {/* contas do cliente e o que o robô viu em cada uma */}
      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/60 p-4">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-ink-dim">{t("yours")}</p>
        {accounts.length === 0 ? (
          <p className="mt-2 text-sm text-brand-ink-dim">{t("none")}</p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((a) => (
              <li key={a.login} className="flex flex-wrap items-center gap-1.5 rounded-xl border border-brand-hairline bg-brand-bg/40 px-3 py-2 text-sm">
                <span className="font-mono font-semibold text-brand-ink">{a.login}</span>
                {a.demo == null ? (
                  <span className="text-xs text-brand-ink-dim">· {t("unknown")}</span>
                ) : (
                  <>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${a.demo ? "bg-sky-400/15 text-sky-200" : "bg-amber-400/15 text-amber-200"}`}>{a.demo ? t("demo") : t("real")}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${a.broker ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
                      {a.broker ? `🤝 ${a.broker} · ${t("partner")}` : `${a.company ?? a.server ?? ""} · ${t("other")}`}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* passos em grade de quadrados (regra do Alesson) */}
      <div className={tileGrid(6, 3)}>
        {[1, 2, 3, 4, 5, 6].map((n, i) => (
          <button key={n} type="button" onClick={() => go(i)} className={tileClass(step === i)} aria-current={step === i ? "step" : undefined}>
            <TileBody icon={done[i] ? "✅" : ICON[i]} label={`${n}. ${t(`t${n}`)}`} sub={done[i] ? t("doneTag") : undefined} />
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/70 p-5 sm:p-6">
        <p className="text-xs font-semibold text-brand-ink-dim">{t("stepOf", { n: step + 1, total: 6 })}</p>

        {step === 0 && (
          <>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("s1h")}</h2>
            <p className="mt-2 text-sm text-brand-ink">{t("s1p")}</p>
            {partnerAny && ok(t("s1yours", { name: partnerAny.broker ?? "" }))}
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {brokers.map((b) => (
                <div key={b.slug} className="flex flex-col gap-2 rounded-xl border border-brand-hairline bg-brand-bg/40 p-4">
                  <p className="font-display text-lg font-extrabold text-brand-ink">{b.name}</p>
                  <p className="text-xs text-brand-ink-dim">{t("s1type", { type: ACCOUNT_TYPE[b.slug] ?? "Raw / ECN" })}</p>
                  <a href={b.link} target="_blank" rel="noopener noreferrer" className={`${btn} mt-1 w-full`}>
                    {t("s1open", { name: b.name })} ↗
                  </a>
                  <p className="mt-1 text-[11px] leading-snug text-brand-ink-dim">{t("s1have")}</p>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-brand-hairline bg-brand-surface px-2.5 py-1.5 font-mono text-xs text-brand-ink" translate="no">
                      {b.ib}
                    </code>
                    <button type="button" onClick={() => copy(b)} className="shrink-0 rounded-lg border border-brand-hairline px-3 py-1.5 text-xs font-semibold text-brand-ink hover:border-brand-accent/60">
                      {copied === b.slug ? t("copied") : t("copy")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("s2h")}</h2>
            {list(["s2i1", "s2i2", "s2i3", "s2i4", "s2i5"])}
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("s3h")}</h2>
            {list(["s3i1", "s3i2", "s3i3", "s3i4"])}
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("s4h")}</h2>
            {paid ? ok(t("s4paid", { plan: tierName ?? "" })) : <p className="mt-3 text-sm text-brand-ink">{t("s4free")}</p>}
            <p className="mt-3 text-sm text-brand-ink-dim">🤝 {t("s4disc")}</p>
            <div className="mt-4">
              <NextLink href={links.plans} className={paid ? ghost : btn}>
                {t("s4cta")} →
              </NextLink>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("s5h")}</h2>
            <p className="mt-3 text-sm text-brand-ink">{t("s5p")}</p>
            {real[0] && ok(t("s5ok", { login: real[0].login }))}
            <div className="mt-4">
              <NextLink href={links.licenses} className={real.length ? ghost : btn}>
                {t("s5cta")} →
              </NextLink>
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="mt-1 font-display text-xl font-extrabold text-chrome">{t("s6h")}</h2>
            {list(["s6i1", "s6i2", "s6i3", "s6i4"])}
            {livePartner ? (
              ok(t("s6ok", { login: livePartner.login }))
            ) : liveOther ? (
              <p className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">⚠ {t("s6other", { login: liveOther.login })}</p>
            ) : (
              <p className="mt-4 flex items-center gap-2 rounded-xl border border-brand-hairline bg-brand-bg/40 px-4 py-3 text-sm text-brand-ink-dim">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-300" aria-hidden />
                {t("s6wait")}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <NextLink href={links.downloads} className={btn}>
                ⬇ {t("s6dl")}
              </NextLink>
              <NextLink href={links.guide} className={ghost}>
                {t("s6guide")}
              </NextLink>
              <NextLink href={links.strategies} className={ghost}>
                {t("s6strat")}
              </NextLink>
            </div>
          </>
        )}

        <div className="mt-6 flex items-center justify-between gap-2 border-t border-brand-hairline pt-4">
          <button type="button" onClick={() => go(Math.max(0, step - 1))} disabled={step === 0} className="rounded-full px-4 py-2 text-sm font-semibold text-brand-ink-dim hover:text-brand-ink disabled:invisible">
            ← {t("back")}
          </button>
          {step < 5 && (
            <button type="button" onClick={() => go(step + 1)} className={btn}>
              {t("next")} →
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
