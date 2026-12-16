import "server-only";
import { getSetting, setSetting } from "@/lib/config";
import { decryptSecret } from "@/lib/secret-box";

// 16/12: API de parceiro da Exness (área do parceiro my.exnessaffiliates.com) - confere se um cliente está vinculado ao IB do Alesson,
// pro desconto de corretora parceira. A Exness não dá "chave": entra com o email e a senha da área de parceiro (POST /api/auth/ com
// login + password, conferido em 16/12) e devolve um token. A senha fica CRIPTOGRAFADA no banco (secret-box) e só sai daqui pra Exness.
const BASE = "https://my.exnessaffiliates.com";
const UA = "AiXTradeX-portal/1.0";

export type ExnessPartnerSettings = {
  login?: string;
  passBox?: string;
  savedAt?: string;
  savedBy?: string;
  lastTest?: { at: string; ok: boolean; error?: string };
  scheme?: "JWT" | "Bearer"; // formato do cabeçalho que a Exness aceitou
  emailField?: string; // nome do campo do email na conferência (a Exness confirma no erro de validação)
};

export type Affiliation = { ok: true; affiliated: boolean; accounts: string[]; clientUid: string | null } | { ok: false; error: string };

export async function getExnessSettings(): Promise<ExnessPartnerSettings> {
  return (await getSetting("exness_partner")) ?? {};
}

export async function getExnessCreds() {
  const s = await getExnessSettings();
  const password = decryptSecret(s.passBox);
  return s.login && password ? { login: s.login, password } : null;
}

// token em memória (o site roda num processo só); renova sozinho quando a Exness recusa
let tokenCache: { login: string; token: string; at: number } | null = null;
const TOKEN_MS = 50 * 60_000;

