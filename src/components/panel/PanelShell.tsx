"use client";

import { useEffect, useRef, useState, useSyncExternalStore, Fragment } from "react";
import Link from "next/link";
import { TableSorter } from "@/components/ui/TableSorter";
import { usePathname } from "next/navigation";
import {
  MENU_COOKIE,
  MOBILE_MENU_COOKIE,
  WIDTH_COOKIE,
  type MenuPosition,
  type MenuStyle,
  type MobileMenu,
  type PanelWidth,
} from "@/lib/panel";

// Estrutura comum dos painéis (cliente e admin): menu na esquerda, na direita ou no topo - cada pessoa escolhe,
// e a escolha fica num cookie (o servidor já desenha certo, sem piscar). No celular o menu fica sempre no topo.

// Computador (lg) ou celular. Os botões fixos (sininho) só existem num lugar por vez: antes eram montados no topo do celular E no do
// computador ao mesmo tempo (um escondido pelo CSS), e os dois tocavam som, mostravam o aviso e mandavam notificação (2026-11-29).
const WIDE = "(min-width: 1024px)";
const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

const ICONS: Record<string, React.ReactNode> = {
  dashboard: (
    <path d="M4 13h6V4H4v9Zm10 7h6V11h-6v9ZM4 20h6v-4H4v4Zm10-16v4h6V4h-6Z" />
  ),
  profile: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" />,
  // 2026-12-11: Ai X Cortex (cérebro)
  brain: (
    <path d="M9.5 3a3 3 0 0 0-3 3v.2A3 3 0 0 0 4 9.2a3 3 0 0 0 .6 4.8A3 3 0 0 0 7.5 18 3 3 0 0 0 12 19.5V4.5A2.5 2.5 0 0 0 9.5 3Zm5 0a3 3 0 0 1 3 3v.2a3 3 0 0 1 2.5 3 3 3 0 0 1-.6 4.8A3 3 0 0 1 16.5 18 3 3 0 0 1 12 19.5M12 8h-2m2 4h-3m3 4h-2m2-8h2m-2 4h3m-3 4h2" />
  ),
  accounts: <path d="M4 19V5m0 14h16M8 15l3-4 3 2 5-6" />,
  orders: (
    <path d="M7 4h10l1 4H6l1-4Zm-1 4h12v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8Zm4 4h4" />
  ),
  receipts: (
    <path d="M12 3v12m0 0-4-4m4 4 4-4M5 17v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2" />
  ),
  licenses: (
    <path d="M15 7a4 4 0 1 1-7.5 2M7.5 9 3 13.5V17h3.5v-2H9v-2.5l1.2-1.2M15 7h.01" />
  ),
  customers: (
    <path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m17 0v-1a4 4 0 0 0-3-3.9M14 4.1a4 4 0 0 1 0 7.8M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" />
  ),
  claims: (
    <path d="M15 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 11l2 2 4-4" />
  ),
  files: (
    <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7l-4-4Zm0 0v4h4M9 13h6m-6 4h6" />
  ),
  intel: (
    <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Zm6.5 11l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
  ),
  downloads: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />,
  guide: (
    <path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Zm0 13a3 3 0 0 1 3-3h9M9 8h4" />
  ),
  support: (
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12ZM8.5 12h.01M12 12h.01M15.5 12h.01" />
  ),
  site: (
    <path d="M14 4h6v6m0-6-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  ),
  settings: (
    <path d="M10.3 4.3a1.7 1.7 0 0 1 3.4 0l.2.9a1.7 1.7 0 0 0 2.5 1l.8-.4a1.7 1.7 0 0 1 2.4 2.4l-.4.8a1.7 1.7 0 0 0 1 2.5l.9.2a1.7 1.7 0 0 1 0 3.4l-.9.2a1.7 1.7 0 0 0-1 2.5l.4.8a1.7 1.7 0 0 1-2.4 2.4l-.8-.4a1.7 1.7 0 0 0-2.5 1l-.2.9a1.7 1.7 0 0 1-3.4 0l-.2-.9a1.7 1.7 0 0 0-2.5-1l-.8.4a1.7 1.7 0 0 1-2.4-2.4l.4-.8a1.7 1.7 0 0 0-1-2.5l-.9-.2a1.7 1.7 0 0 1 0-3.4l.9-.2a1.7 1.7 0 0 0 1-2.5l-.4-.8a1.7 1.7 0 0 1 2.4-2.4l.8.4a1.7 1.7 0 0 0 2.5-1l.2-.9ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
  ),
  room: (
    <path d="M3 20h18M5 20v-6h6v6M13 20v-9h6v9M7 14V9a1 1 0 0 1 1-1h0a1 1 0 0 1 1 1v5M15 11V5l2 2M8 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
  ),
  globe: (
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z" />
  ),
  tools: <path d="M7 3v4M7 17v4M5 7h4v10H5V7Zm12-4v6M17 15v6M15 9h4v6h-4V9Z" />,
  ranking: (
    <path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4Zm0 2H4a3 3 0 0 0 3 4m10-4h3a3 3 0 0 1-3 4" />
  ),
  layoutLeft: <path d="M4 5h16v14H4V5Zm5 0v14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  grid: (
    <path d="M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z" />
  ),
  backtest: <path d="M3 12a9 9 0 1 0 2.6-6.4M3 4v4h4M12 7.5V12l3 2" />,
  rows: <path d="M4 6h7M13 6h7M4 12h5M11 12h9M4 18h9M15 18h5" />,
  bottomBar: (
    <path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 16h18M8 18.5h.01M12 18.5h.01M16 18.5h.01" />
  ),
  gridMenu: (
    <path d="M3 5h4M3 12h4M3 19h4M11 4h4v4h-4V4Zm6 0h4v4h-4V4Zm-6 6h4v4h-4v-4Zm6 0h4v4h-4v-4Zm-6 6h4v4h-4v-4Zm6 0h4v4h-4v-4Z" />
  ),
  layoutTop: <path d="M4 5h16v14H4V5Zm0 4h16" />,
  widthCenter: <path d="M7 5h10v14H7zM3 9v6M21 9v6" />,
  widthFull: (
    <path d="M3 5h18v14H3zM7 12H3m18 0h-4M5 10l-2 2 2 2m14-4 2 2-2 2" />
  ),
  layoutRight: <path d="M4 5h16v14H4V5Zm11 0v14" />,
  swap: <path d="M7 7h11l-3-3m3 3-3 3M17 17H6l3 3m-3-3 3-3" />,
  // 2026-12-03: ícones das páginas e das Configurações do admin
  live: <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />,
  // 18/12: Telegram (avião de papel)
  send: <path d="M21 3 3 10.4l6.8 2.6L21 3Zm0 0-11.2 10 2.7 7.5L21 3Z" />,
  cloud: <path d="M7 18.5a4.5 4.5 0 0 1-.7-8.95 6 6 0 0 1 11.6-1.05A4.75 4.75 0 0 1 17.25 18.5H7Z" />,
  signal: (
    <path d="M12 13v8M8.5 9.5a5 5 0 0 1 7 0M5.6 6.6a9 9 0 0 1 12.8 0M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
  ),
  update: (
    <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8m0-5v5h5M4 13a8 8 0 0 0 14.6 4.5L20 16m0 5v-5h-5" />
  ),
  robot: (
    <path d="M6 9h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm6-5v5M9 14h.01M15 14h.01M2 13v2m20-2v2" />
  ),
  strategy: <path d="M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" />,
  mail: <path d="M4 6h16v12H4V6Zm0 0 8 7 8-7" />,
  wallet: (
    <path d="M4 7a2 2 0 0 1 2-2h12v4M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2Zm12 7h.01" />
  ),
  coin: (
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-3-9 3-3 3 3-3 3-3-3Z" />
  ),
  shield: (
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Zm-3.5 9 2.5 2.5 4.5-5" />
  ),
  gift: (
    <path d="M4 11h16v9H4v-9Zm-1-4h18v4H3V7Zm9 0v13M12 7S10.5 3 8 4s.5 3 4 3Zm0 0s1.5-4 4-3-.5 3-4 3Z" />
  ),
  bell: (
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  ),
  palette: (
    <path d="M12 3a9 9 0 0 0 0 18c1 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-7.8-9-7.8ZM7.5 11h.01M10 7.5h.01M14 7.5h.01M16.5 11h.01" />
  ),
  server: <path d="M4 4h16v6H4V4Zm0 10h16v6H4v-6Zm3-7h.01M7 17h.01" />,
  news: (
    <path d="M5 5h11v14H6a1 1 0 0 1-1-1V5Zm11 4h3v9a1 1 0 0 1-1 1h-2M8 9h5M8 12h5M8 15h3" />
  ),
};

