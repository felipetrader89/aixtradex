import NextLink from "next/link";
import { getTranslations } from "next-intl/server";

// Abas da Mesa Pro (painel do cliente). Server component: cada aba é uma página.
// Celular: quadrados com ícone + nome, todos à vista (rolar de lado escondia abas). Computador: pílulas numa linha.
export const TOOL_TABS = [
  { key: "market", path: "" },
  { key: "calculators", path: "/calculators" },
  { key: "sessions", path: "/sessions" },
  { key: "calendar", path: "/calendar" },
  { key: "news", path: "/news" },
] as const;
export type ToolTab = (typeof TOOL_TABS)[number]["key"];

const ICON: Record<ToolTab, React.ReactNode> = {
  market: <path d="M7 3v4M7 17v4M5 7h4v10H5V7Zm12-4v6M17 15v6M15 9h4v6h-4V9Z" />,
  calculators: <path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 3h8v3H8V6Zm0 7h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" />,
  sessions: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2" />,
  calendar: <path d="M4 6h16v14H4V6Zm0 4h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2" />,
  news: <path d="M4 5h13v14H6a2 2 0 0 1-2-2V5Zm13 4h3v8a2 2 0 0 1-2 2M7 9h7M7 12h7M7 15h4" />,
};

function Icon({ k, className }: { k: ToolTab; className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ICON[k]}
    </svg>
  );
}

export async function ToolsTabs({ locale, active }: { locale: string; active: ToolTab }) {
  const t = await getTranslations("Portal.tools.tabs");
  const href = (path: string) => `/${locale}/account/tools${path}`;
  return (
    <>
      <nav className="-mt-2 mb-5 grid grid-cols-5 gap-1.5 lg:hidden" aria-label={t("label")}>
        {TOOL_TABS.map((x) => {
          const on = x.key === active;
          return (
            <NextLink
              key={x.key}
              href={href(x.path)}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-[3.6rem] flex-col items-center justify-center gap-1 rounded-xl border px-0.5 py-2 text-center text-[10.5px] leading-tight transition-colors ${
                on ? "border-brand-accent/60 bg-brand-accent/15 font-semibold text-brand-accent" : "border-brand-hairline bg-brand-surface/70 text-brand-ink-dim"
              }`}
            >
              <Icon k={x.key} className="h-5 w-5" />
              <span className="max-w-full break-words">{t(x.key)}</span>
            </NextLink>
          );
        })}
      </nav>
      <nav className="-mt-2 mb-6 hidden flex-wrap gap-2 lg:flex" aria-label={t("label")}>
        {TOOL_TABS.map((x) => (
          <NextLink
            key={x.key}
            href={href(x.path)}
            aria-current={x.key === active ? "page" : undefined}
            className={`flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
              x.key === active ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"
            }`}
          >
            <Icon k={x.key} className="h-4 w-4" />
            {t(x.key)}
          </NextLink>
        ))}
      </nav>
    </>
  );
}
