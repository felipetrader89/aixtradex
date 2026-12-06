// Posição do menu dos painéis (cliente e admin), escolhida por cada pessoa e guardada num cookie.
export const MENU_COOKIE = "aix_menu";
// Menu no celular (2026-11-30; 2026-12-06 refeito a pedido do Alesson):
//   drawerGrid = botão ☰ que abre a GRADE de quadrados (padrão)   drawer = ☰ que abre a lista em 2 colunas
//   grid       = grade sempre aberta no topo                       bottom = barra fixa embaixo (estilo app) + "Menu" abre a grade
// O "compacto" saiu (deixava tudo bagunçado). O padrão de cada painel é do admin (Configurações → Aparência); cada pessoa pode
// trocar no próprio celular (cookie "modo.rev"). Quando o admin marca "valer pra todos", o rev muda e as escolhas antigas caem.
export const MOBILE_MENU_COOKIE = "aix_mmenu";
export const MOBILE_MENUS = ["drawerGrid", "drawer", "grid", "bottom"] as const;
export type MobileMenu = (typeof MOBILE_MENUS)[number];
export const parseMobileDefault = (v: unknown): MobileMenu => ((MOBILE_MENUS as readonly unknown[]).includes(v) ? (v as MobileMenu) : "drawerGrid");
export const parseMobileMenu = (value: string | undefined, fallback: MobileMenu = "drawerGrid", rev = 0): MobileMenu => {
  const [m, r] = (value ?? "").split(".");
  if (!(MOBILE_MENUS as readonly string[]).includes(m)) return fallback;
  if (rev && Number(r ?? 0) !== rev) return fallback;
  return m as MobileMenu;
};
export type MenuPosition = "left" | "right" | "top";
// 2026-12-03 (Alesson): largura da área de trabalho - centralizada ou a tela toda (o admin usa no computador). Fica num cookie.
export const WIDTH_COOKIE = "aix_width";
export type PanelWidth = "center" | "full";
export const parsePanelWidth = (value: string | undefined): PanelWidth => (value === "full" ? "full" : "center");
export const parseMenuPosition = (value: string | undefined): MenuPosition =>
  value === "right" || value === "top" ? value : "left";

// Estilo do menu no computador (2026-11-29), escolhido pelo admin em Configurações → Aparência - um pro admin e outro pros clientes.
// 2026-12-06: "rail" = barra fina só com ícones na lateral que abre com os nomes ao passar o mouse (no topo vira "Só ícones").
// 2026-12-06: "groups" = títulos com submenus (topo: Operar ▾ ...; lateral: sanfonas)
// "groupTiles" = títulos em retângulos ícone + nome com submenu em quadradinhos; "mega" = painel largo com todos os blocos em colunas
export const MENU_STYLES = ["pills", "tiles", "compact", "icons", "rail", "groups", "groupTiles", "mega"] as const;
export type MenuStyle = (typeof MENU_STYLES)[number];
export const parseMenuStyle = (value: unknown): MenuStyle => ((MENU_STYLES as readonly unknown[]).includes(value) ? (value as MenuStyle) : "pills");

// Conta MT4 escolhida no topo do painel do cliente (seletor de conta, estilo corretora).
export const ACCOUNT_COOKIE = "aix_acct";
// Conta demo pelo nome do servidor (Exness-Trial14, FPMarketsSC-Demo, ICMarkets-Demo02...); o resto é real.
export const isDemoServer = (server: string | null | undefined) => /demo|trial|contest|virtual|practice/i.test(server ?? "");
export const saveAccountChoice = (login: string) => {
  document.cookie = `${ACCOUNT_COOKIE}=${login}; path=/; max-age=31536000; samesite=lax`;
};
