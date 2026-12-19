import "server-only";
import type { ParamPolicy } from "@/lib/robot-options";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { PAYMENT_METHODS, type MethodKey, type PublicPaymentMethod } from "@/lib/payment-methods";

// Configurações editáveis no admin (/admin/settings). Ficam na tabela `settings`; o que não foi salvo lá
// cai no .env do servidor (é assim que funcionava antes, então nada quebra).

export type BinanceTest = {
  at: string;
  ok: boolean;
  error?: string;
  permissions?: {
    reading: boolean;
    trading: boolean;
    withdrawals: boolean;
    transfers: boolean;
    ipRestrict: boolean;
  };
  deposits24h?: number;
  payOk?: boolean;
  payError?: string;
};

export type BinanceSettings = {
  apiKey?: string;
  apiSecretBox?: string;
  autoPay?: boolean;
  savedAt?: string;
  savedBy?: string;
  lastTest?: BinanceTest;
  walletCheck?: { at: string; results: Partial<Record<MethodKey, "ok" | "different" | "error">>; binanceAddresses?: Partial<Record<MethodKey, string>> };
};

export type SmtpSettings = { host?: string; port?: number; user?: string; passBox?: string; from?: string };
// self = carteira própria (autocustódia): o site lê a rede direto (src/lib/chain-watch.ts), sem a Binance no meio.
export type WalletSettings = Partial<Record<MethodKey, { value: string; enabled: boolean; self?: boolean }>>;
export type AdminSettings = { emails: string[] };
// Ai X Intelligence: análise escrita pela IA (Claude). clientDaily = análises por conta a cada 24 h pros clientes (0 = só o admin).
// scanDaily = leituras de velas (pares) por conta a cada 24 h, pedidas por clientes (0 = sem limite). Admin e a reanálise diária do Assistente não contam.
export type AiSettings = { apiKeyBox?: string; keyHint?: string; clientDaily?: number; scanDaily?: number; biasEvery?: number; reviewDaily?: number; reviewEvery?: number; biasNews?: boolean; savedAt?: string; savedBy?: string; lastTest?: { at: string; ok: boolean; error?: string } };

