import Link from "next/link";
import { and, count, desc, eq, gt, ilike, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PLACEHOLDER_EMAIL_DOMAIN } from "@/lib/auth";
import { getBinanceCreds, getBinanceSettings, getSmtpConfig } from "@/lib/config";
import { getBinanceState } from "@/lib/payments";
import { activityFeed } from "@/lib/activity";
import { founderState } from "@/lib/founder";
import { commandCenter } from "@/lib/admin-dash";
import { getCurrentUser } from "@/lib/auth";
import { Flash, Panel } from "@/components/admin/ui";
import { OrdersTable } from "@/components/admin/OrdersTable";
import { DayBars } from "@/components/admin/DayBars";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { aiBudget, spentToday } from "@/lib/ai-usage";
import { engineHeartbeat, periodStarts, signalReport } from "@/lib/signals";

type Props = { searchParams: Promise<{ msg?: string }> };
export const dynamic = "force-dynamic";

const usd = (v: number, signed = false) =>
  `${v < 0 ? "-" : signed && v > 0 ? "+" : ""}$${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd0 = (v: number) => `$${Math.round(v).toLocaleString("pt-BR")}`;
const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
const ago = (iso: string | Date | null) => {
  if (!iso) return "-";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
};

const KIND: Record<string, { icon: string; label: string }> = {
  paid: { icon: "💰", label: "Pagamento confirmado" },
  order: { icon: "🛒", label: "Pedido novo" },
  signup: { icon: "✨", label: "Cadastro novo" },
  claim: { icon: "🔑", label: "Pedido de acesso" },
  online: { icon: "🟢", label: "Entrou no portal" },
  ai: { icon: "🤖", label: "Gasto da IA" },
  signal: { icon: "📡", label: "Sinal encerrado" },
};

// CENTRO DE COMANDO (2026-11-30): vendas, licenças, clientes, robôs ao vivo, operações, oferta e saúde do sistema.
// Atualiza sozinho a cada 60 s.
export default async function AdminHome({ searchParams }: Props) {
  const { msg } = await searchParams;
  const me = await getCurrentUser();
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 86_400_000);

  const [cc, offer, feed, [expiring], pendingRows, creds, binance, smtp, state, [noEmail], [unmatched], [robot], [claims]] = await Promise.all([
    commandCenter(),
    founderState(now.getTime()),
    me ? activityFeed(me.id, 12) : Promise.resolve({ items: [], unread: 0, seen: 0 }),
    db()
      .select({ n: count() })
      .from(schema.licenses)
      .where(and(eq(schema.licenses.status, "active"), gt(schema.licenses.expiresAt, now), lte(schema.licenses.expiresAt, weekAhead))),
    db()
      .select({ order: schema.orders, user: schema.users })
      .from(schema.orders)
      .innerJoin(schema.users, eq(schema.users.id, schema.orders.userId))
      .where(eq(schema.orders.status, "pending"))
      .orderBy(desc(schema.orders.createdAt))
      .limit(10),
    getBinanceCreds(),
    getBinanceSettings(),
    getSmtpConfig(),
    getBinanceState(),
    db().select({ n: count() }).from(schema.users).where(ilike(schema.users.email, `%@${PLACEHOLDER_EMAIL_DOMAIN}`)),
    db().select({ n: count() }).from(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.status, "unmatched")),
    db().select({ n: count() }).from(schema.productVersions).where(eq(schema.productVersions.isCurrent, true)),
    db().select({ n: count() }).from(schema.licenseClaims).where(eq(schema.licenseClaims.status, "pending")),
  ]);

  const [aiB, aiToday] = await Promise.all([aiBudget(), spentToday(true)]);
  // 2026-12-03 (Alesson: "falta trabalhar os sinais no admin"): placar do dia, motor e Connector das contas
  const dayUtc = periodStarts().day;
  const [sigDay, hb, [connNow], [connDay]] = await Promise.all([
    signalReport(dayUtc),
    engineHeartbeat(),
    db().select({ n: sql<number>`count(*)::int` }).from(schema.signalSettings).where(gt(schema.signalSettings.lastSeenAt, new Date(now.getTime() - 2 * 60_000))),
    db()
      .select({ n: sql<number>`count(*)::int`, net: sql<number>`coalesce(sum(${schema.connectorTrades.profit}), 0)::float8`, w: sql<number>`count(*) filter (where ${schema.connectorTrades.profit} > 0)::int` })
      .from(schema.connectorTrades)
      .where(gt(schema.connectorTrades.closeAt, dayUtc)),
  ]);
  const hbAge = hb ? now.getTime() - new Date(hb.at).getTime() : Infinity;
  // 2026-12-01: quantos clientes já baixaram a versão atual do robô (o aviso no painel deles some depois de atualizar)
  const [dlCurrent] = await db()
    .select({ version: schema.productVersions.version, n: sql<number>`count(distinct ${schema.robotDownloads.userId})::int` })
    .from(schema.productVersions)
    .leftJoin(schema.robotDownloads, eq(schema.robotDownloads.versionId, schema.productVersions.id))
    .where(eq(schema.productVersions.isCurrent, true))
    .groupBy(schema.productVersions.version)
    .limit(1);
  const aiPct = aiB.daily > 0 ? (aiToday / aiB.daily) * 100 : 0;
  const walletChecks = Object.values(binance.walletCheck?.results ?? {});
  const binanceStale = !state || now.getTime() - new Date(state.lastRunAt).getTime() > 5 * 60_000;
  const snapAge = cc.system.snapAt ? now.getTime() - new Date(cc.system.snapAt).getTime() : Infinity;

  const checklist = [
    { done: Boolean(smtp.pass), label: "Email de envio configurado", href: "/admin/settings/email" },
    { done: Boolean(creds), label: "Binance conectada (chave só leitura)", href: "/admin/settings/binance" },
    { done: walletChecks.length > 0 && walletChecks.every((r) => r === "ok"), label: "Carteiras do checkout conferidas com a Binance", href: "/admin/settings/wallets" },
    { done: robot.n > 0, label: "Versão atual do robô disponível pra download", href: "/admin/files" },
    { done: noEmail.n === 0, label: `Email de todos os clientes importados (${noEmail.n} sem email)`, href: "/admin/licenses?filter=noemail" },
  ];
  const doneCount = checklist.filter((c) => c.done).length;

  const alerts = [
    creds && state && !state.ok ? { text: `Leitura da Binance com erro: ${state.error}`, href: "/admin/settings/binance" } : null,
    creds && binanceStale ? { text: "A leitura da Binance não roda há mais de 5 minutos.", href: "/admin/settings/system" } : null,
    unmatched.n > 0 ? { text: `${unmatched.n} recebimento(s) na Binance sem pedido - vincule ou ignore.`, href: "/admin/binance" } : null,
    pendingRows.length > 0 ? { text: `${pendingRows.length} pedido(s) aguardando pagamento/confirmação.`, href: "/admin/orders" } : null,
    claims.n > 0 ? { text: `${claims.n} pedido(s) de acesso de clientes antigos esperando você.`, href: "/admin/claims" } : null,
    expiring.n > 0 ? { text: `${expiring.n} licença(s) vencem nos próximos 7 dias.`, href: "/admin/licenses?filter=expiring" } : null,
    aiPct >= aiB.alertPct
      ? { text: aiPct >= 100 ? `IA no limite do dia ($${aiToday.toFixed(2)} de $${aiB.daily.toFixed(2)}): trader sênior, notícias e Comentarista pausados até amanhã.` : `IA já gastou $${aiToday.toFixed(2)} hoje (${Math.round(aiPct)}% do limite de $${aiB.daily.toFixed(2)}).`, href: "/admin/settings/ai" }
      : null,
    hbAge > 15 * 60_000 ? { text: "O motor de sinais (MT4 da demo FP) não dá sinal de vida há mais de 15 min - a sala está sem sinais novos.", href: "/admin/signals" } : null,
    snapAge > 45 * 60_000 ? { text: "Nenhum robô mandou o resumo de mercado nos últimos 45 min (Cotações e Mesa Pro paradas).", href: "/admin/accounts" } : null,
  ].filter((a): a is { text: string; href: string } => Boolean(a));

  const t = cc.trades.today;
  const monthDelta = cc.revenue.prev > 0 ? ((cc.revenue.month - cc.revenue.prev) / cc.revenue.prev) * 100 : null;
  const licTotal = cc.licenses.monthly + cc.licenses.lifetime + cc.licenses.trial;
  const robotsOn = cc.robots.filter((r) => r.tradeAllowed).length;
  const kpis = [
    { label: "Recebido hoje", value: usd(cc.revenue.today), sub: `${cc.revenue.monthOrders} venda(s) no mês`, href: "/admin/orders?status=paid", accent: true },
    {
      label: "Recebido no mês",
      value: usd0(cc.revenue.month),
      sub: monthDelta == null ? "sem base no mês passado" : `${monthDelta >= 0 ? "▲" : "▼"} ${Math.abs(monthDelta).toFixed(0)}% vs mesmo período do mês passado`,
      subTone: monthDelta == null ? "" : monthDelta >= 0 ? "text-brand-accent" : "text-red-300",
      href: "/admin/orders?status=paid",
    },
    { label: "Licenças ativas", value: String(licTotal), sub: `${cc.licenses.monthly} mensal · ${cc.licenses.lifetime} vitalícia · ${cc.licenses.trial} passe`, href: "/admin/licenses" },
    { label: "Clientes", value: String(cc.users.total), sub: `+${cc.users.week} nos últimos 7 dias · ${cc.users.online} online agora`, href: "/admin/customers" },
    { label: "Visitas no site agora", value: String(cc.system.visitorsOnline), sub: `${cc.system.visitorsToday} visitante(s) hoje · ver países e páginas`, href: "/admin/visitors", accent: cc.system.visitorsOnline > 0 },
    { label: "Robôs ao vivo", value: `${cc.robots.length}`, sub: `${robotsOn} com AutoTrading ligado · ${cc.system.accountsTotal} contas cadastradas`, href: "/admin/accounts?filter=running" },
    {
      label: "Operações hoje (UTC)",
      value: String(t.n),
      sub: t.n ? `${Math.round((t.w / t.n) * 100)}% no lucro · fator ${t.pf == null ? "∞" : t.pf.toFixed(2)} · ${t.accounts} contas` : "nenhuma ainda",
      href: "/admin/trades",
    },
    { label: "Resultado hoje (todas)", value: usd(t.net, true), valueTone: tone(t.net), sub: `contas reais: ${usd(t.realNet, true)} em ${t.realN} op.`, href: "/admin/trades" },
    {
      label: "Ai X Signals hoje (UTC)",
      value: `${sigDay.net > 0 ? "+" : ""}${Math.round(sigDay.net)} pips`,
      valueTone: tone(sigDay.net),
      sub: `${sigDay.signals} sinais · ${sigDay.closed} encerrados · ${sigDay.closed ? Math.round((sigDay.wins / sigDay.closed) * 100) : 0}% no lucro`,
      href: "/admin/signals",
    },
    {
      label: "Motor de sinais",
      value: hbAge < 15 * 60_000 ? "ligado" : "parado",
      valueTone: hbAge < 15 * 60_000 ? "text-brand-accent" : "text-red-300",
      sub: hb ? `última batida ${ago(hb.at)} · lendo ${hb.read} ativos · v${hb.version}` : "nunca deu sinal de vida",
      href: "/admin/signals",
    },
    {
      label: "Connector nas contas",
      value: String(connNow.n),
      sub: `conectadas agora · hoje ${connDay.n} op. · ${usd(connDay.net, true)} (${connDay.n ? Math.round((connDay.w / connDay.n) * 100) : 0}% no lucro)`,
      href: "/admin/signals",
    },
    {
      label: "Oferta de lançamento",
      value: offer.active || offer.upcoming ? `${offer.seatsLeft}/${offer.seats}` : "encerrada",
      sub:
        offer.active || offer.upcoming
          ? `vagas livres · cupom ${offer.couponLeft} usos · ${offer.active ? `no ar até ${new Date(offer.endsAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}` : "ainda não começou"}`
          : "desligada ou fora do período · Configurações → Oferta",
      href: "/admin/settings/founder",
    },
  ];

  return (
    <div>
      <AutoRefresh seconds={60} />
      {/* Cabeçalho */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">Centro de Comando</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-chrome sm:text-4xl">Tudo do Ai X TradeX num lugar só</h1>
          <p className="mt-1 text-sm text-brand-ink-dim">Vendas, clientes, robôs e operações ao vivo. Atualiza sozinho a cada minuto.</p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${
            alerts.length ? "bg-amber-400/15 text-amber-200" : "bg-brand-accent/15 text-brand-accent"
          }`}
        >
          <span className={`h-2.5 w-2.5 rounded-full ${alerts.length ? "bg-amber-300" : "animate-pulse bg-brand-accent"}`} />
          {alerts.length ? `${alerts.length} ponto(s) pedindo atenção` : "Tudo funcionando"}
        </span>
      </div>
      <Flash msg={msg} />

      {alerts.length > 0 && (
        <div className="mb-6 grid gap-2 lg:grid-cols-2">
          {alerts.map((a) => (
            <Link
              key={a.text}
              href={a.href}
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100 transition-colors hover:border-amber-400/60"
            >
              <span>⚠️ {a.text}</span>
              <span className="shrink-0 text-xs text-amber-300">Resolver →</span>
            </Link>
          ))}
        </div>
      )}

      {/* Números principais */}
      <div className="stagger mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className={`panel-card group rounded-2xl border p-4 transition-colors hover:border-brand-accent/50 ${
              k.accent ? "border-brand-accent/40 bg-gradient-to-br from-brand-accent/15 to-brand-surface/90" : "border-brand-hairline bg-brand-surface/90"
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{k.label}</p>
            <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums sm:text-3xl ${k.valueTone ?? "text-chrome"}`}>{k.value}</p>
            <p className={`mt-1 text-[11px] leading-snug ${k.subTone || "text-brand-ink-dim"}`}>{k.sub}</p>
          </Link>
        ))}
      </div>

      {/* Gráficos */}
      <div className="mb-6 grid gap-4 xl:grid-cols-2">
        <Panel title={`Receita - últimos 30 dias · ${usd0(cc.revenue.days.reduce((s, d) => s + d.v, 0))}`}>
          <DayBars bars={cc.revenue.days} mode="revenue" />
        </Panel>
        <Panel title={`Resultado das operações - 14 dias · todas as contas`}>
          <DayBars bars={cc.trades.days} mode="net" />
        </Panel>
      </div>

      {/* Robôs ao vivo + atividade */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title={`Robôs ao vivo agora · ${cc.robots.length} conta(s)`}>
          {cc.robots.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhum robô mandou dados nos últimos 15 minutos.</p>
          ) : (
            <div className="-mx-2 max-h-[26rem] overflow-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="sticky top-0 z-10 bg-brand-surface text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                  <tr>
                    <th className="px-2 pb-2 font-semibold">Conta</th>
                    <th className="px-2 pb-2 font-semibold">Robô</th>
                    <th className="px-2 pb-2 text-right font-semibold">Saldo</th>
                    <th className="px-2 pb-2 text-right font-semibold">Hoje</th>
                    <th className="px-2 pb-2 text-right font-semibold">Abertas</th>
                  </tr>
                </thead>
                <tbody>
                  {cc.robots.map((r) => {
                    const pct = r.dayStart > 0 ? (r.today / r.dayStart) * 100 : 0;
                    return (
                      <tr key={r.login} className="border-t border-brand-hairline/60">
                        <td className="px-2 py-2">
                          <Link href={`/admin/accounts/${r.login}`} className="font-mono font-semibold text-brand-ink hover:text-brand-accent">
                            {r.login}
                          </Link>
                          <span className={`ml-1.5 rounded px-1 text-[9px] font-bold uppercase ${r.demo ? "bg-amber-400/15 text-amber-300" : "bg-brand-accent/15 text-brand-accent"}`}>
                            {r.demo ? "demo" : "real"}
                          </span>
                          {!r.tradeAllowed && <span className="ml-1 rounded bg-red-500/15 px-1 text-[9px] font-bold uppercase text-red-300">AutoTrading off</span>}
                          <span className="block max-w-[14rem] truncate text-[11px] text-brand-ink-dim">{r.email ?? r.company ?? "-"}</span>
                        </td>
                        <td className="px-2 py-2 text-[11px] text-brand-ink-dim">
                          {(r.version ?? "-").replace("PULSE RS ", "")}
                          <span className="block">{ago(r.reportedAt)}</span>
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-brand-ink">
                          {r.balance.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} <span className="text-[10px] text-brand-ink-dim">{r.currency}</span>
                        </td>
                        <td className={`px-2 py-2 text-right font-mono font-semibold tabular-nums ${tone(r.today)}`}>
                          {usd(r.today, true).replace("$", "")}
                          <span className="block text-[10px]">{pct >= 0 ? "+" : ""}{pct.toFixed(2)}%</span>
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-brand-ink">{r.open}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Atividade no portal">
          {feed.items.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nada ainda.</p>
          ) : (
            <ul className="-mx-2 max-h-[26rem] overflow-auto">
              {feed.items.map((i) => (
                <li key={i.id} className="flex gap-3 rounded-lg px-2 py-2 hover:bg-brand-surface-2">
                  <span className="text-lg leading-none">{KIND[i.kind]?.icon ?? "•"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-brand-ink">{KIND[i.kind]?.label ?? i.kind}</span>
                    <span className="block truncate text-xs text-brand-ink-dim">
                      {i.name || i.email || "Cliente"}
                      {i.detail ? ` · ${i.detail}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-brand-ink-dim">{ago(i.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Pares, versões e saúde */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Panel title="Pares nas últimas 24 h">
          {cc.pairs.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhuma operação fechada.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {cc.pairs.slice(0, 10).map((p) => (
                <li key={p.symbol} className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-brand-ink">{p.symbol}</span>
                  <span className="text-[11px] text-brand-ink-dim">
                    {p.n} op · {Math.round((p.w / p.n) * 100)}%
                  </span>
                  <span className={`w-24 text-right font-mono font-semibold tabular-nums ${tone(p.net)}`}>{usd(p.net, true)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/trades" className="mt-3 inline-block text-xs font-semibold text-brand-accent hover:underline">
            Ver todas as operações →
          </Link>
        </Panel>

        <Panel title="Versões do robô em uso (24 h)">
          <ul className="space-y-2 text-sm">
            {cc.versions.map((v) => {
              const total = cc.versions.reduce((s, x) => s + x.n, 0) || 1;
              return (
                <li key={v.v}>
                  <div className="flex justify-between text-xs">
                    <span className="font-mono text-brand-ink">{v.v.replace("PULSE RS ", "")}</span>
                    <span className="text-brand-ink-dim">{v.n} conta(s)</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
                    <div className="h-full rounded-full bg-brand-accent" style={{ width: `${(v.n / total) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          {dlCurrent && (
            <p className="mt-3 text-xs text-brand-ink-dim">
              Atual: <span className="font-mono text-brand-ink">{dlCurrent.version}</span> · {dlCurrent.n} cliente(s) já baixaram
            </p>
          )}
          <Link href="/admin/files" className="mt-3 inline-block text-xs font-semibold text-brand-accent hover:underline">
            Arquivos do robô →
          </Link>
        </Panel>

        <Panel title="Saúde do sistema">
          <ul className="space-y-2 text-sm">
            {[
              { ok: Boolean(smtp.pass), label: "Email de envio", value: smtp.pass ? "ok" : "falta configurar" },
              { ok: Boolean(creds) && !binanceStale && Boolean(state?.ok), label: "Binance (pagamentos)", value: !creds ? "desconectada" : state?.ok ? `lida ${ago(state.lastRunAt)}` : "com erro" },
              { ok: snapAge < 45 * 60_000, label: "Resumo de mercado dos robôs", value: ago(cc.system.snapAt) },
              { ok: aiPct < aiB.alertPct, label: "Gasto da IA hoje", value: aiB.daily > 0 ? `$${aiToday.toFixed(2)} de $${aiB.daily.toFixed(2)}` : `$${aiToday.toFixed(2)}` },
              { ok: cc.system.bias24h > 0, label: "Leituras do trader sênior IA (24 h)", value: String(cc.system.bias24h) },
              { ok: true, label: "Comentários de operação IA (24 h)", value: String(cc.system.reviews24h) },
              { ok: true, label: "Aparelhos com aviso ligado", value: String(cc.system.push) },
              { ok: true, label: "Alertas de preço ativos", value: String(cc.system.alerts) },
              { ok: true, label: "Estratégias salvas pelos clientes", value: String(cc.system.strategies) },
            ].map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-brand-ink-dim">
                  <span className={`h-2 w-2 rounded-full ${s.ok ? "bg-brand-accent" : "bg-amber-300"}`} />
                  {s.label}
                </span>
                <span className="font-mono text-xs text-brand-ink">{s.value}</span>
              </li>
            ))}
          </ul>
          <Link href="/admin/settings/system" className="mt-3 inline-block text-xs font-semibold text-brand-accent hover:underline">
            Sistema →
          </Link>
        </Panel>
      </div>

      {doneCount < checklist.length && (
        <Panel title={`Configuração do portal - ${doneCount} de ${checklist.length}`} className="mb-6">
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
            <div className="h-full rounded-full bg-brand-accent" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ul className="flex flex-col gap-1">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-brand-surface-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      c.done ? "bg-brand-accent text-brand-bg" : "border border-brand-hairline text-brand-ink-dim"
                    }`}
                  >
                    {c.done ? "✓" : ""}
                  </span>
                  <span className={c.done ? "text-brand-ink-dim line-through" : "text-brand-ink"}>{c.label}</span>
                  {!c.done && <span className="ml-auto text-xs text-brand-accent">Fazer →</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Pedidos aguardando confirmação">
        <OrdersTable rows={pendingRows} back="/admin" />
      </Panel>
    </div>
  );
}
