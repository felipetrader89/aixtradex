import "server-only";
import { createHash, createPrivateKey, createPublicKey, randomBytes, sign, type KeyObject } from "node:crypto";

// 17/12: Ai X Cloud - cliente da API de negociação da Exness (Exness Trader API, documentação oficial em exness-api.com).
// Cada chamada é assinada com Ed25519: o portal monta um JSON (api_key, idempotency_key, timestamp, sign_version, method, path,
// body_hash), manda em base64url no EXN-DATA e a assinatura desse JSON no EXN-SIGN. A chave privada do cliente fica CRIPTOGRAFADA
// no banco (secret-box) e só existe aberta aqui, na hora de assinar. Só serve pra conta de negociação da Exness (não MT4/MT5).

const UA = "AiXTradeX-Cloud/1.0";
const EMPTY_BODY_HASH = "47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU";
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

export type ExnessCreds = {
  gateway: string; // host de descoberta mostrado no Gerenciamento da API (DNS)
  apiKey: string; // exnsk-...
  privateKey: string; // 128 hex (gerada pela Exness) ou PEM PKCS#8
  accountId: string; // número da conta de negociação
  accessPoint?: string | null; // descoberto e guardado
};

// ----- chave -----
export function loadPrivateKey(raw: string): KeyObject {
  const text = raw.trim();
  if (text.includes("BEGIN PRIVATE KEY")) return createPrivateKey(text);
  let hex = text.replace(/^0x/i, "").replace(/\s+/g, "");
  if (!/^[0-9a-fA-F]+$/.test(hex) && /^[A-Za-z0-9+/_=-]+$/.test(hex)) {
    // também aceita a mesma chave em base64 (32 ou 64 bytes)
    const b = Buffer.from(hex.replace(/-/g, "+").replace(/_/g, "/"), "base64");
    if (b.length === 32 || b.length === 64) hex = b.toString("hex");
  }
  if (!/^[0-9a-fA-F]+$/.test(hex) || (hex.length !== 128 && hex.length !== 64)) throw new Error("Chave privada inválida: use os 128 caracteres que a Exness mostrou ou o arquivo .pem");
  const seed = Buffer.from(hex.slice(0, 64), "hex");
  const key = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, seed]), format: "der", type: "pkcs8" });
  if (hex.length === 128) {
    // a 2ª metade é a chave pública: confere que a chave colada está inteira e certa
    const pub = createPublicKey(key).export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
    if (pub.toLowerCase() !== hex.slice(64).toLowerCase()) throw new Error("Chave privada não confere (a 2ª metade não bate): copie de novo, sem cortar");
  }
  return key;
}

// ----- assinatura -----
const b64url = (b: Buffer) => b.toString("base64url");

export function signRequest(o: { apiKey: string; key: KeyObject; method: string; path: string; body?: string; idem?: string; ts?: number }) {
  const timestamp = o.ts ?? Date.now();
  const idem = o.idem ?? "";
  const bodyHash = o.body ? b64url(createHash("sha256").update(o.body, "utf8").digest()) : EMPTY_BODY_HASH;
  const payload = Buffer.from(
    JSON.stringify({ api_key: o.apiKey, idempotency_key: idem, timestamp, sign_version: 1, method: o.method.toUpperCase(), path: o.path, body_hash: bodyHash }),
    "utf8",
  );
  return {
    "EXN-API-KEY": o.apiKey,
    "EXN-IDEMPOTENCY-KEY": idem,
    "EXN-TIMESTAMP": String(timestamp),
    "EXN-SIGN-VERSION": "1",
    "EXN-DATA": b64url(payload),
    "EXN-SIGN": b64url(sign(null, payload, o.key)),
  };
}

// ----- chamadas -----
export type ExnessError = { ok: false; status: number; code?: number; error: string };
export type ExnessResult<T> = { ok: true; status: number; data: T } | ExnessError;

const ERR_PT: Record<string, string> = {
  AUTH_INVALID_API_KEY: "Chave da API inválida ou vencida",
  AUTH_INVALID_SIGNATURE: "Assinatura recusada (chave privada errada ou relógio do servidor)",
  AUTH_PERMISSION_DENIED: "Sem permissão (escopo da chave, conta errada ou IP não liberado)",
  ACCOUNT_NOT_FOUND: "Conta não encontrada nessa chave",
  ACCOUNT_DISABLED: "Conta desativada",
  ACCOUNT_CLOSE_ONLY: "Conta só permite fechar ordens",
  MARKET_SESSION_CLOSED: "Mercado fechado",
  MARKET_NO_QUOTES: "Sem preço no momento",
  MARKET_TRADE_DISABLED: "Negociação desligada nesse ativo",
  TRADING_RULE_INSUFFICIENT_MARGIN: "Margem insuficiente",
  SYSTEM_RATE_LIMIT: "Muitas chamadas: aguarde",
  REQUEST_RATE_LIMIT: "Muitas chamadas: aguarde",
};

