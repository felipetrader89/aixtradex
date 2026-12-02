import "server-only";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// v7.9.3: controle do robô pelo painel - pausar (não abre ordem nova, segue cuidando das abertas), retomar,
// fechar uma ordem ou todas. Os comandos ficam numa fila; o robô busca um por vez na consulta de 30 s.

export type RemoteAction = "pause" | "resume" | "close" | "closeall";
const EXPIRE_MS = 10 * 60_000;

// Robôs que entendem comandos (mandaram &cmd=1 nos últimos 5 min). Só em memória: o portal roda num processo só.
const CAPABLE = ((globalThis as { __aixRemote?: Map<string, number> }).__aixRemote ??= new Map());
export const noteRemote = (product: string, login: string) => CAPABLE.set(`${product}|${login}`, Date.now());
export const remoteCapable = (product: string, login: string) => Date.now() - (CAPABLE.get(`${product}|${login}`) ?? 0) < 5 * 60_000;

export async function queueCommand(product: string, login: string, action: RemoteAction, ticket: number, by: string) {
  // pausar/retomar: o último pedido vale (apaga o contrário que ainda não foi)
  if (action === "pause" || action === "resume")
    await db()
      .update(schema.robotCommands)
      .set({ status: "expired" })
      .where(
        and(
          eq(schema.robotCommands.product, product),
          eq(schema.robotCommands.login, login),
          eq(schema.robotCommands.status, "pending"),
          inArray(schema.robotCommands.action, ["pause", "resume"])
        )
      );
  const [row] = await db().insert(schema.robotCommands).values({ product, login, action, ticket, requestedBy: by }).returning({ id: schema.robotCommands.id });
  return row.id;
}

// Consulta do robô: marca como feitos os que ele já executou (até doneId), vence os antigos e devolve o próximo pendente.
export async function nextCommand(product: string, login: string, doneId: number) {
  const mine = and(eq(schema.robotCommands.product, product), eq(schema.robotCommands.login, login));
  if (doneId > 0)
    await db()
      .update(schema.robotCommands)
      .set({ status: "done", doneAt: new Date() })
      .where(and(mine, eq(schema.robotCommands.status, "pending"), lte(schema.robotCommands.id, doneId)));
  await db()
    .update(schema.robotCommands)
    .set({ status: "expired" })
    .where(and(mine, eq(schema.robotCommands.status, "pending"), sql`${schema.robotCommands.createdAt} < now() - interval '10 minutes'`));
  const [cmd] = await db()
    .select()
    .from(schema.robotCommands)
    .where(and(mine, eq(schema.robotCommands.status, "pending")))
    .orderBy(asc(schema.robotCommands.id))
    .limit(1);
  return cmd ?? null;
}

// Estado pro painel: pausado (último pausar/retomar), e o que ainda está a caminho do robô.
export async function remoteState(product: string, login: string) {
  const rows = await db()
    .select()
    .from(schema.robotCommands)
    .where(and(eq(schema.robotCommands.product, product), eq(schema.robotCommands.login, login)))
    .orderBy(desc(schema.robotCommands.id))
    .limit(20);
  const lastToggle = rows.find((r) => (r.action === "pause" || r.action === "resume") && r.status !== "expired");
  const pending = rows.filter((r) => r.status === "pending" && Date.now() - r.createdAt.getTime() < EXPIRE_MS);
  return {
    paused: lastToggle?.action === "pause",
    pausePending: lastToggle?.status === "pending",
    pending: pending.map((r) => ({ id: r.id, action: r.action, ticket: r.ticket })),
    capable: remoteCapable(product, login) || (await capableByVersion(product, login)),
  };
}

// A memória acima zera a cada publicação do site (até o robô pedir de novo, ~30 s). Enquanto isso, vale a versão que o robô
// informou na checagem de licença dos últimos 10 min: v7.9.3 ou mais nova aceita pausar/fechar pelo painel (2026-12-02).
async function capableByVersion(product: string, login: string) {
  const [acc] = await db()
    .select({ v: schema.licenseAccounts.lastEaVersion, at: schema.licenseAccounts.lastCheckAt })
    .from(schema.licenseAccounts)
    .where(and(eq(schema.licenseAccounts.product, product), eq(schema.licenseAccounts.login, login)))
    .limit(1);
  const m = acc?.v?.match(/v(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!m || !acc?.at || Date.now() - acc.at.getTime() > 10 * 60_000) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  return a > 7 || (a === 7 && (b > 9 || (b === 9 && c >= 3)));
}
export type RemoteState = Awaited<ReturnType<typeof remoteState>>;
