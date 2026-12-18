import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// 17/12: link "não quero mais receber" dos emails de divulgação (semanal e funil Exness). Assinado com a chave do servidor:
// ninguém descadastra outra pessoa trocando o id do link.
const key = () => `aix-optout:${process.env.SETTINGS_KEY || process.env.LICENSE_SECRET || ""}`;
export const optOutSig = (userId: string) => createHmac("sha256", key()).update(userId).digest("hex").slice(0, 32);
export const optOutUrl = (userId: string, lang: string) => `https://app.aixtradex.com/api/unsubscribe?u=${userId}&s=${optOutSig(userId)}&l=${lang}`;
export function optOutOk(userId: string, sig: string) {
  const want = optOutSig(userId);
  return sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}
