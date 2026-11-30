import { founderConfig, founderState } from "@/lib/founder";
import { saveFounderAction } from "@/app/actions/settings";
import { Badge, Flash, InfoRow, Panel, adminBtn, adminInput, adminLabel } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

// Horário de Brasília (UTC-3, sem horário de verão) no formato do campo de data e hora.
const toBr = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 16);
const showBr = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

// Oferta de lançamento: preço promocional com contagem regressiva, vagas limitadas e cupom (pré-lançamento só pra clientes ativos).
export default async function FounderSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [c, s] = await Promise.all([founderConfig(), founderState()]);

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />
      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Situação agora" className="lg:col-span-2">
          <InfoRow label="Oferta">
            {s.active ? <Badge tone="ok">Valendo</Badge> : s.upcoming ? <Badge tone="warn">Ainda não começou</Badge> : <Badge tone="bad">Fora do ar</Badge>}
          </InfoRow>
          <InfoRow label="Quem vê">{c.audience === "clients" ? "Só clientes ativos (pré-lançamento)" : "Todo mundo"}</InfoRow>
          <InfoRow label="Começa">{showBr(c.startsAt)}</InfoRow>
          <InfoRow label="Termina">{showBr(c.endsAt)}</InfoRow>
          <InfoRow label="Vagas">
            {s.seatsLeft} de {s.seats} restantes
          </InfoRow>
          <InfoRow label={`Cupom ${c.coupon}`}>
            {s.couponLeft} de {c.couponUses} restantes
          </InfoRow>
          <p className="mt-4 text-xs text-brand-ink-dim">
            Vale só pra compra nova de Mensal (primeiro mês) e Vitalícia. Não soma com o desconto de corretora: vale o maior. Pedido pendente
            segura a vaga por 2 horas; pago, a vaga é dele. A faixa com a contagem regressiva aparece no topo do site sozinha e some quando
            acaba o prazo ou as vagas.
          </p>
        </Panel>

        <Panel title="Valores da oferta" className="lg:col-span-3">
          <form action={saveFounderAction} className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm text-brand-ink sm:col-span-2">
              <input type="checkbox" name="enabled" defaultChecked={c.enabled} className="h-4 w-4 accent-[#33d6a0]" />
              Oferta ligada
            </label>
            <div className="sm:col-span-2">
              <label className={adminLabel} htmlFor="audience">
                Quem vê a oferta
              </label>
              <select id="audience" name="audience" defaultValue={c.audience} className={`${adminInput} w-full`}>
                <option value="clients">Só clientes com licença ativa, logados (pré-lançamento)</option>
                <option value="public">Todo mundo (lançamento)</option>
              </select>
            </div>
            <div>
              <label className={adminLabel} htmlFor="startsAt">
                Começa (horário de Brasília)
              </label>
              <input id="startsAt" name="startsAt" type="datetime-local" required defaultValue={toBr(c.startsAt)} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="endsAt">
                Termina (horário de Brasília)
              </label>
              <input id="endsAt" name="endsAt" type="datetime-local" required defaultValue={toBr(c.endsAt)} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="lifetime">
                Vitalícia no lançamento (US$)
              </label>
              <input id="lifetime" name="lifetime" type="number" min={1} max={2000} required defaultValue={c.lifetime} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="monthly">
                Mensal no lançamento, 1º mês (US$)
              </label>
              <input id="monthly" name="monthly" type="number" min={1} max={500} required defaultValue={c.monthly} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="seats">
                Vagas
              </label>
              <input id="seats" name="seats" type="number" min={1} max={10000} required defaultValue={c.seats} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="coupon">
                Código do cupom
              </label>
              <input id="coupon" name="coupon" required pattern="[A-Za-z0-9]{3,30}" defaultValue={c.coupon} className={`${adminInput} w-full font-mono uppercase`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="couponOff">
                Cupom tira da Vitalícia (US$)
              </label>
              <input id="couponOff" name="couponOff" type="number" min={0} max={1000} required defaultValue={c.couponOff} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="couponUses">
                Usos do cupom
              </label>
              <input id="couponUses" name="couponUses" type="number" min={0} max={10000} required defaultValue={c.couponUses} className={`${adminInput} w-full`} />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className={adminBtn}>
                Salvar oferta
              </button>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
