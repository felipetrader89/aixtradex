"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AsYouType,
  getCountryCallingCode,
  getExampleNumber,
  isValidPhoneNumber,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
  type CountryCode,
} from "libphonenumber-js/max";
import examples from "libphonenumber-js/mobile/examples";
import { getCountries, normalizeSearch } from "@/lib/countries";
import { asCountry } from "@/lib/phone";

// Campo de telefone com bandeira (2026-12-01): o país vem sugerido (país do cadastro ou do acesso), o código (+55) já fica
// na frente, o número é formatado enquanto digita no padrão do país e não aceita dígito a mais. Devolve o número em E.164
// (+5511961234567) só quando ele é válido pro país; senão devolve "".
const flagUrl = (code: string) => `https://flagcdn.com/${code.toLowerCase()}.svg`;

export function PhoneField({
  value,
  onChange,
  defaultCountry,
  id,
}: {
  value: string;
  onChange: (e164: string) => void;
  defaultCountry?: string | null;
  id?: string;
}) {
  const t = useTranslations("Phone");
  const locale = useLocale();
  const initial = value ? parsePhoneNumberFromString(value) : undefined;
  const [country, setCountry] = useState<CountryCode>((initial?.country as CountryCode) ?? asCountry(defaultCountry) ?? "US");
  const [digits, setDigits] = useState(initial ? String(initial.nationalNumber) : "");
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const userPicked = useRef(Boolean(initial));

  // país do cadastro mudou e o cliente ainda não escolheu outro aqui: acompanha
  useEffect(() => {
    const c = asCountry(defaultCountry);
    if (c && !userPicked.current && c !== country) {
      setCountry(c);
      setDigits("");
    }
  }, [defaultCountry, country]);

  const valid = digits.length > 0 && isValidPhoneNumber(digits, country);
  const e164 = valid ? (parsePhoneNumberFromString(digits, country)?.number ?? "") : "";
  useEffect(() => {
    if (e164 !== value) onChange(e164);
  }, [e164, value, onChange]);

  const display = useMemo(() => (digits ? new AsYouType(country).input(digits) : ""), [digits, country]);
  const example = useMemo(() => getExampleNumber(country, examples)?.formatNational() ?? "", [country]);
  const dial = `+${getCountryCallingCode(country)}`;

  const countries = useMemo(() => getCountries(locale).filter((c) => asCountry(c.code)), [locale]);
  const matches = useMemo(() => {
    const q = normalizeSearch(query).replace(/^\+/, "");
    if (!q) return countries;
    return countries.filter(
      (c) => normalizeSearch(c.name).includes(q) || c.code.toLowerCase() === q || String(getCountryCallingCode(c.code as CountryCode)).startsWith(q)
    );
  }, [countries, query]);

  function type(raw: string) {
    // colou com "+código": troca o país pelo do número
    if (raw.trim().startsWith("+")) {
      const p = parsePhoneNumberFromString(raw.replace(/[^\d+]/g, ""));
      if (p?.country) {
        userPicked.current = true;
        setCountry(p.country);
        setDigits(String(p.nationalNumber));
        return;
      }
    }
    let next = raw.replace(/\D/g, "");
    // apagou só um caractere de formatação ("(", "-", espaço): apaga o último dígito
    if (next === digits && raw.length < display.length) next = next.slice(0, -1);
    if (next && validatePhoneNumberLength(next, country) === "TOO_LONG") return; // nem um dígito a mais
    setDigits(next.slice(0, 17));
  }

  function choose(code: CountryCode) {
    userPicked.current = true;
    setCountry(code);
    setDigits("");
    setOpen(false);
    setQuery("");
  }

  const bad = touched && digits.length > 0 && !valid;
  const name = countries.find((c) => c.code === country)?.name ?? country;

  return (
    <div className="relative">
      <div
        className={`flex items-stretch overflow-hidden rounded-xl border-2 bg-brand-bg transition-colors ${
          bad ? "border-red-400/70" : valid ? "border-brand-accent/60" : "border-brand-hairline focus-within:border-brand-accent"
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t("chooseCountry", { country: name })}
          aria-expanded={open}
          className="flex shrink-0 items-center gap-1.5 border-r border-brand-hairline px-3 text-sm text-brand-ink hover:bg-brand-accent/10"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flagUrl(country)} alt="" width={22} height={16} className="h-4 w-[22px] rounded-[3px] object-cover" />
          <span className="font-mono font-semibold">{dial}</span>
          <span className="text-[10px] text-brand-ink-dim">▾</span>
        </button>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={display}
          placeholder={example}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={bad}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 font-mono text-base text-brand-ink outline-none placeholder:text-brand-ink-dim/50"
        />
        {valid && <span className="flex items-center pr-3 text-brand-accent" aria-hidden>✓</span>}
      </div>
      <p className={`mt-1.5 text-xs ${bad ? "text-red-300" : "text-brand-ink-dim"}`}>
        {bad ? t("invalid", { example: `${dial} ${example}` }) : t("hint", { country: name })}
      </p>

      {open && (
        <div className="absolute left-0 right-0 top-[3.4rem] z-30 overflow-hidden rounded-xl border-2 border-brand-accent bg-brand-bg shadow-2xl">
          <input
            autoFocus
            autoComplete="off"
            value={query}
            placeholder={t("search")}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "Enter" && matches[0]) {
                e.preventDefault();
                choose(matches[0].code as CountryCode);
              }
            }}
            className="w-full border-b border-brand-hairline bg-transparent px-4 py-2.5 text-base text-brand-ink outline-none placeholder:text-brand-ink-dim/60"
          />
          <ul className="max-h-64 overflow-y-auto">
            {matches.length === 0 && <li className="px-4 py-3 text-sm text-brand-ink-dim">{t("none")}</li>}
            {matches.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(c.code as CountryCode)}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-brand-accent/10 ${c.code === country ? "font-semibold text-brand-accent" : "text-brand-ink"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={flagUrl(c.code)} alt="" width={22} height={16} loading="lazy" className="h-4 w-[22px] shrink-0 rounded-[3px] object-cover" />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="font-mono text-xs text-brand-ink-dim">+{getCountryCallingCode(c.code as CountryCode)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
