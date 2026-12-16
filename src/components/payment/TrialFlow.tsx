"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { PhoneField } from "@/components/ui/PhoneField";
import { CountryField } from "@/components/payment/CountryField";
import { getCountries } from "@/lib/countries";
import { isValidFullName } from "@/lib/names";
import { confirmTrialAction, startTrialAction, type TrialInput } from "@/app/actions/trial";
import { partnerBrokers } from "@/lib/site-config";

// Formulário do teste grátis: 1) dados + conta demo  2) código que chegou no email -> painel.
export function TrialFlow({ ipCountry }: { ipCountry: string | null }) {
  const t = useTranslations("Trial");
  const locale = useLocale();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [phone, setPhone] = useState("");
  const [login, setLogin] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const phoneCountry = useMemo(() => getCountries(locale).find((c) => c.name === country)?.code ?? ipCountry ?? null, [locale, country, ipCountry]);
  const input: TrialInput = { name, email, country, phone, login, locale };
  const field = "w-full rounded-xl border border-brand-hairline bg-brand-bg px-4 py-3 text-sm text-brand-ink outline-none transition focus:border-brand-accent";
  // 2026-12-14 (cliente da Ucrânia e de Israel paravam aqui): o botão ficava APAGADO sem dizer o que faltava (ex.: só o primeiro
  // nome). Agora ele sempre funciona: com algo faltando, marca o campo em vermelho e diz o que corrigir.
  const bad = {
    name: !isValidFullName(name),
    email: !/\S+@\S+\.\S{2,}/.test(email),
    country: !country,
    phone: !phone,
    login: !/^\d{4,12}$/.test(login),
  };
  const [tried, setTried] = useState(false);
  const show = (k: keyof typeof bad) => tried && bad[k];
  const fixMsg = (k: keyof typeof bad) => (show(k) ? <span className="text-[11px] font-semibold text-red-300">⚠ {t(`fix.${k}`)}</span> : null);
  const red = (k: keyof typeof bad) => (show(k) ? " !border-red-400/70" : "");

  const send = () => {
    if (Object.values(bad).some(Boolean)) {
      setTried(true);
      setErr(t("fix.title"));
      return;
    }
    start(async () => {
      setErr(null);
      const r = await startTrialAction(input);
      if (r.ok) setStep(2);
      else setErr(t(`err.${r.error}`));
    });
  };
  const confirm = () =>
    start(async () => {
      setErr(null);
      const r = await confirmTrialAction(input, code);
      if (r.ok) router.push(`/${locale}/account`);
      else setErr(t(`err.${r.error}`));
    });

  return (
    // translate="no": a tradução automática do navegador (russo, hebraico, chinês...) mexe nos textos e quebra o React ao clicar
    <div translate="no" className="notranslate relative overflow-hidden rounded-3xl border border-brand-accent/40 bg-gradient-to-b from-brand-surface-2 to-brand-surface p-5 shadow-[0_0_60px_rgba(51,214,160,0.12)] sm:p-7">
      <div className="mb-5 flex items-center gap-2 text-xs font-semibold">
        {[1, 2].map((n) => (
          <span key={n} className={`flex items-center gap-2 ${step >= n ? "text-brand-accent" : "text-brand-ink-dim"}`}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-full border ${step >= n ? "border-brand-accent bg-brand-accent/15" : "border-brand-hairline"}`}>{n}</span>
            {t(n === 1 ? "step1" : "step2")}
            {n === 1 && <span className="mx-1 h-px w-6 bg-brand-hairline" />}
          </span>
        ))}
      </div>

      {step === 1 ? (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-xs text-brand-ink-dim">
            {t("name")}
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={t("namePh")} className={field + red("name")} />
            {fixMsg("name")}
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-brand-ink-dim">
            {t("emailLabel")}
            <input value={email} onChange={(e) => setEmail(e.target.value.replace(/\s/g, "").toLowerCase())} inputMode="email" autoComplete="email" placeholder="voce@email.com" className={field + red("email")} />
            {fixMsg("email")}
          </label>
          <div className="flex flex-col gap-1.5 text-xs text-brand-ink-dim">
            {t("country")}
            <CountryField value={country} onSave={setCountry} />
            {fixMsg("country")}
          </div>
          <div className="flex flex-col gap-1.5 text-xs text-brand-ink-dim">
            {t("phone")}
            <PhoneField value={phone} onChange={setPhone} defaultCountry={phoneCountry} />
            {fixMsg("phone")}
          </div>
          <label className="flex flex-col gap-1.5 text-xs text-brand-ink-dim">
            {t("login")}
            <input value={login} onChange={(e) => setLogin(e.target.value.replace(/\D/g, "").slice(0, 12))} inputMode="numeric" placeholder="12345678" className={`${field} font-mono${red("login")}`} />
            {fixMsg("login")}
            <span className="text-[11px] leading-snug">{t("loginHint")}</span>
          </label>
          {/* 16/12 (funil das parceiras): conta demo aberta já na corretora parceira */}
          <div className="-mt-1 flex flex-col gap-1.5 text-[11px] text-brand-ink-dim">
            {t("partnerDemo")}
            <span className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {partnerBrokers.map((b) => (
                <a
                  key={b.slug}
                  href={b.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-brand-hairline bg-brand-bg/60 px-2 py-1.5 font-semibold text-brand-ink hover:border-brand-accent/60"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/brokers/${b.slug}.png`} alt="" className="h-3.5 w-auto" />
                  {b.name}
                </a>
              ))}
            </span>
          </div>
          {err && <p className="rounded-xl bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">⚠ {err}</p>}
          <button
            type="button"
            disabled={pending}
            onClick={send}
            className="mt-1 rounded-xl bg-brand-accent px-5 py-3.5 text-sm font-extrabold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] transition hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
          >
            {pending ? t("sending") : t("cta")}
          </button>
          <p className="text-center text-[11px] text-brand-ink-dim">{t("noCard")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-brand-ink">{t("codeSent", { email })}</p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            className={`${field} text-center font-mono text-2xl tracking-[0.5em]`}
            autoFocus
          />
          {err && <p className="rounded-xl bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">⚠ {err}</p>}
          <button
            type="button"
            disabled={code.length !== 6 || pending}
            onClick={confirm}
            className="rounded-xl bg-brand-accent px-5 py-3.5 text-sm font-extrabold text-brand-bg transition hover:brightness-110 disabled:opacity-40"
          >
            {pending ? t("activating") : t("activate")}
          </button>
          <div className="flex justify-between text-xs">
            <button type="button" onClick={() => setStep(1)} className="text-brand-ink-dim hover:text-brand-ink">
              ← {t("back")}
            </button>
            <button type="button" disabled={pending} onClick={send} className="font-semibold text-brand-accent hover:underline">
              {t("resend")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
