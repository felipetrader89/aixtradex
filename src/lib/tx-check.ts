import "server-only";
import { createHash } from "node:crypto";
import { getBinanceCreds, getSetting, getWallets } from "@/lib/config";
import { BinanceError, findBinanceTransfer } from "@/lib/binance";
import { decryptSecret } from "@/lib/secret-box";

// 17/12 (Alesson): confere a HASH de um pagamento direto na rede (registro de pagamento antigo na ficha do cliente):
// valor real que chegou, moeda, quem mandou, pra onde foi (sua carteira?) e a data/hora do bloco. Igual ao que o portal lê sozinho
// nas carteiras próprias (lib/chain-watch.ts): Tron pelo TronGrid, Ethereum/BNB/Base pelo nó público (recibo da transação).

export type TxCheck =
  | {
      ok: true;
      amount: string;
      coin: string;
      network: string;
      from: string | null;
      to: string | null;
      at: Date;
      mine: boolean | null;
      note?: string;
      // 18/12: achado no histórico da SUA Binance (transferência interna "Off-chain transfer ..." ou Binance Pay)
      binance?: { kind: "deposit" | "pay"; externalId: string; done: Date | null };
      txId?: string; // como a Binance/rede escreve (é o que fica guardado no recebimento)
    }
  | { ok: false; error: string; unsupported?: boolean };

