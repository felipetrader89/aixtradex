import "server-only";
import { headers } from "next/headers";

// LIMITE DE TENTATIVAS (2026-11-30, revisão de segurança antes do lançamento). O site roda num processo só na VPS,
// então um contador em memória basta: pedir código de login, conferir código, criar pedido, pedir acesso e registrar visita
// têm um teto por IP (e por email quando faz sentido). Reiniciar o site zera os contadores - aceitável.
type Bucket = { hits: number[] };
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) if (!b.hits.length || now - b.hits[b.hits.length - 1] > 3_600_000) buckets.delete(key);
}

// true = pode seguir; false = passou do limite (max tentativas dentro de windowMs).
export function allow(key: string, max: number, windowMs: number) {
  const now = Date.now();
  sweep(now);
  const b = buckets.get(key) ?? { hits: [] };
  b.hits = b.hits.filter((t) => now - t < windowMs);
  if (b.hits.length >= max) {
    buckets.set(key, b);
    return false;
  }
  b.hits.push(now);
  buckets.set(key, b);
  return true;
}

// IP real do visitante: o Caddy (v2.11) descarta o X-Forwarded-For que vem de fora e coloca o dele.
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export function ipFromRequest(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}
