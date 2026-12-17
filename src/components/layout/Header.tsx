"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LogoMark } from "@/components/brand/LogoMark";
import {
  IconCalendar,
  IconCandles,
  IconChartUp,
  IconChat,
  IconClock,
  IconGlobe,
  IconLock,
  IconRocket,
  IconShield,
  IconSliders,
  IconSpark,
  IconTarget,
  IconTelegram,
  IconUser,
  IconVerified,
} from "@/components/brand/icons";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { siteConfig } from "@/lib/site-config";
import { ToBody } from "@/components/ui/ToBody";

// MENU DO SITE (refeito em 2026-12-05, pedido do Alesson: "menu bem mais profissional, com ícones, menus e submenus").
// Computador (xl+): itens no topo; Produto, Ferramentas e Sobre abrem um painel com ícone + título + uma linha de cada página.
// Celular/tablet: gaveta em tela cheia com as páginas em grupos e "Minha conta" + Telegram fixos embaixo.
// Textos em Menu.* (pt/en/es). Página nova pública = entra aqui num grupo.

type IconT = ComponentType<{ className?: string }>;
type Item = { key: string; href: string; icon: IconT; external?: boolean };
type Group = { key: string; items: Item[]; cols: 1 | 2 | 3; promo?: { key: string; href: string } };

function IconCalc({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" />
    </svg>
  );
}

function IconBook({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M8 7h8M8 11h6" />
    </svg>
  );
}
function IconNews({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="15" height="16" rx="2" />
      <path d="M18 8h3v10a2 2 0 0 1-2 2M7 8h7M7 12h7M7 16h4" />
    </svg>
  );
}

const GROUPS: Group[] = [
  {
    key: "product",
    cols: 2,
    items: [
      { key: "howItWorks", href: "/how-it-works", icon: IconSliders },
      { key: "signals", href: "/signals", icon: IconTarget },
      { key: "results", href: "/results", icon: IconChartUp },
      { key: "book", href: "/book", icon: IconVerified },
      { key: "roadmap", href: "/roadmap", icon: IconRocket },
      { key: "academy", href: "/academy", icon: IconBook },   // 2026-12-15: Ai X Academy
    ],
    promo: { key: "promoProduct", href: "/trial" },
  },
  {
    key: "tools",
    cols: 3,
    items: [
      { key: "analysis", href: "/tools/ai-analysis", icon: IconSpark },
      { key: "quotes", href: "/tools/quotes", icon: IconCandles },
      { key: "news", href: "/news", icon: IconNews },   // 2026-12-15: Ai X News
      { key: "markets", href: "/markets", icon: IconGlobe },   // 2026-12-15: Ai X Markets
      { key: "calendar", href: "/tools/economic-calendar", icon: IconCalendar },
      { key: "sessions", href: "/tools/market-sessions", icon: IconClock },
      { key: "calculators", href: "/tools/calculators", icon: IconCalc },
    ],
    promo: { key: "promoTools", href: "/tools" },
  },
  {
    key: "company",
    cols: 2,
    items: [
      { key: "about", href: "/about", icon: IconUser },
      { key: "faq", href: "/faq", icon: IconChat },
      { key: "contact", href: "/contact", icon: IconTelegram },
      { key: "risk", href: "/risk", icon: IconShield },
    ],
  },
];
// itens soltos no topo (computador), na ordem: Produto ▾ · Sinais · Resultados · Ferramentas ▾ · Planos · Sobre ▾
const TOP: ({ group: string } | { key: string; href: string })[] = [
  { group: "product" },
  { key: "signals", href: "/signals" },
  { key: "results", href: "/results" },
  { group: "tools" },
  { key: "plans", href: "/trial" },   // 2026-12-14: sem preço no site de fora - "Comece grátis"
  { group: "company" },
];

