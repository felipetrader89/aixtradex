"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveProfileAction } from "@/app/actions/profile";
import { logoutAction } from "@/app/actions/auth";
import { CountryField } from "@/components/payment/CountryField";
import { PhoneField } from "@/components/ui/PhoneField";
import { getCountries } from "@/lib/countries";
import { cleanName, isValidFullName } from "@/lib/names";

// "Complete seu cadastro" (2026-11-30): aparece no lugar do painel enquanto faltar nome e sobrenome válidos ou o país.
export function ProfileGate({
  locale,
  email,
  initialName,
  initialCountry,
  initialPhone,
  ipCountry,
  brand,
}: {
  locale: string;
  email: string;
  initialName: string;
  initialCountry: string;
  initialPhone: string;
  ipCountry: string | null;
  brand: React.ReactNode;
}) {
  const t = useTranslations("Portal.profile");
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [country, setCountry] = useState(initialCountry);
  const [phone, setPhone] = useState(initialPhone);
  const phoneCountry = useMemo(() => getCountries(locale).find((c) => c.name === country)?.code ?? ipCountry, [locale, country, ipCountry]);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const nameOk = isValidFullName(name);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!nameOk) return setError(t("nameInvalid"));
    if (!country) return setError(t("countryMissing"));
    if (!phone) return setError(t("phoneInvalid"));
    setError(null);
    start(async () => {
      const r = await saveProfileAction(cleanName(name), country, phone).catch(() => null);
      if (r?.ok) router.refresh();
      else setError(r?.error === "name" ? t("nameInvalid") : r?.error === "country" ? t("countryMissing") : r?.error === "phone" ? t("phoneInvalid") : t("error"));
    });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-bg px-4 py-10">
      <div translate="no" className="notranslate w-full max-w-md">
        <div className="mb-6 flex justify-center">{brand}</div>
        <form onSubmit={submit} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-6 shadow-2xl backdrop-blur-sm">
          <h1 className="text-center font-display text-2xl font-extrabold text-chrome">{t("title")}</h1>
          <p className="mt-2 text-center text-sm text-brand-ink-dim">{t("intro")}</p>
          <p className="mt-1 truncate text-center text-xs text-brand-ink-dim" title={email}>
            {email}
          </p>

          <label className="mt-6 block text-xs font-semibold uppercase tracking-wide text-brand-accent" htmlFor="pf-name">
            {t("nameLabel")}
          </label>
          <input
            id="pf-name"
            autoFocus
            autoComplete="name"
            maxLength={80}
            value={name}
            placeholder={t("namePlaceholder")}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && !nameOk}
            className={`mt-2 w-full rounded-xl border-2 bg-brand-bg px-4 py-3 text-base text-brand-ink outline-none transition-colors placeholder:text-brand-ink-dim/60 ${
              touched && !nameOk ? "border-red-400/70" : nameOk ? "border-brand-accent/60" : "border-brand-hairline focus:border-brand-accent"
            }`}
          />
          <p className={`mt-1.5 text-xs ${touched && !nameOk ? "text-red-300" : "text-brand-ink-dim"}`}>{touched && !nameOk ? t("nameInvalid") : t("nameHint")}</p>

          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("countryLabel")}</p>
          <CountryField value={country} onSave={setCountry} />

          <label className="mb-2 mt-5 block text-xs font-semibold uppercase tracking-wide text-brand-accent" htmlFor="pf-phone">
            {t("phoneLabel")}
          </label>
          <PhoneField id="pf-phone" value={phone} onChange={setPhone} defaultCountry={phoneCountry} />

          {error && <p className="mt-4 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="mt-6 w-full rounded-xl bg-brand-accent px-4 py-3 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.35)] transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? t("saving") : t("save")}
          </button>
          <p className="mt-4 text-center text-xs text-brand-ink-dim">{t("why")}</p>
        </form>
        <form action={logoutAction} className="mt-4 text-center">
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="text-xs text-brand-ink-dim hover:text-red-300">
            {t("logout")}
          </button>
        </form>
      </div>
    </main>
  );
}
