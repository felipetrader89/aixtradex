import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { licenseState } from "@/lib/licensing";
import { TIER_RANK, tierOf, type TierKey } from "@/lib/plans";

// 2026-12-14 PLANOS NOVOS: o melhor plano ATIVO do cliente (pras telas: Mesa Pro, Price Action, Notícias, página de Planos).
// Os limites de cada plano ficam em TIERS (lib/plans.ts). Admin = tudo liberado. Sem licença ativa = null.
export async function userTier(user: { id: string; isAdmin?: boolean }): Promise<TierKey | null> {
  if (user.isAdmin) return "lifetime";
  const rows = await db().select().from(schema.licenses).where(eq(schema.licenses.userId, user.id));
  let best: TierKey | null = null;
  for (const l of rows) {
    if (licenseState(l) !== "active") continue;
    const t = tierOf(l);
    if (!best || TIER_RANK[t] > TIER_RANK[best]) best = t;
  }
  return best;
}
