// Escolhas do cliente que ficam salvas (cookie lido no servidor: a página já abre igual da próxima vez).
// IMPORTANTE: este arquivo NÃO pode ter "use client". Constante exportada de um arquivo "use client" chega no servidor como
// referência (não como texto) - foi por isso que a estratégia escolhida no Dashboard nunca abria salva (2026-12-03).

export const DASH_PERIOD_COOKIE = "aix_dash_p";

// Estratégia escolhida no cartão: vale IGUAL no Dashboard e na Sala de Operações.
// Valor = número do slot: -1 = Conta toda / Todas, 0..2 = Estratégia 1..3, 9 = Notícias, 100 = Ai X Signals.
export const PANEL_SLOT_COOKIE = "aix_dash_tab";
export const SIGNALS_TAB = 100;

export function slotFromCookie(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && (n === -1 || n === SIGNALS_TAB || (n >= 0 && n <= 9)) ? n : -1;
}

// Sala de Operações usa ?sala=all | s0..s2 | sig
export function roomKeyFromSlot(slot: number): string {
  return slot === SIGNALS_TAB ? "sig" : slot >= 0 ? `s${slot}` : "all";
}
export function slotFromRoomKey(key: string): number {
  if (key === "sig") return SIGNALS_TAB;
  const m = /^s(\d)$/.exec(key);
  return m ? Number(m[1]) : -1;
}

// No navegador: grava a escolha por 1 ano.
export function saveChoice(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}