type SettingsMap = {
  binance_config: BinanceSettings;
  // 17/12: Ai X Cloud fora do ar (vigia do admin) - desde quando e se já avisou o celular
  cloud_outage: { since?: string; notified?: boolean } | null;
  // 17/12: idioma escolhido por quem fala com o bot do Telegram (chat -> pt/en/es)
  tg_lang: Record<string, "pt" | "en" | "es">;
  smtp: SmtpSettings;
  wallets: WalletSettings;
  chain: { tronKeyBox?: string; tronKeyHint?: string; savedAt?: string; savedBy?: string }; // chave do TronGrid (2026-11-30)
  chainWatch: import("@/lib/chain-watch").ChainWatchState;
  admins: AdminSettings;
  signals_unit: { unit: "r" | "pips" | "pts" | "usd" }; // 2026-12-09: unidade do placar da sala (lib/score-unit.ts)
  upgrade_offer: { flat: number }; // 2026-12-09: crédito mínimo da Mensal → Vitalícia pra quem não tem pagamento no portal (lib/offers.ts)
  ai: AiSettings;
  // 2026-11-29: chaves do aviso no aparelho (Web Push); a privada criptografada (src/lib/push.ts)
  push: { publicKey: string; privateBox: string; createdAt?: string };
  founder: Partial<import("@/lib/founder").FounderConfig>;
  sounds: Partial<import("@/lib/sound-catalog").SoundConfig>; // 2026-12-05: sons dos avisos (Admin → Configurações → Sons e avisos)
  affiliate: Partial<import("@/lib/affiliates").AffiliateConfig>; // 2026-12-05: regras do Indique e ganhe (Admin → Configurações)
  showcase: { login: string };
  aiBudget: { daily?: number; alertPct?: number }; // limite diário de gasto da IA em US$ (2026-11-30)
  aiBudgetState: { day?: string; level?: number };
  newsBriefing: { at: number; groups: Record<string, { pt: string; en: string | null; es: string | null }> }; // resumo único de notícias (2026-11-30)
  // 2026-11-29: aparência dos painéis no computador (Configurações → Aparência)
  // 2026-12-06: Ai X Book - contas do admin publicadas na página pública /book (lib/book.ts)
  book: { accounts: { login: string; label: string; since?: string }[] };
  ui: { adminMenu?: string; clientMenu?: string; adminMobile?: string; clientMobile?: string; mobileRev?: number; feedDesktop?: string; homeMenuPos?: string; homeMenuStyle?: string };
  // ddCap/ddDefault = primeira versão (só rebaixamento); policy = permissões de todos os parâmetros (v6.9).
  robot: {
    ddCap?: number;
    ddDefault?: number;
    policy?: Partial<Record<string, Partial<ParamPolicy>>>;
    // 2026-12-03: estratégia do banco que já vem ligada (Estratégia 1) nas contas que nunca foram configuradas
    defaultStrategy?: { bankId: string; symbols: string[] } | null;
  };
  // 2026-12-03: padrões do Ai X Signals (Connector) de quem ainda não configurou - Configurações → Ai X Signals
  signalDefaults: Partial<import("@/lib/signal-options").SignalValues>;
  // 2026-12-16: login da área de parceiro da Exness (senha criptografada) - confere o vínculo IB do cliente (lib/exness-partner.ts)
  exness_partner: import("@/lib/exness-partner").ExnessPartnerSettings;
  // 2026-12-16: email automático de retorno pra cliente sumido (lib/reengage.ts) - liga/desliga em Admin → Atendimento
  reengage: { enabled?: boolean; at?: string; by?: string };
  // 2026-12-17: funil da Exness (cliente fora do IB, dias 3/5/7) e email semanal - liga/desliga em Admin → Atendimento
  exness_nudge: { enabled?: boolean; at?: string; by?: string };
  weekly_digest: { enabled?: boolean; at?: string; by?: string; lastRun?: string };
  // 2026-12-16: bot do Telegram da Central de Atendimento (token criptografado; lib/inbox.ts)
  telegram_bot: { tokenBox?: string; username?: string; secret?: string; welcome?: Partial<Record<"pt" | "en" | "es", string>>; autoReply?: boolean; funnel?: boolean; savedAt?: string; savedBy?: string };
  // 17/12: cadastro grátis em andamento dentro do bot (chat -> passo e dados)
  tg_flow: Record<string, unknown>;
  // 18/12: posts automáticos nos grupos (lib/tg-posts.ts) e sequência do privado (lib/tg-funnel.ts) - liga/desliga em Admin → Telegram
  tg_posting: { enabled?: boolean; slots?: Partial<Record<"s08" | "s14" | "s21" | "poll", boolean>>; targets?: boolean; targetsMax?: number; drip?: boolean; challenge?: boolean; at?: string; by?: string };
  // 18/12: Telegram Business (o bot atendendo o privado pessoal do Alesson) - conexão e conversas em que o Alesson respondeu (bot fica quieto)
  tg_business: { id?: string; owner?: number; canReply?: boolean; enabled?: boolean; auto?: boolean; ai?: boolean; at?: string; quiet?: Record<string, number> };
  // 18/12: mensagens do bot no grupo pra apagar depois (resposta de comando, boas-vindas) e entradas únicas do login pelo Telegram
  // 18/12: resumo da semana da conta no Telegram (sábado) - lib/tg-weekly.ts
  tg_weekly: { enabled?: boolean; lastRun?: string };
  tg_cleanup: { chat: string; msg: number; at: number }[];
  tg_magic: Record<string, number>;
  // 18/12: desafio da semana (lib/tg-challenge.ts) - semana (segunda em Brasília) -> sorteio e ganhador
  tg_challenge: Record<string, import("@/lib/tg-challenge").ChallengeWeek>;
  // 18/12: links de convite com nome criados no Admin → Telegram (quem entra por cada um fica em tg_members.via)
  tg_links: { chat: string; name: string; link: string; approval: boolean; at: string }[];
};

// Cache curto em memória (o site roda num processo só): evita ir no banco a cada página.
const cache = new Map<string, { value: unknown; at: number }>();
const CACHE_MS = 15_000;

export async function getSetting<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K] | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as SettingsMap[K] | null;
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, key));
  const value = (row?.value as SettingsMap[K]) ?? null;
  cache.set(key, { value, at: Date.now() });
  return value;
}

export async function setSetting<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]) {
  await db()
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
  cache.delete(key);
}

export async function logEvent(actor: string, action: string, detail?: string) {
  try {
    await db().insert(schema.adminEvents).values({ actor, action, detail: detail?.slice(0, 1000) ?? null });
  } catch (error) {
    console.error("logEvent", error);
  }
}

export async function recentEvents(limit = 50) {
  return db().select().from(schema.adminEvents).orderBy(desc(schema.adminEvents.createdAt)).limit(limit);
}

export const seal = encryptSecret;

//--- Binance ---------------------------------------------------------------------------------------------------------
export type BinanceCreds = { apiKey: string; apiSecret: string; source: "admin" | "env" };

export async function getBinanceSettings() {
  return (await getSetting("binance_config")) ?? {};
}

export async function getBinanceCreds(): Promise<BinanceCreds | null> {
  const saved = await getBinanceSettings();
  const secret = decryptSecret(saved.apiSecretBox);
  if (saved.apiKey && secret) return { apiKey: saved.apiKey, apiSecret: secret, source: "admin" };
  if (process.env.BINANCE_API_KEY && process.env.BINANCE_API_SECRET) {
    return { apiKey: process.env.BINANCE_API_KEY, apiSecret: process.env.BINANCE_API_SECRET, source: "env" };
  }
  return null;
}

