import Link from "next/link";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isPlaceholderEmail } from "@/lib/auth";
import { licenseState } from "@/lib/licensing";
import { planLabelPt, PRODUCT } from "@/lib/plans";
import { displayPhone } from "@/lib/phone";
import { getCountries } from "@/lib/countries";
import { brokerOfServer } from "@/lib/exness-partner";
import { contactTemplates } from "@/lib/reengage";
import { addCustomerAccountsAction, logoutCustomerAction, updateCustomerAction } from "@/app/actions/admin";
import { telegramLinkUrl } from "@/lib/tg-bot";
import { tgStatus } from "@/lib/tg-link";
import { addContactNoteAction, sendReengageNowAction } from "@/app/actions/contact";
import { ReceiptButton } from "@/components/admin/ReceiptButton";
import { Badge, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDate, fmtDateTime, usd } from "@/components/admin/ui";
import { RobotAvatar } from "@/components/brand/RobotAvatar";
import { ContactButtons } from "@/components/admin/customer/ContactButtons";
import type { FichaTab } from "@/components/admin/customer/FichaModal";
import { ManualOrderForm } from "@/components/admin/customer/ManualOrderForm";
import { AttachTxButton } from "@/components/admin/TxLookup";
import { Fragment } from "react";
import { MANUAL_METHODS, MANUAL_PLANS, MANUAL_PRODUCTS } from "@/lib/manual-order";

// 16/12: a ficha do cliente (antes a página /admin/customers/[id]) em abas pra janela da lista de Clientes.
const money = (v: number, cur = "USD") => `${v >= 0 ? "+" : ""}${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
const ACT: Record<string, string> = { signup: "🆕 Cadastro", online: "🟢 Entrou no portal", order: "🧾 Pedido", paid: "💰 Pagamento", claim: "🔑 Pedido de acesso", ai: "🤖 IA" };
const CH: Record<string, string> = { email: "✉️ Email", whatsapp: "🟢 WhatsApp", telegram: "✈️ Telegram", note: "📝 Anotação" };
const BROKER_NAME: Record<string, string> = { exness: "Exness", fpmarkets: "FPMarkets", tickmill: "Tickmill", vantage: "Vantage", other: "Outra" };

export function agoText(d: Date | null) {
  if (!d) return "nunca entrou";
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 300) return "online agora";
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} dias`;
}

