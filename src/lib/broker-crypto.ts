import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { BrokerSymbol } from "@/lib/broker-symbols";

// 2026-12-12 (Alesson): ao ligar cripto, o cliente precisa ver se A CORRETORA DELE opera cripto - e se abre no fim de semana.
// Ativos: lista que o robô manda (broker_symbols). Fim de semana: alguma conta da mesma corretora já abriu cripto num sábado ou
// domingo (robô ou Connector) = "yes". Corretoras confirmadas sem preço de cripto no fim de semana = "no". O resto = "unknown".
export type BrokerCrypto = {
  listed: boolean; // o robô já mandou a lista de ativos dessa conta
  company: string | null;
  crypto: string[]; // nomes na corretora (até 8)
  total: number;
  weekend: "yes" | "no" | "unknown";
};

const NO_WEEKEND = /first prudential|fp ?markets/i; // FP: cripto só de segunda a sexta (visto nas demos, 2026-12-05)
const MAIN = /^(BTC|ETH|SOL|XRP|LTC|BCH|ADA|DOGE|BNB)/;

export async function brokerCryptoFor(product: string, login: string): Promise<BrokerCrypto> {
  const [row] = await db()
    .select({ company: schema.brokerSymbols.company, symbols: schema.brokerSymbols.symbols })
    .from(schema.brokerSymbols)
    .where(and(eq(schema.brokerSymbols.product, product), eq(schema.brokerSymbols.login, login)));
  if (!row) return { listed: false, company: null, crypto: [], total: 0, weekend: "unknown" };
  const list = ((row.symbols as BrokerSymbol[]) ?? []).filter((s) => s.c === "crypto");
  // os principais primeiro (BTC, ETH...), sem as cópias de contrato (BTCUSD_x10)
  const names = [...new Set(list.map((s) => s.n))].sort((a, b) => Number(MAIN.test(b)) - Number(MAIN.test(a)) || a.length - b.length);
  let weekend: BrokerCrypto["weekend"] = "unknown";
  if (row.company && NO_WEEKEND.test(row.company)) weekend = "no";
  else if (row.company && list.length) {
    const [w] = await db().execute<{ n: string }>(sql`
      with t as (
        select login, open_at from robot_trades where product = ${product} and symbol ~ '^(BTC|ETH|LTC|XRP|SOL|BCH|ADA|DOGE|BNB)'
        union all select login, open_at from connector_trades where symbol ~ '^(BTC|ETH|LTC|XRP|SOL|BCH|ADA|DOGE|BNB)'
      )
      select count(*)::text n from t join broker_symbols b on b.login = t.login and b.product = ${product}
      where b.company = ${row.company} and extract(isodow from t.open_at) in (6, 7)`);
    if (Number(w?.n ?? 0) > 0) weekend = "yes";
  }
  return { listed: true, company: row.company, crypto: names.slice(0, 8), total: names.length, weekend };
}
