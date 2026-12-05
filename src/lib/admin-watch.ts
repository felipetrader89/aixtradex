import "server-only";
import { and, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { recordActivity } from "@/lib/activity";
import { PRODUCT } from "@/lib/plans";

// VIGIA DO ADMIN (2026-12-05, pente fino das notificações): vira aviso no sininho do admin (com som)
//  - motor de sinais sem sinal de vida há 15 min;
//  - robô de cliente em CONTA REAL com licença ativa sem notícia há 30 min com o mercado aberto.
// Roda no máximo 1x por minuto (sininho do admin e rotina de cada minuto). Um aviso só por parada.

const g = globalThis as { __aixAdminWatch?: number };
const marketOpen = (t: number) => {
  const d = new Date(t);
  const wd = d.getUTCDay();
  const h = d.getUTCHours();
  return (wd >= 1 && wd <= 4) || (wd === 5 && h < 20) || (wd === 0 && h >= 22);
};

export async function adminWatch() {
  const now = Date.now();
  if (now - (g.__aixAdminWatch ?? 0) < 55_000) return;
  g.__aixAdminWatch = now;
  try {
    const recent = await db()
      .select({ kind: schema.activity.kind, detail: schema.activity.detail })
      .from(schema.activity)
      .where(and(gte(schema.activity.createdAt, new Date(now - 4 * 86_400_000)), sql`${schema.activity.kind} in ('engine','offline')`));
    const done = new Set(recent.map((r) => `${r.kind}|${r.detail}`));

    // motor de sinais
    // (2026-12-05: dois motores - o principal na FP e o de cripto na Exness, cada um com o seu sinal de vida)
    const hbRows = await db().select({ key: schema.settings.key, value: schema.settings.value }).from(schema.settings).where(sql`${schema.settings.key} in ('signal_engine_hb', 'signal_engine_hb_crypto')`);
    for (const hbRow of hbRows) {
      const hb = (hbRow.value ?? null) as { at?: string; version?: string; login?: string } | null;
      const at = hb?.at ? Date.parse(hb.at) : NaN;
      const crypto = hbRow.key === "signal_engine_hb_crypto";
      // o principal só precisa estar vivo com o mercado aberto (a FP não manda nada no fim de semana); o de cripto, sempre
      if (!crypto && !marketOpen(now)) continue;
      if (Number.isFinite(at) && now - at > 15 * 60_000 && now - at < 3 * 86_400_000) {
        const detail = `${crypto ? "motor de cripto " : ""}sem sinal de vida desde ${new Date(at).toISOString().slice(11, 16)} UTC (${new Date(at).toISOString().slice(0, 10)}) · motor ${hb?.version ?? "?"} · conta ${hb?.login ?? "?"}`;
        if (!done.has(`engine|${detail}`)) await recordActivity("engine", null, detail);
      }
    }

    // robôs de clientes (contas reais, licença ativa)
    if (!marketOpen(now)) return;
    const rows = await db().execute<{ login: string; reported_at: string; email: string | null; name: string | null; user_id: string | null }>(sql`
      select s.login, s.reported_at::text, u.email, u.name, u.id::text user_id
      from account_stats s
      join license_accounts a on a.login = s.login
      join licenses l on l.id = a.license_id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())
      left join users u on u.id = l.user_id
      where s.product = ${PRODUCT.slug} and coalesce(s.server, '') !~* '(demo|trial|contest)'
        and s.reported_at < now() - interval '30 minutes' and s.reported_at > now() - interval '3 days'`);
    for (const r of rows) {
      const rep = new Date(r.reported_at).getTime();
      if (!marketOpen(rep)) continue;
      const detail = `conta ${r.login} sem notícia desde ${new Date(rep).toISOString().slice(0, 16).replace("T", " ")} UTC`;
      if (!done.has(`offline|${detail}`)) {
        await recordActivity("offline", r.user_id ? { id: r.user_id, email: r.email } : null, detail);
        done.add(`offline|${detail}`);
      }
    }
  } catch (error) {
    console.error("adminWatch", error);
  }
}
