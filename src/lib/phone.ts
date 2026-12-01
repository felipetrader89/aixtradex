import { isSupportedCountry, isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

// TELEFONE DO CLIENTE (2026-12-01, pedido do Alesson): obrigatório no cadastro (checkout e "Complete seu cadastro").
// Guardado no formato internacional E.164 (ex.: +5511961234567). A validação usa a tabela do Google (libphonenumber):
// quantidade de dígitos e começo do número certos pro país - nem número a mais, nem a menos.

export function asCountry(code: string | null | undefined): CountryCode | null {
  const c = (code ?? "").toUpperCase();
  return c && isSupportedCountry(c) ? (c as CountryCode) : null;
}

// "+5511961234567" válido → o mesmo, normalizado; qualquer outra coisa → null.
export function normalizePhone(raw: string | null | undefined): string | null {
  const v = String(raw ?? "").replace(/[^\d+]/g, "");
  if (!v.startsWith("+") || v.length < 8 || v.length > 16) return null;
  if (!isValidPhoneNumber(v)) return null;
  return parsePhoneNumberFromString(v)?.number ?? null;
}

// Pra mostrar: "+55 11 96123 4567" e o país do número.
export function displayPhone(e164: string | null | undefined) {
  const p = e164 ? parsePhoneNumberFromString(e164) : undefined;
  return p ? { text: p.formatInternational(), country: p.country ?? null, digits: p.number.replace("+", "") } : null;
}
