"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { DoneActions } from "@/components/ui/DoneActions";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { checkCloudIbAction, connectClientCloudAction, removeClientCloudAction, saveClientCloudSignalsAction } from "@/app/actions/cloud-client";

// 17/12 (Alesson): AI X CLOUD PRO CLIENTE - passo a passo em 5 passos (nosso código de parceiro, conta na plataforma Exness, chave da
// API, colar no painel, sinais) que termina em Parabéns + confete. Quem já tem conta na nuvem vê as contas no topo (saldo,
// situação, gerenciamento dos sinais e Remover) e pode ligar outra.
export type CloudAcc = {
  id: number;
  accountId: string;
  isDemo: boolean | null;
  status: string;
  balance: string | null;
  currency: string | null;
  sig: { active: boolean; riskPct: number; mode: string; trailMode: string; trail: boolean; dailyLossPct: number };
};
type Props = { ib: "ok" | "no" | "error" | null; ibOn: boolean; email: string; code: string; link: string; accounts: CloudAcc[]; free: boolean };

const ICON = ["🤝", "🏦", "🔑", "📋", "📡"];
const MODES = ["tp1", "tp2", "tp3", "split12", "split123", "partial3"];
const TRAILS = ["off", "be2", "full", "half"];
const input = "w-full rounded-lg border bg-brand-bg px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-accent";
const label = "mb-1.5 block text-xs font-semibold text-brand-ink-dim";

function Copy({ text, t }: { text: string; t: (k: string) => string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
      className="rounded-full border border-brand-accent/50 px-3 py-1 text-xs font-semibold text-brand-accent hover:bg-brand-accent/10"
    >
      {ok ? `✓ ${t("copied")}` : t("copy")}
    </button>
  );
}