const TRANSFER = "ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
type Evm = { rpc: string; contract: string; decimals: number; coin: string; network: string; wallet?: string };
const EVM: Record<string, Evm> = {
  "usdt-erc20": { rpc: "https://ethereum-rpc.publicnode.com", contract: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6, coin: "USDT", network: "ERC20", wallet: "usdtErc20" },
  "usdt-bep20": { rpc: "https://bsc-rpc.publicnode.com", contract: "0x55d398326f99059ff775485246999027b3197955", decimals: 18, coin: "USDT", network: "BEP20", wallet: "usdtBep20" },
  "usdc-erc20": { rpc: "https://ethereum-rpc.publicnode.com", contract: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6, coin: "USDC", network: "ERC20" },
  "usdc-bep20": { rpc: "https://bsc-rpc.publicnode.com", contract: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", decimals: 18, coin: "USDC", network: "BEP20" },
  "usdc-base": { rpc: "https://base-rpc.publicnode.com", contract: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", decimals: 6, coin: "USDC", network: "BASE", wallet: "usdc" },
};
const TRON_USDT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";

function units(raw: bigint, decimals: number) {
  const base = BigInt(10) ** BigInt(decimals);
  const whole = raw / base;
  const frac = (raw % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

// endereço Tron (base58check, começa com T) -> hex de 20 bytes, e o contrário
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58decode(s: string) {
  let n = BigInt(0);
  for (const ch of s) {
    const i = B58.indexOf(ch);
    if (i < 0) throw new Error("base58");
    n = n * BigInt(58) + BigInt(i);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  return Buffer.from(hex, "hex");
}
function b58encode(buf: Buffer) {
  let n = BigInt("0x" + buf.toString("hex"));
  let out = "";
  while (n > BigInt(0)) {
    out = B58[Number(n % BigInt(58))] + out;
    n /= BigInt(58);
  }
  for (const b of buf) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}
const tronToHex20 = (addr: string) => b58decode(addr).subarray(1, 21).toString("hex").toLowerCase();
function hex20ToTron(hex: string) {
  const body = Buffer.from("41" + hex.replace(/^0x/, "").slice(-40), "hex");
  const sum = createHash("sha256").update(createHash("sha256").update(body).digest()).digest().subarray(0, 4);
  return b58encode(Buffer.concat([body, sum]));
}

async function rpc<T>(url: string, method: string, params: unknown[]) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(20_000) });
  const j = (await res.json()) as { result?: T; error?: { message?: string } };
  if (j.error) throw new Error(j.error.message ?? "rpc");
  return j.result as T;
}

async function myWallet(key: string | undefined) {
  if (!key) return null;
  const w = (await getWallets()).find((x) => x.key === key);
  return w?.value?.trim() || null;
}

// "Off-chain transfer 347714633124" (transferência interna da Binance) ou só o número; também o número do Binance Pay
export function binanceRef(raw: string) {
  const m = /^(?:off-?chain\s*transfer\s*[:#]?\s*)?(\d{6,24})$/i.exec(raw.trim());
  return m ? m[1] : null;
}

// 18/12: procura a transferência interna / Binance Pay no histórico da sua Binance (chave só leitura de Admin → Binance)
export async function checkBinanceRef(ref: string): Promise<TxCheck> {
  const creds = await getBinanceCreds();
  if (!creds) return { ok: false, error: "A leitura da Binance não está ligada (Admin → Binance): sem ela não dá pra conferir transferência interna." };
  try {
    const f = await findBinanceTransfer(creds, ref);
    if (!f) return { ok: false, error: `Não achei a transferência ${ref} na sua Binance (procurei depósitos e Binance Pay dos últimos 4 anos). Confira o número ou se foi pra outra conta.` };
    return {
      ok: true,
      amount: f.amount,
      coin: f.coin,
      network: f.kind === "pay" ? "BINANCE_PAY" : f.network ?? "BINANCE",
      from: f.sender,
      to: f.address,
      at: f.at,
      mine: true,
      note: f.kind === "pay" ? "Binance Pay" : `transferência interna da Binance (sem taxa, rede ${f.network ?? "-"})`,
      binance: { kind: f.kind, externalId: f.id, done: f.done },
      txId: f.txId,
    };
  } catch (e) {
    return { ok: false, error: `Não deu pra consultar a Binance agora: ${e instanceof BinanceError || e instanceof Error ? e.message : String(e)}` };
  }
}

export async function checkTx(method: string, txIdRaw: string): Promise<TxCheck> {
  const ref = binanceRef(txIdRaw);
  if (ref) return checkBinanceRef(ref);
  const txId = txIdRaw.trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(txId)) return { ok: false, error: "Hash inválida: na rede são 64 letras e números; transferência interna da Binance é \"Off-chain transfer\" + o número." };
  try {
    if (method === "usdt-trc20") {
      const key = decryptSecret((await getSetting("chain"))?.tronKeyBox) ?? null;
      const res = await fetch(`https://api.trongrid.io/v1/transactions/${txId}/events?only_confirmed=true`, { headers: key ? { "TRON-PRO-API-KEY": key } : {}, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) return { ok: false, error: `TronGrid respondeu HTTP ${res.status}` };
      const j = (await res.json()) as { data?: { event_name?: string; contract_address?: string; block_timestamp?: number; result?: { from?: string; to?: string; value?: string } }[] };
      const ev = (j.data ?? []).find((e) => e.event_name === "Transfer" && e.contract_address === TRON_USDT);
      if (!ev?.result?.value) return { ok: false, error: "Não achei transferência de USDT (TRC-20) confirmada com essa hash na rede Tron." };
      const to = ev.result.to ? hex20ToTron(ev.result.to) : null;
      const from = ev.result.from ? hex20ToTron(ev.result.from) : null;
      const mine = await myWallet("usdtTrc20");
      return { ok: true, amount: units(BigInt(ev.result.value), 6), coin: "USDT", network: "TRC20", from, to, at: new Date(ev.block_timestamp ?? Date.now()), mine: mine && to ? tronToHex20(mine) === tronToHex20(to) : null };
    }
    const c = EVM[method];
    if (c) {
      const r = await rpc<{ status: string; blockNumber: string; logs: { address: string; topics: string[]; data: string }[] } | null>(c.rpc, "eth_getTransactionReceipt", ["0x" + txId]);
      if (!r) return { ok: false, error: `Não achei essa hash na rede ${c.network}.` };
      if (r.status !== "0x1") return { ok: false, error: "Essa transação falhou na rede (não chegou dinheiro)." };
      const log = r.logs.find((l) => l.address.toLowerCase() === c.contract && l.topics[0]?.replace(/^0x/, "") === TRANSFER);
      if (!log) return { ok: false, error: `Essa transação não é uma transferência de ${c.coin} na rede ${c.network}.` };
      const blk = await rpc<{ timestamp: string }>(c.rpc, "eth_getBlockByNumber", [r.blockNumber, false]);
      const to = "0x" + log.topics[2].slice(-40);
      const from = "0x" + log.topics[1].slice(-40);
      const mine = await myWallet(c.wallet);
      return { ok: true, amount: units(BigInt(log.data), c.decimals), coin: c.coin, network: c.network, from, to, at: new Date(Number(BigInt(blk.timestamp)) * 1000), mine: mine ? mine.toLowerCase() === to.toLowerCase() : null };
    }
    if (method === "btc") {
      const res = await fetch(`https://blockstream.info/api/tx/${txId}`, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) return { ok: false, error: "Não achei essa hash na rede Bitcoin." };
      const j = (await res.json()) as { status?: { confirmed?: boolean; block_time?: number }; vout?: { value: number; scriptpubkey_address?: string }[] };
      if (!j.status?.confirmed) return { ok: false, error: "Essa transação de Bitcoin ainda não foi confirmada." };
      const outs = (j.vout ?? []).map((o) => `${units(BigInt(o.value), 8)} BTC → ${o.scriptpubkey_address ?? "?"}`);
      return { ok: true, amount: "", coin: "BTC", network: "BTC", from: null, to: null, at: new Date((j.status.block_time ?? 0) * 1000), mine: null, note: `saídas: ${outs.join(" | ")}` };
    }
    return { ok: false, unsupported: true, error: "Essa forma de pagamento não tem conferência automática na rede." };
  } catch (e) {
    return { ok: false, error: `Não deu pra conferir na rede agora: ${e instanceof Error ? e.message : String(e)}` };
  }
}
