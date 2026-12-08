import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { accountActive } from "@/lib/signals";

// ESTRATÉGIA DE NOTÍCIAS VISÍVEL (2026-12-08, Alesson: "ativei na notícia de segunda, não abriu e não tem nada no painel -
// se armou, se não armou"). O robô v7.9.14 manda cada passo (?nev=1):
//   N|tipo|hora da notícia (unix UTC)|moeda|ativo|detalhe
//   tipo: armed (pôs compra e venda pendentes; detalhe "compra 1.30073 venda 1.29832" ou "erro N"), cancel (apagou: timeout =
//   não disparou a tempo, sibling = a outra abriu, off = estratégia desligada), open (uma ponta abriu; detalhe buy/sell e preço),
//   skip (não armou; detalhe: nopair = moeda sem par escolhido, nosym = ativo não existe na corretora).
const KINDS = new Set(["armed", "cancel", "open", "skip", "close"]);

export async function saveNewsEvents(login: string, body: string): Promise<number> {
  if (!(await accountActive(login))) return 0;
  const rows: (typeof schema.newsEvents.$inferInsert)[] = [];
  for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 100)) {
    const p = raw.split("|");
    if (p[0] !== "N" || p.length < 6 || !KINDS.has(p[1])) continue;
    const evt = Number(p[2]);
    rows.push({
      login,
      kind: p[1],
      evtAt: evt > 1_700_000_000 ? new Date(evt * 1000) : null,
      currency: (p[3] || "").slice(0, 3).toUpperCase() || null,
      symbol: (p[4] || "").slice(0, 16).toUpperCase() || null,
      detail: (p.slice(5).join("|") || "").slice(0, 120) || null,
    });
  }
  if (rows.length) await db().insert(schema.newsEvents).values(rows);
  return rows.length;
}

export type NewsEvent = typeof schema.newsEvents.$inferSelect;
export async function newsEventsFor(logins: string[], days = 7): Promise<NewsEvent[]> {
  if (!logins.length) return [];
  return db()
    .select()
    .from(schema.newsEvents)
    .where(and(inArray(schema.newsEvents.login, logins), gte(schema.newsEvents.at, new Date(Date.now() - days * 86_400_000))))
    .orderBy(desc(schema.newsEvents.at))
    .limit(200);
}
export async function lastNewsEvent(login: string) {
  const [row] = await db().select().from(schema.newsEvents).where(eq(schema.newsEvents.login, login)).orderBy(desc(schema.newsEvents.at)).limit(1);
  return row ?? null;
}
