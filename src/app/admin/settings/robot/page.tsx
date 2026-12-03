import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { getDefaultStrategy, getRobotPolicy } from "@/lib/robot-settings";
import { STRATEGY_BANK, bankText } from "@/lib/strategy-bank";
import { RobotPolicyForm } from "@/components/admin/RobotPolicyForm";
import { DefaultStrategyForm } from "@/components/admin/DefaultStrategyForm";

export const dynamic = "force-dynamic";

// Configurações → Robô (2026-12-03): 1) estratégia padrão (Ai X Estratégias) de quem nunca configurou + aplicar em todas;
// 2) padrões e permissões de cada ajuste (o que cada cliente vê em Contas MT4 → Configurar robô), agora com o motor de entrada.
export default async function RobotSettingsAdmin() {
  const [policy, def, [counts]] = await Promise.all([
    getRobotPolicy(),
    getDefaultStrategy(),
    db().execute<{ real: number; demo: number }>(sql`
      select count(*) filter (where not coalesce(s.server, '') ~* '(demo|trial|contest)')::int real,
             count(*) filter (where coalesce(s.server, '') ~* '(demo|trial|contest)')::int demo
      from license_accounts la left join account_stats s on s.product = la.product and s.login = la.login
      where la.product = ${PRODUCT.slug}`),
  ]);
  const bank = STRATEGY_BANK.map((s) => ({
    id: s.id,
    name: bankText(s.name, "pt"),
    how: bankText(s.how, "pt"),
    status: s.status,
    risk: s.risk,
    symbols: s.symbols,
    engine: Boolean(s.minRobot),
  }));
  return (
    <div className="flex flex-col gap-6">
      <DefaultStrategyForm bank={bank} initial={def} counts={{ real: counts?.real ?? 0, demo: counts?.demo ?? 0 }} />
      <RobotPolicyForm initial={policy} />
    </div>
  );
}
