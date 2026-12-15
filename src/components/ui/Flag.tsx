import "flag-icons/css/flag-icons.min.css";

// 2026-12-15 (Alesson): bandeira em EMOJI não aparece no Windows - vira as letras ("CA", "GB"). Toda bandeira do site usa este
// componente: imagem SVG do pacote flag-icons (sem internet de terceiros). <Flag code="BR" /> (país ISO-2) ou <Flag ccy="CAD" /> (moeda).
export const CCY_COUNTRY: Record<string, string> = {
  USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", AUD: "au", NZD: "nz", CAD: "ca", CHF: "ch", CNY: "cn", HKD: "hk", SGD: "sg", SEK: "se",
  NOK: "no", DKK: "dk", PLN: "pl", MXN: "mx", ZAR: "za", TRY: "tr", BRL: "br", INR: "in", KRW: "kr", RUB: "ru", HUF: "hu", CZK: "cz",
};

export function Flag({ code, ccy, className = "", title }: { code?: string | null; ccy?: string | null; className?: string; title?: string }) {
  const cc = (ccy ? CCY_COUNTRY[ccy.toUpperCase()] : code?.toLowerCase()) ?? "";
  if (!/^[a-z]{2}$/.test(cc)) {
    return (
      <span className={`inline-block ${className}`} aria-hidden="true" title={title}>
        🌍
      </span>
    );
  }
  return <span className={`fi fi-${cc} inline-block shrink-0 rounded-[2px] shadow-sm ${className}`} role="img" aria-label={title ?? (ccy || code || "")} title={title} />;
}
