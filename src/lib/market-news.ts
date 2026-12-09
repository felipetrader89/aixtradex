import "server-only";
import { aiAllowed, logAiUsage, MODEL_FOR } from "@/lib/ai-usage";
import Anthropic from "@anthropic-ai/sdk";
import { getSetting, setSetting } from "@/lib/config";

// Notícias pro trader sênior (2026-11-28): antes de decidir o viés, ele lê
//  1) o calendário econômico da semana (o mesmo do filtro de notícias do robô) - eventos de impacto alto/médio perto de agora;
//  2) as notícias quentes das últimas 24 h do ativo, buscadas na web pela própria IA (ferramenta web_search do Claude).
// Calendário guardado 1 h; notícias: um resumo único a cada 4 h guardado no banco (ver fetchBriefing).

const CAL_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
const CAL_TTL = 3600_000;

type CalEvent = { title: string; country: string; date: string; impact: string; forecast?: string; previous?: string };
export type NewsText = { pt: string; en: string | null; es: string | null };
type NewsCache = { cal?: { at: number; list: CalEvent[] }; news: Map<string, { at: number; text: NewsText }> };
const g = globalThis as { __aixNewsCache?: NewsCache };
const cache: NewsCache = (g.__aixNewsCache ??= { news: new Map() });

export type { CalEvent };
export const calendarEvents = () => calendar();
async function calendar(): Promise<CalEvent[]> {
  if (cache.cal && Date.now() - cache.cal.at < CAL_TTL) return cache.cal.list;
  try {
    const r = await fetch(CAL_URL, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!r.ok) return cache.cal?.list ?? [];
    const list = (await r.json()) as CalEvent[];
    cache.cal = { at: Date.now(), list: Array.isArray(list) ? list : [] };
  } catch {
    // sem calendário a leitura segue
  }
  return cache.cal?.list ?? [];
}

// Moedas que mexem com o ativo: as duas pontas do par; ouro, prata, cripto e índices americanos respondem ao dólar.
export function currenciesOf(symbol: string) {
  const s = symbol.toUpperCase();
  const set = new Set<string>();
  if (/^[A-Z]{6}$/.test(s)) {
    set.add(s.slice(0, 3));
    set.add(s.slice(3));
  }
  if (/USD|XAU|XAG|BTC|ETH|US30|US500|USTEC|NAS|SPX/.test(s)) set.add("USD");
  if (/GER|DE40|DAX|EU/.test(s)) set.add("EUR");
  if (/UK100|FTSE/.test(s)) set.add("GBP");
  if (/JP225|NIK/.test(s)) set.add("JPY");
  ["XAU", "XAG", "BTC", "ETH"].forEach((x) => set.delete(x));
  return set;
}

// Filtro de notícia do Ai X Signals (2026-12-02): existe notícia de impacto alto (e médio, se pedido) das moedas do ativo
// entre "antes" minutos antes e "depois" minutos depois do instante "at"? Ações, petróleo e o que não tiver moeda = dólar.
// Devolve o título da notícia (ou null). Usa o mesmo calendário em memória (1 h) da leitura do trader sênior.
export async function newsHit(symbol: string, at: number, beforeMin: number, afterMin: number, medium: boolean): Promise<string | null> {
  const cur = currenciesOf(symbol);
  if (!cur.size) cur.add("USD");
  for (const e of await calendar()) {
    if (!cur.has(e.country) || !(e.impact === "High" || (medium && e.impact === "Medium"))) continue;
    const t = new Date(e.date).getTime();
    if (Number.isFinite(t) && at >= t - beforeMin * 60_000 && at <= t + afterMin * 60_000) return `${e.country} ${e.title}`;
  }
  return null;
}

// Avisos do cliente (2026-12-05): notícias de impacto ALTO nas moedas dos ativos da conta que saem nos próximos N minutos.
export async function newsSoon(symbols: string[], minutes = 30): Promise<{ title: string; country: string; t: number }[]> {
  const cur = new Set<string>(["USD"]);
  for (const s of symbols) for (const c of currenciesOf(s)) cur.add(c);
  const now = Date.now();
  return (await calendar())
    .filter((e) => cur.has(e.country) && e.impact === "High")
    .map((e) => ({ title: e.title, country: e.country, t: new Date(e.date).getTime() }))
    .filter((e) => Number.isFinite(e.t) && e.t > now && e.t <= now + minutes * 60_000);
}

