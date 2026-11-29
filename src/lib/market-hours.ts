// Horário do mercado (UTC). Forex, ouro e índices fecham sexta às 21h e voltam domingo às 22h; cripto abre todo dia.
export function forexClosed(now = new Date()) {
  const d = now.getUTCDay();
  const h = now.getUTCHours();
  return d === 6 || (d === 5 && h >= 21) || (d === 0 && h < 22);
}

// Relógio do servidor na hora de montar a página (as telas são dinâmicas; cada visita monta de novo).
export const serverNow = () => Date.now();
