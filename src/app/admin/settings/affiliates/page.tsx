import Link from "next/link";
import { getAffiliateConfig, AFFILIATE_DEFAULT } from "@/lib/affiliates";
import { saveAffiliateConfigAction } from "@/app/actions/affiliate";
import { Flash, Panel, adminBtn, adminInput, adminLabel } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

// INDIQUE E GANHE - regras (2026-12-05, pedido do Alesson): percentuais dos 3 níveis, faixas de bônus, dias pra liberar,
// saque mínimo e liga/desliga. Vale pras próximas vendas; comissão já gerada não muda.
export default async function AffiliateSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const c = await getAffiliateConfig();
  const tiers = [...c.tiers].sort((a, b) => a.min - b.min);
  const ex = (pct: number, base: number) => `$${((base * pct) / 100).toFixed(2)}`;
  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Situação", value: c.enabled ? "Ligado" : "Pausado", sub: c.enabled ? "vendas geram comissão" : "vendas não geram comissão" },
          { label: "Nível 1 / 2 / 3", value: `${c.levels.join(" / ")}%`, sub: `+ bônus até ${c.levels[0] + (c.tiers[0]?.extra ?? 0)}% no nível 1` },
          { label: "Vitalícia $499", value: ex(c.levels[0], 499), sub: `nível 1 · ${ex(c.levels[1], 499)} no 2 · ${ex(c.levels[2], 499)} no 3` },
          { label: "Mensal $99", value: `${ex(c.levels[0], 99)}/mês`, sub: `enquanto o indicado pagar` },
        ].map((x) => (
          <div key={x.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{x.label}</p>
            <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-chrome">{x.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{x.sub}</p>
          </div>
        ))}
      </div>

      <Panel title="Regras do programa">
        <form action={saveAffiliateConfigAction} className="flex flex-col gap-5">
          <label className="flex items-center gap-3 text-sm text-brand-ink">
            <input type="checkbox" name="enabled" defaultChecked={c.enabled} className="h-4 w-4 accent-[#33d6a0]" />
            Programa ligado (desligado = vendas novas não geram comissão; o que já foi gerado continua)
          </label>
          <div>
            <p className={adminLabel}>Comissão por nível (% do valor pago)</p>
            <div className="grid grid-cols-3 gap-3">
              {(["l1", "l2", "l3"] as const).map((k, i) => (
                <label key={k} className="text-xs text-brand-ink-dim">
                  Nível {i + 1}
                  <input name={k} type="number" step="0.5" min="0" max="50" defaultValue={c.levels[i]} className={adminInput} />
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className={adminLabel}>Bônus no nível 1 pelos indicados diretos com licença ativa</p>
            <div className="grid gap-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-brand-ink-dim">
                    A partir de (indicados ativos)
                    <input name={`tierMin${i + 1}`} type="number" min="0" defaultValue={tiers[i]?.min ?? ""} className={adminInput} />
                  </label>
                  <label className="text-xs text-brand-ink-dim">
                    + % no nível 1
                    <input name={`tierExtra${i + 1}`} type="number" step="0.5" min="0" max="50" defaultValue={tiers[i]?.extra ?? ""} className={adminInput} />
                  </label>
                </div>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-brand-ink-dim">Deixe em branco a faixa que não quer usar. Vale a maior faixa atingida.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-brand-ink-dim">
              Dias pra liberar a comissão
              <input name="holdDays" type="number" min="0" max="60" defaultValue={c.holdDays} className={adminInput} />
            </label>
            <label className="text-xs text-brand-ink-dim">
              Saque mínimo (US$)
              <input name="minPayout" type="number" min="1" defaultValue={c.minPayout} className={adminInput} />
            </label>
          </div>
          <p className="text-[11px] text-brand-ink-dim">
            Padrão aprovado em 05/12: {AFFILIATE_DEFAULT.levels.join("/")}% · bônus {AFFILIATE_DEFAULT.tiers.map((t) => `${t.min} ativos +${t.extra}%`).join(", ")} · {AFFILIATE_DEFAULT.holdDays} dias · mínimo ${AFFILIATE_DEFAULT.minPayout}. O Passe de teste nunca gera comissão.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button className={adminBtn}>Salvar regras</button>
            <Link href="/admin/affiliates" className="text-sm font-semibold text-brand-accent hover:underline">
              Ver a rede e os saques →
            </Link>
          </div>
        </form>
      </Panel>
    </div>
  );
}
