import "server-only";
import { forexWeekOpen } from "@/lib/market-hours";
import { and, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { recordActivity } from "@/lib/activity";
import { PRODUCT } from "@/lib/plans";

// VIGIA DO ADMIN (2026-12-05, pente fino das notificações): vira aviso no sininho do admin (com som)
//  - motor de sinais sem sinal de vida há 15 min;
//  - robô de cliente em CONTA REAL com licença ativa sem notícia há 30 min com o mercado aberto.
// Roda no máximo 1x por minuto (sininho do admin e rotina de cada minuto). Um aviso só por parada.

const g = globalThis as { __aixAdminWatch?: number };
const marketOpen = forexWeekOpen;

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

    // 2026-12-17 Ai X Cloud: a API da Exness parou de responder (17/12 19:20 UTC ficou ~10 min em 503 pra todas as contas).
    // A conta do Motor da Sala de Sinais é lida a cada minuto: 3 min com erro = aviso no celular; voltou = aviso de volta.
    await cloudOutageWatch(now);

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

// Ai X Cloud fora do ar (17/12): olha a conta do Motor da Sala de Sinais (atualizada a cada minuto pelo executor dos sinais)
async function cloudOutageWatch(now: number) {
  const { eq } = await import("drizzle-orm");
  const { getSetting, setSetting } = await import("@/lib/config");
  const [acc] = await db().select().from(schema.cloudAccounts).where(eq(schema.cloudAccounts.role, "signals")).limit(1);
  if (!acc) return;
  const st = ((await getSetting("cloud_outage")) ?? {}) as { since?: string; notified?: boolean };
  if (acc.status === "error") {
    const since = st.since ? Date.parse(st.since) : (acc.lastCheckAt?.getTime() ?? now);
    if (!st.since) await setSetting("cloud_outage", { since: new Date(since).toISOString(), notified: false });
    if (!st.notified && now - since >= 3 * 60_000) {
      await recordActivity("engine", null, `Ai X Cloud: a API da Exness não responde desde ${new Date(since).toISOString().slice(11, 16)} UTC (conta ${acc.accountId}) - ${(acc.lastError ?? "").slice(0, 80)}. Os motores na nuvem ficam parados até voltar; o MT4 segue.`);
      await setSetting("cloud_outage", { since: new Date(since).toISOString(), notified: true });
    }
  } else if (st.since) {
    if (st.notified) await recordActivity("engine", null, `Ai X Cloud: a API da Exness VOLTOU às ${new Date(now).toISOString().slice(11, 16)} UTC (fora desde ${st.since.slice(11, 16)} UTC). Motores na nuvem rodando de novo.`);
    await setSetting("cloud_outage", null);
  }
}
