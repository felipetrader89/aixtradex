import "server-only";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { licenseState } from "@/lib/licensing";

// A conta precisa estar numa licença ATIVA do cliente (admin pode configurar qualquer conta). 2026-11-30: licença vencida ou
// suspensa não configura mais o robô nem pede leitura/Assistente IA (que gastam a API).
export async function canConfigure(login: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.isAdmin) return user;
  const [row] = await db()
    .select({ status: schema.licenses.status, expiresAt: schema.licenses.expiresAt })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(
      and(
        eq(schema.licenseAccounts.product, PRODUCT.slug),
        eq(schema.licenseAccounts.login, login),
        eq(schema.licenses.userId, user.id)
      )
    );
  return row && licenseState(row) === "active" ? user : null;
}

