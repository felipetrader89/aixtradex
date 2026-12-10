import { notFound } from "next/navigation";
import Link from "next/link";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isPlaceholderEmail } from "@/lib/auth";
import { licenseState } from "@/lib/licensing";
import { planLabelPt, PRODUCT } from "@/lib/plans";
import { displayPhone } from "@/lib/phone";
import { getCountries } from "@/lib/countries";
import { logoutCustomerAction, updateCustomerAction } from "@/app/actions/admin";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDate, fmtDateTime, usd } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";

// 2026-12-01: ficha completa de um cliente no admin - cadastro (editável), licenças e contas MT4, resultado de cada conta,
// pedidos/pagamentos, downloads do robô e o que ele fez no portal.
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> };

const money = (v: number, cur = "USD") => `${v >= 0 ? "+" : ""}${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
const ACT: Record<string, string> = { signup: "🆕 Cadastro", online: "🟢 Entrou no portal", order: "🧾 Pedido", paid: "💰 Pagamento", claim: "🔑 Pedido de acesso", ai: "🤖 IA" };

export default async function AdminCustomer({ params, searchParams }: Props) {
  const [{ id }, { msg }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, id));
  if (!user) notFound();

  const [licenses, orders, downloads, activity, sessions] = await Promise.all([
    db().select().from(schema.licenses).where(eq(schema.licenses.userId, id)).orderBy(desc(schema.licenses.createdAt)),
    db().select().from(schema.orders).where(eq(schema.orders.userId, id)).orderBy(desc(schema.orders.createdAt)),
    db()
      .select({ at: schema.robotDownloads.createdAt, lang: schema.robotDownloads.lang, version: schema.productVersions.version })
      .from(schema.robotDownloads)
      .innerJoin(schema.productVersions, eq(schema.productVersions.id, schema.robotDownloads.versionId))
      .where(eq(schema.robotDownloads.userId, id))
      .orderBy(desc(schema.robotDownloads.createdAt))
      .limit(20),
    db().select().from(schema.activity).where(eq(schema.activity.userId, id)).orderBy(desc(schema.activity.createdAt)).limit(30),
    db()
      .select({ n: sql<number>`count(*)::int`, last: sql<Date | null>`max(${schema.sessions.createdAt})` })
      .from(schema.sessions)
      .where(and(eq(schema.sessions.userId, id), gt(schema.sessions.expiresAt, new Date()))),
  ]);
  const licIds = licenses.map((l) => l.id);
  const accounts = licIds.length
    ? await db().select().from(schema.licenseAccounts).where(inArray(schema.licenseAccounts.licenseId, licIds))
    : [];
  const logins = accounts.map((a) => a.login);
  const [stats, trades] = logins.length
    ? await Promise.all([
        db()
          .select()
          .from(schema.accountStats)
          .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins))),
        db()
          .select({
            login: schema.robotTrades.login,
            n: sql<number>`count(*) filter (where ${schema.robotTrades.closeAt} > now() - interval '30 days')::int`,
            w: sql<number>`count(*) filter (where ${schema.robotTrades.closeAt} > now() - interval '30 days' and ${schema.robotTrades.net} > 0)::int`,
            net: sql<string>`coalesce(sum(${schema.robotTrades.net}) filter (where ${schema.robotTrades.closeAt} > now() - interval '30 days'), 0)::text`,
            totalN: sql<number>`count(*)::int`,
            totalNet: sql<string>`coalesce(sum(${schema.robotTrades.net}), 0)::text`,
          })
          .from(schema.robotTrades)
          .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, logins)))
          .groupBy(schema.robotTrades.login),
      ])
    : [[], []];
  const tradeBy = new Map(trades.map((r) => [r.login, r]));
  const statBy = new Map(stats.map((s) => [s.login, s]));

  const now = new Date();
  const paid = orders.filter((o) => o.status === "paid");
  const totalPaid = paid.reduce((s, o) => s + Number(o.amountUsd), 0);
  const activeLic = licenses.filter((l) => licenseState(l, now) === "active");
  const net30 = [...tradeBy.values()].reduce((s, r) => s + Number(r.net), 0);
  const online = user.lastSeenAt && now.getTime() - user.lastSeenAt.getTime() < 5 * 60_000;
  const ph = displayPhone(user.phone);
  const noEmail = isPlaceholderEmail(user.email);
  const back = `/admin/customers/${id}`;
  const countries = getCountries("pt");

  return (
    <div className="flex flex-col gap-5">
      <AdminTop icon="customers" eyebrow="Clientes" title={user.name || user.email} description={noEmail ? "Cliente antigo ainda sem email (cadastro provisório)." : user.email}>
        <Link href="/admin/customers" className="text-sm font-semibold text-brand-accent hover:underline">
          ← Clientes
        </Link>
      </AdminTop>
      <Flash msg={msg} />

      {/* resumo */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total pago", value: usd(totalPaid), sub: `${paid.length} pedido(s) pago(s)` },
          { label: "Licenças ativas", value: String(activeLic.length), sub: activeLic.some((l) => !l.expiresAt) ? "inclui vitalícia" : `${licenses.length} no total` },
          { label: "Contas MT4", value: String(logins.length), sub: `${stats.filter((s) => now.getTime() - s.reportedAt.getTime() < 15 * 60_000).length} com robô ligado agora` },
          { label: "Resultado 30 dias", value: money(net30).replace(" USD", ""), sub: "soma das contas", cls: tone(net30) },
        ].map((c) => (
          <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1 font-display text-xl font-bold ${"cls" in c ? c.cls : "text-brand-ink"}`}>{c.value}</p>
            <p className="mt-0.5 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Contato">
          <div className="space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              {online ? <Badge tone="ok">online agora</Badge> : <Badge tone="muted">última vez: {fmtDateTime(user.lastSeenAt)}</Badge>}
              <span className="text-xs text-brand-ink-dim">cliente desde {fmtDate(user.createdAt)}</span>
            </p>
            {!noEmail && (
              <a href={`mailto:${user.email}`} className="block break-all text-brand-accent hover:underline">
                ✉️ {user.email}
              </a>
            )}
            {ph ? (
              <a href={`https://wa.me/${ph.digits}`} target="_blank" rel="noopener noreferrer" className="block font-mono text-brand-accent hover:underline">
                📱 {ph.text} · WhatsApp
              </a>
            ) : (
              <p className="text-xs text-brand-ink-dim">📱 sem telefone (ele preenche no próximo acesso)</p>
            )}
            <p className="text-xs text-brand-ink-dim">
              🌍 {user.country || "país não informado"} · {sessions[0]?.n ?? 0} aparelho(s) conectado(s)
              {sessions[0]?.last ? ` · último login ${fmtDateTime(new Date(sessions[0].last))}` : ""}
            </p>
          </div>
          {(sessions[0]?.n ?? 0) > 0 && (
            <form action={logoutCustomerAction} className="mt-4">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="back" value={back} />
              <button type="submit" className={adminBtnGhost}>
                Desconectar de todos os aparelhos
              </button>
            </form>
          )}
        </Panel>

        <Panel title="Editar cadastro">
          <form action={updateCustomerAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="back" value={back} />
            <label className="sm:col-span-2">
              <span className={adminLabel}>Nome e sobrenome</span>
              <input name="name" defaultValue={user.name ?? ""} maxLength={80} className={`${adminInput} w-full`} />
            </label>
            <label className="sm:col-span-2">
              <span className={adminLabel}>Email (login do portal)</span>
              <input name="email" type="email" defaultValue={noEmail ? "" : user.email} placeholder={noEmail ? "cliente ainda sem email" : ""} className={`${adminInput} w-full`} />
            </label>
            <label>
              <span className={adminLabel}>Telefone</span>
              <input name="phone" defaultValue={ph?.text ?? ""} placeholder="+48 504 111 441" className={`${adminInput} w-full font-mono`} />
            </label>
            <label>
              <span className={adminLabel}>País</span>
              <input name="country" list="aix-countries" defaultValue={user.country ?? ""} className={`${adminInput} w-full`} />
              <datalist id="aix-countries">
                {countries.map((c) => (
                  <option key={c.code} value={c.name} />
                ))}
              </datalist>
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button type="submit" className={adminBtn}>
                Salvar cadastro
              </button>
              <span className="text-[11px] text-brand-ink-dim">
                {noEmail ? "Pôr o email aqui libera o login dele sem precisar do pedido de acesso." : "Trocar o email muda o login do cliente."}
              </span>
            </div>
          </form>
        </Panel>
      </div>

      <Panel title={`Licenças (${licenses.length})`}>
        {licenses.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma licença.</p>}
        <div className="space-y-3">
          {licenses.map((l) => {
            const st = licenseState(l, now);
            const accs = accounts.filter((a) => a.licenseId === l.id);
            return (
              <div key={l.id} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-semibold text-brand-ink">{l.key}</span>
                    <Badge tone={st === "active" ? "ok" : st === "expired" ? "warn" : "bad"}>{st === "active" ? "ativa" : st === "expired" ? "vencida" : "suspensa"}</Badge>
                    <span className="text-xs text-brand-ink-dim">
                      {planLabelPt(l.plan, null, l.tier)} · {accs.length}/{l.maxAccounts} conta(s) · {l.expiresAt ? `vence ${fmtDate(l.expiresAt)}` : "vitalícia"}
                    </span>
                  </p>
                  <Link href={`/admin/licenses?q=${encodeURIComponent(l.key)}`} className="text-xs font-semibold text-brand-accent hover:underline">
                    Gerenciar →
                  </Link>
                </div>
                {l.notes && <p className="mt-1.5 text-[11px] text-brand-ink-dim">{l.notes}</p>}
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title={`Contas MT4 (${logins.length})`}>
        {logins.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma conta cadastrada.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {accounts.map((a) => {
            const s = statBy.get(a.login);
            const tr = tradeBy.get(a.login);
            const live = s && now.getTime() - s.reportedAt.getTime() < 15 * 60_000;
            const cur = s?.currency || "USD";
            return (
              <div key={a.id} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${live ? "bg-brand-accent shadow-[0_0_8px_rgba(51,214,160,0.8)]" : "bg-brand-ink-dim/40"}`} />
                    <span className="font-mono font-semibold text-brand-ink">{a.login}</span>
                    <span className="truncate text-xs text-brand-ink-dim">{s?.company || a.lastServer || "-"}</span>
                  </p>
                  <Link href={`/pt/account/accounts/${a.login}`} className="text-xs font-semibold text-brand-accent hover:underline">
                    Configurar robô →
                  </Link>
                </div>
                {s ? (
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-brand-ink-dim">Saldo</p>
                      <p className="font-mono text-brand-ink">{Number(s.balance).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                    </div>
                    <div>
                      <p className="text-brand-ink-dim">Hoje</p>
                      <p className={`font-mono ${tone(Number(s.resultToday))}`}>{money(Number(s.resultToday), cur)}</p>
                    </div>
                    <div>
                      <p className="text-brand-ink-dim">Mês</p>
                      <p className={`font-mono ${tone(Number(s.resultMonth))}`}>{money(Number(s.resultMonth), cur)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-brand-ink-dim">O robô novo ainda não rodou nesta conta.</p>
                )}
                <p className="mt-2 text-[11px] text-brand-ink-dim">
                  {s?.eaVersion ? `${s.eaVersion} · ` : a.lastEaVersion ? `${a.lastEaVersion} · ` : ""}
                  {s ? `último sinal ${fmtDateTime(s.reportedAt)}` : a.lastCheckAt ? `última consulta da licença ${fmtDateTime(a.lastCheckAt)}` : "nunca conectou"}
                </p>
                {tr && (
                  <p className="mt-1 text-[11px] text-brand-ink-dim">
                    30 dias: {tr.n} op. · {tr.n ? Math.round((tr.w / tr.n) * 100) : 0}% acerto · <b className={tone(Number(tr.net))}>{money(Number(tr.net), cur)}</b> · desde o início: {tr.totalN} op.{" "}
                    <b className={tone(Number(tr.totalNet))}>{money(Number(tr.totalNet), cur)}</b>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title={`Pedidos (${orders.length})`}>
        {orders.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhum pedido.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-brand-ink-dim">
                <tr>
                  <th className="py-2 pr-3 font-medium">Pedido</th>
                  <th className="py-2 pr-3 font-medium">Plano</th>
                  <th className="py-2 pr-3 font-medium">Valor</th>
                  <th className="py-2 pr-3 font-medium">Situação</th>
                  <th className="py-2 font-medium">Data</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-brand-hairline">
                    <td className="py-2 pr-3">
                      <Link href={`/admin/orders?q=${o.code}`} className="font-mono text-brand-accent hover:underline">
                        {o.code}
                      </Link>
                      {o.promo && <span className="ml-1.5 text-[10px] text-amber-300">{o.promo === "founder-renew" ? "renovação fundador" : "fundador"}</span>}
                    </td>
                    <td className="py-2 pr-3 text-xs">{planLabelPt(o.plan, o.passDays, o.tier)}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{usd(o.amountUsd)}</td>
                    <td className="py-2 pr-3">
                      <Badge tone={o.status === "paid" ? "ok" : o.status === "pending" ? "warn" : "muted"}>
                        {o.status === "paid" ? `pago${o.paymentMethod ? ` · ${o.paymentMethod}` : ""}` : o.status === "pending" ? "aguardando" : "cancelado"}
                      </Badge>
                    </td>
                    <td className="py-2 text-xs text-brand-ink-dim">{fmtDate(o.paidAt ?? o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Downloads do robô">
          {downloads.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Ainda não baixou pelo portal.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {downloads.map((d, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span className="text-brand-ink">
                    {d.version} {d.lang && <span className="text-[10px] uppercase text-brand-ink-dim">{d.lang}</span>}
                  </span>
                  <span className="text-xs text-brand-ink-dim">{fmtDateTime(d.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Atividade no portal">
          {activity.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Sem atividade registrada.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between gap-3">
                  <span className="min-w-0 text-brand-ink">
                    {ACT[a.kind] ?? a.kind}
                    {a.detail && <span className="block truncate text-[11px] text-brand-ink-dim">{a.detail}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-brand-ink-dim">{fmtDateTime(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
