"use server";

import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";

// Ai X CALENDAR (2026-12-06): liga/desliga o alerta de um evento (minutos antes: 5, 15, 30 ou 60).
export async function toggleCalendarAlertAction(eventKey: string, minutes: number): Promise<{ ok: boolean; on: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof eventKey !== "string" || eventKey.length > 200) return { ok: false, on: false };
  const m = [5, 15, 30, 60].includes(minutes) ? minutes : 15;
  const [cur] = await db().select({ id: schema.calendarAlerts.id }).from(schema.calendarAlerts).where(and(eq(schema.calendarAlerts.userId, user.id), eq(schema.calendarAlerts.eventKey, eventKey)));
  if (cur) {
    await db().delete(schema.calendarAlerts).where(eq(schema.calendarAlerts.id, cur.id));
    return { ok: true, on: false };
  }
  const [ev] = await db().select({ key: schema.calendarEvents.key }).from(schema.calendarEvents).where(eq(schema.calendarEvents.key, eventKey));
  if (!ev) return { ok: false, on: false };
  await db().insert(schema.calendarAlerts).values({ userId: user.id, eventKey, minutes: m }).onConflictDoNothing();
  return { ok: true, on: true };
}