// Confirmação automática ligada = tem chave + o admin não desligou o interruptor.
// Binance conectada e com o pagamento automático ligado (os endereços da Binance confirmam sozinhos).
export async function isBinanceAutoActive() {
  const [creds, saved] = await Promise.all([getBinanceCreds(), getBinanceSettings()]);
  return Boolean(creds) && saved.autoPay !== false;
}

// Algum caminho automático ligado: Binance ou carteira própria (lida na rede). Com ele o pedido ganha o valor exato.
export async function isAutoPayActive() {
  const [binance, wallets, saved] = await Promise.all([isBinanceAutoActive(), getWallets(), getBinanceSettings()]);
  return binance || (saved.autoPay !== false && wallets.some((w) => w.self && w.enabled && w.value));
}

//--- IA (Claude) -----------------------------------------------------------------------------------------------------
export const AI_CLIENT_DAILY_DEFAULT = 3;
export const SCAN_DAILY_DEFAULT = 60;
export const SCAN_DAILY_OPTIONS = [0, 30, 60, 100, 200, 500];
// v7.5: de quantas em quantas horas o trader sênior (IA) relê cada ativo (0 = desligado)
export const BIAS_EVERY_DEFAULT = 8;
// Comentarista IA: comentários de operação por conta a cada 24 h (0 = desligado)
export const REVIEW_DAILY_DEFAULT = 20;
export const REVIEW_DAILY_OPTIONS = [0, 10, 20, 50, 100];
// Comentarista IA (2026-11-29): 0 = comenta cada operação (e os momentos ao vivo); 15/30/60 = um resumo das operações fechadas a cada X minutos
// (conta com muitas operações por dia não estoura o limite e a Sala fica compacta). No modo resumo o teto é o número de períodos do dia.
export const REVIEW_EVERY_DEFAULT = 30;
export const REVIEW_EVERY_OPTIONS = [0, 15, 30, 60];
export const BIAS_EVERY_OPTIONS = [0, 1, 2, 4, 8, 12, 24];

export async function getAiSettings(): Promise<AiSettings> {
  return (await getSetting("ai")) ?? {};
}

// Chave salva no painel (criptografada) ou, se não tiver, a do .env do servidor.
export async function getAiKey(): Promise<{ key: string; source: "admin" | "env" } | null> {
  const saved = await getAiSettings();
  const key = decryptSecret(saved.apiKeyBox);
  if (key) return { key, source: "admin" };
  if (process.env.ANTHROPIC_API_KEY) return { key: process.env.ANTHROPIC_API_KEY, source: "env" };
  return null;
}

//--- Email (SMTP) ----------------------------------------------------------------------------------------------------
export type SmtpConfig = { host: string; port: number; user: string; pass: string | null; from: string; source: "admin" | "env" };

export async function getSmtpConfig(): Promise<SmtpConfig> {
  const saved = (await getSetting("smtp")) ?? {};
  const pass = decryptSecret(saved.passBox) ?? process.env.SMTP_PASS ?? null;
  const user = saved.user || process.env.SMTP_USER || "";
  return {
    host: saved.host || process.env.SMTP_HOST || "smtp.hostinger.com",
    port: saved.port || Number(process.env.SMTP_PORT ?? 465),
    user,
    pass,
    from: saved.from || process.env.EMAIL_FROM || `Ai X TradeX <${user}>`,
    source: saved.passBox || saved.user ? "admin" : "env",
  };
}

//--- Carteiras -------------------------------------------------------------------------------------------------------
export async function getWallets() {
  const saved = (await getSetting("wallets")) ?? {};
  return PAYMENT_METHODS.map((m) => ({
    ...m,
    value: saved[m.key]?.value ?? m.defaultValue,
    enabled: saved[m.key]?.enabled ?? true,
    self: Boolean(saved[m.key]?.self),
  }));
}

export async function getPublicPaymentMethods(): Promise<PublicPaymentMethod[]> {
  const [wallets, binance, saved] = await Promise.all([getWallets(), isBinanceAutoActive(), getBinanceSettings()]);
  return wallets
    .filter((w) => w.enabled && w.value)
    .map((w) => ({ key: w.key, value: w.value, auto: w.auto && (w.self ? saved.autoPay !== false : binance) }));
}

//--- Administradores -------------------------------------------------------------------------------------------------
const normalize = (e: string) => e.trim().toLowerCase();

// Os do .env (ADMIN_EMAILS) são os principais e não podem ser removidos pelo painel.
export async function getAdminEmails() {
  const owners = (process.env.ADMIN_EMAILS ?? "").split(",").map(normalize).filter(Boolean);
  const extra = ((await getSetting("admins"))?.emails ?? []).map(normalize).filter((e) => !owners.includes(e));
  return { owners, extra, all: [...owners, ...extra] };
}

export async function isAdmin(email: string) {
  return (await getAdminEmails()).all.includes(normalize(email));
}
