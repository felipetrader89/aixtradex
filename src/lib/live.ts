import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { SYMBOL_KEY, slotFromField } from "@/lib/robot-options";
import { reviewLiveEvent, type ReviewEvent } from "@/lib/trade-review";

// v7.9.1: ordens abertas que o robô manda a cada 30 s (POST pos=1).
//   gmt=<fuso>;v=<versão>
//   ticket;ativo;lado;lote;abertura(hora da corretora);entrada;stop;alvo;preço;lucro;máximo;mínimo
// Guarda em open_positions (as que sumiram fecharam) e chama o Comentarista nos momentos que importam.

type Pos = {
  slot: number;
  ticket: number;
  symbol: string;
  side: number;
  lots: number;
  openAt: Date;
  openPrice: number;
  sl: number | null;
  tp: number | null;
  price: number;
  profit: number;
  mfe: number | null;
  mae: number | null;
};

const opt = (v: string | undefined) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

export function parsePositions(body: string) {
  const lines = body.replace(/\r/g, "").split("\n").filter(Boolean);
  const head = Object.fromEntries((lines[0] ?? "").split(";").map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)]));
  const g = Number(head.gmt);
  const gmt = Number.isFinite(g) && Math.abs(g) <= 14 * 3600 ? g : 0;
  const out: Pos[] = [];
  for (const line of lines.slice(1, 101)) {
    const f = line.split(";");
    if (f.length < 10 || !SYMBOL_KEY.test(f[1])) continue;
    const p: Pos = {
      slot: slotFromField(f[12]), // v7.9.6: estratégia (0-8, 9 notícias, 10, 11 Price Action)
      ticket: Number(f[0]),
      symbol: f[1],
      side: Number(f[2]),
      lots: Number(f[3]),
      openAt: new Date((Number(f[4]) - gmt) * 1000),
      openPrice: Number(f[5]),
      sl: opt(f[6]) || null,
      tp: opt(f[7]) || null,
      price: Number(f[8]),
      profit: Number(f[9]),
      mfe: opt(f[10]),
      mae: opt(f[11]),
    };
    const nums = [p.ticket, p.lots, p.openPrice, p.price, p.profit, p.openAt.getTime()];
    if (!nums.every(Number.isFinite) || !(p.ticket > 0) || (p.side !== 0 && p.side !== 1)) continue;
    out.push(p);
  }
  return out;
}

// Momento da ordem que pede comentário (um por vez; cada um só uma vez por ordem - o trade-review confere).
function eventOf(p: Pos, isNew: boolean): Exclude<ReviewEvent, "close" | "window"> | null {
  const dir = p.side === 0 ? 1 : -1;
  const fav = (p.price - p.openPrice) * dir; // quanto andou a favor (em preço)
  const risk = p.sl ? (p.openPrice - p.sl) * dir : 0; // distância até o stop (positiva quando o stop protege perda)
  const reward = p.tp ? (p.tp - p.openPrice) * dir : risk; // sem alvo na corretora: 1R
  if (p.sl && risk <= 0) return "be"; // stop no zero a zero ou com lucro travado
  if (reward > 0 && fav >= reward * 0.5) return "half";
  if (risk > 0 && -fav >= risk * 0.5) return "risk";
  if (isNew && Date.now() - p.openAt.getTime() < 10 * 60_000) return "open";
  return null;
}

export async function savePositions(product: string, login: string, body: string) {
  const list = parsePositions(body);
  const before = await db()
    .select({ ticket: schema.openPositions.ticket })
    .from(schema.openPositions)
    .where(and(eq(schema.openPositions.product, product), eq(schema.openPositions.login, login)));
  const known = new Set(before.map((b) => b.ticket));
  const tickets = list.map((p) => p.ticket);
  // as que não vieram fecharam
  await db()
    .delete(schema.openPositions)
    .where(
      tickets.length
        ? and(eq(schema.openPositions.product, product), eq(schema.openPositions.login, login), notInArray(schema.openPositions.ticket, tickets))
        : and(eq(schema.openPositions.product, product), eq(schema.openPositions.login, login))
    );
  for (const p of list) {
    const values = {
      symbol: p.symbol,
      side: p.side,
      lots: p.lots.toFixed(2),
      openAt: p.openAt,
      openPrice: String(p.openPrice),
      sl: p.sl ? String(p.sl) : null,
      tp: p.tp ? String(p.tp) : null,
      price: String(p.price),
      profit: p.profit.toFixed(2),
      mfe: p.mfe != null ? p.mfe.toFixed(2) : null,
      mae: p.mae != null ? p.mae.toFixed(2) : null,
      slot: p.slot,
      updatedAt: new Date(),
    };
    await db()
      .insert(schema.openPositions)
      .values({ product, login, ticket: p.ticket, ...values })
      .onConflictDoUpdate({ target: [schema.openPositions.product, schema.openPositions.login, schema.openPositions.ticket], set: values });
    // 18/12: régua R - guarda o stop da 1ª vez que a ordem aparece com stop (depois ele anda com zero a zero / stop móvel)
    // (só stop do lado da perda: ordem que já estava aberta com o stop no zero a zero não tem o risco de entrada)
    if (p.sl && p.openPrice && (p.side === 0 ? p.sl < p.openPrice : p.sl > p.openPrice))
      await db()
        .insert(schema.tradeRisk)
        .values({ product, login, ticket: p.ticket, openPrice: String(p.openPrice), sl0: String(p.sl) })
        .onConflictDoNothing();
    const event = eventOf(p, !known.has(p.ticket));
    if (event) void reviewLiveEvent(product, login, p, event).catch((error) => console.error("live event failed", login, p.ticket, error));
  }
  return list.length;
}