export async function customerFicha(id: string, back: string) {
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, id));
  if (!user) return null;

  const [licenses, orders, downloads, activity, sessions, contacts, visits] = await Promise.all([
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
    db().select().from(schema.contactLog).where(eq(schema.contactLog.userId, id)).orderBy(desc(schema.contactLog.createdAt)).limit(30),
    db()
      .select({ last: sql<Date | null>`max(${schema.siteVisitors.lastSeen})`, visits: sql<number>`coalesce(sum(${schema.siteVisitors.visits}), 0)::int`, pages: sql<number>`coalesce(sum(${schema.siteVisitors.pages}), 0)::int` })
      .from(schema.siteVisitors)
      .where(eq(schema.siteVisitors.userId, id)),
  ]);
  const licIds = licenses.map((l) => l.id);
  // 17/12: pedidos com comprovante guardado (pagamento antigo registrado na ficha)
  const receiptIds = new Set(
    orders.length ? (await db().select({ id: schema.orderReceipts.orderId }).from(schema.orderReceipts).where(inArray(schema.orderReceipts.orderId, orders.map((o) => o.id)))).map((r) => r.id) : [],
  );
  const accounts = licIds.length ? await db().select().from(schema.licenseAccounts).where(inArray(schema.licenseAccounts.licenseId, licIds)) : [];
  const logins = accounts.map((a) => a.login);
  const gmtOf = sql`coalesce((select s.broker_gmt from account_stats s where s.product = ${PRODUCT.slug} and s.login = ${schema.robotTrades.login}), 0)`;
  const inMonth = sql`date_trunc('month', (${schema.robotTrades.closeAt} + make_interval(secs => ${gmtOf})) at time zone 'UTC') = date_trunc('month', (now() + make_interval(secs => ${gmtOf})) at time zone 'UTC')`;
  const [stats, trades] = logins.length
    ? await Promise.all([
        db().select().from(schema.accountStats).where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins))),
        db()
          .select({
            // 18/12 (Alesson): MÊS do calendário da corretora de cada conta (igual ao painel do cliente; antes 30 dias corridos)
            login: schema.robotTrades.login,
            n: sql<number>`count(*) filter (where ${inMonth})::int`,
            w: sql<number>`count(*) filter (where ${inMonth} and ${schema.robotTrades.net} > 0)::int`,
            net: sql<string>`coalesce(sum(${schema.robotTrades.net}) filter (where ${inMonth}), 0)::text`,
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
  const online = Boolean(user.lastSeenAt && now.getTime() - user.lastSeenAt.getTime() < 5 * 60_000);
  const ph = displayPhone(user.phone);
  const noEmail = isPlaceholderEmail(user.email);
  const countries = getCountries("pt");
  const tpl = contactTemplates(user, user.lastSeenAt ? Math.floor((Date.now() - user.lastSeenAt.getTime()) / 86_400_000) : null);
  const liveN = stats.filter((s) => now.getTime() - s.reportedAt.getTime() < 15 * 60_000).length;
  const lastSite = visits[0]?.last ? new Date(visits[0].last) : null;
  const daysAway = user.lastSeenAt ? Math.floor((now.getTime() - user.lastSeenAt.getTime()) / 86_400_000) : null;
  const backTab = (tab: string) => `${back}${back.includes("?") ? "&" : "?"}tab=${tab}`;
  const tgSt = await tgStatus(id, user.tgUsername);
  const brokerOf = (a: { lastServer: string | null; brokerHint: string | null }) =>
    a.lastServer
      ? `${BROKER_NAME[brokerOfServer(a.lastServer) ?? "other"] ?? "Outra"} · ${a.lastServer}`
      : a.brokerHint
        ? `${BROKER_NAME[a.brokerHint] ?? a.brokerHint} (informada) · robô ainda não conectou`
        : "robô nunca conectou";

  const kpis = [
    { label: "Total pago", value: usd(totalPaid), sub: `${paid.length} pedido(s) pago(s)` },
    { label: "Licenças ativas", value: String(activeLic.length), sub: activeLic.some((l) => l.plan === "lifetime") ? "inclui vitalícia" : `${licenses.length} no total` },
    { label: "Contas MT4", value: String(logins.length), sub: `${liveN} com robô ligado agora` },
    { label: "Resultado do mês", value: money(net30).replace(" USD", ""), sub: "soma das contas · mês da corretora", cls: tone(net30) },
  ];

  const resumo = (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((c) => (
          <div key={c.label} className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4">
            <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1 font-display text-xl font-bold ${"cls" in c ? c.cls : "text-brand-ink"}`}>{c.value}</p>
            <p className="mt-0.5 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Acesso">
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-2">
              <span className="text-brand-ink-dim">Painel</span>
              {online ? <Badge tone="ok">online agora</Badge> : user.lastSeenAt ? <span className={daysAway != null && daysAway >= 3 ? "text-amber-200" : "text-brand-ink"}>{agoText(user.lastSeenAt)}</span> : <Badge tone="bad">nunca entrou</Badge>}
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-brand-ink-dim">Site (qualquer página)</span>
              <span className="text-brand-ink">{lastSite ? agoText(lastSite) : "sem visita registrada"}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-brand-ink-dim">Visitas · páginas</span>
              <span className="text-brand-ink">
                {visits[0]?.visits ?? 0} · {visits[0]?.pages ?? 0}
              </span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-brand-ink-dim">Aparelhos conectados</span>
              <span className="text-brand-ink">{sessions[0]?.n ?? 0}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-brand-ink-dim">Cliente desde</span>
              <span className="text-brand-ink">{fmtDate(user.createdAt)}</span>
            </li>
          </ul>
        </Panel>
        <Panel title="Corretora">
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-2">
              <span className="text-brand-ink-dim">IB da Exness</span>
              {user.exnessIb === "ok" ? <Badge tone="ok">no seu IB</Badge> : user.exnessIb === "no" ? <Badge tone="muted">fora</Badge> : <Badge tone="warn">não conferido</Badge>}
            </li>
            {user.exnessAccounts.length > 0 && (
              <li className="flex justify-between gap-2">
                <span className="text-brand-ink-dim">Contas na Exness</span>
                <span className="max-w-[60%] text-right font-mono text-xs text-brand-ink" title={user.exnessAccounts.join(", ")}>
                  {user.exnessAccounts.slice(0, 6).join(", ")}
                  {user.exnessAccounts.length > 6 ? ` +${user.exnessAccounts.length - 6}` : ""}
                </span>
              </li>
            )}
            {accounts.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span className="font-mono text-xs text-brand-ink-dim">MT4 {a.login}</span>
                <span className="text-xs text-brand-ink">{brokerOf(a)}</span>
              </li>
            ))}
            {user.exnessCheckedAt && <li className="text-[11px] text-brand-ink-dim">Conferido na Exness {fmtDateTime(user.exnessCheckedAt)}</li>}
          </ul>
        </Panel>
        <Panel title="Último contato">
          {contacts.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhum contato registrado ainda.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {contacts.slice(0, 4).map((c) => (
                <li key={c.id} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate text-brand-ink">
                    {CH[c.channel] ?? c.channel} <span className="text-[11px] text-brand-ink-dim">{c.by === "auto" ? "automático" : c.by.split("@")[0]}</span>
                  </span>
                  <span className="shrink-0 text-xs text-brand-ink-dim">{fmtDateTime(c.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );

  const cadastro = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel title="Editar cadastro">
        <form action={updateCustomerAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={backTab("cadastro")} />
          <label className="sm:col-span-2">
            <span className={adminLabel}>Nome e sobrenome</span>
            <input name="name" defaultValue={user.name ?? ""} maxLength={80} className={`${adminInput} w-full`} />
          </label>
          <label className="sm:col-span-2">
            <span className={adminLabel}>Email (login do portal)</span>
            <input name="email" type="email" defaultValue={noEmail ? "" : user.email} placeholder={noEmail ? "cliente ainda sem email" : ""} className={`${adminInput} w-full`} translate="no" />
          </label>
          <label>
            <span className={adminLabel}>Telefone</span>
            <input name="phone" defaultValue={ph?.text ?? ""} placeholder="+48 504 111 441" className={`${adminInput} w-full font-mono`} translate="no" />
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
          <label className="sm:col-span-2">
            <span className={adminLabel}>Telegram do cliente (@)</span>
            <input name="tg" defaultValue={user.tgUsername ? `@${user.tgUsername}` : ""} placeholder="@usuario ou t.me/usuario" maxLength={60} className={`${adminInput} w-full font-mono`} translate="no" autoComplete="off" />
            <span className="mt-1 block text-[11px] text-brand-ink-dim">
              {user.tgUsername
                ? `${tgSt.groups ? `Está em ${tgSt.groups} grupo(s) do bot` : "Ainda não está nos grupos do bot"}${tgSt.started ? " · já abriu o bot" : ""} · ${tgSt.linked ? "Telegram ligado à conta ✓" : "avisos e login pelo Telegram: mande o link da aba Contato"}. O pedido pra entrar no grupo de clientes é aprovado pelo @.`
                : "Com o @ o bot reconhece o cliente nos grupos e aprova a entrada no grupo de clientes, e a ficha ganha o botão do Telegram."}
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button type="submit" className={adminBtn}>
              Salvar cadastro
            </button>
            <span className="text-[11px] text-brand-ink-dim">{noEmail ? "Pôr o email aqui libera o login dele sem precisar do pedido de acesso." : "Trocar o email muda o login do cliente."}</span>
          </div>
        </form>
      </Panel>
      <Panel title="Aparelhos">
        <p className="text-sm text-brand-ink">
          {sessions[0]?.n ?? 0} aparelho(s) conectado(s){sessions[0]?.last ? ` · último login ${fmtDateTime(new Date(sessions[0].last))}` : ""}
        </p>
        {(sessions[0]?.n ?? 0) > 0 && (
          <form action={logoutCustomerAction} className="mt-4">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="back" value={backTab("cadastro")} />
            <button type="submit" className={adminBtnGhost}>
              Desconectar de todos os aparelhos
            </button>
          </form>
        )}
      </Panel>
    </div>
  );

  const licencas = (
    <div className="space-y-3">
      {licenses.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma licença.</p>}
      {licenses.map((l) => {
        const st = licenseState(l, now);
        const accs = accounts.filter((a) => a.licenseId === l.id);
        return (
          <div key={l.id} className="rounded-xl border border-brand-hairline bg-brand-surface/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono font-semibold text-brand-ink">{l.key}</span>
                <Badge tone={st === "active" ? "ok" : st === "expired" ? "warn" : "bad"}>{st === "active" ? "ativa" : st === "expired" ? "vencida" : "suspensa"}</Badge>
                <span className="text-xs text-brand-ink-dim">
                  {planLabelPt(l.plan, null, l.tier)} · {accs.length}/{l.maxAccounts} conta(s) · {l.expiresAt ? `vence ${fmtDate(l.expiresAt)}` : "vitalícia"}
                  {l.broker ? ` · desconto ${BROKER_NAME[l.broker] ?? l.broker}` : ""}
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
  );

  // 18/12 (Alesson): adicionar a conta MT4 que o cliente passou (ex.: as do seu IB na Exness e na Tickmill)
  const addAccount = licenses.length ? (
    <details className="group rounded-2xl border border-brand-accent/30 bg-brand-accent/5 p-4" open={accounts.length === 0}>
      <summary className="cursor-pointer list-none text-sm font-bold text-brand-ink">
        <span className="text-brand-accent">＋</span> Adicionar conta MT4 <span className="text-xs font-normal text-brand-ink-dim">(a conta que o cliente te passou)</span>
      </summary>
      <form action={addCustomerAccountsAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" translate="no">
        <input type="hidden" name="userId" value={id} />
        <input type="hidden" name="back" value={backTab("contas")} />
        <label className="sm:col-span-2">
          <span className={adminLabel}>Número da conta MT4</span>
          <input name="logins" required inputMode="numeric" placeholder="ex.: 52717769 (várias: separe com vírgula)" className={`${adminInput} w-full font-mono`} autoComplete="off" />
        </label>
        <label>
          <span className={adminLabel}>Corretora</span>
          <select name="broker" defaultValue="exness" className={`${adminInput} w-full`}>
            {Object.entries(BROKER_NAME).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={adminLabel}>Licença</span>
          <select name="licenseId" defaultValue={(activeLic[0] ?? licenses[0]).id} className={`${adminInput} w-full`}>
            {licenses.map((l) => (
              <option key={l.id} value={l.id}>
                {planLabelPt(l.plan, null, l.tier)} · {accounts.filter((a) => a.licenseId === l.id).length}/{l.maxAccounts} · {l.key}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
          <button type="submit" className={adminBtn}>
            Adicionar conta
          </button>
          <label className="flex items-center gap-2 text-xs text-brand-ink-dim">
            <input type="checkbox" name="raise" value="1" className="accent-brand-accent" /> aumentar o limite de contas da licença se precisar
          </label>
        </div>
        <p className="text-[11px] text-brand-ink-dim sm:col-span-2 lg:col-span-4">
          A conta passa a valer na hora: o robô e o Ai X Signals funcionam nela e ela aparece no painel do cliente. A corretora fica anotada até o robô conectar e mostrar o servidor de verdade.
        </p>
      </form>
    </details>
  ) : (
    <p className="text-sm text-brand-ink-dim">Pra adicionar conta MT4 o cliente precisa de uma licença (registre o pagamento em Pedidos ou crie em Licenças).</p>
  );

  const contas = (
    <div className="flex flex-col gap-4">
    {addAccount}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {logins.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma conta cadastrada.</p>}
      {accounts.map((a) => {
        const s = statBy.get(a.login);
        const tr = tradeBy.get(a.login);
        const live = s && now.getTime() - s.reportedAt.getTime() < 15 * 60_000;
        const cur = s?.currency || "USD";
        return (
          <div key={a.id} className="rounded-xl border border-brand-hairline bg-brand-surface/70 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex min-w-0 items-center gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${live ? "bg-brand-accent shadow-[0_0_8px_rgba(51,214,160,0.8)]" : "bg-brand-ink-dim/40"}`} />
                <span className="font-mono font-semibold text-brand-ink">{a.login}</span>
                <span className="truncate text-xs text-brand-ink-dim">{s?.company || a.lastServer || (a.brokerHint ? `${BROKER_NAME[a.brokerHint] ?? a.brokerHint} (informada)` : "-")}</span>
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
                Mês: {tr.n} op. · {tr.n ? Math.round((tr.w / tr.n) * 100) : 0}% acerto · <b className={tone(Number(tr.net))}>{money(Number(tr.net), cur)}</b>
              </p>
            )}
          </div>
        );
      })}
    </div>
    </div>
  );

  const pedidosTable =
    orders.length === 0 ? (
      <p className="text-sm text-brand-ink-dim">Nenhum pedido.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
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
              <Fragment key={o.id}>
              <tr className="border-t border-brand-hairline">
                <td className="py-2 pr-3">
                  <Link href={`/admin/orders?q=${o.code}`} className="font-mono text-brand-accent hover:underline">
                    {o.code}
                  </Link>
                  {o.broker && <span className="ml-1.5 text-[10px] text-brand-accent">IB {BROKER_NAME[o.broker] ?? o.broker}{o.brokerCheck === "ok" ? " ✓" : o.brokerCheck === "no" ? " ✗" : ""}</span>}
                </td>
                <td className="py-2 pr-3 text-xs">{planLabelPt(o.plan, o.passDays, o.tier)}</td>
                <td className="py-2 pr-3 font-mono text-xs">{usd(o.amountUsd)}</td>
                <td className="py-2 pr-3">
                  <Badge tone={o.status === "paid" ? "ok" : o.status === "pending" ? "warn" : "muted"}>
                    {o.status === "paid" ? `pago${o.paymentMethod ? ` · ${o.paymentMethod}` : ""}` : o.status === "pending" ? "aguardando" : "cancelado"}
                  </Badge>
                </td>
                <td className="py-2 text-xs text-brand-ink-dim">
                  {fmtDate(o.paidAt ?? o.createdAt)}
                  {receiptIds.has(o.id) && (
                    <ReceiptButton orderId={o.id} code={o.code} className="ml-2" />
                  )}
                </td>
              </tr>
              {/* 18/12: pedido pago sem hash / ID da Binance -> conferir e ligar (corrige data, hora e valor pelo real) */}
              {o.status === "paid" && !(o.paymentRef ?? "").startsWith("tx:") && (
                <tr>
                  <td colSpan={5} className="pb-2">
                    <AttachTxButton orderId={o.id} code={o.code} back={backTab("pedidos")} />
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    );

  // 17/12 (Alesson): registrar o pagamento antigo achado no comprovante (cria o pedido pago + recebimento + comprovante)
  const pedidos = (
    <div className="flex flex-col gap-4">
      <details className="group rounded-2xl border border-brand-accent/30 bg-brand-accent/5 p-4" open={orders.length === 0}>
        <summary className="cursor-pointer list-none text-sm font-bold text-brand-ink">
          <span className="text-brand-accent">＋</span> Registrar pagamento antigo <span className="text-xs font-normal text-brand-ink-dim">(achou o comprovante e o pedido não aparece aqui)</span>
        </summary>
        <div className="mt-4">
          <ManualOrderForm
            userId={id}
            back={backTab("pedidos")}
            plans={Object.entries(MANUAL_PLANS).map(([value, v]) => ({ value, label: v.label }))}
            products={Object.entries(MANUAL_PRODUCTS).map(([value, label]) => ({ value, label }))}
            methods={Object.entries(MANUAL_METHODS).map(([value, v]) => ({ value, label: v.label }))}
            licenses={licenses.map((l) => ({ value: l.id, label: `${planLabelPt(l.plan, null, l.tier)} · ${l.key}${l.status !== "active" ? " (suspensa)" : ""}` }))}
          />
        </div>
      </details>
      {pedidosTable}
    </div>
  );

  const contato = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <Panel title="Falar com o cliente">
          <ContactButtons userId={id} whatsapp={tpl.whatsapp} telegram={tpl.telegram} text={tpl.text} tgUsername={user.tgUsername} tgLinkUrl={telegramLinkUrl(id)} tgLinked={tgSt.linked} />
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-brand-hairline pt-4">
            {!noEmail && (
              <form action={sendReengageNowAction}>
                <input type="hidden" name="userId" value={id} />
                <input type="hidden" name="back" value={backTab("contato")} />
                <button type="submit" className={adminBtn}>
                  Enviar email de retorno agora
                </button>
              </form>
            )}
            {!noEmail && (
              <a href={`mailto:${user.email}`} className="text-sm text-brand-accent hover:underline">
                ✉️ {user.email}
              </a>
            )}
            {ph && <span className="font-mono text-sm text-brand-ink">📱 {ph.text}</span>}
          </div>
          <p className="mt-2 text-[11px] text-brand-ink-dim">
            Idioma do cliente: {tpl.lang.toUpperCase()} (pelo telefone/país). O email automático sai sozinho com 3, 7 e 14 dias sem entrar no painel, quando estiver ligado em Atendimento.
          </p>
        </Panel>
        <Panel title="Anotar contato">
          <form action={addContactNoteAction} className="flex flex-col gap-2">
            <input type="hidden" name="userId" value={id} />
            <input type="hidden" name="back" value={backTab("contato")} />
            <div className="flex flex-wrap gap-2">
              <select name="channel" className={adminInput} defaultValue="note">
                <option value="note">Anotação</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
                <option value="email">Email</option>
              </select>
              <input name="note" required maxLength={500} placeholder="Ex.: respondeu no WhatsApp, vai ligar o robô amanhã" className={`${adminInput} min-w-0 flex-1`} />
              <button type="submit" className={adminBtnGhost}>
                Salvar
              </button>
            </div>
          </form>
        </Panel>
      </div>
      <Panel title={`Histórico de contato (${contacts.length})`}>
        {contacts.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhum contato ainda.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {contacts.map((c) => (
              <li key={c.id} className="rounded-lg border border-brand-hairline px-3 py-2">
                <p className="flex justify-between gap-2">
                  <span className="text-brand-ink">
                    {CH[c.channel] ?? c.channel} <span className="text-[11px] text-brand-ink-dim">{c.by === "auto" ? `automático (${c.kind})` : c.by.split("@")[0]}</span>
                  </span>
                  <span className="shrink-0 text-xs text-brand-ink-dim">{fmtDateTime(c.createdAt)}</span>
                </p>
                {c.note && <p className="mt-0.5 text-xs text-brand-ink-dim">{c.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );

  const atividade = (
    <div className="grid gap-4 lg:grid-cols-2">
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
    </div>
  );

  const tabs: FichaTab[] = [
    { key: "resumo", label: "Resumo", icon: "📊" },
    { key: "cadastro", label: "Cadastro", icon: "✏️" },
    { key: "licencas", label: "Licenças", icon: "🔑", badge: licenses.length },
    { key: "contas", label: "Contas MT4", icon: "🖥️", badge: logins.length },
    { key: "pedidos", label: "Pedidos", icon: "🧾", badge: orders.length },
    { key: "contato", label: "Contato", icon: "💬", badge: contacts.length },
    { key: "atividade", label: "Atividade", icon: "🕑" },
  ];
  return {
    title: user.name || user.email,
    subtitle: `${noEmail ? "sem email" : user.email}${user.country ? ` · ${user.country}` : ""} · ${online ? "online agora" : `painel: ${agoText(user.lastSeenAt)}`}`,
    head: <RobotAvatar id={user.avatar} size={44} />,
    tabs,
    panels: { resumo, cadastro, licencas, contas, pedidos, contato, atividade } as Record<string, React.ReactNode>,
  };
}