export type PanelIcon = keyof typeof ICONS;
export type PanelNavItem = {
  href: string;
  label: string;
  icon: PanelIcon;
  count?: number;
  badge?: string; // ex. "PRO" na Mesa Pro/Ranking de quem ainda não tem licença
  exact?: boolean;
  external?: boolean;
  group?: string; // 2026-12-03: título do bloco (Operar, Estratégias, Ferramentas, Conta) - aparece antes do 1º item do bloco
};

// Itens com o título do bloco antes do primeiro de cada bloco (menu lateral, gaveta e grade do celular).
function Grouped({
  items,
  render,
}: {
  items: PanelNavItem[];
  render: (item: PanelNavItem, i: number) => React.ReactNode;
}) {
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={item.href}>
          {item.group && item.group !== items[i - 1]?.group && (
            <p
              className={`col-span-full px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-accent/80 ${i ? "pt-2.5" : ""}`}
            >
              {item.group}
            </p>
          )}
          {render(item, i)}
        </Fragment>
      ))}
    </>
  );
}

export function PanelIconSvg({
  name,
  className = "h-[18px] w-[18px]",
}: {
  name: PanelIcon;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} shrink-0`}
      aria-hidden
    >
      {ICONS[name]}
    </svg>
  );
}

function useActive() {
  const pathname = usePathname();
  return (item: PanelNavItem) =>
    !item.external &&
    (item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(item.href + "/"));
}

function ProBadge({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-md border border-brand-accent/50 bg-brand-bg/80 px-1 py-px text-[9px] font-bold uppercase leading-none tracking-wide text-brand-accent ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="h-2.5 w-2.5"
        aria-hidden
      >
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      {text}
    </span>
  );
}

// Só ícone (estilo "icons", menu no topo): o nome aparece ao passar o mouse; o item ativo mostra o nome do lado.
function NavIcon({ item, active }: { item: PanelNavItem; active: boolean }) {
  const cls = `panel-nav-item group relative flex h-10 items-center justify-center gap-2 rounded-xl px-2.5 transition-colors ${
    active
      ? "bg-brand-accent text-brand-bg font-semibold shadow-[0_0_18px_rgba(51,214,160,0.35)]"
      : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
  }`;
  const content = (
    <>
      <PanelIconSvg name={item.icon} className="h-5 w-5" />
      {active ? (
        <span className="text-sm">{item.label}</span>
      ) : (
        <span className="sr-only">{item.label}</span>
      )}
      {item.count ? (
        <span className="badge-pop absolute -right-1 -top-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand-bg">
          {item.count}
        </span>
      ) : null}
      {item.badge ? (
        <ProBadge text={item.badge} className="absolute -right-1.5 -top-1.5" />
      ) : null}
      {!active && (
        <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-brand-hairline bg-brand-surface px-2 py-1 text-xs text-brand-ink opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
          {item.label}
        </span>
      )}
    </>
  );
  return item.external ? (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
      title={item.label}
    >
      {content}
    </a>
  ) : (
    <Link
      href={item.href}
      className={cls}
      aria-current={active ? "page" : undefined}
      title={item.label}
    >
      {content}
    </Link>
  );
}

function NavLink({
  item,
  active,
  compact,
  mini,
}: {
  item: PanelNavItem;
  active: boolean;
  compact?: boolean;
  mini?: boolean;
}) {
  const base = mini
    ? `panel-nav-item flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs transition-colors ${
        active
          ? "bg-brand-accent text-brand-bg font-semibold"
          : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
      }`
    : compact
      ? `panel-nav-item flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors ${
          active
            ? "bg-brand-accent text-brand-bg font-semibold shadow-[0_0_18px_rgba(51,214,160,0.35)]"
            : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
        }`
      : `panel-nav-item flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
          active
            ? "panel-nav-active bg-brand-accent/12 font-semibold text-brand-accent"
            : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
        }`;
  const content = (
    <>
      <PanelIconSvg
        name={item.icon}
        className={
          compact || mini ? (mini ? "h-3.5 w-3.5" : "h-4 w-4") : undefined
        }
      />
      <span className={compact || mini ? "" : "flex-1"}>{item.label}</span>
      {item.external && !compact && !mini && (
        <span className="text-xs opacity-60">↗</span>
      )}
      {item.badge ? <ProBadge text={item.badge} /> : null}
      {item.count ? (
        <span className="badge-pop rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand-bg">
          {item.count}
        </span>
      ) : null}
    </>
  );
  return item.external ? (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={base}
    >
      {content}
    </a>
  ) : (
    <Link
      href={item.href}
      className={base}
      aria-current={active ? "page" : undefined}
    >
      {content}
    </Link>
  );
}

// 2026-12-06 MENU EM GRUPOS (pedido do Alesson: "no computador estamos sem espaço pra menus"): os itens ficam dentro do título
// do bloco (Operar, Estratégias, Ferramentas, Conta). No topo: uma fileira de títulos que abrem os itens (passar o mouse ou
// clicar). Na lateral: sanfonas - abre o bloco da página atual, os outros ficam fechados. Itens sem bloco aparecem soltos.
function groupsOf(items: PanelNavItem[]) {
  const out: { name: string; items: PanelNavItem[] }[] = [];
  for (const it of items) {
    const name = it.group ?? "";
    const last = out[out.length - 1];
    if (last && last.name === name) last.items.push(it);
    else out.push({ name, items: [it] });
  }
  return out;
}

function GroupMenuTop({ items, isActive, full, inline }: { items: PanelNavItem[]; isActive: (i: PanelNavItem) => boolean; full: boolean; inline?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = groupsOf(items);
  return (
    <nav className={inline ? "flex flex-wrap items-center gap-1" : `mx-auto flex flex-wrap items-center gap-1 px-8 pb-3 pt-2 ${full ? "" : "max-w-7xl"}`} onMouseLeave={() => setOpen(null)}>
      {groups.map((g) =>
        !g.name ? (
          g.items.map((item) => <NavLink key={item.href} item={item} active={isActive(item)} compact />)
        ) : (
          <div key={g.name} className="relative" onMouseEnter={() => setOpen(g.name)}>
            <button
              type="button"
              onClick={() => setOpen((o) => (o === g.name ? null : g.name))}
              aria-expanded={open === g.name}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors ${
                g.items.some(isActive) ? "bg-brand-accent/15 font-semibold text-brand-accent" : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
              }`}
            >
              {g.name}
              {g.items.some((i) => i.count) && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
              <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open === g.name ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {open === g.name && (
              <div className="panel-drawer absolute left-0 top-full z-50 pt-2">
                <div className={`grid gap-1 rounded-2xl border border-brand-hairline bg-brand-bg p-2 shadow-[0_18px_50px_rgba(0,0,0,0.55)] ${g.items.length > 6 ? "w-[34rem] grid-cols-2" : "w-64"}`} onClick={() => setOpen(null)}>
                  {g.items.map((item) => (
                    <NavLink key={item.href} item={item} active={isActive(item)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ),
      )}
    </nav>
  );
}

// 2026-12-06 (2ª leva, pedido do Alesson: "faça mais modelos"):
//   groupTiles = títulos em RETÂNGULOS (cantos pouco arredondados) com ícone + nome; o submenu abre em quadradinhos ícone + nome
//   mega       = passou o mouse em qualquer título, abre um painel largo com TODOS os blocos lado a lado em colunas
function GroupTilesTop({ items, isActive, full, mega, inline }: { items: PanelNavItem[]; isActive: (i: PanelNavItem) => boolean; full: boolean; mega?: boolean; inline?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = groupsOf(items);
  const named = groups.filter((g) => g.name);
  const loose = groups.filter((g) => !g.name).flatMap((g) => g.items);
  // na linha do topo do cliente (inline) os botões ficam mais justos pra caber tudo numa linha no notebook (1297 px)
  const tile = (on: boolean, hot: boolean) =>
    `flex items-center rounded-lg border text-sm transition-colors ${inline ? "h-10 gap-1.5 px-2 2xl:gap-2 2xl:px-3" : "gap-2 px-3 py-2"} ${
      on ? "border-brand-accent/60 bg-brand-accent/15 font-semibold text-brand-accent" : hot ? "border-brand-accent/40 bg-brand-surface-2 text-brand-ink" : "border-brand-hairline bg-brand-surface/60 text-brand-ink-dim hover:border-brand-accent/40 hover:text-brand-ink"
    }`;
  return (
    <div className={inline ? "relative" : `relative mx-auto px-8 pb-3 pt-2 ${full ? "" : "max-w-7xl"}`} onMouseLeave={() => setOpen(null)}>
      <nav className={`flex flex-wrap items-center ${inline ? "gap-1 2xl:gap-1.5" : "gap-1.5"}`}>
        {named.map((g) => (
          <div key={g.name} className={mega ? "" : "relative"} onMouseEnter={() => setOpen(g.name)}>
            <button type="button" onClick={() => setOpen((o) => (o === g.name ? null : g.name))} aria-expanded={open === g.name} className={tile(g.items.some(isActive), open === g.name)}>
              <PanelIconSvg name={g.items[0].icon} className="h-4 w-4" />
              {g.name}
              {g.items.some((i) => i.count) && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
              <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 opacity-70 transition-transform ${open === g.name ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {!mega && open === g.name && (
              <div className="panel-drawer absolute left-0 top-full z-50 pt-2">
                <div className="grid w-[26rem] grid-cols-3 gap-1.5 rounded-xl border border-brand-hairline bg-brand-bg p-2 shadow-[0_18px_50px_rgba(0,0,0,0.55)]" onClick={() => setOpen(null)}>
                  {g.items.map((item) => (
                    <NavTile key={item.href} item={item} active={isActive(item)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
        {loose.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item)} compact />
        ))}
      </nav>
      {mega && open && (
        <div className={`panel-drawer absolute top-full z-50 pt-1 ${inline ? "left-0 w-[min(64rem,calc(100vw-4rem))]" : "inset-x-8"}`}>
          <div className="grid gap-5 rounded-2xl border border-brand-hairline bg-brand-bg p-5 shadow-[0_24px_70px_rgba(0,0,0,0.6)]" style={{ gridTemplateColumns: `repeat(${named.length}, minmax(0, 1fr))` }} onClick={() => setOpen(null)}>
            {named.map((g) => (
              <div key={g.name} className={`rounded-xl p-2 ${open === g.name ? "bg-brand-accent/5 ring-1 ring-brand-accent/30" : ""}`}>
                <p className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-accent">
                  <PanelIconSvg name={g.items[0].icon} className="h-3.5 w-3.5" />
                  {g.name}
                </p>
                <div className="flex flex-col gap-0.5">
                  {g.items.map((item) => (
                    <NavLink key={item.href} item={item} active={isActive(item)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// lateral dos modelos retangulares: cabeçalho do bloco em retângulo (ícone + nome) e os itens em grade de 2
function GroupTilesSide({ items, isActive }: { items: PanelNavItem[]; isActive: (i: PanelNavItem) => boolean }) {
  const groups = groupsOf(items);
  return (
    <nav className="panel-scroll-area -mx-2 flex flex-col gap-1.5 overflow-y-auto px-2">
      {groups.map((g) =>
        !g.name ? (
          g.items.map((item) => <NavLink key={item.href} item={item} active={isActive(item)} />)
        ) : (
          <details key={g.name} open={g.items.some(isActive) || undefined} className="group/acc [&_summary::-webkit-details-marker]:hidden">
            <summary
              className={`flex cursor-pointer list-none items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
                g.items.some(isActive) ? "border-brand-accent/50 bg-brand-accent/10 font-semibold text-brand-accent" : "border-brand-hairline bg-brand-surface/60 text-brand-ink-dim hover:text-brand-ink"
              }`}
            >
              <span className="flex items-center gap-2">
                <PanelIconSvg name={g.items[0].icon} className="h-4 w-4" />
                {g.name}
                {g.items.some((i) => i.count) && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
              </span>
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 transition-transform group-open/acc:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {g.items.map((item) => (
                <NavTile key={item.href} item={item} active={isActive(item)} />
              ))}
            </div>
          </details>
        ),
      )}
    </nav>
  );
}

function GroupMenuSide({ items, isActive, mini }: { items: PanelNavItem[]; isActive: (i: PanelNavItem) => boolean; mini?: boolean }) {
  const groups = groupsOf(items);
  return (
    <nav className="panel-scroll-area -mx-2 flex flex-col gap-1 overflow-y-auto px-2">
      {groups.map((g, gi) =>
        !g.name ? (
          g.items.map((item) => <NavLink key={item.href} item={item} active={isActive(item)} mini={mini} />)
        ) : (
          <details key={g.name} open={g.items.some(isActive) || undefined} className="group/acc rounded-xl [&_summary::-webkit-details-marker]:hidden">
            <summary
              className={`flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-2 text-[11px] font-bold uppercase tracking-[0.16em] transition-colors hover:bg-brand-surface-2 ${
                g.items.some(isActive) ? "text-brand-accent" : "text-brand-ink-dim"
              } ${gi ? "mt-1" : ""}`}
            >
              <span className="flex items-center gap-1.5">
                {g.name}
                {g.items.some((i) => i.count) && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
              </span>
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 transition-transform group-open/acc:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div className="mt-0.5 flex flex-col gap-0.5 border-l border-brand-hairline pl-2 ml-3">
              {g.items.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item)} mini={mini} />
              ))}
            </div>
          </details>
        ),
      )}
    </nav>
  );
}

// 2026-12-06 "rail": item da barra fina da lateral - só o ícone; o nome aparece quando a barra abre (mouse em cima).
function RailLink({ item, active }: { item: PanelNavItem; active: boolean }) {
  const cls = `panel-nav-item relative flex h-10 shrink-0 items-center gap-3 rounded-xl px-[18px] text-sm transition-colors ${
    active
      ? "bg-brand-accent/15 font-semibold text-brand-accent"
      : "text-brand-ink-dim hover:bg-brand-surface-2 hover:text-brand-ink"
  }`;
  const content = (
    <>
      <PanelIconSvg name={item.icon} className="h-5 w-5" />
      <span className="whitespace-nowrap opacity-0 transition-opacity duration-150 group-hover/rail:opacity-100">
        {item.label}
      </span>
      {item.count ? (
        <span className="absolute left-8 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400" />
      ) : null}
    </>
  );
  return item.external ? (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
      title={item.label}
    >
      {content}
    </a>
  ) : (
    <Link
      href={item.href}
      className={cls}
      title={item.label}
      aria-current={active ? "page" : undefined}
    >
      {content}
    </Link>
  );
}

// Item do menu no celular: ícone em cima, nome embaixo (cabe em 3 colunas).
function NavTile({ item, active }: { item: PanelNavItem; active: boolean }) {
  const cls = `panel-nav-item relative flex min-h-[3.75rem] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center text-[11px] leading-tight transition-colors ${
    active
      ? "border-brand-accent/60 bg-brand-accent/15 font-semibold text-brand-accent"
      : "border-brand-hairline bg-brand-surface-2/60 text-brand-ink-dim hover:text-brand-ink"
  }`;
  const content = (
    <>
      <PanelIconSvg name={item.icon} className="h-5 w-5" />
      <span>{item.label}</span>
      {item.count ? (
        <span className="badge-pop absolute right-1.5 top-1.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand-bg">
          {item.count}
        </span>
      ) : null}
      {item.badge ? (
        <ProBadge text={item.badge} className="absolute right-1 top-1" />
      ) : null}
    </>
  );
  return item.external ? (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
    >
      {content}
    </a>
  ) : (
    <Link
      href={item.href}
      className={cls}
      aria-current={active ? "page" : undefined}
    >
      {content}
    </Link>
  );
}

function WidthSwitch({
  width,
  onChange,
  labels,
}: {
  width: PanelWidth;
  onChange: (w: PanelWidth) => void;
  labels: { center: string; full: string };
}) {
  const options: { value: PanelWidth; icon: PanelIcon; label: string }[] = [
    { value: "center", icon: "widthCenter", label: labels.center },
    { value: "full", icon: "widthFull", label: labels.full },
  ];
  return (
    <div
      className="flex items-center gap-1 border-l border-brand-hairline pl-1"
      role="group"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={width === o.value}
          title={o.label}
          className={`rounded-lg p-1.5 transition-colors ${width === o.value ? "bg-brand-accent/15 text-brand-accent" : "text-brand-ink-dim hover:text-brand-ink"}`}
        >
          <PanelIconSvg name={o.icon} className="h-4 w-4" />
          <span className="sr-only">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function PositionSwitch({
  position,
  onChange,
  labels,
}: {
  position: MenuPosition;
  onChange: (p: MenuPosition) => void;
  labels: { title: string; left: string; top: string; right: string };
}) {
  const options: { value: MenuPosition; icon: PanelIcon; label: string }[] = [
    { value: "left", icon: "layoutLeft", label: labels.left },
    { value: "top", icon: "layoutTop", label: labels.top },
    { value: "right", icon: "layoutRight", label: labels.right },
  ];
  return (
    <div
      className="flex items-center gap-1"
      role="group"
      aria-label={labels.title}
      title={labels.title}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={position === o.value}
          title={o.label}
          className={`rounded-lg p-1.5 transition-colors ${
            position === o.value
              ? "bg-brand-accent/15 text-brand-accent"
              : "text-brand-ink-dim hover:text-brand-ink"
          }`}
        >
          <PanelIconSvg name={o.icon} className="h-4 w-4" />
          <span className="sr-only">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// Escolha do menu no celular (2026-12-06): ☰ + grade, ☰ + lista, grade aberta ou barra embaixo. O "compacto" saiu.
function MobileSwitch({
  value,
  onChange,
  labels,
}: {
  value: MobileMenu;
  onChange: (m: MobileMenu) => void;
  labels: MobileLabels;
}) {
  const opts: { v: MobileMenu; icon: PanelIcon; label: string }[] = [
    { v: "drawerGrid", icon: "gridMenu", label: labels.drawerGrid },
    { v: "drawer", icon: "menu", label: labels.drawer },
    { v: "grid", icon: "grid", label: labels.grid },
    { v: "bottom", icon: "bottomBar", label: labels.bottom },
  ];
  return (
    <div
      className="flex flex-col gap-1.5"
      role="group"
      aria-label={labels.title}
    >
      <span className="text-[11px] text-brand-ink-dim">{labels.title}</span>
      <div className="grid grid-cols-4 gap-1.5">
        {opts.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            aria-pressed={value === o.v}
            className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[10px] leading-tight transition-colors ${
              value === o.v
                ? "border-brand-accent/60 bg-brand-accent/15 font-semibold text-brand-accent"
                : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"
            }`}
          >
            <PanelIconSvg name={o.icon} className="h-4 w-4" />
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// FAVORITOS (2026-12-06, ideia aprovada pelo Alesson): cada pessoa fixa até 4 páginas. No celular elas ficam numa linha no
// topo (ou na barra de baixo, no modo "Barra embaixo"); no computador num bloco "Favoritos" no alto do menu lateral.
// Guardado no aparelho (localStorage), separado por painel (favKey).
const FAV_MAX = 4;
const favListeners = new Set<() => void>();
const favRead = (key: string) => {
  try {
    return localStorage.getItem(`aix_fav_${key}`) ?? "[]";
  } catch {
    return "[]";
  }
};
const favSubscribe = (f: () => void) => {
  favListeners.add(f);
  return () => favListeners.delete(f);
};
function useFavorites(key: string) {
  const raw = useSyncExternalStore(
    favSubscribe,
    () => favRead(key),
    () => "[]",
  );
  let list: string[] = [];
  try {
    const v = JSON.parse(raw);
    if (Array.isArray(v))
      list = v.filter((x) => typeof x === "string").slice(0, FAV_MAX);
  } catch {}
  const toggle = (href: string) => {
    const next = list.includes(href)
      ? list.filter((h) => h !== href)
      : [...list, href].slice(-FAV_MAX);
    try {
      localStorage.setItem(`aix_fav_${key}`, JSON.stringify(next));
    } catch {}
    favListeners.forEach((f) => f());
  };
  return { list, toggle };
}
function FavStar({
  on,
  onToggle,
  className = "",
}: {
  on: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      aria-pressed={on}
      aria-label={on ? "Tirar dos favoritos" : "Fixar nos favoritos"}
      title={on ? "Tirar dos favoritos" : "Fixar nos favoritos"}
      className={`absolute z-10 flex h-6 w-6 items-center justify-center rounded-full text-sm leading-none transition ${on ? "text-amber-300" : "text-brand-ink-dim/70 hover:text-amber-300"} ${className}`}
    >
      {on ? "★" : "☆"}
    </button>
  );
}
// atalho fixado no topo do celular (4 por linha)
function FavChip({ item, active }: { item: PanelNavItem; active: boolean }) {
  const cls = `relative flex min-w-0 flex-col items-center gap-0.5 rounded-xl border px-1 py-1.5 text-center text-[10px] leading-tight ${
    active
      ? "border-brand-accent/60 bg-brand-accent/15 font-semibold text-brand-accent"
      : "border-amber-300/25 bg-brand-surface-2/60 text-brand-ink-dim"
  }`;
  const inner = (
    <>
      <PanelIconSvg name={item.icon} className="h-4 w-4" />
      <span className="line-clamp-1 w-full">{item.label}</span>
    </>
  );
  return item.external ? (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
    >
      {inner}
    </a>
  ) : (
    <Link
      href={item.href}
      className={cls}
      aria-current={active ? "page" : undefined}
    >
      {inner}
    </Link>
  );
}


// 17/12 (Alesson, modelo da Exness): avatar + primeiro nome + setinha no topo; abre Perfil, formato do menu, Ver o site e Sair.
export type UserMenuProps = {
  name: string;
  email: string;
  avatar: React.ReactNode;
  avatarSmall: React.ReactNode;
  profileHref: string;
  siteHref: string;
  labels: { profile: string; site: string; menu: string; layout: string };
  logout: React.ReactNode;
  // botão "Instalar app": no notebook (até 1536 px) sai do topo e fica aqui dentro (a logo grande precisa do espaço)
  install?: React.ReactNode;
};
function UserMenu({ u, switcher }: { u: UserMenuProps; switcher: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={u.labels.menu}
        className={`flex h-10 items-center gap-2 rounded-full border py-0.5 pl-0.5 pr-2.5 transition ${open ? "border-brand-accent/60 bg-brand-surface-2" : "border-brand-hairline bg-brand-surface/70 hover:border-brand-accent/50"}`}
      >
        <span className="rounded-full ring-1 ring-brand-accent/40">{u.avatarSmall}</span>
        <span className="hidden max-w-28 truncate text-sm font-semibold text-brand-ink min-[1380px]:inline">{u.name}</span>
        <svg viewBox="0 0 20 20" className={`h-4 w-4 text-brand-ink-dim transition ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="panel-drawer absolute right-0 top-full z-[90] mt-2 w-64 rounded-2xl border border-brand-hairline bg-brand-bg p-2 shadow-[0_18px_50px_rgba(0,0,0,0.6)]">
          <div className="flex items-center gap-2.5 border-b border-brand-hairline px-2 pb-2.5 pt-1">
            {u.avatar}
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-brand-ink">{u.name}</span>
              <span className="block truncate text-[11px] text-brand-ink-dim" title={u.email}>{u.email}</span>
            </span>
          </div>
          <Link href={u.profileHref} onClick={() => setOpen(false)} role="menuitem" className="mt-1.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-brand-ink hover:bg-brand-surface-2">
            <PanelIconSvg name="profile" className="h-4 w-4 text-brand-accent" />
            {u.labels.profile}
          </Link>
          <div className="hidden items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 lg:flex">
            <span className="text-xs text-brand-ink-dim">{u.labels.layout}</span>
            {switcher}
          </div>
          {u.install && <div className="flex px-2.5 py-1.5 min-[1536px]:hidden">{u.install}</div>}
          <Link href={u.siteHref} onClick={() => setOpen(false)} role="menuitem" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-brand-ink hover:bg-brand-surface-2">
            <PanelIconSvg name="site" className="h-4 w-4 text-brand-accent" />
            {u.labels.site} ↗
          </Link>
          <div className="mt-1 border-t border-brand-hairline px-2.5 pb-1 pt-2.5 [&_button]:w-full [&_button]:rounded-lg [&_button]:border [&_button]:border-red-500/30 [&_button]:py-2 [&_button]:text-sm [&_button]:font-semibold [&_button]:text-red-300 [&_button:hover]:bg-red-500/10">
            {u.logout}
          </div>
        </div>
      )}
    </div>
  );
}

export type MobileLabels = {
  title: string;
  drawerGrid: string;
  drawer: string;
  grid: string;
  bottom: string;
  open: string;
  close: string;
  more: string;
  favHint?: string;
  favTitle?: string;
};
const MOBILE_LABELS: MobileLabels = {
  title: "Menu no celular",
  drawerGrid: "☰ Grade",
  drawer: "☰ Lista",
  grid: "Grade aberta",
  bottom: "Barra embaixo",
  open: "Abrir o menu",
  close: "Fechar o menu",
  more: "Menu",
  favHint: "Toque na ☆ pra fixar até 4 atalhos no topo.",
  favTitle: "Favoritos",
};

export function PanelShell({
  brand,
  items,
  initialPosition,
  sideFooter,
  topRight,
  actions,
  account,
  switchLabels,
  menuStyle = "pills",
  initialMobileMenu = "drawerGrid",
  mobileRev = 0,
  mobileLabels = MOBILE_LABELS,
  mobileExtra,
  favKey = "panel",
  initialWidth,
  widthLabels,
  userMenu,
  children,
}: {
  // 17/12: topo do CLIENTE no modelo da Exness (logo | menu | conta + saldo | sininho | recarregar | bandeira | avatar + nome)
  userMenu?: UserMenuProps;
  // largura da área de trabalho (só aparece a escolha quando vier widthLabels)
  initialWidth?: PanelWidth;
  widthLabels?: { center: string; full: string };
  brand: React.ReactNode;
  items: PanelNavItem[];
  initialPosition: MenuPosition;
  // Rodapé do menu lateral (usuário, sair...) e a versão compacta usada no topo/celular.
  sideFooter: React.ReactNode;
  topRight: React.ReactNode;
  // Botões que ficam sempre à vista, ao lado da marca (ex.: o sininho do admin).
  actions?: React.ReactNode;
  // Seletor de conta (painel do cliente): fica no topo em qualquer posição do menu.
  account?: React.ReactNode;
  switchLabels: { title: string; left: string; top: string; right: string };
  // estilo do menu no computador (Configurações → Aparência)
  menuStyle?: MenuStyle;
  initialMobileMenu?: MobileMenu;
  // muda quando o admin manda o padrão valer pra todos (a escolha de cada um é guardada junto com ele)
  mobileRev?: number;
  mobileLabels?: MobileLabels;
  // celular com a grade aberta (sem ☰): o que fica ao lado da escolha do menu (ex.: Sair)
  mobileExtra?: React.ReactNode;
  // painel dos favoritos ("admin" ou "client") - cada um tem a sua lista
  favKey?: string;
  children: React.ReactNode;
}) {
  const [position, setPosition] = useState<MenuPosition>(initialPosition);
  const [mobile, setMobile] = useState<MobileMenu>(initialMobileMenu);
  const [drawer, setDrawer] = useState(false);
  // gaveta aberta: a página de trás não rola; Esc fecha
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [drawer]);
  function chooseMobile(m: MobileMenu) {
    setMobile(m);
    setDrawer(false);
    document.cookie = `${MOBILE_MENU_COOKIE}=${m}.${mobileRev}; path=/; max-age=31536000; samesite=lax`;
  }
  const isActive = useActive();
  const pathname = usePathname();

  // Barra de rolagem fina que só aparece ao rolar ou com o mouse perto dela + brilho dos cartões seguindo o mouse.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("panel-scroll");
    let hide: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      root.classList.add("is-scrolling");
      clearTimeout(hide);
      hide = setTimeout(() => root.classList.remove("is-scrolling"), 900);
    };
    const onMove = (e: PointerEvent) => {
      root.classList.toggle("near-bar", e.clientX > window.innerWidth - 18);
      const card = (e.target as Element | null)?.closest?.(
        ".panel-card",
      ) as HTMLElement | null;
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      clearTimeout(hide);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      root.classList.remove("panel-scroll", "is-scrolling", "near-bar");
    };
  }, []);

  const [width, setWidth] = useState<PanelWidth>(initialWidth ?? "center");
  function chooseWidth(w: PanelWidth) {
    setWidth(w);
    document.cookie = `${WIDTH_COOKIE}=${w}; path=/; max-age=31536000; samesite=lax`;
  }
  const full = width === "full";
  const widthSwitch = widthLabels ? (
    <WidthSwitch width={width} onChange={chooseWidth} labels={widthLabels} />
  ) : null;
  function choose(p: MenuPosition) {
    setPosition(p);
    document.cookie = `${MENU_COOKIE}=${p}; path=/; max-age=31536000; samesite=lax`;
  }

  const side = position !== "top";
  const client = Boolean(userMenu);
  const positionSwitch = <PositionSwitch position={position} onChange={choose} labels={switchLabels} />;
  const userMenuNode = userMenu ? <UserMenu u={userMenu} switcher={positionSwitch} /> : null;
  // menus em bloco cabem na MESMA linha da logo e da conta; os outros estilos (um item por botão) ficam numa 2ª linha
  // 18/12 (Alesson): o admin no modo "menu no topo" também numa linha só (faixa de no máximo 65 px), como o painel do cliente
  const inlineMenu = menuStyle === "groupTiles" || menuStyle === "mega" || menuStyle === "groups";
  const rail = side && menuStyle === "rail";
  const wide = useWide();
  const hasBurger = mobile === "drawer" || mobile === "drawerGrid";
  // barra embaixo: os 4 primeiros itens + "Menu" (abre a grade com tudo)
  const fav = useFavorites(favKey);
  const favItems = fav.list
    .map((h) => items.find((i) => i.href === h))
    .filter((i): i is PanelNavItem => Boolean(i));
  const bottomItems = favItems.length
    ? favItems
    : items.filter((i) => !i.external).slice(0, 4);
  const burger = (
    <button
      type="button"
      onClick={() => setDrawer(true)}
      aria-label={mobileLabels.open}
      aria-expanded={drawer}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-hairline bg-brand-surface/80 text-brand-ink transition hover:border-brand-accent hover:text-brand-accent"
    >
      <PanelIconSvg name="menu" className="h-6 w-6" />
      {items.some((i) => i.count) && (
        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400" />
      )}
    </button>
  );
  return (
    // overflow-x-clip: nada passa da largura da tela no celular (a página não "arrasta de lado"); clip não quebra o sticky
    <div className="min-h-screen overflow-x-clip">
      <div className="panel-bg" aria-hidden />
      {/* Celular/tablet: todos os itens do menu à vista, numa grade de ícones (antes rolava de lado e escondia metade). */}
      <header
        className={`z-50 border-b border-brand-hairline bg-brand-bg/95 px-4 pt-3 backdrop-blur lg:hidden ${hasBurger ? "sticky top-0" : "relative"}`}
      >
        {/* 2026-11-30: a logo fica sozinha no canto esquerdo (tamanho normal); o ☰ vai pra direita, ao lado do cartão da conta */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0 shrink">{brand}</div>
          <div className="flex shrink-0 items-center gap-2.5">
            {!wide && actions}
            {topRight}
            {userMenuNode}
            {hasBurger && !account && burger}
          </div>
        </div>
        {account && (
          <div className="mb-2 flex items-center gap-2">
            <div className="min-w-0 flex-1">{account}</div>
            {hasBurger && burger}
          </div>
        )}
        {favItems.length > 0 && mobile !== "bottom" && (
          <nav
            className="grid grid-cols-4 gap-1.5 pb-2"
            aria-label={mobileLabels.favTitle}
          >
            {favItems.map((item) => (
              <FavChip key={item.href} item={item} active={isActive(item)} />
            ))}
          </nav>
        )}
        {mobile === "grid" && (
          <nav className="grid grid-cols-3 gap-1.5 pb-2 sm:grid-cols-5">
            <Grouped
              items={items}
              render={(item) => (
                <div className="relative">
                  <NavTile item={item} active={isActive(item)} />
                  <FavStar
                    on={fav.list.includes(item.href)}
                    onToggle={() => fav.toggle(item.href)}
                    className="left-0.5 top-0.5"
                  />
                </div>
              )}
            />
          </nav>
        )}
        {mobile === "grid" && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <MobileSwitch
              value={mobile}
              onChange={chooseMobile}
              labels={mobileLabels}
            />
            {mobileExtra}
          </div>
        )}
      </header>

      {/* Gaveta do celular (2026-12-06): fundo sólido (o desfoque da tela toda travava o celular) e abertura de 0,2 s.
          ☰ + grade e a barra embaixo abrem a GRADE de quadrados; ☰ + lista abre a lista em 2 colunas. */}
      {drawer && !wide && (
        <div
          className="panel-drawer fixed inset-0 z-[80] flex flex-col overflow-y-auto bg-brand-bg px-4 pb-6 pt-3 lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            {brand}
            <button
              type="button"
              onClick={() => setDrawer(false)}
              aria-label={mobileLabels.close}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-accent/50 text-brand-accent"
            >
              <PanelIconSvg name="close" className="h-6 w-6" />
            </button>
          </div>
          {mobile === "drawer" ? (
            <nav
              className="grid grid-cols-2 gap-2"
              onClick={() => setDrawer(false)}
            >
              {items.map((item, i) => {
                const head =
                  item.group && item.group !== items[i - 1]?.group ? (
                    <p
                      key={`g-${item.group}`}
                      className={`col-span-full px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-accent/80 ${i ? "pt-2" : ""}`}
                    >
                      {item.group}
                    </p>
                  ) : null;
                const active = isActive(item);
                const cls = `panel-drawer-item relative flex items-center gap-3 rounded-2xl border px-3.5 py-3.5 text-sm transition-colors ${
                  active
                    ? "border-brand-accent/60 bg-brand-accent/15 font-semibold text-brand-accent"
                    : "border-brand-hairline bg-brand-surface/80 text-brand-ink"
                }`;
                const content = (
                  <>
                    <PanelIconSvg name={item.icon} className="h-5 w-5" />
                    <span className="min-w-0 leading-tight">{item.label}</span>
                    {item.count ? (
                      <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand-bg">
                        {item.count}
                      </span>
                    ) : null}
                    {item.badge ? (
                      <ProBadge text={item.badge} className="ml-auto" />
                    ) : null}
                  </>
                );
                const style = {
                  animationDelay: `${Math.min(i, 8) * 15}ms`,
                } as React.CSSProperties;
                const star = (
                  <FavStar
                    on={fav.list.includes(item.href)}
                    onToggle={() => fav.toggle(item.href)}
                    className="-left-1 -top-1"
                  />
                );
                return [
                  head,
                  <div key={`w-${item.href}`} className="relative">
                    {star}
                    {item.external ? (
                      <a
                        key={item.href}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cls}
                        style={style}
                      >
                        {content}
                      </a>
                    ) : (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cls}
                        style={style}
                        aria-current={active ? "page" : undefined}
                      >
                        {content}
                      </Link>
                    )}
                  </div>,
                ];
              })}
            </nav>
          ) : (
            <nav
              className="grid grid-cols-3 gap-1.5 sm:grid-cols-5"
              onClick={() => setDrawer(false)}
            >
              <Grouped
                items={items}
                render={(item) => (
                  <div className="relative">
                    <NavTile item={item} active={isActive(item)} />
                    <FavStar
                      on={fav.list.includes(item.href)}
                      onToggle={() => fav.toggle(item.href)}
                      className="left-0.5 top-0.5"
                    />
                  </div>
                )}
              />
            </nav>
          )}
          <p className="mt-3 text-[11px] text-brand-ink-dim">
            {mobileLabels.favHint}
          </p>
          <div className="mt-4 flex flex-col gap-3 border-t border-brand-hairline pt-4">
            <MobileSwitch
              value={mobile}
              onChange={chooseMobile}
              labels={mobileLabels}
            />
            {sideFooter}
          </div>
        </div>
      )}

      {/* Celular: barra fixa embaixo (estilo app) - 4 atalhos + "Menu" com a grade completa */}
      {mobile === "bottom" && (
        <nav className="fixed inset-x-0 bottom-0 z-[70] grid grid-cols-5 border-t border-brand-hairline bg-brand-bg px-1 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-1.5 lg:hidden">
          {bottomItems.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl px-0.5 py-1 text-center text-[10px] leading-tight ${active ? "font-semibold text-brand-accent" : "text-brand-ink-dim"}`}
              >
                {active && (
                  <span className="absolute inset-x-3 -top-1.5 h-0.5 rounded-full bg-brand-accent" />
                )}
                <PanelIconSvg name={item.icon} className="h-5 w-5" />
                <span className="line-clamp-1">{item.label}</span>
                {item.count ? (
                  <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-amber-400" />
                ) : null}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label={mobileLabels.open}
            className="relative flex flex-col items-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] leading-tight text-brand-ink-dim"
          >
            <PanelIconSvg name="grid" className="h-5 w-5" />
            <span>{mobileLabels.more}</span>
            {items.slice(4).some((i) => i.count) && (
              <span className="absolute right-3 top-0.5 h-2 w-2 rounded-full bg-amber-400" />
            )}
          </button>
        </nav>
      )}

      {/* Computador: menu no topo. */}
      {!side && (
        <header className="sticky top-0 z-50 hidden border-b border-brand-hairline bg-brand-bg/95 backdrop-blur lg:block">
          {/* 17/12 cliente (modelo da Exness): logo | menu | conta + saldo | sininho | recarregar | bandeira | avatar + nome, numa linha */}
          {client && (
            <div className="flex items-center gap-2.5 px-4 py-[3px] 2xl:gap-4 2xl:px-8">
              {/* 17/12 (Alesson): faixa do topo fina - logo 58 px, faixa com 65 px e sem sobra em cima e embaixo */}
              <div className="shrink-0 [&_img]:h-[58px]">{brand}</div>
              <div className="min-w-0 flex-1">
                {inlineMenu &&
                  (menuStyle === "groups" ? (
                    <GroupMenuTop items={items} isActive={isActive} full inline />
                  ) : (
                    <GroupTilesTop items={items} isActive={isActive} full mega={menuStyle === "mega"} inline />
                  ))}
              </div>
              <div className="flex shrink-0 items-center gap-2 2xl:gap-2.5">
                {account}
                {wide && actions}
                {topRight}
                {userMenuNode}
              </div>
            </div>
          )}
          {/* 18/12 admin: marca | menu em grupos | atalhos, numa linha de 64 px */}
          {!client && inlineMenu && (
            <div className="flex h-16 items-center gap-3 px-4 2xl:gap-4 2xl:px-8">
              <div className="shrink-0">{brand}</div>
              <div className="min-w-0 flex-1">
                {menuStyle === "groups" ? (
                  <GroupMenuTop items={items} isActive={isActive} full inline />
                ) : (
                  <GroupTilesTop items={items} isActive={isActive} full mega={menuStyle === "mega"} inline />
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2.5 2xl:gap-3">
                {account}
                {wide && actions}
                {topRight}
                {positionSwitch}
                {widthSwitch}
              </div>
            </div>
          )}
          {/* Linha 1: marca + usuário; linha 2: menu com a largura toda (cabe tudo em telas de notebook). */}
          {!client && !inlineMenu && (
          <div
            className={`mx-auto flex items-center justify-between gap-6 px-8 pt-3 ${full ? "" : "max-w-7xl"}`}
          >
            {brand}
            <div className="flex shrink-0 items-center gap-4">
              {account}
              {wide && actions}
              {topRight}
              <PositionSwitch
                position={position}
                onChange={choose}
                labels={switchLabels}
              />
              {widthSwitch}
            </div>
          </div>
          )}
          {/* grupos / blocos / mega menu já ficam na linha de cima (inlineMenu) - aqui só os estilos de 2 linhas */}
          {inlineMenu ? null : menuStyle === "tiles" ? (
            <nav
              className={`mx-auto grid gap-1.5 px-8 pb-3 pt-2 ${full ? "" : "max-w-7xl"}`}
              style={{
                gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
              }}
            >
              {items.map((item) => (
                <NavTile key={item.href} item={item} active={isActive(item)} />
              ))}
            </nav>
          ) : menuStyle === "icons" || menuStyle === "rail" ? (
            <nav
              className={`mx-auto flex flex-wrap items-center gap-1 px-8 pb-3 pt-2 ${full ? "" : "max-w-7xl"}`}
            >
              {items.map((item) => (
                <NavIcon key={item.href} item={item} active={isActive(item)} />
              ))}
            </nav>
          ) : (
            <nav
              className={`mx-auto flex flex-wrap px-8 pb-3 pt-2 ${full ? "" : "max-w-7xl"} ${menuStyle === "compact" ? "gap-0.5" : "gap-1"}`}
            >
              {items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={isActive(item)}
                  compact={menuStyle !== "compact"}
                  mini={menuStyle === "compact"}
                />
              ))}
            </nav>
          )}
        </header>
      )}

      <div
        className={`flex ${position === "right" ? "lg:flex-row-reverse" : ""}`}
      >
        {rail && (
          <aside className="sticky top-0 z-40 hidden h-screen w-[4.5rem] shrink-0 lg:block">
            <div
              className={`group/rail absolute inset-y-0 flex w-[4.5rem] flex-col overflow-hidden border-brand-hairline bg-brand-bg px-2 py-5 transition-[width,box-shadow] duration-200 hover:w-64 hover:shadow-[0_0_48px_rgba(0,0,0,0.55)] ${
                position === "right" ? "right-0 border-l" : "left-0 border-r"
              }`}
            >
              <div className="mb-5 flex h-10 shrink-0 items-center gap-2 px-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-accent/40 bg-brand-accent/10 text-brand-accent">
                  <PanelIconSvg name="menu" className="h-5 w-5" />
                </span>
                <div className="min-w-0 opacity-0 transition-opacity duration-150 group-hover/rail:opacity-100 [&_img]:h-auto [&_img]:max-h-9 [&_img]:w-auto">
                  {brand}
                </div>
              </div>
              {wide && actions && (
                <div className="mb-3 flex shrink-0 justify-center px-1 group-hover/rail:justify-start">
                  {actions}
                </div>
              )}
              <nav className="panel-scroll-area flex flex-col gap-1 overflow-y-auto overflow-x-hidden">
                {items.map((item, i) => (
                  <Fragment key={item.href}>
                    {item.group && item.group !== items[i - 1]?.group && (
                      <p
                        className={`h-4 shrink-0 truncate px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-accent/80 ${i ? "mt-2" : ""}`}
                      >
                        <span className="opacity-0 transition-opacity group-hover/rail:opacity-100">
                          {item.group}
                        </span>
                      </p>
                    )}
                    <RailLink item={item} active={isActive(item)} />
                  </Fragment>
                ))}
              </nav>
              <div className="mt-auto flex shrink-0 flex-col gap-3 border-t border-brand-hairline px-2 pt-4 opacity-0 transition-opacity group-hover/rail:opacity-100">
                {sideFooter}
                <div className="flex items-center gap-1">
                  <PositionSwitch
                    position={position}
                    onChange={choose}
                    labels={switchLabels}
                  />
                  {widthSwitch}
                </div>
              </div>
            </div>
          </aside>
        )}
        {side && !rail && (
          <aside
            className={`sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-brand-hairline bg-brand-bg/60 px-4 py-6 lg:flex ${
              position === "right" ? "border-l" : "border-r"
            }`}
          >
            {/* logo na lateral: ocupa a largura que sobra, sem esticar (antes a altura ficava fixa e a largura era espremida) */}
            <div className="mb-8 flex items-center justify-between gap-2 px-3">
              <div className="min-w-0 flex-1 [&_img]:h-auto [&_img]:max-h-14 [&_img]:w-full [&_img]:object-contain [&_img]:object-left">
                {brand}
              </div>
              {wide && !client && actions}
            </div>
            {menuStyle === "groupTiles" || menuStyle === "mega" ? (
              <GroupTilesSide items={items} isActive={isActive} />
            ) : menuStyle === "groups" ? (
              <GroupMenuSide items={items} isActive={isActive} />
            ) : menuStyle === "tiles" ? (
              <nav className="panel-scroll-area -mx-2 grid grid-cols-2 gap-1.5 overflow-y-auto px-2">
                <Grouped
                  items={items}
                  render={(item) => (
                    <NavTile item={item} active={isActive(item)} />
                  )}
                />
              </nav>
            ) : (
              <nav
                className={`panel-scroll-area -mx-2 flex flex-col overflow-y-auto px-2 ${menuStyle === "compact" || menuStyle === "icons" ? "gap-0.5" : "gap-1"}`}
              >
                {favItems.length > 0 && (
                  <>
                    <p className="px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300/90">
                      ★ {mobileLabels.favTitle}
                    </p>
                    {favItems.map((item) => (
                      <div
                        key={`f-${item.href}`}
                        className="group/fav relative"
                      >
                        <NavLink
                          item={item}
                          active={isActive(item)}
                          mini={
                            menuStyle === "compact" || menuStyle === "icons"
                          }
                        />
                        <FavStar
                          on
                          onToggle={() => fav.toggle(item.href)}
                          className="right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover/fav:opacity-100"
                        />
                      </div>
                    ))}
                    <span className="mx-1 my-1.5 h-px bg-brand-hairline" />
                  </>
                )}
                <Grouped
                  items={items}
                  render={(item) => (
                    <div className="group/fav relative">
                      <NavLink
                        item={item}
                        active={isActive(item)}
                        mini={menuStyle === "compact" || menuStyle === "icons"}
                      />
                      <FavStar
                        on={fav.list.includes(item.href)}
                        onToggle={() => fav.toggle(item.href)}
                        className="right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover/fav:opacity-100"
                      />
                    </div>
                  )}
                />
              </nav>
            )}
            {!client && (
            <div className="mt-auto flex flex-col gap-3 border-t border-brand-hairline px-3 pt-4">
              {sideFooter}
              <div className="flex items-center gap-1">
                <PositionSwitch
                  position={position}
                  onChange={choose}
                  labels={switchLabels}
                />
                {widthSwitch}
              </div>
            </div>
            )}
          </aside>
        )}
        <main
          className={`min-w-0 flex-1 px-4 py-8 lg:px-8 ${mobile === "bottom" ? "pb-28 lg:pb-8" : ""} ${side || full ? "" : "mx-auto max-w-7xl"}`}
        >
          {/* Menu do lado: o seletor de conta fica numa faixa no topo, à direita (como nas corretoras). */}
          {side && account && !client && (
            <div
              className={`mx-auto mb-6 hidden justify-end lg:flex ${full ? "" : "max-w-6xl"}`}
            >
              {account}
            </div>
          )}
          {side && client && (
            <div className={`mx-auto mb-6 hidden items-center justify-end gap-2.5 lg:flex ${full ? "" : "max-w-6xl"}`}>
              {account}
              {wide && actions}
              {topRight}
              {userMenuNode}
            </div>
          )}
          <div
            key={pathname}
            className={`panel-enter ${side && !full ? "mx-auto max-w-6xl" : ""}`}
          >
            {children}
          </div>
          {/* 2026-12-05: toda tabela do painel ordena clicando no título da coluna */}
          <TableSorter />
        </main>
      </div>
    </div>
  );
}