// Eventos de impacto alto ou médio das moedas do ativo, de 6 h atrás até 12 h à frente.
export async function calendarFor(symbol: string) {
  const cur = currenciesOf(symbol);
  if (!cur.size) return null;
  const now = Date.now();
  const lines = (await calendar())
    .filter((e) => cur.has(e.country) && (e.impact === "High" || e.impact === "Medium"))
    .map((e) => ({ e, t: new Date(e.date).getTime() }))
    .filter(({ t }) => Number.isFinite(t) && t > now - 6 * 3600_000 && t < now + 12 * 3600_000)
    .sort((a, b) => a.t - b.t)
    .slice(0, 12)
    .map(({ e, t }) => {
      const when = new Date(t).toISOString().slice(0, 16).replace("T", " ");
      const rel = t < now ? "já saiu" : `em ${Math.round((t - now) / 60000)} min`;
      return `${when} UTC (${rel}) ${e.country} ${e.title} - impacto ${e.impact === "High" ? "alto" : "médio"}${e.forecast ? `, previsão ${e.forecast}` : ""}${e.previous ? `, anterior ${e.previous}` : ""}`;
    });
  return lines.length ? lines.join("\n") : "sem evento de impacto alto ou médio nas moedas deste ativo de 6 h atrás até 12 h à frente";
}


// "[PT] ... [EN] ... [ES] ..." → um texto por idioma (sem os marcadores, tudo vira o português).
function splitLangs(text: string): NewsText {
  const part = (tag: string) => {
    const m = new RegExp(String.raw`\[${tag}\]\s*([\s\S]*?)(?=\[(?:PT|EN|ES)\]|$)`).exec(text);
    return m ? m[1].trim().slice(0, 1500) : null;
  };
  const pt = part("PT");
  return pt ? { pt, en: part("EN"), es: part("ES") } : { pt: text.slice(0, 1500), en: null, es: null };
}

const FAILED = "BUSCA_FALHOU";

// 2026-11-30 RESUMO ÚNICO DE NOTÍCIAS: antes era uma busca na web POR ATIVO (12+ ativos, ~US$0,09 cada, refeita a cada leitura e
// apagada a cada publicação do site) - foi o que acabou com os créditos. Agora é UMA busca geral a cada 4 h, separada por moeda
// (USD, EUR, GBP, JPY, AUD, CAD, CHF, NZD, ouro, cripto, índices), guardada no banco (sobrevive às publicações). Cada ativo usa as
// linhas das moedas dele (EURUSD = EUR + USD; ouro = OURO + USD).
const BRIEF_TTL = 4 * 3_600_000;
const GROUPS = ["USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD", "GOLD", "CRYPTO", "INDICES"] as const;
type Group = (typeof GROUPS)[number];
type Briefing = { at: number; groups: Partial<Record<Group, NewsText>> };
let briefMemo: Briefing | null = null;
let briefRunning: Promise<Briefing | null> | null = null;

function groupsOf(symbol: string): Group[] {
  const s = symbol.toUpperCase();
  const out: Group[] = [];
  const add = (x: string) => {
    const gk = (x === "XAU" || x === "XAG" ? "GOLD" : x === "BTC" || x === "ETH" ? "CRYPTO" : x) as Group;
    if ((GROUPS as readonly string[]).includes(gk) && !out.includes(gk)) out.push(gk);
  };
  if (/^[A-Z]{6}$/.test(s)) {
    add(s.slice(0, 3));
    add(s.slice(3));
  } else if (/^(BTC|ETH)/.test(s)) {
    add("BTC");
    add("USD");
  } else {
    out.push("INDICES");
    if (/GER|DE40|DAX/.test(s)) add("EUR");
    else add("USD");
  }
  return out;
}

async function loadBriefing(): Promise<Briefing | null> {
  if (briefMemo) return briefMemo;
  const saved = (await getSetting("newsBriefing").catch(() => null)) as Briefing | null;
  if (saved?.at) briefMemo = saved;
  return briefMemo;
}

