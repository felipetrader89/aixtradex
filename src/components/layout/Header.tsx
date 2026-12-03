"use client";

import { Suspense, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LogoMark } from "@/components/brand/LogoMark";
import { IconTelegram } from "@/components/brand/icons";
import { Button } from "@/components/ui/Button";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { siteConfig } from "@/lib/site-config";

export function Header({ logoExists }: { logoExists: boolean }) {
  const t = useTranslations("Nav");
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const links = [
    { href: "/", label: t("home") },
    { href: "/how-it-works", label: t("howItWorks") },
    { href: "/signals", label: t("signals") },
    { href: "/results", label: t("results") },
    { href: "/products", label: t("products") },
    { href: "/about", label: t("about") },
    { href: "/faq", label: t("faq") },
    { href: "/tools", label: t("tools") },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-brand-hairline bg-brand-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-stretch justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center py-1 xl:pt-[2px] xl:pb-[6px]"
          onClick={() => setOpen(false)}
        >
          <LogoMark variant="header" hasLogo={logoExists} />
        </Link>

        {/* 2026-12-03: no computador o logo já leva pro início - "Início" sai daqui pra caber o "Sinais" (no celular continua) */}
        <nav className="hidden items-stretch gap-1 xl:flex">
          {links.filter((link) => link.href !== "/").map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-pill whitespace-nowrap text-sm font-medium text-brand-ink-dim ${
                (link.href === "/" ? pathname === "/" : pathname.startsWith(link.href)) ? "nav-pill-active" : ""
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 py-4 xl:flex">
          <Suspense fallback={<div className="h-6 w-14" />}>
            <LanguageSwitcher />
          </Suspense>
          <Link href="/account" className="whitespace-nowrap text-sm font-medium text-brand-ink-dim transition-colors hover:text-brand-accent">
            {t("account")}
          </Link>
          <Button href={siteConfig.telegramDmUrl} variant="neon" className="!px-4 !py-2 text-sm">
            <IconTelegram className="!h-5 !w-5" />
            {t("cta")}
          </Button>
        </div>

        <div className="flex items-center gap-4 py-4 xl:hidden">
          <Suspense fallback={<div className="h-6 w-14" />}>
            <LanguageSwitcher />
          </Suspense>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="-m-2 flex flex-col gap-1.5 p-2"
            aria-label="Menu"
            aria-expanded={open}
          >
            <span className="h-0.5 w-6 bg-brand-ink" />
            <span className="h-0.5 w-6 bg-brand-ink" />
            <span className="h-0.5 w-6 bg-brand-ink" />
          </button>
        </div>
      </div>

      {open && (
        <div className="flex flex-col gap-4 border-t border-brand-hairline px-6 py-6 xl:hidden">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={`nav-pill w-fit text-sm font-medium text-brand-ink-dim ${
                (link.href === "/" ? pathname === "/" : pathname.startsWith(link.href)) ? "nav-pill-active" : ""
              }`}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/account"
            onClick={() => setOpen(false)}
            className="nav-pill w-fit text-sm font-medium text-brand-accent"
          >
            {t("account")}
          </Link>
          <Button href={siteConfig.telegramDmUrl} variant="neon">
            <IconTelegram className="!h-4 !w-4" />
            {t("cta")}
          </Button>
        </div>
      )}
    </header>
  );
}
