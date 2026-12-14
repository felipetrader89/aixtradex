import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { isDemoServer } from "@/lib/panel";
import type { License } from "@/lib/db/schema";

// 2026-12-14 PLANO GRÁTIS (aprovado pelo Alesson): o teste de 3 dias virou o "Comece grátis" SEM PRAZO - 1 conta demo, 1 estratégia
// (troca quando quiser), 1 sinal por dia; os limites ficam em TIERS.free (lib/plans.ts). trial_started_at = 1ª conexão do robô na
// demo = começo da "1ª semana" (oferta dentro do painel, lib/offers.ts). Abaixo, a regra original do teste (o que ainda vale):
// TESTE GRÁTIS DE 3 DIAS (2026-12-06, aprovado pelo Alesson no lugar dos passes de 1 e 3 dias):
// - só em CONTA DEMO: o robô numa conta real recebe SUSPENDED (e o Connector ERR|LICENSE) - quem quer conta real assina;
// - o relógio começa na 1ª vez que o robô conecta numa demo (quem demora pra instalar não perde o teste), mas o teste acaba
//   de qualquer jeito 7 dias depois do cadastro;
// - 1 por pessoa: email, telefone e número da conta MT4 que nunca tiveram licença (nem de teste);
// - 1 conta MT4, 3 estratégias (BASE_SLOTS.trial), sala de sinais e Connector na demo; sem adicionais.
export const TRIAL_HOURS = 72;
export const TRIAL_MAX_DAYS = 7;

export type TrialBlock = "email" | "phone" | "login";

// Quem já teve licença (qualquer uma) não ganha teste: pelo email, pelo telefone ou pela conta MT4.
export async function trialBlockedBy(input: { email: string; phone: string; login: string }): Promise<TrialBlock | null> {
  const [byEmail] = await db()
    .select({ id: schema.licenses.id })
    .from(schema.licenses)
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(eq(schema.users.email, input.email))
    .limit(1);
  if (byEmail) return "email";
  const [byPhone] = await db()
    .select({ id: schema.licenses.id })
    .from(schema.licenses)
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.users.phone, input.phone), ne(schema.users.email, input.email)))
    .limit(1);
  if (byPhone) return "phone";
  const [byLogin] = await db()
    .select({ id: schema.licenseAccounts.id })
    .from(schema.licenseAccounts)
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, input.login)))
    .limit(1);
  if (byLogin) return "login";
  // conta MT4 que já passou por um teste e foi trocada/apagada: fica nas notas das licenças de teste
  const [noted] = await db()
    .select({ id: schema.licenses.id })
    .from(schema.licenses)
    .where(and(eq(schema.licenses.freeTrial, true), sql`${schema.licenses.notes} ilike ${`%conta ${input.login}%`}`))
    .limit(1);
  return noted ? "login" : null;
}

export async function createFreeTrial(userId: string, login: string) {
  const id = randomUUID();
  const key = `AXT-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase().replace(/(.{4})(?=.)/g, "$1-")}`;
  await db().transaction(async (tx) => {
    await tx.insert(schema.licenses).values({
      id,
      key,
      userId,
      product: PRODUCT.slug,
      plan: "trial",
      maxAccounts: 1,
      freeTrial: true,
      expiresAt: null,   // 2026-12-14: plano grátis sem prazo
      notes: `Plano grátis (só demo) · conta ${login}`,
    });
    await tx.insert(schema.licenseAccounts).values({ licenseId: id, product: PRODUCT.slug, login });
  });
  return { id, key };
}

// Chamado na checagem do robô. Teste grátis numa conta real = SUSPENDED; 1ª conexão numa demo = começa o relógio.
export async function trialGate(license: License, server: string | null | undefined): Promise<{ suspend: boolean; expiresAt: Date | null }> {
  if (!license.freeTrial) return { suspend: false, expiresAt: license.expiresAt };
  if (!isDemoServer(server)) return { suspend: true, expiresAt: license.expiresAt };
  if (license.trialStartedAt) return { suspend: false, expiresAt: license.expiresAt };
  // 2026-12-14 plano grátis: sem prazo - a 1ª conexão só marca o começo da 1ª semana
  await db().update(schema.licenses).set({ trialStartedAt: new Date() }).where(and(eq(schema.licenses.id, license.id), sql`${schema.licenses.trialStartedAt} is null`));
  return { suspend: false, expiresAt: license.expiresAt };
}

// Connector numa licença de teste grátis: só com a conta vista numa demo (o servidor vem da checagem do robô).
export async function trialConnectorOk(licenseIds: string[], login: string) {
  if (!licenseIds.length) return true;
  const [row] = await db()
    .select({ server: schema.licenseAccounts.lastServer })
    .from(schema.licenseAccounts)
    .where(and(inArray(schema.licenseAccounts.licenseId, licenseIds), eq(schema.licenseAccounts.login, login)))
    .limit(1);
  return isDemoServer(row?.server);
}
