import "server-only";
import { createHmac } from "node:crypto";
import type { BinanceCreds } from "@/lib/config";

// Leitura da conta pessoal da Binance com chave de API SÓ LEITURA (sem saque, sem trade).
// Usa dois históricos: depósitos na rede (USDT TRC-20/ERC-20/BEP-20, USDC BASE, BTC...) e transferências Binance Pay.

// A VPS principal fica nos EUA, e a Binance bloqueia a API vinda de lá (HTTP 451). Por isso as chamadas passam por uma
// "ponte" numa VPS no Brasil: BINANCE_API_URL = endereço da ponte, BINANCE_RELAY_TOKEN = senha que só a ponte aceita.
// Sem BINANCE_API_URL, vai direto na API oficial (funciona se o servidor estiver num país liberado).
const BASE_URL = process.env.BINANCE_API_URL || "https://api.binance.com";
const RELAY_TOKEN = process.env.BINANCE_RELAY_TOKEN;

// IP que precisa estar liberado na chave da Binance (o da ponte, quando houver).
export const binanceEgressIp = () => process.env.BINANCE_EGRESS_IP || "2.25.215.59";

export class BinanceError extends Error {
  constructor(
    message: string,
    public status?: number,
    public code?: number
  ) {
    super(message);
  }
}

// Traduz os erros mais comuns da Binance pra algo que dá pra agir.
function explain(status: number, body: string) {
  let code: number | undefined;
  let msg = body.slice(0, 200);
  try {
    const json = JSON.parse(body) as { code?: number; msg?: string };
    code = json.code;
    msg = json.msg ?? msg;
  } catch {}
  if (status === 451) {
    return new BinanceError(
      "A Binance bloqueou o acesso pela localização do servidor (EUA). A conexão precisa passar pela ponte no Brasil.",
      status
    );
  }
  const hints: Record<number, string> = {
    [-2014]: "API Key em formato inválido - confira se copiou inteira.",
    [-2015]: "Chave recusada: API Key/Secret errados, IP do servidor não liberado na chave, ou permissão de leitura desligada.",
    [-1022]: "Assinatura inválida - a Secret Key não confere com a API Key.",
    [-1021]: "Relógio fora de sincronia com a Binance - tente de novo.",
  };
  return new BinanceError(code && hints[code] ? `${hints[code]} (${code})` : `Binance HTTP ${status}: ${msg}`, status, code);
}

