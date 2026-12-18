import "server-only";
import { sql, type SQL } from "drizzle-orm";

// 18/12 (Alesson: "faça a mudança que fizemos no painel de clientes - 24h para hoje, pegando do início do dia até o final do dia,
// semana pegando esta semana e mês pegando este mês - em todos os lugares que tem esse filtro no admin"): RÉGUA ÚNICA DE PERÍODO
// DO ADMIN. Nada de janela móvel (24 h / 7 dias / 30 dias) nos filtros:
//   - OPERAÇÕES (robô e Connector): calendário DA CORRETORA de cada conta (account_stats.broker_gmt, em segundos) - igual ao painel
//     do cliente, então o número do admin bate com o que o cliente vê na conta dele;
//   - VENDAS, PEDIDOS, VISITAS, CLIENTES, INDICAÇÃO: calendário de Brasília.
// Semana = desde segunda 00h; mês = desde o dia 1 00h.
export type CalPeriod = "today" | "yesterday" | "week" | "month";
export const CAL_PERIODS: CalPeriod[] = ["today", "yesterday", "week", "month"];
export const CAL_LABEL: Record<CalPeriod, string> = { today: "Hoje", yesterday: "Ontem", week: "Semana", month: "Mês" };
export const CAL_ICON: Record<CalPeriod, string> = { today: "📅", yesterday: "⏪", week: "🗓️", month: "📆" };
export const parseCal = (v: string | undefined, def: CalPeriod = "today"): CalPeriod => ((CAL_PERIODS as string[]).includes(v ?? "") ? (v as CalPeriod) : def);
export const calHourly = (p: CalPeriod) => p === "today" || p === "yesterday";
/** dias de histórico que a consulta precisa ler pra cobrir o período (o mês pode ter 31 dias + fuso) */
export const CAL_LOOKBACK_DAYS = 33;
export const TZ_BR = "America/Sao_Paulo";

// ---- relógio da corretora (gmt = expressão SQL com o fuso em segundos, ex.: s.broker_gmt)
export const brokerTs = (col: SQL, gmt: SQL) => sql`((${col} + make_interval(secs => coalesce(${gmt}, 0))) at time zone 'UTC')`;
export const brokerDate = (col: SQL, gmt: SQL) => sql`(${brokerTs(col, gmt)})::date`;
export const brokerNowDate = (gmt: SQL) => sql`(${brokerTs(sql`now()`, gmt)})::date`;

// ---- Brasília
export const brDate = (col: SQL) => sql`(${col} at time zone ${TZ_BR})::date`;
export const brNowDate = sql`(now() at time zone ${TZ_BR})::date`;

/** "a data d (date) está no período, contando a partir de hoje = now (date)" */
export function inCal(p: CalPeriod, d: SQL, now: SQL): SQL {
  switch (p) {
    case "today":
      return sql`(${d} = ${now})`;
    case "yesterday":
      return sql`(${d} = ${now} - 1)`;
    case "week":
      return sql`(date_trunc('week', ${d}) = date_trunc('week', ${now}))`;
    case "month":
      return sql`(date_trunc('month', ${d}) = date_trunc('month', ${now}))`;
  }
}

/** chaves das barras do gráfico (hora a hora em Hoje/Ontem, dia a dia em Semana/Mês) no relógio de referência (offsetH = fuso em horas) */
export function calKeys(p: CalPeriod, offsetH: number, nowMs = Date.now()): string[] {
  const ref = new Date(nowMs + offsetH * 3600_000);
  const day0 = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const iso = (ms: number) => new Date(ms).toISOString();
  if (p === "today" || p === "yesterday") {
    const start = p === "today" ? day0 : day0 - 86_400_000;
    const hours = p === "today" ? ref.getUTCHours() + 1 : 24;
    return Array.from({ length: hours }, (_, i) => iso(start + i * 3600_000).slice(0, 13));
  }
  const dow = (ref.getUTCDay() + 6) % 7;
  const start = p === "week" ? day0 - dow * 86_400_000 : Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 1);
  const n = Math.round((day0 - start) / 86_400_000) + 1;
  return Array.from({ length: n }, (_, i) => iso(start + i * 86_400_000).slice(0, 10));
}
/** fuso de Brasília em horas (sem horário de verão desde 2019) */
export const BR_OFFSET_H = -3;
/** referência das barras de operações: a maioria das corretoras parceiras fica em GMT+2 (as contas da Exness em GMT+0 só mudam de dia 2 h antes) */
export const BROKER_REF_OFFSET_H = 2;
