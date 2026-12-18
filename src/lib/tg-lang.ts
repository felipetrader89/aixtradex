import "server-only";
import { eq, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// 18/12 (Alesson: "o bot tem enviado as mensagens automáticas em inglês para clientes brasileiros"): o idioma do Telegram da
// pessoa (language_code) é o idioma do APLICATIVO, e muito brasileiro usa o Telegram em inglês. Ordem pra decidir o idioma:
// 1) cliente cadastrado (Telegram ligado, @ na ficha ou email escrito na mensagem) -> país do celular do cadastro;
// 2) o que a pessoa escreveu (palavras e letras do português/espanhol/inglês);
// 3) o idioma já guardado da conversa; 4) o idioma do aplicativo.
export type Lang = "pt" | "en" | "es";

export const appLang = (code?: string | null): Lang => (code?.startsWith("pt") ? "pt" : code?.startsWith("es") ? "es" : "en");

const PT_CODES = ["351", "244", "258", "238", "245", "239", "670", "55"];
const ES_CODES = ["1809", "1829", "1849", "591", "593", "595", "598", "502", "503", "504", "505", "506", "507", "240", "34", "51", "52", "53", "54", "56", "57", "58"];
const PT_COUNTRIES = new Set(["BR", "PT", "AO", "MZ", "CV", "GW", "ST", "TL", "BRASIL", "BRAZIL", "PORTUGAL", "ANGOLA", "MOÇAMBIQUE", "MOZAMBIQUE"]);
const ES_COUNTRIES = new Set(["ES", "MX", "AR", "CL", "CO", "PE", "VE", "EC", "BO", "PY", "UY", "GT", "SV", "HN", "NI", "CR", "PA", "CU", "DO", "GQ", "ESPAÑA", "ESPANHA", "SPAIN", "MÉXICO", "MEXICO", "ARGENTINA", "CHILE", "COLOMBIA", "COLÔMBIA", "PERU", "PERÚ", "VENEZUELA", "EQUADOR", "ECUADOR", "BOLIVIA", "BOLÍVIA", "PARAGUAI", "PARAGUAY", "URUGUAI", "URUGUAY"]);

// idioma pelo cadastro: código do país do celular (E.164) ou o país escrito
export function profileLang(phone?: string | null, country?: string | null): Lang | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d) {
    for (const c of ES_CODES) if (c.length === 4 && d.startsWith(c)) return "es";
    for (const c of PT_CODES) if (d.startsWith(c)) return "pt";
    for (const c of ES_CODES) if (d.startsWith(c)) return "es";
    return "en";
  }
  const k = (country ?? "").trim().toUpperCase();
  if (PT_COUNTRIES.has(k)) return "pt";
  if (ES_COUNTRIES.has(k)) return "es";
  return null;
}

// palavras que só (ou quase só) aparecem num dos 3 idiomas - "como", "para", "amigo" ficam de fora por serem dos dois
const WORDS: Record<Lang, string[]> = {
  pt: ["opa", "oi", "ola", "olá", "bom dia", "boa tarde", "boa noite", "obrigado", "obrigada", "obg", "valeu", "vlw", "voce", "você", "vc", "vcs", "tudo bem", "tudo bom", "beleza", "blz", "quero", "queria", "gostaria", "preciso", "nao", "não", "sim", "pra", "robo", "robô", "conta", "quanto", "custa", "ajuda", "licença", "licenca", "irmão", "irmao", "meu", "minha", "estou", "tô", "também", "tambem", "então", "entao", "aqui", "agora", "ainda", "consigo", "posso", "fazer", "certo", "muito", "obrigadão", "kkk", "kkkk", "rs"],
  es: ["hola", "gracias", "buenos", "buenas", "quiero", "quisiera", "necesito", "cuanto", "cuánto", "cuesta", "usted", "por favor", "qué", "cómo", "puedo", "tengo", "cuenta", "ayuda", "licencia", "hermano", "estoy", "también", "entonces", "ahora", "todavía", "muchas", "muy", "bien", "jaja", "jajaja", "sí", "señor"],
  en: ["hi", "hello", "hey", "thanks", "thank", "please", "want", "need", "how", "price", "account", "help", "buy", "good", "bro", "friend", "what", "can", "the", "is", "are", "you", "my", "i'm", "im", "and", "this", "ok thanks", "yes", "license", "works", "lol"],
};

export function textLang(text?: string | null): Lang | null {
  const t = ` ${(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ")} `;
  if (!t.trim()) return null;
  const score: Record<Lang, number> = { pt: 0, es: 0, en: 0 };
  if (/[ãõç]/.test(t)) score.pt += 2;
  if (/[ñ¿¡]/.test(text ?? "")) score.es += 2;
  for (const l of ["pt", "es", "en"] as Lang[]) for (const w of WORDS[l]) if (t.includes(` ${w} `)) score[l] += 1;
  const best = (["pt", "es", "en"] as Lang[]).sort((a, b) => score[b] - score[a]);
  if (score[best[0]] === 0 || score[best[0]] === score[best[1]]) return null;
  return best[0];
}

// cliente cadastrado ligado a esse Telegram (chat do bot, @ da ficha) ou dono do email escrito na mensagem
export async function customerLang(o: { tgUser?: number | string | null; username?: string | null; text?: string | null; userId?: string | null }): Promise<Lang | null> {
  const conds = [];
  if (o.userId) conds.push(eq(schema.users.id, o.userId));
  if (o.tgUser) conds.push(eq(schema.users.tgChat, String(o.tgUser)));
  if (o.username) conds.push(sql`lower(${schema.users.tgUsername}) = ${o.username.replace(/^@/, "").toLowerCase()}`);
  const email = (o.text ?? "").match(/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i)?.[0]?.toLowerCase();
  if (email) conds.push(sql`lower(${schema.users.email}) = ${email}`);
  if (!conds.length) return null;
  const [u] = await db().select({ phone: schema.users.phone, country: schema.users.country }).from(schema.users).where(or(...conds)).limit(1);
  return u ? profileLang(u.phone, u.country) : null;
}
