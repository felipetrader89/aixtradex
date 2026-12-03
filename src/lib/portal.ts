import "server-only";
import { redirect } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { licenseState } from "@/lib/licensing";
import { compareAccounts, liveState, statsFor } from "@/lib/account-stats";
import { PRODUCT } from "@/lib/plans";

// Dados da área do cliente (Minha Conta). Toda página do portal passa por aqui.
export async function requireCustomer(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  return user;
}

// Mesa Pro e Ranking (2026-11-30): só com licença ativa (passe de teste conta). Admin vê tudo.
// had = já teve licença (vencida/suspensa): a tela de bloqueio oferece renovar em vez de "ver planos".
export async function paidAccess(user: { id: string; isAdmin?: boolean }) {
  const rows = await db()
    .select({ status: schema.licenses.status, expiresAt: schema.licenses.expiresAt })
    .from(schema.licenses)
    .where(eq(schema.licenses.userId, user.id));
  return { paid: Boolean(user.isAdmin) || rows.some((l) => licenseState(l) === "active"), had: rows.length > 0 };
}

export async function hasPaidAccess(user: { id: string; isAdmin?: boolean }) {
  return (await paidAccess(user)).paid;
}

export async function loadLicenses(userId: string) {
  const licenses = await db()
    .select()
    .from(schema.licenses)
    .where(eq(schema.licenses.userId, userId))
    .orderBy(desc(schema.licenses.createdAt));
  const accounts = licenses.length
    ? await db()
        .select()
        .from(schema.licenseAccounts)
        .where(
          inArray(
            schema.licenseAccounts.licenseId,
            licenses.map((l) => l.id)
          )
        )
        .orderBy(schema.licenseAccounts.id)
    : [];
  return { licenses, accounts };
}

// Contas MT4 do cliente com os dados que o robô enviou (saldo, resultados...).
export async function loadAccountsWithStats(userId: string) {
  const { licenses, accounts } = await loadLicenses(userId);
  const stats = await statsFor(
    PRODUCT.slug,
    accounts.map((a) => a.login)
  );
  const now = new Date();
  const rows = accounts.map((account) => {
    const license = licenses.find((l) => l.id === account.licenseId)!;
    const s = stats.get(account.login);
    return { account, license, licenseState: licenseState(license, now), stats: s, state: liveState(s, now) };
  });
  rows.sort(compareAccounts);
  return { licenses, accounts, rows };
}

export async function loadOrders(userId: string) {
  return db().select().from(schema.orders).where(eq(schema.orders.userId, userId)).orderBy(desc(schema.orders.createdAt));
}

export async function loadVersions(product: string = PRODUCT.slug) {
  const versions = await db()
    .select({
      id: schema.productVersions.id,
      version: schema.productVersions.version,
      notes: schema.productVersions.notes,
      notesI18n: schema.productVersions.notesI18n,
      fileName: schema.productVersions.fileName,
      isCurrent: schema.productVersions.isCurrent,
      createdAt: schema.productVersions.createdAt,
    })
    .from(schema.productVersions)
    .where(eq(schema.productVersions.product, product))
    .orderBy(desc(schema.productVersions.isCurrent), desc(schema.productVersions.createdAt));
  // Idiomas de cada versão (sem carregar os arquivos).
  const files = versions.length
    ? await db()
        .select({ versionId: schema.productFiles.versionId, lang: schema.productFiles.lang })
        .from(schema.productFiles)
        .where(inArray(schema.productFiles.versionId, versions.map((v) => v.id)))
    : [];
  return versions.map((v) => ({ ...v, langs: files.filter((f) => f.versionId === v.id).map((f) => f.lang) }));
}

export const DAY_MS = 86_400_000;
