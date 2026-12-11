import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { recordActivity } from "@/lib/activity";

// 2026-12-11 LIMPEZA (Alesson: "deixe só as estratégias que estamos testando e que foram aprovadas, em todas as contas"):
// cada conta ficou com a Estratégia 1 VAZIA e params.autoBank = "gold-pdhl". Robô mais velho que o minRobot da estratégia NÃO
// recebe (o motor 10 não existe nele e cairia no motor padrão RSI); quando a conta aparece com a versão certa, a rotina de cada
// minuto põe a estratégia na Estratégia 1 (perfil conservador 0,5%, meta do par 1%) e tira a marca.
export async function applyAutoBank(): Promise<string[]> {
  const rows = await db()
    .select({ login: schema.robotSettings.login, symbols: schema.robotSettings.symbols, params: schema.robotSettings.params })
    .from(schema.robotSettings)
    .where(and(eq(schema.robotSettings.product, PRODUCT.slug), sql`${schema.robotSettings.params} ? 'autoBank'`));
  if (!rows.length) return [];
  const { STRATEGY_BANK, bankParams, bankText } = await import("@/lib/strategy-bank");
  const { robotAtLeast } = await import("@/lib/robot-version");
  const done: string[] = [];
  for (const r of rows) {
    const p = (r.params ?? {}) as Record<string, unknown> & { autoBank?: string; slotSince?: Record<string, string> };
    const preset = STRATEGY_BANK.find((s) => s.id === p.autoBank);
    if (!preset) continue;
    const [st] = await db()
      .select({ v: schema.accountStats.eaVersion })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, r.login)));
    if (!st?.v || (preset.minRobot && !robotAtLeast(st.v, preset.minRobot))) continue;
    const sym = preset.symbols[0];
    const { autoBank: _drop, ...rest } = p;
    void _drop;
    // só liga se a Estratégia 1 continua vazia (o cliente pode ter escolhido outra coisa no meio tempo: aí só tira a marca)
    const next = r.symbols.length
      ? rest
      : {
          ...rest,
          name1: bankText(preset.name, "pt").slice(0, 40),
          pairs: { [sym]: { ...bankParams(preset, sym), riskProfile: "conservative", riskPct: 0.5, fixedLot: 0, lotPer: 0, goalPct: 1, lossPct: 0 } },
          slotSince: { ...(p.slotSince ?? {}), "1": new Date().toISOString() },
        };
    await db()
      .update(schema.robotSettings)
      .set({ ...(r.symbols.length ? {} : { symbols: [sym] }), params: next, updatedAt: new Date(), updatedBy: "auto: estratégia aprovada (limpeza 11/12)" })
      .where(and(eq(schema.robotSettings.product, PRODUCT.slug), eq(schema.robotSettings.login, r.login)));
    if (!r.symbols.length) {
      done.push(r.login);
      await recordActivity("online", null, `Conta ${r.login}: robô ${st.v.trim()} - "${bankText(preset.name, "pt")}" ligada na Estratégia 1`).catch(() => null);
    }
  }
  return done;
}