async function signedGet<T>(creds: BinanceCreds, path: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams({ ...params, recvWindow: "10000", timestamp: String(Date.now()) }).toString();
  const signature = createHmac("sha256", creds.apiSecret).update(query).digest("hex");
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}?${query}&signature=${signature}`, {
      headers: { "X-MBX-APIKEY": creds.apiKey, ...(RELAY_TOKEN ? { "X-Relay-Token": RELAY_TOKEN } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new BinanceError(`Sem resposta da Binance (${error instanceof Error ? error.message : "rede"}).`);
  }
  const text = await res.text();
  if (!res.ok) throw explain(res.status, text);
  return JSON.parse(text) as T;
}

export type IncomingPayment = {
  source: "deposit" | "pay" | "chain";
  externalId: string;
  coin: string;
  network: string | null;
  amount: string;
  txId: string | null;
  sender: string | null;
  receivedAt: Date;
};

type DepositRow = { id?: string; amount: string; coin: string; network?: string; status: number; txId?: string; insertTime: number };
type PayRow = {
  transactionId: string;
  transactionTime: number;
  amount: string;
  currency: string;
  payerInfo?: { name?: string; binanceId?: number | string };
};

// Depósitos confirmados na rede desde `since`. Status 1 = sucesso; 6 = creditado (ainda sem poder sacar) — os dois contam.
export async function fetchDeposits(creds: BinanceCreds, since: Date): Promise<IncomingPayment[]> {
  const rows = await signedGet<DepositRow[]>(creds, "/sapi/v1/capital/deposit/hisrec", {
    startTime: String(since.getTime()),
    limit: "1000",
  });
  return rows
    .filter((d) => d.status === 1 || d.status === 6)
    .map((d) => ({
      source: "deposit",
      externalId: `deposit:${d.id ?? d.txId}`,
      coin: d.coin.toUpperCase(),
      network: d.network ?? null,
      amount: String(d.amount),
      txId: d.txId ?? null,
      sender: null,
      receivedAt: new Date(d.insertTime),
    }));
}

// Recebimentos pelo Binance Pay (valor positivo = entrou dinheiro).
export async function fetchPayReceipts(creds: BinanceCreds, since: Date): Promise<IncomingPayment[]> {
  const body = await signedGet<{ data?: PayRow[] }>(creds, "/sapi/v1/pay/transactions", {
    startTime: String(since.getTime()),
    limit: "100",
  });
  return (body.data ?? [])
    .filter((t) => Number(t.amount) > 0)
    .map((t) => ({
      source: "pay",
      externalId: `pay:${t.transactionId}`,
      coin: t.currency.toUpperCase(),
      network: "Binance Pay",
      amount: String(t.amount),
      txId: t.transactionId,
      sender: t.payerInfo?.name ?? (t.payerInfo?.binanceId ? `ID ${t.payerInfo.binanceId}` : null),
      receivedAt: new Date(t.transactionTime),
    }));
}

// Permissões da chave — usado pra RECUSAR chave com saque/trade ligado.
export type KeyPermissions = {
  reading: boolean;
  trading: boolean;
  withdrawals: boolean;
  transfers: boolean;
  ipRestrict: boolean;
};

export async function fetchKeyPermissions(creds: BinanceCreds): Promise<KeyPermissions> {
  const r = await signedGet<Record<string, boolean | number>>(creds, "/sapi/v1/account/apiRestrictions");
  return {
    reading: Boolean(r.enableReading),
    trading: Boolean(r.enableSpotAndMarginTrading || r.enableMargin || r.enableFutures || r.enableVanillaOptions || r.enablePortfolioMarginTrading),
    withdrawals: Boolean(r.enableWithdrawals),
    transfers: Boolean(r.enableInternalTransfer || r.permitsUniversalTransfer),
    ipRestrict: Boolean(r.ipRestrict),
  };
}

// Endereço de depósito da conta pra uma moeda/rede (pra conferir as carteiras do checkout).
export async function fetchDepositAddress(creds: BinanceCreds, coin: string, network: string) {
  const r = await signedGet<{ address: string; tag?: string }>(creds, "/sapi/v1/capital/deposit/address", { coin, network });
  return r.address;
}

// 18/12 (Alesson, cliente que pagou por TRANSFERÊNCIA INTERNA da Binance: "Off-chain transfer 347714633124"): acha esse depósito
// no histórico da conta. A Binance só devolve janelas de até 90 dias, então volta de 89 em 89 dias até 4 anos atrás.
// Também olha o Binance Pay (o número do Pay é o transactionId). Devolve o valor, a moeda, a rede e a hora exata do crédito.
export type FoundTransfer = { kind: "deposit" | "pay"; id: string; txId: string; amount: string; coin: string; network: string | null; address: string | null; sender: string | null; at: Date; done: Date | null };

export async function findBinanceTransfer(creds: BinanceCreds, ref: string, years = 4): Promise<FoundTransfer | null> {
  const span = 89 * 86_400_000;
  const stop = Date.now() - years * 365 * 86_400_000;
  const hit = (s: string | undefined | null) => Boolean(s) && (s === ref || s!.replace(/\D/g, "") === ref);
  for (let end = Date.now(); end > stop; end -= span) {
    const start = end - span;
    const rows = await signedGet<(DepositRow & { address?: string; completeTime?: number | string })[]>(creds, "/sapi/v1/capital/deposit/hisrec", { startTime: String(start), endTime: String(end), limit: "1000" });
    const d = rows.find((x) => hit(x.txId));
    if (d)
      return {
        kind: "deposit",
        id: `deposit:${d.id ?? d.txId}`,
        txId: d.txId ?? ref,
        amount: String(d.amount),
        coin: d.coin.toUpperCase(),
        network: d.network ?? null,
        address: d.address ?? null,
        sender: null,
        at: new Date(d.insertTime),
        done: Number(d.completeTime) > 0 ? new Date(Number(d.completeTime)) : null,
      };
    try {
      const pay = await signedGet<{ data?: PayRow[] }>(creds, "/sapi/v1/pay/transactions", { startTime: String(start), endTime: String(end), limit: "100" });
      const p = (pay.data ?? []).find((t) => hit(t.transactionId));
      if (p)
        return {
          kind: "pay",
          id: `pay:${p.transactionId}`,
          txId: p.transactionId,
          amount: String(Math.abs(Number(p.amount))),
          coin: p.currency.toUpperCase(),
          network: "Binance Pay",
          address: null,
          sender: p.payerInfo?.name ?? (p.payerInfo?.binanceId ? `ID ${p.payerInfo.binanceId}` : null),
          at: new Date(p.transactionTime),
          done: null,
        };
    } catch {
      // o Pay pode não aceitar janelas antigas: segue só com os depósitos
    }
  }
  return null;
}
