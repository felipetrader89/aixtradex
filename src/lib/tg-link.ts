import "server-only";
import { and, eq, isNull, sql, type AnyColumn } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// 18/12 (Alesson): o @ do Telegram do cliente digitado na FICHA. Liga o cliente ao que o bot já conhece com esse @:
//   - grupos (tg_members) e funil (tg_leads) passam a mostrar o cadastro dele;
//   - o pedido pra entrar no GRUPO DE CLIENTES é aprovado pelo @ também (lib/tg-groups.ts paidUserOf).
// NÃO liga o chat do bot (users.tg_chat): esse dá "Entrar pelo Telegram" no painel, então só se liga pelo link assinado
// ("Conectar Telegram" do Perfil, ou o link que o admin copia na ficha e manda pro cliente) - um @ digitado errado não pode
// abrir a conta de outra pessoa.

export function cleanTgUsername(raw: string): string | null {
  const s = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?(t|telegram)\.me\//i, "")
    .replace(/^@+/, "")
    .split(/[/?#\s]/)[0];
  return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(s) ? s : null;
}

const same = (col: AnyColumn, u: string) => sql`lower(${col}) = ${u.toLowerCase()}`;

export type TgLinkStatus = { groups: number; lead: boolean; started: boolean; linked: boolean };

export async function syncTgUsername(userId: string, username: string): Promise<TgLinkStatus> {
  await db()
    .update(schema.tgMembers)
    .set({ userId, updatedAt: new Date() })
    .where(and(same(schema.tgMembers.username, username), isNull(schema.tgMembers.userId)));
  await db()
    .update(schema.tgLeads)
    .set({ userId })
    .where(and(same(schema.tgLeads.username, username), isNull(schema.tgLeads.userId)));
  return tgStatus(userId, username);
}

// o que o bot sabe desse @ (pra ficha): em quantos grupos está, se já abriu o bot, se o chat está ligado ao cadastro
export async function tgStatus(userId: string, username: string | null): Promise<TgLinkStatus> {
  const [u] = await db().select({ chat: schema.users.tgChat }).from(schema.users).where(eq(schema.users.id, userId));
  if (!username) return { groups: 0, lead: false, started: false, linked: Boolean(u?.chat) };
  const [m] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.tgMembers)
    .where(and(same(schema.tgMembers.username, username), eq(schema.tgMembers.status, "member")));
  const [l] = await db().select({ started: schema.tgLeads.startedAt }).from(schema.tgLeads).where(same(schema.tgLeads.username, username)).limit(1);
  return { groups: m?.n ?? 0, lead: Boolean(l), started: Boolean(l?.started), linked: Boolean(u?.chat) };
}

// cadastro cujo @ digitado na ficha é esse (pedido de entrada no grupo de clientes, funil)
export async function userByTgUsername(username: string | undefined | null) {
  if (!username) return null;
  const [u] = await db().select({ id: schema.users.id }).from(schema.users).where(same(schema.users.tgUsername, username)).limit(1);
  return u?.id ?? null;
}
