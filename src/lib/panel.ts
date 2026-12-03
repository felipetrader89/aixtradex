// Posição do menu dos painéis (cliente e admin), escolhida por cada pessoa e guardada num cookie.
export const MENU_COOKIE = "aix_menu";
// Menu no celular (2026-11-30): "drawer" = botão ☰ que abre o menu na tela toda (padrão), "compact" = nomes em linhas compactas,
// "grid" = a grade de ícones de antes. Cada pessoa escolhe; fica num cookie.
export const MOBILE_MENU_COOKIE = "aix_mmenu";
export const MOBILE_MENUS = ["drawer", "compact", "grid"] as const;
export type MobileMenu = (typeof MOBILE_MENUS)[number];
export const parseMobileMenu = (value: string | undefined): MobileMenu => ((MOBILE_MENUS as readonly string[]).includes(value ?? "") ? (value as MobileMenu) : "drawer");
export type MenuPosition = "left" | "right" | "top";
// 2026-12-03 (Alesson): largura da área de trabalho - centralizada ou a tela toda (o admin usa no computador). Fica num cookie.
export const WIDTH_COOKIE = "aix_width";
export type PanelWidth = "center" | "full";
export const parsePanelWidth = (value: string | undefined): PanelWidth => (value === "full" ? "full" : "center");
export const parseMenuPosition = (value: string | undefined): MenuPosition =>
  value === "right" || value === "top" ? value : "left";

// Estilo do menu no computador (2026-11-29), escolhido pelo admin em Configurações → Aparência - um pro admin e outro pros clientes.
// No celular o menu é sempre a grade de quadrados.
export const MENU_STYLES = ["pills", "tiles", "compact", "icons"] as const;
export type MenuStyle = (typeof MENU_STYLES)[number];
export const parseMenuStyle = (value: unknown): MenuStyle => ((MENU_STYLES as readonly unknown[]).includes(value) ? (value as MenuStyle) : "pills");

// Conta MT4 escolhida no topo do painel do cliente (seletor de conta, estilo corretora).
export const ACCOUNT_COOKIE = "aix_acct";
// Conta demo pelo nome do servidor (Exness-Trial14, FPMarketsSC-Demo, ICMarkets-Demo02...); o resto é real.
export const isDemoServer = (server: string | null | undefined) => /demo|trial|contest|virtual|practice/i.test(server ?? "");
export const saveAccountChoice = (login: string) => {
  document.cookie = `${ACCOUNT_COOKIE}=${login}; path=/; max-age=31536000; samesite=lax`;
};
