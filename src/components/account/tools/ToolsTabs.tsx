import NextLink from "next/link";
import { getTranslations } from "next-intl/server";

// Abas da Mesa Pro (painel do cliente). Server component: cada aba é uma página.
export const TOOL_TABS = [
  { key: "market", path: "" },
  { key: "calculators", path: "/calculators" },
  { key: "sessions", path: "/sessions" },
  { key: "calendar", path: "/calendar" },
  { key: "news", path: "/news" },
] as const;
export type ToolTab = (typeof TOOL_TABS)[number]["key"];

export async function ToolsTabs({ locale, active }: { locale: string; active: ToolTab }) {
  const t = await getTranslations("Portal.tools.tabs");
  return (
    <nav className="-mt-2 mb-6 flex gap-2 overflow-x-auto pb-1" aria-label={t("label")}>
      {TOOL_TABS.map((x) => (
        <NextLink
          key={x.key}
          href={`/${locale}/account/tools${x.path}`}
          aria-current={x.key === active ? "page" : undefined}
          className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
            x.key === active ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"
          }`}
        >
          {t(x.key)}
        </NextLink>
      ))}
    </nav>
  );
}