async function fetchBriefing(apiKey: string): Promise<Briefing | null> {
  if (!(await aiAllowed("news"))) return null; // limite de gasto do dia
  const client = new Anthropic({ apiKey, timeout: 180_000, maxRetries: 1 });
  const labels: Record<Group, string> = {
    USD: "dólar americano (Fed, dados dos EUA)",
    EUR: "euro (BCE, zona do euro)",
    GBP: "libra (Banco da Inglaterra, Reino Unido)",
    JPY: "iene (Banco do Japão, Japão)",
    AUD: "dólar australiano (RBA, Austrália, China)",
    CAD: "dólar canadense (BoC, Canadá, petróleo)",
    CHF: "franco suíço (SNB)",
    NZD: "dólar neozelandês (RBNZ)",
    GOLD: "ouro e prata",
    CRYPTO: "Bitcoin e cripto",
    INDICES: "bolsas (Dow Jones, S&P 500, Nasdaq, DAX)",
  };
  const ask = `Agora é ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC. Faça poucas buscas na web e monte um resumo das notícias das últimas 24 horas que estão movendo o mercado, separado por grupo:
${GROUPS.map((k) => `- ${k}: ${labels[k]}`).join("\n")}
Para cada grupo, no máximo 3 linhas, uma notícia por linha: hora aproximada em UTC, o fato em poucas palavras e o efeito provável (alta, baixa ou volatilidade). Só fatos que você encontrou, sem opinião, sem links, sem citar a fonte. Grupo sem nada relevante: a linha é só "sem notícia relevante". Se as buscas falharem, responda só: ${FAILED}
Formato exato, nada antes nem depois (cada grupo com os três idiomas):
### USD
[PT] linhas em português do Brasil
[EN] the same lines in English
[ES] las mismas líneas en español
### EUR
...`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: ask }];
  let found = 0;
  try {
    for (let round = 0; round < 3; round++) {
      const response = await client.beta.messages.create({
        model: MODEL_FOR.news,
        max_tokens: 10000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 4 }],
        messages,
      });
      await logAiUsage("news", response.model, response.usage);
      for (const b of response.content) if (b.type === "web_search_tool_result" && Array.isArray(b.content) && b.content.length) found++;
      if (response.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: response.content });
        continue;
      }
      if (response.stop_reason === "refusal") return null;
      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join("")
        .trim();
      if (!text || text.includes(FAILED) || !found) {
        console.warn("news briefing: busca sem resultado");
        return null;
      }
      const groups: Briefing["groups"] = {};
      for (const part of text.split(/^###\s*/m)) {
        const key = part.slice(0, part.indexOf("\n")).trim().toUpperCase() as Group;
        if (!(GROUPS as readonly string[]).includes(key)) continue;
        groups[key] = splitLangs(part.slice(part.indexOf("\n") + 1));
      }
      if (!Object.keys(groups).length) return null;
      const brief: Briefing = { at: Date.now(), groups };
      briefMemo = brief;
      await setSetting("newsBriefing", brief).catch(() => {});
      return brief;
    }
  } catch (error) {
    console.error("news briefing failed", error);
  }
  return null;
}

// Notícias quentes do ativo (do resumo geral). null = sem resumo recente (a leitura segue sem notícias).
export async function hotNews(apiKey: string, symbol: string): Promise<NewsText | null> {
  let brief = await loadBriefing();
  if (!brief || Date.now() - brief.at > BRIEF_TTL) {
    briefRunning ??= fetchBriefing(apiKey).finally(() => {
      briefRunning = null;
    });
    brief = (await briefRunning) ?? brief;
  }
  if (!brief) return null;
  const parts = groupsOf(symbol)
    .map((gk) => brief!.groups[gk])
    .filter((x): x is NewsText => Boolean(x) && !/^sem notícia relevante\.?$/i.test(x!.pt.trim()));
  if (!parts.length) return { pt: "sem notícia relevante", en: "no relevant news", es: "sin noticias relevantes" };
  const join = (k: keyof NewsText) => parts.map((p) => p[k] ?? p.pt).filter((t) => t && !/^(sem notícia relevante|no relevant news|sin noticias relevantes)\.?$/i.test(t.trim())).join("\n");
  return { pt: join("pt"), en: join("en"), es: join("es") };
}
