import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import { listSources } from "@/lib/signals";
import { createSignalSourceAction, toggleSignalSourceAction } from "@/app/actions/signals";
import { Badge, Flash, PageHeader, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string }> };
export const dynamic = "force-dynamic";

// Ai X Signals (2026-12-01): quais estratégias das contas da Ai X viram sinal pros clientes copiarem com o Ai X Connector.
export default async function AdminSignals({ searchParams }: Props) {
  const { msg } = await searchParams;
  const [sources, accounts, connector, subs] = await Promise.all([
    listSources(false),
    db().select({ login: schema.accountStats.login, company: schema.accountStats.company, ea: schema.accountStats.eaVersion }).from(schema.accountStats),
    db().select({ version: schema.productVersions.version }).from(schema.productVersions).where(eq(schema.productVersions.product, "pulse-connector")),
    db()
      .select({ login: schema.signalSubscriptions.login, sourceId: schema.signalSubscriptions.sourceId, mult: schema.signalSubscriptions.mult, seen: schema.signalSubscriptions.lastSeenAt, email: schema.users.email })
      .from(schema.signalSubscriptions)
      .innerJoin(schema.users, eq(schema.users.id, schema.signalSubscriptions.userId))
      .where(eq(schema.signalSubscriptions.active, true)),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Ai X Signals"
        description="Cada fonte = uma conta MT4 da Ai X + uma estratégia dela (1, 2 ou 3). Os clientes seguem no painel e o Ai X Connector copia no MT4 deles (entrada aberta há até 2 min, lote proporcional ao saldo, fecha junto)."
      />
      <Flash msg={msg} />
      <p className="text-xs text-brand-ink-dim">
        Connector publicado: {connector.length ? connector.map((c) => c.version).join(", ") : "nenhum (rode ea/make_connector.py e site/scripts/publish-connector.py)"}
      </p>

      <Panel title={`Fontes (${sources.length})`}>
        {sources.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma fonte ainda.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {sources.map((s) => (
            <div key={s.id} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-brand-ink">
                  {s.name.pt} <span className="font-mono text-xs text-brand-ink-dim">({s.slug})</span>
                </p>
                <Badge tone={s.active ? "ok" : "muted"}>{s.active ? "ativa" : "pausada"}</Badge>
              </div>
              <p className="mt-1 text-xs text-brand-ink-dim">
                Conta {s.login} · Estratégia {s.slot + 1} · {s.symbols.join(", ") || "sem pares"}
              </p>
              <p className="mt-1 text-xs text-brand-ink-dim">
                30 dias: {s.stats.n} op. · {s.stats.n ? Math.round((s.stats.w / s.stats.n) * 100) : 0}% · {s.stats.net >= 0 ? "+" : ""}
                {s.stats.net.toFixed(2)} · abertas agora {s.open} · {s.followers} seguidor(es)
              </p>
              {subs.filter((x) => x.sourceId === s.id).length > 0 && (
                <ul className="mt-1 space-y-0.5 text-[11px] text-brand-ink-dim">
                  {subs
                    .filter((x) => x.sourceId === s.id)
                    .map((x) => (
                      <li key={x.login}>
                        {x.seen && x.seen.getTime() > Date.now() - 120_000 ? "🟢" : "⚪"} {x.login} · {x.email} · {x.mult}x
                      </li>
                    ))}
                </ul>
              )}
              <form action={toggleSignalSourceAction} className="mt-2">
                <input type="hidden" name="id" value={s.id} />
                <button type="submit" className={adminBtnGhost}>
                  {s.active ? "Pausar" : "Ativar"}
                </button>
              </form>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Nova fonte de sinais">
        <form action={createSignalSourceAction} className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={adminLabel}>Código (sem espaço)</span>
            <input name="slug" placeholder="ouro-impulso" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>Conta MT4 da Ai X</span>
            <select name="login" className={`${adminInput} w-full`} required>
              {accounts.map((a) => (
                <option key={a.login} value={a.login}>
                  {a.login} · {a.company ?? "-"} · {a.ea ?? ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={adminLabel}>Estratégia da conta</span>
            <select name="slot" className={`${adminInput} w-full`}>
              <option value="0">Estratégia 1</option>
              <option value="1">Estratégia 2</option>
              <option value="2">Estratégia 3</option>
            </select>
          </label>
          <span />
          <label>
            <span className={adminLabel}>Nome (PT)</span>
            <input name="name_pt" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>Nome (EN)</span>
            <input name="name_en" className={`${adminInput} w-full`} />
          </label>
          <label>
            <span className={adminLabel}>Nome (ES)</span>
            <input name="name_es" className={`${adminInput} w-full`} />
          </label>
          <span />
          <label className="sm:col-span-2">
            <span className={adminLabel}>Descrição (PT)</span>
            <input name="desc_pt" className={`${adminInput} w-full`} />
          </label>
          <label className="sm:col-span-2">
            <span className={adminLabel}>Descrição (EN)</span>
            <input name="desc_en" className={`${adminInput} w-full`} />
          </label>
          <label className="sm:col-span-2">
            <span className={adminLabel}>Descrição (ES)</span>
            <input name="desc_es" className={`${adminInput} w-full`} />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className={adminBtn}>
              Criar fonte
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