// gerenciamento dos sinais de uma conta (passo 5 e nas contas já ligadas)
function SignalsForm({ acc, free, onSaved }: { acc: CloudAcc; free: boolean; onSaved?: () => void }) {
  const t = useTranslations("Portal.cloud");
  const router = useRouter();
  const [v, setV] = useState({ active: acc.sig.active, riskPct: String(acc.sig.riskPct), mode: acc.sig.mode, trailMode: acc.sig.trail ? acc.sig.trailMode : "off", dailyLossPct: String(acc.sig.dailyLossPct) });
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const r = await saveClientCloudSignalsAction({ id: acc.id, active: v.active, riskPct: Number(v.riskPct.replace(",", ".")), mode: v.mode, trailMode: v.trailMode, dailyLossPct: Number(v.dailyLossPct.replace(",", ".")) });
      if (!r.ok) setMsg(t(`err.${r.error}`));
      else {
        setMsg(t("saved"));
        onSaved?.();
        router.refresh();
      }
    });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex items-center gap-2 text-sm text-brand-ink sm:col-span-2">
        <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} className="h-4 w-4 accent-[#2ee6a6]" />
        {t("fActive")}
      </label>
      <div>
        <label className={label}>{t("fRisk")}</label>
        <input value={v.riskPct} onChange={(e) => setV({ ...v, riskPct: e.target.value })} inputMode="decimal" className={`${input} border-brand-hairline`} />
      </div>
      <div>
        <label className={label}>{t("fLoss")}</label>
        <input value={v.dailyLossPct} onChange={(e) => setV({ ...v, dailyLossPct: e.target.value })} inputMode="decimal" className={`${input} border-brand-hairline`} />
      </div>
      <div>
        <label className={label}>{t("fMode")}</label>
        <select value={v.mode} onChange={(e) => setV({ ...v, mode: e.target.value })} className={`${input} border-brand-hairline`} disabled={free}>
          {MODES.map((m) => (
            <option key={m} value={m}>
              {t(`modes.${m}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={label}>{t("fTrail")}</label>
        <select value={v.trailMode} onChange={(e) => setV({ ...v, trailMode: e.target.value })} className={`${input} border-brand-hairline`}>
          {TRAILS.map((m) => (
            <option key={m} value={m}>
              {t(`trails.${m}`)}
            </option>
          ))}
        </select>
      </div>
      {free && <p className="text-xs text-amber-200 sm:col-span-2">{t("planNote")}</p>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="button" onClick={save} disabled={pending} className="rounded-full bg-brand-accent px-5 py-2 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-60">
          {pending ? t("saving") : t("save")}
        </button>
        {msg && <span className="text-sm text-brand-ink-dim">{msg}</span>}
      </div>
    </div>
  );
}

export function CloudWizard({ ib, ibOn, email, code, link, accounts, free }: Props) {
  const t = useTranslations("Portal.cloud");
  const router = useRouter();
  const ibOk = ib === "ok";
  const [showWizard, setShowWizard] = useState(accounts.length === 0);
  const [step, setStep] = useState(ibOk ? 1 : 0);
  const [exEmail, setExEmail] = useState(email);
  const [ibMsg, setIbMsg] = useState<string | null>(null);
  const [f, setF] = useState({ gateway: "", apiKey: "", privateKey: "", accountId: "" });
  const [bad, setBad] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [newAcc, setNewAcc] = useState<CloudAcc | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const steps = [ibOk, !!newAcc, !!newAcc, !!newAcc, done];

  const check = () =>
    start(async () => {
      const r = await checkCloudIbAction(exEmail);
      setIbMsg(r.ok ? t("s1ok") : r.error === "notIb" ? t("s1no") : t(`err.${r.error}`));
      if (r.ok) {
        router.refresh();
        setStep(1);
      }
    });
  const connect = () => {
    const miss = [!f.gateway.trim() && "gateway", !/^exnsk-/i.test(f.apiKey.trim()) && "apiKey", f.privateKey.trim().length < 60 && "privateKey", !/^\d{5,20}$/.test(f.accountId.trim()) && "accountId"].filter(Boolean) as string[];
    setBad(miss);
    if (miss.length) {
      setErr(t("err.fields"));
      return;
    }
    start(async () => {
      const r = await connectClientCloudAction({ exEmail, ...f });
      if (!r.ok) {
        setBad(r.fields ?? []);
        setErr(`${t(`err.${r.error}`)}${r.detail ? ` ${r.detail}` : ""}`);
        return;
      }
      setErr(null);
      setNewAcc({ id: 0, accountId: f.accountId.trim(), isDemo: null, status: "ok", balance: null, currency: null, sig: { active: true, riskPct: 1, mode: free ? "tp3" : "split123", trailMode: "be2", trail: true, dailyLossPct: 3 } });
      router.refresh();
      setStep(4);
    });
  };
  // a conta recém-ligada chega com o id de verdade depois do refresh
  const fresh = newAcc ? (accounts.find((a) => a.accountId === newAcc.accountId) ?? null) : null;

  return (
    <div className="flex flex-col gap-6">
      {accounts.length > 0 && (
        <section className="rounded-2xl border border-brand-hairline bg-brand-surface/70 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-brand-ink">☁️ {t("yours")}</h2>
            {!showWizard && (
              <button type="button" onClick={() => { setShowWizard(true); setStep(ibOk ? 1 : 0); setNewAcc(null); setDone(false); }} className="rounded-full border border-brand-accent/50 px-4 py-1.5 text-xs font-semibold text-brand-accent hover:bg-brand-accent/10">
                + {t("add")}
              </button>
            )}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {accounts.map((a) => (
              <div key={a.id} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-mono font-bold text-brand-ink">#{a.accountId}</span>
                  {a.isDemo != null && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${a.isDemo ? "bg-orange-400/15 text-orange-300" : "bg-brand-accent/15 text-brand-accent"}`}>{a.isDemo ? t("demo") : t("real")}</span>}
                  <span className={`text-xs ${a.status === "ok" ? "text-brand-accent" : "text-red-300"}`}>● {a.status === "ok" ? t("statusOk") : t("statusErr")}</span>
                  <span className="ml-auto font-mono text-sm font-bold text-brand-ink">{a.balance ? `${Number(a.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${a.currency ?? ""}` : "-"}</span>
                </div>
                <p className={`mb-3 text-xs font-semibold ${a.sig.active ? "text-brand-accent" : "text-brand-ink-dim"}`}>📡 {a.sig.active ? t("sigOn") : t("sigOff")}</p>
                <SignalsForm acc={a} free={free} />
                <button
                  type="button"
                  onClick={() => {
                    if (!window.confirm(t("removeAsk"))) return;
                    start(async () => {
                      await removeClientCloudAction(a.id);
                      router.refresh();
                    });
                  }}
                  className="mt-3 text-xs font-semibold text-red-300 hover:underline"
                >
                  {t("remove")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {showWizard && (
        <section className="rounded-2xl border border-brand-accent/40 bg-gradient-to-br from-brand-accent/[0.07] via-brand-surface to-brand-surface p-5">
          {done ? (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <p className="text-4xl" aria-hidden>
                🎉
              </p>
              <h2 className="font-display text-2xl font-extrabold text-brand-ink">{t("doneH")}</h2>
              <p className="max-w-xl text-sm text-brand-ink-dim">{t("doneP")}</p>
              <DoneActions />
            </div>
          ) : (
            <>
              <div className={tileGrid(5, 3)}>
                {[1, 2, 3, 4, 5].map((n, i) => (
                  <button key={n} type="button" onClick={() => setStep(i)} className={tileClass(step === i)} aria-current={step === i ? "step" : undefined}>
                    <TileBody icon={steps[i] ? "✅" : ICON[i]} label={`${n}. ${t(`t${n}`)}`} sub={steps[i] ? t("doneTag") : undefined} />
                  </button>
                ))}
              </div>
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-accent">{t("stepOf", { n: step + 1 })}</p>

              {step === 0 && (
                <div className="mt-2 flex flex-col gap-3">
                  <h3 className="font-display text-lg font-bold text-brand-ink">{t("s1h")}</h3>
                  <p className="text-sm text-brand-ink-dim">{t("s1p")}</p>
                  {ibOk ? (
                    <p className="rounded-xl border border-brand-accent/40 bg-brand-accent/10 px-4 py-3 text-sm font-semibold text-brand-accent">✓ {t("s1ok")}</p>
                  ) : (
                    <>
                      {!ibOn && <p className="text-sm text-amber-200">{t("s1off")}</p>}
                      <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-4 text-sm">
                        <p className="text-brand-ink">{t("s1opt1")}</p>
                        <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs text-brand-accent">
                          “{t("s1chat", { code })}” <Copy text={t("s1chat", { code })} t={t} />
                        </p>
                        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-brand-ink-dim">
                          {t("s1code")}: <b className="break-all font-mono text-brand-ink">{code}</b> <Copy text={code} t={t} />
                        </p>
                        <p className="mt-4 text-brand-ink">{t("s1opt2")}</p>
                        <a href={link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg hover:brightness-110">
                          {t("s1link")} ↗
                        </a>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-0 flex-1 sm:max-w-sm">
                          <label className={label}>{t("s1email")}</label>
                          <input value={exEmail} onChange={(e) => setExEmail(e.target.value)} type="email" className={`${input} border-brand-hairline`} translate="no" />
                        </div>
                        <button type="button" onClick={check} disabled={pending} className="rounded-full bg-brand-accent px-5 py-2 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-60">
                          {pending ? t("checking") : t("s1check")}
                        </button>
                      </div>
                      {ibMsg && <p className="text-sm text-brand-ink">{ibMsg}</p>}
                      {ib === "no" && !ibMsg && <p className="text-sm text-amber-200">{t("s1no")}</p>}
                    </>
                  )}
                </div>
              )}

              {(step === 1 || step === 2) && (
                <div className="mt-2 flex flex-col gap-3">
                  <h3 className="font-display text-lg font-bold text-brand-ink">{t(step === 1 ? "s2h" : "s3h")}</h3>
                  <ol className="list-decimal space-y-2 pl-5 text-sm text-brand-ink">
                    {(t.raw(step === 1 ? "s2p" : "s3p") as string[]).map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ol>
                  {step === 2 && <p className="rounded-xl border border-brand-hairline bg-brand-bg/40 px-4 py-3 text-xs text-brand-ink-dim">🔒 {t("s3safe")}</p>}
                </div>
              )}

              {step === 3 && (
                <div className="mt-2 flex flex-col gap-3">
                  <h3 className="font-display text-lg font-bold text-brand-ink">{t("s4h")}</h3>
                  <p className="text-sm text-brand-ink-dim">{t("s4p")}</p>
                  {!ibOk && <p className="text-sm text-amber-200">⚠ {t("err.notIb")}</p>}
                  <div className="grid gap-3 sm:grid-cols-2" translate="no">
                    {(["gateway", "apiKey", "accountId", "privateKey"] as const).map((k) => (
                      <div key={k} className={k === "privateKey" || k === "gateway" ? "sm:col-span-2" : ""}>
                        <label className={label}>{t(k === "gateway" ? "fGateway" : k === "apiKey" ? "fApiKey" : k === "accountId" ? "fAccount" : "fPrivate")}</label>
                        {k === "privateKey" ? (
                          <textarea rows={3} spellCheck={false} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setBad(bad.filter((b) => b !== k)); }} className={`${input} font-mono text-xs ${bad.includes(k) ? "border-red-400" : "border-brand-hairline"}`} />
                        ) : (
                          <input value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setBad(bad.filter((b) => b !== k)); }} inputMode={k === "accountId" ? "numeric" : undefined} className={`${input} font-mono ${bad.includes(k) ? "border-red-400" : "border-brand-hairline"}`} />
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={connect} disabled={pending} className="rounded-full bg-brand-accent px-5 py-2 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-60">
                      {pending ? t("connecting") : t("connect")}
                    </button>
                    {err && <span className="text-sm text-red-300">{err}</span>}
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="mt-2 flex flex-col gap-3">
                  <h3 className="font-display text-lg font-bold text-brand-ink">{t("s5h")}</h3>
                  <p className="text-sm text-brand-ink-dim">{t("s5p")}</p>
                  {fresh ? <SignalsForm acc={{ ...fresh, sig: { ...fresh.sig, active: true } }} free={free} onSaved={() => setDone(true)} /> : <p className="text-sm text-amber-200">⚠ {t("err.notFound")} - {t("t4")}</p>}
                </div>
              )}

              <div className="mt-5 flex flex-wrap justify-between gap-2">
                <button type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink disabled:opacity-40">
                  ← {t("back")}
                </button>
                {step < 3 && (
                  <button type="button" onClick={() => setStep(step + 1)} className="rounded-full border border-brand-accent/60 px-4 py-2 text-xs font-semibold text-brand-accent hover:bg-brand-accent/10">
                    {t("next")} →
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