async function call(path: string, init: { method: "GET" | "POST"; body?: unknown; token?: string; scheme?: string }) {
  const res = await fetch(`${BASE}${path}`, {
    method: init.method,
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(init.token ? { Authorization: `${init.scheme ?? "JWT"} ${init.token}` } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

const errText = (r: { status: number; json: Record<string, unknown> | null; text: string }) => {
  const details = Array.isArray(r.json?.details) ? (r.json!.details as { field?: string; message?: string }[]).map((d) => `${d.field ?? ""}: ${d.message ?? ""}`).join("; ") : "";
  const msg = (r.json?.message as string) || (r.json?.detail as string) || r.text.slice(0, 120);
  return `HTTP ${r.status}${msg ? ` - ${msg}` : ""}${details ? ` (${details})` : ""}`;
};

// login na área de parceiro -> token
export async function exnessLogin(login: string, password: string): Promise<{ ok: true; token: string } | { ok: false; error: string; auth?: boolean }> {
  try {
    const r = await call("/api/auth/", { method: "POST", body: { login, password } });
    const token = (r.json?.token ?? r.json?.access ?? r.json?.jwt ?? r.json?.access_token) as string | undefined;
    if (r.status >= 200 && r.status < 300 && token) return { ok: true, token };
    return { ok: false, error: errText(r), auth: r.status === 400 || r.status === 401 || r.status === 403 };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// Um login por vez e, se a Exness recusou, espera 5 min antes de tentar de novo (vários logins errados seguidos podem travar a área de parceiro).
let pending: Promise<string> | null = null;
let failed: { at: number; error: string } | null = null;
const FAIL_WAIT_MS = 5 * 60_000;

async function token(force = false) {
  const creds = await getExnessCreds();
  if (!creds) return null;
  if (!force && tokenCache && tokenCache.login === creds.login && Date.now() - tokenCache.at < TOKEN_MS) return tokenCache.token;
  if (failed && Date.now() - failed.at < FAIL_WAIT_MS) throw new Error(failed.error);
  if (!pending) {
    pending = (async () => {
      const r = await exnessLogin(creds.login, creds.password);
      if (!r.ok) {
        failed = { at: Date.now(), error: r.error };
        throw new Error(r.error);
      }
      failed = null;
      tokenCache = { login: creds.login, token: r.token, at: Date.now() };
      return r.token;
    })().finally(() => {
      pending = null;
    });
  }
  return pending;
}

// chamada autenticada: tenta o formato que já funcionou (JWT ou Bearer); recusou = token novo e o outro formato
async function authed(path: string, method: "GET" | "POST", body?: unknown) {
  const s = await getExnessSettings();
  const first = s.scheme ?? "JWT";
  let t = await token();
  if (!t) return null;
  let r = await call(path, { method, body, token: t, scheme: first });
  if (r.status !== 401 && r.status !== 403) return r;
  t = await token(true);
  for (const scheme of [first, first === "JWT" ? "Bearer" : "JWT"] as const) {
    r = await call(path, { method, body, token: t!, scheme });
    if (r.status !== 401 && r.status !== 403) {
      if (scheme !== s.scheme) await setSetting("exness_partner", { ...(await getExnessSettings()), scheme });
      return r;
    }
  }
  return r;
}

// teste da conexão: login + resumo do parceiro
export async function exnessTest(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = await authed("/api/partner/summary/", "GET");
    if (!r) return { ok: false, error: "Sem login salvo." };
    if (r.status >= 200 && r.status < 300) return { ok: true };
    return { ok: false, error: errText(r) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// cache curto por email (a lista de pedidos não chama a Exness a cada página)
const affCache = new Map<string, { v: Affiliation; at: number }>();
const AFF_MS = 30 * 60_000;

// O cliente (pelo email da conta na Exness) está vinculado ao IB? Devolve as contas dele sob o parceiro.
export async function exnessAffiliation(email: string, fresh = false): Promise<Affiliation> {
  const key = email.trim().toLowerCase();
  const hit = affCache.get(key);
  if (!fresh && hit && Date.now() - hit.at < AFF_MS) return hit.v;
  let v: Affiliation;
  try {
    const s = await getExnessSettings();
    let field = s.emailField ?? "email";
    let r = await authed("/api/partner/affiliation/", "POST", { [field]: key });
    if (!r) return { ok: false, error: "A conexão com a Exness não está configurada." };
    // nome do campo diferente: a Exness diz no erro de validação qual ela espera
    if (r.status === 400 && Array.isArray(r.json?.details)) {
      const want = (r.json!.details as { field?: string; code?: string }[]).find((d) => d.code === "required" && d.field && /mail/i.test(d.field))?.field;
      if (want && want !== field) {
        field = want;
        r = (await authed("/api/partner/affiliation/", "POST", { [field]: key }))!;
        if (r.status >= 200 && r.status < 300) await setSetting("exness_partner", { ...(await getExnessSettings()), emailField: field });
      }
    }
    if (r.status >= 200 && r.status < 300 && r.json) {
      const j = r.json;
      const accounts = Array.isArray(j.accounts) ? (j.accounts as unknown[]).map(String) : [];
      v = { ok: true, affiliated: j.affiliation === true || j.affiliation === "true" || j.affiliated === true, accounts, clientUid: (j.client_uid as string) ?? null };
    } else v = { ok: false, error: errText(r) };
  } catch (error) {
    v = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  if (v.ok) affCache.set(key, { v, at: Date.now() });
  return v;
}

export function forgetExnessToken() {
  tokenCache = null;
  failed = null;
  affCache.clear();
}

// Resultado curto pra compra/renovação: ok = no IB, no = a Exness diz que não está, error = não deu pra conferir, null = conexão desligada.
export async function exnessCheck(email: string): Promise<"ok" | "no" | "error" | null> {
  if (!(await getExnessCreds())) return null;
  const r = await exnessAffiliation(email);
  return !r.ok ? "error" : r.affiliated ? "ok" : "no";
}

// 16/12: confere os cadastros na Exness aos poucos (rotina de cada minuto): nunca conferido primeiro, depois quem passou de 3 dias.
// Guarda ok/no e as contas no users. Erro = tenta de novo em 1 dia. Emails de teste (.invalid) ficam de fora.
export async function syncExnessClients(limit = 6) {
  if (!(await getExnessCreds())) return { checked: 0 };
  const { db, schema } = await import("@/lib/db");
  const { and, asc, isNull, lt, notLike, or, sql } = await import("drizzle-orm");
  const due = await db()
    .select({ id: schema.users.id, email: schema.users.email })
    .from(schema.users)
    .where(and(notLike(schema.users.email, "%.invalid"), or(isNull(schema.users.exnessCheckedAt), lt(schema.users.exnessCheckedAt, sql`now() - interval '3 days'`))))
    .orderBy(sql`${schema.users.exnessCheckedAt} asc nulls first`, asc(schema.users.createdAt))
    .limit(limit);
  let checked = 0;
  for (const u of due) {
    const r = await exnessAffiliation(u.email);
    const { eq } = await import("drizzle-orm");
    if (r.ok) {
      await db().update(schema.users).set({ exnessIb: r.affiliated ? "ok" : "no", exnessAccounts: r.affiliated ? r.accounts : [], exnessCheckedAt: new Date() }).where(eq(schema.users.id, u.id));
    } else {
      await db().update(schema.users).set({ exnessIb: "error", exnessCheckedAt: new Date(Date.now() - 2 * 86_400_000) }).where(eq(schema.users.id, u.id));
      if (/Authentication|401|403/.test(r.error)) break; // login recusado: para e espera (o token() já segura 5 min)
    }
    checked++;
  }
  return { checked };
}

// Corretora pelo nome do servidor do MT4 que o robô manda (ex.: "Exness-MT4Real12", "FPMarkets-Live2")
export function brokerOfServer(server: string | null | undefined): "exness" | "fpmarkets" | "tickmill" | "vantage" | "other" | null {
  if (!server) return null;
  const s = server.toLowerCase();
  if (s.includes("exness")) return "exness";
  if (s.includes("fpmarkets") || s.includes("fp markets") || s.startsWith("fpm")) return "fpmarkets";
  if (s.includes("tickmill")) return "tickmill";
  if (s.includes("vantage")) return "vantage";
  return "other";
}
