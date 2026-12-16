import { and, desc, eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { checkExnessClientAction, removeExnessAction, saveExnessAction, testExnessAction } from "@/app/actions/settings";
import { exnessAffiliation, getExnessSettings } from "@/lib/exness-partner";
import { maskTail } from "@/lib/secret-box";
import { Badge, Flash, InfoRow, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDateTime, usd } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

// 16/12: Exness parceiro - login da área de parceiro (senha criptografada) pra conferir se o cliente que pediu o desconto de corretora
// parceira está mesmo no IB do Alesson. A Exness não tem "chave": é o mesmo email e senha de my.exnessaffiliates.com.
export default async function ExnessSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const saved = await getExnessSettings();
  const connected = Boolean(saved.login && saved.passBox);

  // pedidos (não cancelados) com o desconto da Exness - conferidos ao vivo quando a conexão está ligada
  const orders = await db()
    .select({ order: schema.orders, user: schema.users })
    .from(schema.orders)
    .innerJoin(schema.users, eq(schema.orders.userId, schema.users.id))
    .where(and(eq(schema.orders.broker, "exness"), ne(schema.orders.status, "cancelled")))
    .orderBy(desc(schema.orders.createdAt))
    .limit(15);
  const checks = connected ? await Promise.all(orders.map((r) => exnessAffiliation(r.user.email))) : [];

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Situação" className="lg:col-span-2">
          <InfoRow label="Conexão com a Exness">{connected ? <Badge tone={saved.lastTest && !saved.lastTest.ok ? "bad" : "ok"}>{saved.lastTest && !saved.lastTest.ok ? "Com erro" : "Ligada"}</Badge> : <Badge tone="warn">Não configurada</Badge>}</InfoRow>
          {connected && <InfoRow label="Login">{maskTail(saved.login, 12)}</InfoRow>}
          {saved.savedAt && <InfoRow label="Salvo em">{`${fmtDateTime(new Date(saved.savedAt))}${saved.savedBy ? ` por ${saved.savedBy}` : ""}`}</InfoRow>}
          {saved.lastTest && (
            <InfoRow label="Último teste">
              {saved.lastTest.ok ? <Badge tone="ok">OK</Badge> : <Badge tone="bad">Falhou</Badge>} {fmtDateTime(new Date(saved.lastTest.at))}
            </InfoRow>
          )}
          {saved.lastTest && !saved.lastTest.ok && saved.lastTest.error && <p className="mt-2 text-xs text-red-300">{saved.lastTest.error}</p>}
          <p className="mt-4 text-xs leading-relaxed text-brand-ink-dim">
            Com a conexão ligada, o portal pergunta à Exness se o email do cliente está no seu IB e mostra as contas dele. Serve pra confirmar o desconto de
            corretora parceira. A senha fica criptografada no banco e só é usada pra entrar na API de parceiro da Exness.
          </p>
          {connected && (
            <div className="mt-4 flex flex-wrap gap-2">
              <form action={testExnessAction}>
                <button type="submit" className={adminBtnGhost}>
                  Testar conexão
                </button>
              </form>
              <form action={removeExnessAction}>
                <button type="submit" className={adminBtnGhost}>
                  Remover login
                </button>
              </form>
            </div>
          )}
        </Panel>

        <Panel title={connected ? "Trocar o login" : "Ligar a conferência da Exness"} className="lg:col-span-3">
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-brand-ink-dim">
            <li>Use o mesmo email e senha que você usa pra entrar em my.exnessaffiliates.com (área de parceiro).</li>
            <li>Se a sua área de parceiro pede código no celular (2 etapas) no login, a API pode recusar: o painel avisa na hora.</li>
            <li>Cole aqui e toque em Conferir e salvar. Nada vai pelo chat.</li>
          </ol>
          <form action={saveExnessAction} className="flex flex-col gap-3">
            <div>
              <label className={adminLabel} htmlFor="login">
                Email da área de parceiro
              </label>
              <input id="login" name="login" type="email" autoComplete="off" required defaultValue={saved.login ?? ""} className={`${adminInput} w-full`} translate="no" />
            </div>
            <div>
              <label className={adminLabel} htmlFor="password">
                Senha da área de parceiro
              </label>
              <input id="password" name="password" type="password" autoComplete="new-password" required className={`${adminInput} w-full font-mono`} translate="no" />
            </div>
            <div>
              <button type="submit" className={adminBtn}>
                Conferir e salvar
              </button>
              <p className="mt-2 text-xs text-brand-ink-dim">O painel entra na Exness com esse login antes de salvar. Se a Exness recusar, nada é guardado.</p>
            </div>
          </form>
        </Panel>
      </div>

      <Panel title="Conferir um cliente">
        <form action={checkExnessClientAction} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 sm:max-w-md">
            <label className={adminLabel} htmlFor="email">
              Email do cliente na Exness
            </label>
            <input id="email" name="email" type="email" required placeholder="cliente@email.com" className={`${adminInput} w-full`} translate="no" />
          </div>
          <button type="submit" className={connected ? adminBtn : adminBtnGhost}>
            Conferir
          </button>
        </form>
        {!connected && <p className="mt-2 text-xs text-amber-200">Ligue a conexão acima primeiro.</p>}
      </Panel>

      <Panel title="Pedidos com desconto Exness">
        {orders.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhum pedido com o desconto da Exness ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {orders.map(({ order, user }, i) => {
              const c = checks[i];
              return (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-hairline px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-mono text-xs font-bold text-brand-ink">{order.code}</span>{" "}
                    <a href={`/admin/customers/${user.id}`} className="text-brand-accent hover:underline">
                      {user.email}
                    </a>{" "}
                    <span className="text-xs text-brand-ink-dim">
                      · {usd(order.amountUsd)} · {order.status === "paid" ? "pago" : "pendente"} · {fmtDateTime(order.createdAt)}
                    </span>
                  </span>
                  {!connected ? (
                    <Badge tone="muted">Sem conexão</Badge>
                  ) : !c?.ok ? (
                    <Badge tone="warn">Não conferiu</Badge>
                  ) : c.affiliated ? (
                    <Badge tone="ok">{`No seu IB${c.accounts.length ? ` · ${c.accounts.length} conta(s)` : ""}`}</Badge>
                  ) : (
                    <Badge tone="bad">Fora do seu IB</Badge>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-brand-ink-dim">
          A conferência usa o email do cadastro no portal. Se o cliente usa outro email na Exness, confira acima com o email dele de lá.
        </p>
      </Panel>
    </div>
  );
}
