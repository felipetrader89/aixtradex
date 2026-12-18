import "server-only";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/config";
import { recordActivity } from "@/lib/activity";

// GASTO DA IA + LIMITE DIÁRIO (2026-11-30). Os créditos da API acabaram em 1 dia: a busca de notícias na web (até 4 buscas
// por leitura, refeita a cada 30 min) e o Comentarista não eram registrados. Agora toda chamada fica em ai_usage com o custo
// estimado, o admin vê o gasto por função e por dia, recebe aviso no sininho ao chegar em X% do limite do dia e, no limite,
// as funções automáticas (trader sênior, notícias, Comentarista) param até o dia seguinte (horário de Brasília).

// Preços oficiais por milhão de tokens (entrada, saída) - referência do SDK em 2026-11-30.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-opus-5": [5, 25],
  "claude-sonnet-5": [2, 10],
};
export const SEARCH_USD = 0.01; // busca na web: estimativa de US$10 a cada 1.000 buscas

// Modelo de cada função: Assistente IA (pedido pelo cliente) no Opus; trader sênior, notícias e comentário no Sonnet (metade do preço).
export const MODEL_FOR = {
  bias: "claude-sonnet-5-5", // 2026-11-30: era Opus (com leitura a cada 1 h em 12 ativos custava ~$12/dia)
  analysis: "claude-opus-5-5",
  news: "claude-sonnet-5-5",
  review: "claude-sonnet-5-5",
  brief: "claude-sonnet-5-5", // 2026-12-06: Central de notícias (plano de cada notícia forte)
  cortex: "claude-sonnet-5-5", // 2026-12-11: Ai X Cortex - lê vídeo/artigo/PDF e extrai as regras da estratégia (pedido do admin)
  chat: "claude-sonnet-5-5", // 2026-12-18: atendimento com IA no Telegram (privado do Alesson e bot)
} as const;
export type AiFeature = keyof typeof MODEL_FOR;
export const FEATURE_LABEL: Record<AiFeature, string> = {
  bias: "Trader sênior (viés do dia)",
  news: "Busca de notícias na web",
  review: "Comentarista das operações",
  analysis: "Assistente IA / leitura de velas",
  brief: "Central de notícias (plano de cada notícia)",
  cortex: "Ai X Cortex (lê vídeos, artigos e PDFs de estratégias)",
  chat: "Atendimento com IA no Telegram",
};

export type AiBudget = { daily: number; alertPct: number };
export const BUDGET_DEFAULT: AiBudget = { daily: 3, alertPct: 80 };

export async function aiBudget(): Promise<AiBudget> {
  const s = (await getSetting("aiBudget").catch(() => null)) as Partial<AiBudget> | null;
  return {
    daily: Number.isFinite(Number(s?.daily)) ? Math.max(0, Number(s?.daily)) : BUDGET_DEFAULT.daily,
    alertPct: Number.isFinite(Number(s?.alertPct)) ? Math.min(100, Math.max(10, Number(s?.alertPct))) : BUDGET_DEFAULT.alertPct,
  };
}

export function costOf(model: string | null | undefined, input: number, output: number, searches = 0) {
  const key = Object.keys(PRICES).find((k) => (model ?? "").startsWith(k)) ?? "claude-opus-5-5";
  const [pi, po] = PRICES[key];
  return (input * pi + output * po) / 1_000_000 + searches * SEARCH_USD;
}

const DAY_START = sql`date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'`;
let todayCache: { at: number; usd: number } | null = null;

export async function spentToday(fresh = false) {
  if (!fresh && todayCache && Date.now() - todayCache.at < 30_000) return todayCache.usd;
  const [r] = await db().execute<{ usd: string }>(sql`select coalesce(sum(cost_usd), 0)::text usd from ai_usage where created_at >= ${DAY_START}`);
  todayCache = { at: Date.now(), usd: Number(r?.usd ?? 0) };
  return todayCache.usd;
}

// Pode chamar a IA agora? Funções automáticas param quando o gasto do dia chega no limite (0 = sem limite).
export async function aiAllowed(feature: AiFeature) {
  if (feature === "analysis" || feature === "cortex" || feature === "chat") return true; // pedida pelo próprio cliente/admin
  const b = await aiBudget();
  if (b.daily <= 0) return true;
  return (await spentToday()) < b.daily;
}

type Usage = { input_tokens?: number | null; output_tokens?: number | null; server_tool_use?: { web_search_requests?: number | null } | null } | null | undefined;

export async function logAiUsage(feature: AiFeature, model: string | null | undefined, usage: Usage, extraSearches = 0) {
  const input = Number(usage?.input_tokens ?? 0);
  const output = Number(usage?.output_tokens ?? 0);
  const searches = Number(usage?.server_tool_use?.web_search_requests ?? 0) + extraSearches;
  const cost = costOf(model, input, output, searches);
  try {
    await db().insert(schema.aiUsage).values({ feature, model: model ?? null, inputTokens: input, outputTokens: output, searches, costUsd: cost.toFixed(5) });
    if (todayCache) todayCache.usd += cost;
    await budgetAlert();
  } catch (error) {
    console.error("ai usage log failed", feature, error);
  }
}

// Aviso no sininho do admin (uma vez por dia em cada nível): ao passar de X% e ao chegar no limite.
async function budgetAlert() {
  const b = await aiBudget();
  if (b.daily <= 0) return;
  const spent = await spentToday();
  const pct = (spent / b.daily) * 100;
  const level = pct >= 100 ? 100 : pct >= b.alertPct ? b.alertPct : 0;
  if (!level) return;
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const st = ((await getSetting("aiBudgetState").catch(() => null)) ?? {}) as { day?: string; level?: number };
  if (st.day === day && (st.level ?? 0) >= level) return;
  await setSetting("aiBudgetState", { day, level });
  await recordActivity(
    "ai",
    null,
    level >= 100
      ? `Limite da IA de hoje atingido: $${spent.toFixed(2)} de $${b.daily.toFixed(2)}. Trader sênior, notícias e Comentarista pausados até amanhã.`
      : `IA já gastou $${spent.toFixed(2)} hoje (${Math.round(pct)}% do limite de $${b.daily.toFixed(2)}).`
  );
}

// Painel do admin: gasto por função hoje, 7 e 30 dias + por dia (30 dias).
export async function aiSpendReport() {
  const [byFeature, byDay] = await Promise.all([
    db().execute<{ feature: string; today: string; d7: string; d30: string; calls30: number; searches30: number; tin30: string; tout30: string }>(sql`
      select feature,
             coalesce(sum(cost_usd) filter (where created_at >= ${DAY_START}), 0)::text today,
             coalesce(sum(cost_usd) filter (where created_at > now() - interval '7 days'), 0)::text d7,
             coalesce(sum(cost_usd), 0)::text d30,
             count(*)::int calls30, coalesce(sum(searches), 0)::int searches30,
             coalesce(sum(input_tokens), 0)::text tin30, coalesce(sum(output_tokens), 0)::text tout30
      from ai_usage where created_at > now() - interval '30 days' group by 1 order by sum(cost_usd) desc`),
    db().execute<{ d: string; usd: string; n: number }>(sql`
      select to_char(created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') d, sum(cost_usd)::text usd, count(*)::int n
      from ai_usage where created_at > now() - interval '30 days' group by 1 order by 1`),
  ]);
  return { byFeature, byDay };
}