export const normHost = (h: string) => {
  const t = h.trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
};

async function call<T>(base: string, c: { apiKey: string; key: KeyObject }, method: string, path: string, body?: unknown, idem?: string): Promise<ExnessResult<T>> {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const mutating = method !== "GET";
  const headers: Record<string, string> = {
    ...signRequest({ apiKey: c.apiKey, key: c.key, method, path, body: text, idem: mutating ? (idem ?? newIdem()) : "" }),
    "User-Agent": UA,
    Accept: "application/json",
  };
  if (text !== undefined) headers["Content-Type"] = "application/json";
  try {
    const res = await fetch(`${normHost(base)}${path}`, { method, headers, body: text, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    const raw = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = raw ? JSON.parse(raw) : {};
    } catch {
      json = null;
    }
    if (res.ok) return { ok: true, status: res.status, data: (json ?? {}) as T };
    const name = (json?.error_message as string) || "";
    const code = typeof json?.code === "number" ? (json.code as number) : typeof json?.error_code === "number" ? (json.error_code as number) : undefined;
    const pt = ERR_PT[name] ?? (json?.cloudflare_error ? "Bloqueado pelo filtro da Exness (Cloudflare 1010)" : "");
    const desc = (json?.description as string) || "";
    // com tradução, mostra só o português (o Alesson não lê inglês); sem tradução, o texto original ajuda a descobrir o problema
    return { ok: false, status: res.status, code, error: [`HTTP ${res.status}`, pt || name || raw.slice(0, 160), pt && name ? `(${name})` : "", pt ? "" : desc].filter(Boolean).join(" ") };
  } catch (e) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

export const newIdem = () => `aix-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;

// ----- cliente de uma conta -----
export type AccountDetails = { account_id: string; account_type?: string; is_demo?: boolean; account_name?: string; settings?: { currency?: string; leverage?: number | string }; trade_mode?: string; account_status?: string };
export type Position = { position_id: string; direction: "buy" | "sell" | string; instrument: string; volume: string; open_price: string; state?: string; create_time?: string; commission?: string; swap?: string; profit?: string };
export type Order = { order_id: string; order_type: string; state?: string; direction?: string; instrument?: string; price?: string; volume?: string; stop_loss_price?: string | null; take_profit_price?: string | null; position_id?: string };
export type Snapshot = { orders?: Order[]; positions?: Position[]; account_state?: { balance?: string; equity?: string; used_margin?: string; leverage?: string | number } };
export type Conditions = { instrument?: string; point_digits?: number; contract_size?: string; volume_min?: string; volume_max?: string; volume_step?: string; trade_mode?: string; exec_mode?: string; description?: string };
export type Ack = { status?: string; operation_id?: string; client_request_id?: string };
export type OperationStatus = { operation_id: string; status: "pending" | "confirmed" | "rejected" | "failed" | string; error_code?: number; error_message?: string };
// conferido na demo 17/12: histórico vem em items[].deal, lucro em profit.amount
export type DealItem = { event_time: string; deal: { deal_id: string; order_id: string; position_id: string; type: string; direction: string; instrument: string; volume: string; price: string; profit?: { amount: string; currency?: string }; create_time?: string } };
export type Candle = { time: string; open: number; high: number; low: number; close: number; volume?: number };

export function exnessClient(creds: ExnessCreds) {
  const key = loadPrivateKey(creds.privateKey);
  const c = { apiKey: creds.apiKey.trim(), key };
  const acc = encodeURIComponent(creds.accountId.trim());
  let ap = creds.accessPoint ?? null;

  async function discover(): Promise<ExnessResult<{ access_point: string; account_id: string }>> {
    const r = await call<{ access_point: string; account_id: string }>(creds.gateway, c, "GET", `/v1/trading/access-point?account_id=${acc}`);
    if (r.ok && r.data.access_point) ap = r.data.access_point;
    return r;
  }
  async function base(): Promise<string | ExnessError> {
    if (ap) return ap;
    const r = await discover();
    if (!r.ok) return r;
    return r.data.access_point;
  }
  // ritmo (limites lidos da conta demo em 17/12): conta 15/s no total, estado (snapshot) e velas 2/s, ordens 4/s
  const last: Record<string, number> = {};
  async function pace(path: string) {
    const kind = path.includes("/snapshot") ? "snap" : path.includes("/candles") ? "candles" : "any";
    const gap = kind === "any" ? 120 : 560;
    const wait = (last[kind] ?? 0) + gap - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last[kind] = Date.now();
  }
  async function req<T>(method: string, path: string, body?: unknown, idem?: string): Promise<ExnessResult<T>> {
    const b = await base();
    if (typeof b !== "string") return b;
    await pace(path);
    return call<T>(b, c, method, path, body, idem);
  }

  return {
    get accessPoint() {
      return ap;
    },
    discover,
    account: () => req<AccountDetails>("GET", `/v1/configuration/accounts/${acc}/account`),
    snapshot: () => req<Snapshot>("GET", `/v1/trading/accounts/${acc}/snapshot`),
    limits: () => req<Record<string, unknown>>("GET", `/v1/configuration/accounts/${acc}/limits`),
    instruments: (tradableOnly = true) => req<{ instruments?: string[] }>("GET", `/v1/configuration/accounts/${acc}/instruments?tradable_only=${tradableOnly ? "true" : "false"}`),
    conditions: (instrument: string) => req<Conditions>("GET", `/v1/configuration/accounts/${acc}/instruments/${encodeURIComponent(instrument)}/conditions`),
    // velas de um intervalo (from até to, sem incluir to) - no máximo 1000 por chamada
    candlesRange: (instrument: string, timeframe: string, from: string, to: string, priceType?: "bid" | "ask") =>
      req<{ candles?: Candle[] }>(
        "GET",
        `/v1/market-data/accounts/${acc}/candles?instrument=${encodeURIComponent(instrument)}&timeframe=${timeframe}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${priceType ? `&price_type=${priceType}` : ""}`,
      ),
    // priceType "ask" pra posição de venda (o stop da venda é tocado pelo ask)
    candles: (instrument: string, timeframe: string, from: string, count: number, priceType?: "bid" | "ask") =>
      req<{ candles?: Candle[] }>(
        "GET",
        `/v1/market-data/accounts/${acc}/candles?instrument=${encodeURIComponent(instrument)}&timeframe=${timeframe}&from=${encodeURIComponent(from)}&count=${count}${priceType ? `&price_type=${priceType}` : ""}`,
      ),
    openPosition: (o: { instrument: string; side: "buy" | "sell"; volume: string; stop_loss_price?: string; take_profit_price?: string; comment?: string }, idem?: string) =>
      req<Ack>("POST", `/v1/trading/accounts/${acc}/positions`, o, idem),
    placeOrder: (o: { instrument: string; side?: "buy" | "sell"; type: "limit" | "stop" | "sltp"; volume?: string; price?: string; position_id?: string; stop_loss_price?: string; take_profit_price?: string }, idem?: string) =>
      req<Ack>("POST", `/v1/trading/accounts/${acc}/orders`, o, idem),
    modifyOrder: (orderId: string, o: { price?: string; stop_loss_price?: string | null; take_profit_price?: string | null }, idem?: string) =>
      req<Ack>("PATCH", `/v1/trading/accounts/${acc}/orders/${encodeURIComponent(orderId)}`, o, idem),
    cancelOrder: (orderId: string, idem?: string) => req<Ack>("DELETE", `/v1/trading/accounts/${acc}/orders/${encodeURIComponent(orderId)}`, undefined, idem),
    closePosition: (positionId: string, volume?: string, idem?: string) =>
      req<Ack>("DELETE", `/v1/trading/accounts/${acc}/positions/${encodeURIComponent(positionId)}${volume ? `?volume=${encodeURIComponent(volume)}` : ""}`, undefined, idem),
    operation: (operationId: string) => req<OperationStatus>("GET", `/v1/trading/accounts/${acc}/operations/${encodeURIComponent(operationId)}`),
    deals: (from: string, limit = 100) => req<{ items?: DealItem[]; has_more?: boolean; cursor?: string }>("GET", `/v1/history/accounts/${acc}/deals?from=${encodeURIComponent(from)}&limit=${limit}`),
  };
}

// espera a operação (as ordens são assíncronas: a Exness responde 202 e confirma depois)
export async function waitOperation(cl: ReturnType<typeof exnessClient>, operationId: string, ms = 8000) {
  const end = Date.now() + ms;
  let last: ExnessResult<OperationStatus> | null = null;
  while (Date.now() < end) {
    last = await cl.operation(operationId);
    if (last.ok && last.data.status !== "pending") return last;
    await new Promise((r) => setTimeout(r, 400));
  }
  return last;
}

// arredonda o lote pro passo do ativo (sempre pra baixo, nunca acima do pedido)
export function fitVolume(v: number, cond: Conditions) {
  const step = Number(cond.volume_step ?? "0.01") || 0.01;
  const min = Number(cond.volume_min ?? step) || step;
  const max = Number(cond.volume_max ?? 100) || 100;
  const dec = Math.max(0, (cond.volume_step ?? "0.01").split(".")[1]?.length ?? 2);
  const n = Math.min(max, Math.floor(v / step + 1e-9) * step);
  return n < min ? null : n.toFixed(dec);
}

export const fmtPrice = (p: number, digits: number) => p.toFixed(Math.max(0, digits));
