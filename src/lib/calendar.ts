import "server-only";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { calendarEvents as ffThisWeek, type CalEvent } from "@/lib/market-news";
import { eventKey } from "@/lib/news-center";

// Ai X CALENDAR (2026-12-06, pedido do Alesson: "o calendário de terceiros é pesado e não tem alerta").
// Fonte hoje: o JSON da Forex Factory (semana atual + próxima; o "resultado" só chega se a fonte trouxer). Cada leitura é
// GUARDADA em calendar_events - o histórico (semana passada, mês) vai enchendo sozinho. Pra ter o resultado ao vivo, troca-se
// a fonte por uma API paga (Trading Economics / FMP) aqui, sem mexer na tela.
const NEXT_URL = "https://nfs.faireconomy.media/ff_calendar_nextweek.json";
const g = globalThis as { __aixCalSync?: number };

export type CalRow = { key: string; at: string; country: string; title: string; impact: string; forecast: string | null; previous: string | null; actual: string | null; brief: boolean };
export type CalRange = "lastweek" | "yesterday" | "today" | "tomorrow" | "week" | "nextweek" | "month";

async function nextWeek(): Promise<CalEvent[]> {
  try {
    const r = await fetch(NEXT_URL, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!r.ok) return [];
    const j = (await r.json()) as CalEvent[];
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

// Rotina de cada minuto: grava os eventos (no máximo a cada 30 min).
export async function syncCalendar(force = false) {
  if (!force && g.__aixCalSync && Date.now() - g.__aixCalSync < 30 * 60_000) return 0;
  g.__aixCalSync = Date.now();
  const list = [...(await ffThisWeek()), ...(await nextWeek())].filter((e) => e && e.title && Number.isFinite(Date.parse(e.date)));
  for (const e of list) {
    const actual = (e as CalEvent & { actual?: string }).actual || null;
    await db()
      .insert(schema.calendarEvents)
      .values({ key: eventKey(e), at: new Date(e.date), country: e.country, title: e.title, impact: e.impact, forecast: e.forecast || null, previous: e.previous || null, actual })
      .onConflictDoUpdate({
        target: schema.calendarEvents.key,
        set: { forecast: e.forecast || null, previous: e.previous || null, ...(actual ? { actual } : {}), impact: e.impact, updatedAt: new Date() },
      });
  }
  return list.length;
}

// Intervalo em UTC (início/fim) de cada filtro rápido
export function rangeOf(r: CalRange, now = Date.now()): [Date, Date] {
  const d0 = new Date(new Date(now).toISOString().slice(0, 10)).getTime();
  const DAY = 86_400_000;
  const wd = new Date(d0).getUTCDay();
  const sun = d0 - wd * DAY; // a semana do forex começa no domingo (como na Forex Factory)
  switch (r) {
    case "yesterday":
      return [new Date(d0 - DAY), new Date(d0)];
    case "tomorrow":
      return [new Date(d0 + DAY), new Date(d0 + 2 * DAY)];
    case "week":
      return [new Date(sun), new Date(sun + 7 * DAY)];
    case "lastweek":
      return [new Date(sun - 7 * DAY), new Date(sun)];
    case "nextweek":
      return [new Date(sun + 7 * DAY), new Date(sun + 14 * DAY)];
    case "month": {
      const d = new Date(d0);
      return [new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))];
    }
    default:
      return [new Date(d0), new Date(d0 + DAY)];
  }
}

export async function listCalendar(from: Date, to: Date): Promise<CalRow[]> {
  await syncCalendar().catch(() => 0);
  const rows = await db().select().from(schema.calendarEvents).where(and(gte(schema.calendarEvents.at, from), lt(schema.calendarEvents.at, to))).orderBy(asc(schema.calendarEvents.at)).limit(800);
  const keys = rows.map((r) => r.key);
  const briefs = keys.length ? await db().select({ key: schema.newsBriefs.key }).from(schema.newsBriefs).where(inArray(schema.newsBriefs.key, keys)) : [];
  const has = new Set(briefs.map((b) => b.key));
  return rows.map((r) => ({ key: r.key, at: r.at.toISOString(), country: r.country, title: r.title, impact: r.impact, forecast: r.forecast, previous: r.previous, actual: r.actual, brief: has.has(r.key) }));
}

export async function alertsOf(userId: string) {
  const rows = await db().select({ key: schema.calendarAlerts.eventKey, minutes: schema.calendarAlerts.minutes }).from(schema.calendarAlerts).where(eq(schema.calendarAlerts.userId, userId));
  return Object.fromEntries(rows.map((r) => [r.key, r.minutes]));
}

// avisos a disparar agora (evento entre agora e agora + minutos do alerta)
export async function dueCalendarAlerts(userId: string) {
  return db().execute<{ id: number; title: string; country: string; at: string }>(sql`
    select a.id, e.title, e.country, e.at::text from calendar_alerts a join calendar_events e on e.key = a.event_key
    where a.user_id = ${userId} and e.at > now() and e.at <= now() + make_interval(mins => a.minutes)`);
}
