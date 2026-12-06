import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAiKey } from "@/lib/config";
import { aiAllowed, logAiUsage, MODEL_FOR } from "@/lib/ai-usage";
import { calendarEvents, type CalEvent } from "@/lib/market-news";

// CENTRAL DE NOTÍCIAS COM IA (2026-12-06, pendência antiga "IA lê calendário + notícias + cenário e sugere a ordem").
// Pra cada notícia de impacto ALTO que vem pela frente (72 h), a IA escreve UMA vez o plano (pt/en/es): o que é, o que acontece se
// vier acima / abaixo do esperado, os pares que mexem e o que fazer (esperar, estratégia de notícias, ficar de fora).
// Gerado pela rotina de cada minuto (no máximo 2 por rodada, dentro do limite diário da IA) e guardado em news_briefs.
export type Brief = { what: string; up: string; down: string; pairs: string[]; plan: string };
export type NewsEvent = { key: string; at: number; country: string; title: string; impact: "High" | "Medium"; forecast: string | null; previous: string | null; brief: Record<string, Brief> | null };

export const eventKey = (e: CalEvent) => `${e.date}|${e.country}|${e.title}`.slice(0, 200);

export async function upcomingNews(hours = 72, withMedium = true): Promise<NewsEvent[]> {
  const now = Date.now();
  const list = (await calendarEvents())
    .filter((e) => e.impact === "High" || (withMedium && e.impact === "Medium"))
    .map((e) => ({ e, at: Date.parse(e.date) }))
    .filter(({ at }) => Number.isFinite(at) && at > now - 2 * 3_600_000 && at < now + hours * 3_600_000)
    .sort((a, b) => a.at - b.at);
  const keys = list.map(({ e }) => eventKey(e));
  const rows = keys.length ? await db().select().from(schema.newsBriefs).where(inArray(schema.newsBriefs.key, keys)) : [];
  const byKey = new Map(rows.map((r) => [r.key, r.brief]));
  return list.map(({ e, at }) => ({
    key: eventKey(e),
    at,
    country: e.country,
    title: e.title,
    impact: e.impact === "High" ? "High" : "Medium",
    forecast: e.forecast || null,
    previous: e.previous || null,
    brief: (byKey.get(eventKey(e)) as Record<string, Brief> | undefined) ?? null,
  }));
}

const SYSTEM = `Você é o trader sênior da Ai X TradeX (robôs de forex/ouro no MT4). Para UMA notícia do calendário econômico, escreva um plano curto e prático pro cliente.
Responda SÓ com JSON válido, sem texto fora dele, neste formato:
{"pt":{"what":"...","up":"...","down":"...","pairs":["XAUUSD","EURUSD"],"plan":"..."},"en":{...},"es":{...}}
- what: o que a notícia mede e por que importa (1-2 frases simples, sem jargão).
- up: o que costuma acontecer se o número vier ACIMA do previsto (moeda e pares, direção provável).
- down: o que costuma acontecer se vier ABAIXO do previsto.
- pairs: 3 a 6 ativos mais afetados (XAUUSD, EURUSD, GBPUSD, USDJPY, US30, NAS100, BTCUSD...).
- plan: o que fazer (ex.: o robô pausa antes/depois; quem usa a estratégia de notícias deixa as ordens pendentes armadas; quem opera na mão espera o primeiro candle fechar). Nada de promessa de lucro; lembre que notícia forte tem spread alto e pulos de preço.
Português do Brasil em "pt", inglês global em "en", espanhol em "es". Cada campo com no máximo 280 caracteres.`;

async function briefFor(apiKey: string, e: CalEvent): Promise<{ brief: Record<string, Brief>; model: string } | null> {
  const client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 1 });
  const r = await client.messages.create({
    model: MODEL_FOR.brief,
    max_tokens: 3000,
    system: SYSTEM,
    messages: [{ role: "user", content: `Notícia: ${e.title}\nMoeda: ${e.country}\nQuando (UTC): ${new Date(e.date).toISOString()}\nImpacto: ${e.impact}\nPrevisto: ${e.forecast || "-"}\nAnterior: ${e.previous || "-"}` }],
  });
  await logAiUsage("brief", r.model, r.usage);
  const text = r.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("")
    .trim();
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, Brief>;
    const ok = ["pt", "en", "es"].every((l) => j[l] && typeof j[l].what === "string" && typeof j[l].plan === "string");
    if (!ok) return null;
    for (const l of ["pt", "en", "es"]) j[l].pairs = (Array.isArray(j[l].pairs) ? j[l].pairs : []).map(String).slice(0, 6);
    return { brief: j, model: r.model };
  } catch {
    return null;
  }
}

// Rotina de cada minuto: gera os planos que faltam (impacto alto, próximas 72 h), no máximo `max` por rodada.
export async function ensureNewsBriefs(max = 2) {
  if (!(await aiAllowed("brief"))) return 0;
  const key = await getAiKey();
  if (!key) return 0;
  const now = Date.now();
  const events = (await calendarEvents()).filter((e) => e.impact === "High" && Date.parse(e.date) > now && Date.parse(e.date) < now + 72 * 3_600_000);
  if (!events.length) return 0;
  const have = await db()
    .select({ key: schema.newsBriefs.key })
    .from(schema.newsBriefs)
    .where(and(gte(schema.newsBriefs.at, new Date(now - 3_600_000)), lte(schema.newsBriefs.at, new Date(now + 73 * 3_600_000))));
  const done = new Set(have.map((h) => h.key));
  let n = 0;
  for (const e of events) {
    if (n >= max) break;
    const k = eventKey(e);
    if (done.has(k)) continue;
    n++;
    try {
      const b = await briefFor(key.key, e);
      if (!b) continue;
      await db()
        .insert(schema.newsBriefs)
        .values({ key: k, at: new Date(e.date), country: e.country, title: e.title, impact: e.impact, forecast: e.forecast || null, previous: e.previous || null, brief: b.brief, model: b.model })
        .onConflictDoNothing();
    } catch (err) {
      console.error("news brief", k, err);
    }
  }
  return n;
}
