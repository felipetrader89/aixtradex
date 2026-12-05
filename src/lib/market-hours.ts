// Horário do mercado (UTC). Forex, ouro e índices fecham sexta às 21h e voltam domingo às 22h; cripto abre todo dia.
export function forexClosed(now = new Date()) {
  const d = now.getUTCDay();
  const h = now.getUTCHours();
  return d === 6 || (d === 5 && h >= 21) || (d === 0 && h < 22);
}

// Relógio do servidor na hora de montar a página (as telas são dinâmicas; cada visita monta de novo).
export const serverNow = () => Date.now();

// 2026-12-05: cripto pelo nome (BTCUSD, ETHUSDm, BTCUSD.r...). No fim de semana o trader sênior e os avisos só olham esses.
const CRYPTO_SYM = /^(BTC|ETH|LTC|XRP|BCH|ADA|DOT|SOL|DOGE|BNB|LINK|XLM|TRX|AVAX|MATIC|POL|UNI|SHIB|ATOM|TON|SUI|PEPE|AAVE|XMR|DASH|ZEC)/i;
export const isCryptoSymbol = (s: string) => CRYPTO_SYM.test(s.trim());
// Ativo negociando agora? Cripto sempre; o resto só com o forex aberto.
export const symbolTrading = (s: string, now = new Date()) => isCryptoSymbol(s) || !forexClosed(now);
