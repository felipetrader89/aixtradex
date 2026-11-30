import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getBinanceSettings, getSetting, getWallets, setSetting } from "@/lib/config";
import { decryptSecret } from "@/lib/secret-box";
import { approveOrder } from "@/lib/licensing";
import { notifyOrderPaid } from "@/lib/notify";
import { findOrderFor } from "@/lib/payments";
import type { IncomingPayment } from "@/lib/binance";
import type { MethodKey } from "@/lib/payment-methods";

// CARTEIRA PRÓPRIA (2026-11-30, antes do lançamento): USDT/USDC que caem numa carteira de autocustódia do Alesson são lidos
// direto na rede, sem corretora no meio - não existe o formulário de remetente da Binance (regra de identificação), que
// segurava os depósitos vindos de fora. O site guarda SÓ o endereço público: enxerga o que entra, não consegue mover nada.
// Roda a cada minuto junto com a Binance (pulse-binance.timer → /api/cron/binance). Mesmo casamento por valor exato.
//   Tron (USDT TRC-20): TronGrid, só transferências confirmadas.
//   BNB Chain (USDT BEP-20), BASE (USDC) e Ethereum (USDT ERC-20): eventos Transfer do contrato pro endereço (eth_getLogs),
//   só blocos com N confirmações.

type Evm = { kind: "evm"; rpc: string[]; contract: string; decimals: number; coin: string; network: string; confirmations: number; blockSec: number };
type Tron = { kind: "tron"; contract: string; decimals: number; coin: string; network: string };
const CHAINS: Partial<Record<MethodKey, Evm | Tron>> = {
  usdtTrc20: { kind: "tron", contract: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", decimals: 6, coin: "USDT", network: "TRX" },
  usdtBep20: { kind: "evm", rpc: ["https://bsc-rpc.publicnode.com"], contract: "0x55d398326f99059fF775485246999027B3197955", decimals: 18, coin: "USDT", network: "BSC", confirmations: 15, blockSec: 0.75 },
  usdc: { kind: "evm", rpc: ["https://base-rpc.publicnode.com"], contract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6, coin: "USDC", network: "BASE", confirmations: 10, blockSec: 2 },
  usdtErc20: { kind: "evm", rpc: ["https://ethereum-rpc.publicnode.com"], contract: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6, coin: "USDT", network: "ETH", confirmations: 12, blockSec: 12 },
};
export const SELF_CUSTODY_KEYS = Object.keys(CHAINS) as MethodKey[];

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const FIRST_LOOKBACK_SEC = 6 * 3600; // primeira leitura (ou endereço novo): últimas 6 h
const CHUNK = 4000; // blocos por consulta (o nó público aceita até ~5.000)
const MAX_CHUNKS = 6; // por minuto; se ficou pra trás, alcança aos poucos

export type ChainStatus = { address: string; lastBlock?: number; lastTs?: number; at: string; ok: boolean; error?: string; seen?: number };
export type ChainWatchState = Partial<Record<MethodKey, ChainStatus>>;

function units(raw: bigint, decimals: number) {
  const base = BigInt(10) ** BigInt(decimals);
  const whole = raw / base;
  const frac = (raw % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

async function rpc<T>(urls: string[], method: string, params: unknown[]): Promise<T> {
  let last: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(20_000),
      });
      const json = (await res.json()) as { result?: T; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message ?? "rpc error");
      return json.result as T;
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

type Log = { transactionHash: string; logIndex: string; blockNumber: string; data: string; topics: string[] };

async function readEvm(c: Evm, address: string, st: ChainStatus | undefined): Promise<{ payments: IncomingPayment[]; lastBlock: number }> {
  const head = Number.parseInt(await rpc<string>(c.rpc, "eth_blockNumber", []), 16) - c.confirmations;
  const fresh = !st || st.address.toLowerCase() !== address.toLowerCase() || !st.lastBlock;
  let from = fresh ? head - Math.round(FIRST_LOOKBACK_SEC / c.blockSec) : st!.lastBlock! + 1;
  const to = Math.min(head, from + CHUNK * MAX_CHUNKS - 1);
  const topicTo = "0x" + address.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const logs: Log[] = [];
  while (from <= to) {
    const end = Math.min(to, from + CHUNK - 1);
    logs.push(
      ...(await rpc<Log[]>(c.rpc, "eth_getLogs", [
        { address: c.contract, fromBlock: "0x" + from.toString(16), toBlock: "0x" + end.toString(16), topics: [TRANSFER, null, topicTo] },
      ]))
    );
    from = end + 1;
  }
  const times = new Map<string, Date>();
  const payments: IncomingPayment[] = [];
  for (const log of logs) {
    if (!times.has(log.blockNumber)) {
      const block = await rpc<{ timestamp: string }>(c.rpc, "eth_getBlockByNumber", [log.blockNumber, false]);
      times.set(log.blockNumber, new Date(Number.parseInt(block.timestamp, 16) * 1000));
    }
    payments.push({
      source: "chain",
      externalId: `chain:${c.network}:${log.transactionHash}:${Number.parseInt(log.logIndex, 16)}`,
      coin: c.coin,
      network: c.network,
      amount: units(BigInt(log.data), c.decimals),
      txId: log.transactionHash,
      sender: "0x" + log.topics[1].slice(-40),
      receivedAt: times.get(log.blockNumber)!,
    });
  }
  return { payments, lastBlock: to };
}

type TronRow = { transaction_id: string; block_timestamp: number; from: string; to: string; value: string; token_info?: { address?: string; decimals?: number } };

async function readTron(c: Tron, address: string, st: ChainStatus | undefined, apiKey: string | null): Promise<{ payments: IncomingPayment[]; lastTs: number }> {
  // As últimas 50 recebidas (mais novas primeiro) a cada minuto; o banco ignora o que já viu. Testado em 30/11 na VPS: com
  // min_timestamp o TronGrid devolve vazio mesmo com a transferência lá - por isso sem filtro de data.
  const since = st?.address === address && st.lastTs ? st.lastTs : 0;
  const url =
    `https://api.trongrid.io/v1/accounts/${address}/transactions/trc20?only_to=true&only_confirmed=true&limit=50` +
    `&contract_address=${c.contract}`;
  const res = await fetch(url, { headers: apiKey ? { "TRON-PRO-API-KEY": apiKey } : {}, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`TronGrid HTTP ${res.status}`);
  const json = (await res.json()) as { data?: TronRow[]; success?: boolean; error?: string };
  if (json.success === false) throw new Error(json.error ?? "TronGrid error");
  let lastTs = since;
  const payments: IncomingPayment[] = [];
  for (const row of json.data ?? []) {
    lastTs = Math.max(lastTs, row.block_timestamp);
    if (row.to !== address || (row.token_info?.address && row.token_info.address !== c.contract)) continue;
    payments.push({
      source: "chain",
      externalId: `chain:${c.network}:${row.transaction_id}`,
      coin: c.coin,
      network: c.network,
      amount: units(BigInt(row.value), row.token_info?.decimals ?? c.decimals),
      txId: row.transaction_id,
      sender: row.from,
      receivedAt: new Date(row.block_timestamp),
    });
  }
  return { payments, lastTs };
}

export async function getChainState(): Promise<ChainWatchState> {
  return ((await getSetting("chainWatch")) ?? {}) as ChainWatchState;
}

// Rodado a cada minuto. Só olha as formas de pagamento ligadas e marcadas como "carteira própria".
export async function syncChains() {
  const wallets = (await getWallets()).filter((w) => w.self && w.enabled && w.value && CHAINS[w.key]);
  if (!wallets.length) return { ok: true, watched: 0 };
  const prev = await getChainState();
  const next: ChainWatchState = { ...prev };
  const autoMatch = (await getBinanceSettings()).autoPay !== false;
  const tronKey = decryptSecret((await getSetting("chain"))?.tronKeyBox) ?? null;
  let matched = 0;

  for (const w of wallets) {
    const c = CHAINS[w.key]!;
    const st = prev[w.key];
    const now = new Date().toISOString();
    try {
      let payments: IncomingPayment[];
      if (c.kind === "evm") {
        const r = await readEvm(c, w.value, st);
        payments = r.payments;
        next[w.key] = { address: w.value, lastBlock: r.lastBlock, at: now, ok: true, seen: (st?.address === w.value ? st?.seen ?? 0 : 0) + payments.length };
      } else {
        const r = await readTron(c, w.value, st, tronKey);
        payments = r.payments;
        next[w.key] = { address: w.value, lastTs: r.lastTs, at: now, ok: true, seen: (st?.address === w.value ? st?.seen ?? 0 : 0) + payments.length };
      }
      for (const payment of payments) {
        const [saved] = await db()
          .insert(schema.cryptoDeposits)
          .values({
            source: "chain",
            externalId: payment.externalId,
            coin: payment.coin,
            network: payment.network,
            amount: payment.amount,
            txId: payment.txId,
            sender: payment.sender,
            receivedAt: payment.receivedAt,
          })
          .onConflictDoNothing()
          .returning({ id: schema.cryptoDeposits.id });
        if (!saved || !autoMatch) continue;
        const order = await findOrderFor(payment);
        if (!order) continue;
        const result = await approveOrder(order.id, { method: "carteira", ref: payment.externalId });
        if (!result.ok) continue;
        await db().update(schema.cryptoDeposits).set({ status: "matched", orderId: order.id }).where(eq(schema.cryptoDeposits.id, saved.id));
        matched += 1;
        await notifyOrderPaid(order.id, `Carteira própria · ${payment.network} · ${payment.amount} ${payment.coin}`);
      }
    } catch (error) {
      // mantém onde parou: na próxima rodada tenta o mesmo trecho de novo
      next[w.key] = { ...(st ?? { address: w.value }), address: st?.address ?? w.value, at: now, ok: false, error: String(error instanceof Error ? error.message : error).slice(0, 300) };
    }
  }
  await setSetting("chainWatch", next);
  return { ok: true, watched: wallets.length, matched };
}
