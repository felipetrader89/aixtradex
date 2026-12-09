"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";

// RELÓGIOS DO PAINEL (2026-12-06, pedido do Alesson).
// useNow(1 s) + fmtLeft = "2d 03:12:45" / "03:12:45".
export function useNow(ms = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
export function fmtLeft(ms: number, dayLabel = "d") {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const hms = [h, m, sec].map((x) => String(x).padStart(2, "0")).join(":");
  return d > 0 ? `${d}${dayLabel} ${hms}` : hms;
}

// Abertura do forex: domingo 22h UTC no inverno dos EUA, 21h UTC no horário de verão (2º domingo de março ao 1º de novembro).
function usDst(t: number) {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1));
    return Date.UTC(y, month, 1 + ((7 - first.getUTCDay()) % 7) + (n - 1) * 7, 7);
  };
  return t >= nthSunday(2, 2) && t < nthSunday(10, 1);
}
export function forexState(now: number) {
  const d = new Date(now);
  const wd = d.getUTCDay();
  const openH = usDst(now) ? 21 : 22;
  const closeH = usDst(now) ? 20 : 21;
  const sunday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd, openH);
  const nextOpen = now < sunday ? sunday : sunday + 7 * 86_400_000;
  const friday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd + 5, closeH);
  const open = !(wd === 6 || (wd === 5 && now >= friday) || (wd === 0 && now < sunday));
  return { open, nextOpen, closesAt: friday };
}

// Pílula no topo do painel: seu horário + forex aberto/fechado e quanto falta pra abrir.
// 2026-12-09 (Alesson): retângulo com cantos pouco arredondados. Na Dashboard o relógio vai pra mesma linha do aviso de vagas
// (a página desenha <MarketClock inline />); o do topo do painel some só lá.
// 2026-12-09 (Alesson): o relógio fica numa faixa fina logo abaixo do seletor de conta (bar), no celular e no computador;
// nas páginas (inline/padrão) ele só aparece quando o topo não tem o seletor de conta.
export function MarketClock({ inline = false, bar = false, hideMobile = false }: { inline?: boolean; bar?: boolean; hideMobile?: boolean }) {
  const t = useTranslations("Portal.clock");
  const locale = useLocale();
  const now = useNow(1000);
  const pathname = usePathname() ?? "";
  if (!inline && !bar && /\/account\/?$/.test(pathname)) return null;
  const hm = hideMobile ? "hidden lg:flex" : "flex";
  if (now == null) return <div className={bar ? "mt-1.5 h-[26px]" : inline ? `h-8 w-40 ${hideMobile ? "hidden lg:block" : ""}` : `mb-3 h-8 ${hideMobile ? "hidden lg:block" : ""}`} />;
  const st = forexState(now);
  const local = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
  const status = st.open ? (
    <span className="flex items-center gap-1.5 font-semibold text-brand-accent">
      <span className="live-dot" aria-hidden /> {t("open")}
    </span>
  ) : (
    <span className="font-semibold text-amber-200">
      {t("opensIn")} <span className="font-mono">{fmtLeft(st.nextOpen - now)}</span>
    </span>
  );
  const tone = st.open ? "border-brand-accent/40 bg-brand-accent/5" : "border-amber-400/40 bg-amber-400/5";
  if (bar)
    return (
      <div className={`mt-1.5 flex items-center justify-between gap-3 rounded-md border px-3 py-1 text-[11px] ${tone}`}>
        <span className="shrink-0 font-mono font-bold text-brand-ink">🕒 {local}</span>
        {/* sem overflow aqui: o brilho da bolinha (live-ping) passa da borda dela e era cortado */}
        <span className="flex min-w-0 items-center gap-1.5 pl-2">
          {status}
          {!st.open && <span className="truncate text-brand-ink-dim">· {t("crypto")}</span>}
        </span>
      </div>
    );
  return (
    <div className={inline ? hm : `mb-3 justify-end ${hm}`}>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3.5 py-1.5 text-xs ${tone}`}>
        <span className="font-mono font-bold text-brand-ink">🕒 {local}</span>
        <span className="h-3 w-px bg-brand-hairline" />
        {status}
        {!st.open && <span className="text-brand-ink-dim">· {t("crypto")}</span>}
      </div>
    </div>
  );
}

// Licença mensal vencendo (7 dias ou menos): contagem até o vencimento + Renovar.
export function ExpiryBanner({ endsAt, href }: { endsAt: string; href: string }) {
  const t = useTranslations("Portal.clock");
  const now = useNow(1000);
  if (now == null) return null;
  const left = new Date(endsAt).getTime() - now;
  if (left <= 0 || left > 7 * 86_400_000) return null;
  const urgent = left < 48 * 3_600_000;
  return (
    <section className={`mb-5 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${urgent ? "border-red-400/50 bg-red-500/10" : "border-amber-400/50 bg-amber-400/10"}`}>
      <div>
        <p className="font-display text-base font-extrabold text-brand-ink">
          ⏳ {t("monthlyTitle")} <span className={`font-mono ${urgent ? "text-red-300" : "text-amber-200"}`}>{fmtLeft(left)}</span>
        </p>
        <p className="mt-0.5 text-xs text-brand-ink-dim">{t("monthlyBody")}</p>
      </div>
      <NextLink href={href} className="shrink-0 rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-extrabold text-brand-bg hover:brightness-110">
        {t("renew")}
      </NextLink>
    </section>
  );
}