const isOn = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 12 12" className={`h-3 w-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Tile({ item, onPick, compact = false }: { item: Item; onPick: () => void; compact?: boolean }) {
  const t = useTranslations("Menu");
  const pathname = usePathname();
  const on = isOn(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onPick}
      className={`group flex min-w-0 items-start gap-3 rounded-xl border p-3 transition-colors ${
        on ? "border-brand-accent/50 bg-brand-accent/10" : "border-transparent hover:border-brand-hairline hover:bg-brand-surface-2"
      }`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${on ? "bg-brand-accent text-brand-bg" : "bg-brand-accent/10 text-brand-accent group-hover:bg-brand-accent/20"}`}>
        <Icon className="!h-5 !w-5" />
      </span>
      <span className="min-w-0">
        <span className={`block text-sm font-semibold leading-tight ${on ? "text-brand-accent" : "text-brand-ink group-hover:text-brand-accent"}`}>{t(`${item.key}.t`)}</span>
        {!compact && <span className="mt-0.5 block text-xs leading-snug text-brand-ink-dim">{t(`${item.key}.d`)}</span>}
      </span>
    </Link>
  );
}

// 2026-12-15 (Alesson): na HOME (computador) o menu fica no topo durante a abertura; ao rolar ele se recolhe num botão "☰ Menu"
// flutuante (retângulo de cantos pouco arredondados). Posição (topo/direita/esquerda/fundo) e jeito de abrir (gaveta lateral ou
// painel suspenso) vêm de Admin → Configurações → Aparência (ui.homeMenuPos / ui.homeMenuStyle). As outras páginas não mudam.
export type HomeMenuPrefs = { pos: "top" | "right" | "left" | "bottom"; style: "drawer" | "panel" };

const noSub = () => () => {};
const FLOAT_POS = {
  right: "right-4 top-1/2 -translate-y-1/2",
  left: "left-4 top-1/2 -translate-y-1/2",
  top: "top-4 left-1/2 -translate-x-1/2",
  bottom: "bottom-16 left-1/2 -translate-x-1/2",
};
const FLOAT_HIDDEN = {
  right: "translate-x-[160%]",
  left: "-translate-x-[160%]",
  top: "-translate-y-[220%]",
  bottom: "translate-y-[260%]",
};
const PANEL_POS = {
  right: "right-[8.5rem] top-1/2 -translate-y-1/2",
  left: "left-[8.5rem] top-1/2 -translate-y-1/2",
  top: "top-20 left-1/2 -translate-x-1/2",
  bottom: "bottom-32 left-1/2 -translate-x-1/2",
};

function FloatMenu({ prefs, logoExists, show }: { prefs: HomeMenuPrefs; logoExists: boolean; show: boolean }) {
  const t = useTranslations("Menu");
  const tNav = useTranslations("Nav");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isOpen = open && show;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    // 16/12 (Alesson): com o menu aberto o giro da roda rola SÓ a lista do menu - no fim da lista não passa pra página
    // nem pros cartões da Home (o StackDeck ouve a roda na window; aqui é captura, roda antes e para a propagação)
    const onWheel = (e: WheelEvent) => {
      e.stopPropagation();
      const box = (e.target as Element | null)?.closest?.("[data-menu-scroll]") as HTMLElement | null;
      if (!box) return e.preventDefault();
      const atTop = box.scrollTop <= 0;
      const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
      if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atEnd)) e.preventDefault();
    };
    const SCROLL_KEYS = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"];
    const onScrollKey = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.includes(e.key)) e.stopPropagation();
    };
    window.addEventListener("wheel", onWheel, { capture: true, passive: false });
    window.addEventListener("keydown", onScrollKey, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("keydown", onScrollKey, { capture: true });
    };
  }, [isOpen]);
  // só depois de montar (o ToBody não desenha nada no servidor - senão o React acusa diferença na montagem)
  const mounted = useSyncExternalStore(noSub, () => true, () => false);
  const fromLeft = prefs.pos === "left";
  if (!mounted) return null;
  const items = GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, group: g.key })));
  return (
    <ToBody>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-label={isOpen ? t("close") : t("open")}
        className={`float-menu-btn fixed z-[65] hidden items-center gap-2.5 rounded-md border border-brand-accent/50 bg-brand-bg/90 px-4 py-2.5 text-sm font-bold uppercase tracking-[0.14em] text-brand-ink shadow-[0_0_28px_rgba(51,214,160,0.28)] backdrop-blur transition-all duration-500 hover:border-brand-accent hover:text-brand-accent md:flex ${FLOAT_POS[prefs.pos]} ${
          show ? "opacity-100" : `pointer-events-none opacity-0 ${FLOAT_HIDDEN[prefs.pos]}`
        }`}
      >
        <span className="relative block h-3 w-4" aria-hidden="true">
          <span className={`absolute left-0 h-0.5 w-4 rounded bg-current transition-all duration-200 ${isOpen ? "top-[5px] rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 top-[5px] h-0.5 w-4 rounded bg-current transition-opacity duration-200 ${isOpen ? "opacity-0" : ""}`} />
          <span className={`absolute left-0 h-0.5 w-4 rounded bg-current transition-all duration-200 ${isOpen ? "top-[5px] -rotate-45" : "top-2.5"}`} />
        </span>
        {t("float")}
      </button>
      {isOpen && prefs.style === "drawer" && (
        <div className="fixed inset-0 z-[70] hidden md:block" role="dialog" aria-modal="true" aria-label={t("aria")}>
          <button type="button" className="float-menu-shade absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label={t("close")} />
          <div
            className={`float-menu-drawer absolute inset-y-0 flex w-[min(460px,92vw)] flex-col border-brand-accent/30 bg-brand-bg/[0.98] shadow-[0_0_80px_rgba(0,0,0,0.8)] ${
              fromLeft ? "float-from-left left-0 border-r" : "float-from-right right-0 border-l"
            }`}
          >
            <div className="flex items-center justify-between gap-3 border-b border-brand-hairline px-5 py-3">
              <Link href="/" onClick={() => setOpen(false)} className="flex shrink-0 items-center">
                <LogoMark variant="header" hasLogo={logoExists} />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-md border border-brand-hairline text-xl leading-none text-brand-ink hover:border-brand-accent/60"
                aria-label={t("close")}
              >
                ×
              </button>
            </div>
            <div data-menu-scroll className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4">
              {GROUPS.map((g) => (
                <section key={g.key} className="mb-4">
                  <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-accent">{t(`group.${g.key}`)}</p>
                  <div className="grid grid-cols-1 gap-1 rounded-2xl border border-brand-hairline bg-brand-surface/60 p-1.5">
                    {g.items.map((it) => (
                      <Tile key={it.key} item={it} onPick={() => setOpen(false)} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-brand-hairline px-5 py-3">
              <Link href="/account" className="flex items-center justify-center gap-2 rounded-md border border-brand-hairline px-4 py-3 text-sm font-semibold text-brand-ink hover:border-brand-accent/60">
                <IconLock className="!h-4 !w-4" />
                {tNav("account")}
              </Link>
              <a
                href={siteConfig.telegramBotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-md bg-gradient-to-b from-brand-accent to-brand-accent-dark px-4 py-3 text-sm font-bold text-brand-bg"
              >
                <IconTelegram className="!h-4 !w-4" />
                {tNav("cta")}
              </a>
            </div>
          </div>
        </div>
      )}
      {isOpen && prefs.style === "panel" && (
        <>
          <button type="button" className="fixed inset-0 z-[66] hidden cursor-default md:block" onClick={() => setOpen(false)} aria-label={t("close")} />
          <div
            className={`float-menu-panel fixed z-[67] hidden max-h-[80vh] w-[320px] flex-col overflow-hidden rounded-lg border border-brand-accent/40 bg-brand-surface/95 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85),0_0_40px_rgba(51,214,160,0.15)] backdrop-blur-xl md:flex ${PANEL_POS[prefs.pos]}`}
            role="dialog"
            aria-label={t("aria")}
          >
            <Link href="/" onClick={() => setOpen(false)} className="flex items-center justify-center border-b border-brand-hairline px-4 py-3">
              <LogoMark variant="header" hasLogo={logoExists} />
            </Link>
            <nav data-menu-scroll className="flex-1 overflow-y-auto overscroll-contain p-2" aria-label={t("aria")}>
              {items.map((it, i) => {
                const Icon = it.icon;
                const on = isOn(pathname, it.href);
                const first = i === 0 || items[i - 1].group !== it.group;
                return (
                  <div key={it.key}>
                    {first && <p className="px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-brand-accent">{t(`group.${it.group}`)}</p>}
                    <Link
                      href={it.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-3 rounded-md px-2 py-2 text-sm font-medium transition-colors ${on ? "bg-brand-accent/15 text-brand-accent" : "text-brand-ink hover:bg-brand-surface-2 hover:text-brand-accent"}`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-accent/10 text-brand-accent">
                        <Icon className="!h-4 !w-4" />
                      </span>
                      {t(`${it.key}.t`)}
                    </Link>
                  </div>
                );
              })}
            </nav>
            <div className="grid grid-cols-2 gap-2 border-t border-brand-hairline p-2">
              <Link href="/account" onClick={() => setOpen(false)} className="flex items-center justify-center gap-1.5 rounded-md border border-brand-hairline px-2 py-2 text-xs font-semibold text-brand-ink hover:border-brand-accent/60">
                <IconLock className="!h-3.5 !w-3.5" />
                {tNav("account")}
              </Link>
              <a href={siteConfig.telegramBotUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 rounded-md bg-brand-accent px-2 py-2 text-xs font-bold text-brand-bg">
                <IconTelegram className="!h-3.5 !w-3.5" />
                {tNav("cta")}
              </a>
            </div>
          </div>
        </>
      )}
    </ToBody>
  );
}

export function Header({ logoExists, homeMenu }: { logoExists: boolean; homeMenu?: HomeMenuPrefs }) {
  const t = useTranslations("Menu");
  const tNav = useTranslations("Nav");
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  // 2026-12-15: Home no computador - menu fixo por cima da abertura; rolou quase meia tela = recolhe no botão "Menu" flutuante
  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const check = () => setScrolled(wide.matches && window.scrollY > window.innerHeight * 0.45);
    check();
    window.addEventListener("scroll", check, { passive: true });
    wide.addEventListener("change", check);
    return () => {
      window.removeEventListener("scroll", check);
      wide.removeEventListener("change", check);
    };
  }, []);
  const collapsed = isHome && scrolled;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const closeTimer = useRef<number | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  // fecha tudo ao trocar de página
  useEffect(() => {
    setDrawer(false);
    setOpenKey(null);
  }, [pathname]);
  // Esc fecha; clique fora fecha o painel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenKey(null);
        setDrawer(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenKey(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, []);
  // gaveta aberta = a página de trás não rola
  useEffect(() => {
    document.documentElement.style.overflow = drawer ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [drawer]);

  const enter = (k: string) => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setOpenKey(k);
  };
  const leave = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpenKey(null), 160);
  };
  const groupOn = (g: Group) => g.items.some((i) => isOn(pathname, i.href)) || (g.promo ? isOn(pathname, g.promo.href) : false);
  const pill = (on: boolean, open = false) =>
    `nav-pill flex items-center gap-1.5 whitespace-nowrap text-sm font-medium ${on ? "nav-pill-active" : "text-brand-ink-dim"} ${open ? "!text-brand-accent" : ""}`;

  return (
    <header
      className={`sticky top-0 z-50 border-b border-brand-hairline bg-brand-bg/90 backdrop-blur transition-[transform,opacity] duration-500 ${
        isHome ? `home-header md:fixed md:inset-x-0 ${collapsed ? "md:pointer-events-none md:-translate-y-full md:opacity-0" : ""}` : ""
      }`}
    >
      {isHome && <FloatMenu prefs={homeMenu ?? { pos: "right", style: "drawer" }} logoExists={logoExists} show={collapsed} />}
      <div className="mx-auto flex max-w-6xl items-stretch justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center py-1 xl:pb-[6px] xl:pt-[2px]">
          <LogoMark variant="header" hasLogo={logoExists} />
        </Link>

        {/* ===== COMPUTADOR ===== */}
        <nav ref={navRef} className="relative hidden items-stretch gap-0.5 xl:flex" aria-label={t("aria")}>
          {TOP.map((x) => {
            if ("key" in x)
              return (
                <Link key={x.key} href={x.href} className={pill(isOn(pathname, x.href))}>
                  {t(`top.${x.key}`)}
                </Link>
              );
            const g = GROUPS.find((gg) => gg.key === x.group)!;
            const open = openKey === g.key;
            return (
              <div key={g.key} className="relative flex items-stretch" onMouseEnter={() => enter(g.key)} onMouseLeave={leave}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-haspopup="true"
                  onClick={() => setOpenKey(open ? null : g.key)}
                  className={pill(groupOn(g), open)}
                >
                  {t(`top.${g.key}`)}
                  <Chevron open={open} />
                </button>
                <div
                  className={`absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2 transition-all duration-200 ${
                    open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"
                  }`}
                >
                  <div
                    className={`menu-panel overflow-hidden rounded-2xl border border-brand-hairline bg-brand-surface/95 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] backdrop-blur-xl ${
                      g.cols === 3 ? "w-[760px]" : g.cols === 2 ? "w-[560px]" : "w-[300px]"
                    }`}
                  >
                    <p className="px-5 pt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-accent">{t(`group.${g.key}`)}</p>
                    <div className={`grid gap-1 p-3 ${g.cols === 3 ? "grid-cols-3" : g.cols === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
                      {g.items.map((it) => (
                        <Tile key={it.key} item={it} onPick={() => setOpenKey(null)} />
                      ))}
                    </div>
                    {g.promo && (
                      <Link
                        href={g.promo.href}
                        onClick={() => setOpenKey(null)}
                        className="flex items-center justify-between gap-3 border-t border-brand-hairline bg-brand-accent/5 px-5 py-3 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-accent/10 hover:text-brand-accent"
                      >
                        <span>{t(`${g.promo.key}`)}</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 py-4 xl:flex">
          <Suspense fallback={<div className="h-6 w-14" />}>
            <LanguageSwitcher />
          </Suspense>
          <Link
            href="/account"
            className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-brand-hairline px-3 py-2 text-sm font-medium text-brand-ink transition-colors hover:border-brand-accent/60 hover:text-brand-accent"
          >
            <IconLock className="!h-4 !w-4" />
            {tNav("account")}
          </Link>
          <a
            href={siteConfig.telegramBotUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={tNav("cta")}
            title={tNav("cta")}
            className="cta-neon flex items-center whitespace-nowrap rounded-full bg-brand-surface p-2.5 text-brand-ink hover:text-brand-accent"
          >
            {/* 16/12: só o ícone no computador - com o texto o topo não cabia na largura da página (PT/ES) */}
            <IconTelegram className="!h-5 !w-5" />
          </a>
        </div>

        {/* ===== CELULAR / TABLET ===== */}
        <div className="flex items-center gap-3 py-4 xl:hidden">
          <Suspense fallback={<div className="h-6 w-14" />}>
            <LanguageSwitcher />
          </Suspense>
          <button
            type="button"
            onClick={() => setDrawer((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-hairline text-brand-ink transition-colors hover:border-brand-accent/60"
            aria-label={drawer ? t("close") : t("open")}
            aria-expanded={drawer}
          >
            <span className="relative block h-3.5 w-5" aria-hidden="true">
              <span className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all duration-200 ${drawer ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute left-0 top-1.5 h-0.5 w-5 rounded bg-current transition-opacity duration-200 ${drawer ? "opacity-0" : ""}`} />
              <span className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all duration-200 ${drawer ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
      </div>

      {drawer && (
        // gaveta vai pro <body>: o desfoque do topo prenderia o "fixed" dentro da faixa do cabeçalho
        <ToBody>
        <div className="menu-drawer fixed inset-0 z-[70] flex flex-col bg-brand-bg/[0.98] backdrop-blur-xl xl:hidden" role="dialog" aria-modal="true" aria-label={t("aria")}>
          <div className="flex items-center justify-between gap-3 border-b border-brand-hairline px-4 py-2 sm:px-6">
            <Link href="/" onClick={() => setDrawer(false)} className="flex shrink-0 items-center">
              <LogoMark variant="header" hasLogo={logoExists} />
            </Link>
            <button
              type="button"
              onClick={() => setDrawer(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-hairline text-xl leading-none text-brand-ink hover:border-brand-accent/60"
              aria-label={t("close")}
            >
              ×
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-6 pt-4 sm:px-6">
            <Link
              href="/trial"
              className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-brand-accent/50 bg-gradient-to-r from-brand-accent/15 to-brand-surface px-4 py-3"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-accent text-brand-bg">
                  <IconVerified className="!h-5 !w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-brand-ink">{t("plans.t")}</span>
                  <span className="block text-xs text-brand-ink-dim">{t("plans.d")}</span>
                </span>
              </span>
              <span className="text-brand-accent" aria-hidden="true">
                →
              </span>
            </Link>
            {GROUPS.map((g) => (
              <section key={g.key} className="mb-4">
                <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-accent">{t(`group.${g.key}`)}</p>
                <div className="grid grid-cols-1 gap-1 rounded-2xl border border-brand-hairline bg-brand-surface/60 p-1.5 sm:grid-cols-2">
                  {g.items.map((it) => (
                    <Tile key={it.key} item={it} onPick={() => setDrawer(false)} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-brand-hairline bg-brand-bg px-4 py-3 sm:px-6" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
            <Link href="/account" className="flex items-center justify-center gap-2 rounded-full border border-brand-hairline px-4 py-3 text-sm font-semibold text-brand-ink">
              <IconLock className="!h-4 !w-4" />
              {tNav("account")}
            </Link>
            <a
              href={siteConfig.telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-brand-accent to-brand-accent-dark px-4 py-3 text-sm font-bold text-brand-bg"
            >
              <IconTelegram className="!h-4 !w-4" />
              {tNav("cta")}
            </a>
          </div>
        </div>
        </ToBody>
      )}
    </header>
  );
}
