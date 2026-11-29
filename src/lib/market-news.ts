import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL } from "@/lib/ai-analysis";

// Notícias pro trader sênior (2026-11-28): antes de decidir o viés, ele lê
//  1) o calendário econômico da semana (o mesmo do filtro de notícias do robô) - eventos de impacto alto/médio perto de agora;
//  2) as notícias quentes das últimas 24 h do ativo, buscadas na web pela própria IA (ferramenta web_search do Claude).
// Os dois ficam guardados um tempo (calendário 1 h, notícias 30 min por ativo) pra não pagar a mesma busca duas vezes.

const CAL_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
const CAL_TTL = 3600_000;
const NEWS_TTL = 30 * 60_000;

type CalEvent = { title: string; country: string; date: string; impact: string; forecast?: string; previous?: string };
type NewsCache = { cal?: { at: number; list: CalEvent[] }; news: Map<string, { at: number; text: string }> };
const g = globalThis as { __aixNewsCache?: NewsCache };
const cache: NewsCache = (g.__aixNewsCache ??= { news: new Map() });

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
function currenciesOf(symbol: string) {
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

const ASSET_NAME: Record<string, string> = {
  XAUUSD: "ouro (XAU/USD)",
  XAGUSD: "prata (XAG/USD)",
  BTCUSD: "Bitcoin (BTC/USD)",
  BTCUSDT: "Bitcoin (BTC/USDT)",
  ETHUSD: "Ethereum (ETH/USD)",
  US30: "índice Dow Jones (US30)",
  USTEC: "índice Nasdaq 100",
  US500: "índice S&P 500",
  GER40: "índice DAX (GER40)",
};
const assetName = (s: string) => ASSET_NAME[s] ?? (/^[A-Z]{6}$/.test(s) ? `${s.slice(0, 3)}/${s.slice(3)}` : s);

// Notícias quentes das últimas 24 h do ativo (busca na web feita pela IA). null = não deu pra buscar.
export async function hotNews(apiKey: string, symbol: string): Promise<string | null> {
  const hit = cache.news.get(symbol);
  if (hit && Date.now() - hit.at < NEWS_TTL) return hit.text;
  const client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 1 });
  const ask = `Agora é ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC. Busque na web as notícias das últimas 24 horas que estão movendo ${assetName(symbol)} AGORA (bancos centrais, dados econômicos, geopolítica, fluxo, ETFs, liquidações, declarações, eventos do próprio ativo).
Responda em português, no máximo 6 linhas, uma notícia por linha: hora aproximada em UTC, o fato em poucas palavras e o efeito provável no preço (alta, baixa ou volatilidade). Só fatos que você encontrou na busca, sem opinião. Se não houver nada relevante, responda apenas: sem notícia relevante.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: ask }];
  try {
    for (let round = 0; round < 3; round++) {
      const response = await client.beta.messages.create({
        model: AI_MODEL,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 3 }],
        messages,
      });
      if (response.stop_reason === "pause_turn") {
        // a busca ainda estava rodando: manda de volta e o servidor continua de onde parou
        messages.push({ role: "assistant", content: response.content });
        continue;
      }
      if (response.stop_reason === "refusal") return null;
      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join("")
        .trim()
        .slice(0, 1500);
      if (!text) return null;
      cache.news.set(symbol, { at: Date.now(), text });
      return text;
    }
  } catch (error) {
    console.error("hot news failed", symbol, error);
  }
  return null;
}
