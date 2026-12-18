import Link from "next/link";
import { and, count, eq, gt, ilike, sql } from "drizzle-orm";
import { PRODUCT } from "@/lib/plans";
import { db, schema } from "@/lib/db";
import { PLACEHOLDER_EMAIL_DOMAIN } from "@/lib/auth";
import { getBinanceCreds, getBinanceSettings, getSmtpConfig } from "@/lib/config";
import { getBinanceState } from "@/lib/payments";
import { activityFeed } from "@/lib/activity";
import { founderState } from "@/lib/founder";
import { commandCenter } from "@/lib/admin-dash";
import { getCurrentUser } from "@/lib/auth";
import { Flash, Panel } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { DayBars } from "@/components/admin/DayBars";
import { CardStacks, type Stack } from "@/components/admin/CardStacks";
import { aiBudget, spentToday } from "@/lib/ai-usage";
import { engineHeartbeat, periodStarts, signalReport } from "@/lib/signals";
import { cookies } from "next/headers";
import { CookieChoice } from "@/components/admin/CookieChoice";
import { REV_COOKIE, RES_COOKIE, SCOPE_COOKIE, adminKpis, adminSparks, parseChartPeriod, parseScope } from "@/lib/admin-kpis";
import { CAL_LABEL, CAL_PERIODS } from "@/lib/admin-period";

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
  trial: { icon: "🎁", label: "Teste grátis ativado" },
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

  const [cc, offer, feed, creds, binance, smtp, state, [noEmail], [robot]] = await Promise.all([
    commandCenter(),
    founderState(now.getTime()),
    me ? activityFeed(me.id, 12) : Promise.resolve({ items: [], unread: 0, seen: 0 }),
    getBinanceCreds(),
    getBinanceSettings(),
    getSmtpConfig(),
    getBinanceState(),
    db().select({ n: count() }).from(schema.users).where(ilike(schema.users.email, `%@${PLACEHOLDER_EMAIL_DOMAIN}`)),
    db().select({ n: count() }).from(schema.productVersions).where(eq(schema.productVersions.isCurrent, true)),
  ]);

  const [aiB, aiToday] = await Promise.all([aiBudget(), spentToday(true)]);
  // 2026-12-03 (Alesson: "falta trabalhar os sinais no admin"): placar do dia, motor e Connector das contas
  const dayUtc = periodStarts().day;
  const [, hb, hbC, [connNow]] = await Promise.all([
    signalReport(dayUtc),
    engineHeartbeat(),
    engineHeartbeat(true),
    db().select({ n: sql<number>`count(*)::int` }).from(schema.signalSettings).where(gt(schema.signalSettings.lastSeenAt, new Date(now.getTime() - 2 * 60_000))),
  ]);
  const hbAge = hb ? now.getTime() - new Date(hb.at).getTime() : Infinity;
  const hbCAge = hbC ? now.getTime() - new Date(hbC.at).getTime() : Infinity;
  // 2026-12-03: filtro Contas reais / demo / tudo e os períodos dos gráficos - escolhas que ficam salvas
  const jar = await cookies();
  const scope = parseScope(jar.get(SCOPE_COOKIE)?.value);
  const revP = parseChartPeriod(jar.get(REV_COOKIE)?.value);
  const resP = parseChartPeriod(jar.get(RES_COOKIE)?.value);
  const [k, sparks] = await Promise.all([adminKpis(scope, revP, resP), adminSparks(scope)]);
  const robotsShown = cc.robots.filter((r) => scope === "all" || (scope === "demo" ? r.demo : !r.demo));
  // 2026-12-01: quantos clientes já baixaram a versão atual do robô (o aviso no painel deles some depois de atualizar)
  const [dlCurrent] = await db()
    .select({ version: schema.productVersions.version, n: sql<number>`count(distinct ${schema.robotDownloads.userId})::int` })
    .from(schema.productVersions)
    .leftJoin(schema.robotDownloads, eq(schema.robotDownloads.versionId, schema.productVersions.id))
    // 2026-12-04: só o robô - antes pegava a versão atual do Connector (mostrava "Atual: 3.5")
    .where(and(eq(schema.productVersions.isCurrent, true), eq(schema.productVersions.product, PRODUCT.slug)))
    .groupBy(schema.productVersions.version)
    .limit(1);
  // 2026-12-05 (pente fino do admin): Indique e ganhe + robôs de clientes parados no Centro de Comando
  const [[aff], [stopped]] = await Promise.all([
    db().execute<{ refs: number; refs7: number; affs: number; due: number; held: number; req_n: number; req_v: number; paid: number }>(sql`
      select (select count(*)::int from users where referred_by is not null) refs,
             (select count(*)::int from users where referred_at > now() - interval '7 days') refs7,
             (select count(distinct referred_by)::int from users where referred_by is not null) affs,
             (select coalesce(sum(amount_usd), 0)::float8 from commissions where status = 'pending' and available_at <= now()) due,
             (select coalesce(sum(amount_usd), 0)::float8 from commissions where status = 'pending' and available_at > now()) held,
             (select count(*)::int from payouts where status = 'requested') req_n,
             (select coalesce(sum(amount_usd), 0)::float8 from payouts where status = 'requested') req_v,
             (select coalesce(sum(amount_usd), 0)::float8 from commissions where status = 'paid') paid`),
    db().execute<{ n: number }>(sql`
      select count(*)::int n from account_stats s
      join license_accounts a on a.login = s.login
      join licenses l on l.id = a.license_id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())
      where s.product = ${PRODUCT.slug} and coalesce(s.server, '') !~* '(demo|trial|contest)'
        and s.reported_at < now() - interval '30 minutes' and s.reported_at > now() - interval '3 days'`),
  ]);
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

  const scopeName = scope === "real" ? "contas reais" : scope === "demo" ? "contas demo" : "todas as contas";
  const pct = (w: number, n0: number) => (n0 ? `${Math.round((w / n0) * 100)}% no lucro` : "nenhuma ainda");
  const pips = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)} pips`;
  const robotsOn = robotsShown.filter((r) => r.tradeAllowed).length;
  // 2026-12-05 CENTRO DE COMANDO EM PILHAS (pedido do Alesson): cada grupo é uma pilha - o cartão principal na frente e o resto
  // por trás; tocou, abre da esquerda pra direita. Robô, Sala de Sinais e Connector agora em pilhas separadas.
  const sumPct = (w: number, n0: number) => (n0 ? `${Math.round((w / n0) * 100)}% de acerto` : "nenhuma ainda");
  const engineOk = hbAge < 15 * 60_000;
  const cryptoOk = hbCAge < 15 * 60_000;
  const fxOpen = !(now.getUTCDay() === 6 || (now.getUTCDay() === 5 && now.getUTCHours() >= 21) || (now.getUTCDay() === 0 && now.getUTCHours() < 22));
  const totalOnline = Math.max(0, k.visits.online + k.clients.online - k.visits.both);
  const stacks: Stack[] = [
    {
      key: "sales",
      title: "Vendas",
      icon: "💰",
      color: "green",
      main: { label: "Vendas hoje", value: usd(k.sales.d.v), sub: `${k.sales.d.n} venda(s) · dia de Brasília`, href: "/admin/orders?status=paid", accent: k.sales.d.n > 0 },
      cards: [
        { label: "Vendas ontem", value: usd(k.sales.y.v), sub: `${k.sales.y.n} venda(s)`, href: "/admin/orders?status=paid" },
        { label: "Esta semana", value: usd(k.sales.w.v), sub: `${k.sales.w.n} venda(s) desde segunda`, href: "/admin/orders?status=paid" },
        { label: "Este mês", value: usd(k.sales.m.v), sub: `${k.sales.m.n} venda(s) desde o dia 1`, href: "/admin/orders?status=paid" },
      ],
    },
    {
      key: "orders",
      title: "Pedidos",
      icon: "🛒",
      color: "amber",
      alert: k.orders.pending > 0,
      main: { label: "Aguardando pagamento", value: String(k.orders.pending), sub: `${k.orders.today} pedido(s) hoje`, href: "/admin/orders?status=pending", tone: k.orders.pending ? "text-amber-200" : undefined },
      cards: [
        { label: "Pedidos total", value: String(k.orders.total), sub: "desde o início", href: "/admin/orders" },
        { label: "Confirmados", value: String(k.orders.paid), sub: "pagos", href: "/admin/orders?status=paid", tone: "text-brand-accent" },
        { label: "Cancelados", value: String(k.orders.cancelled), sub: "inclui os vencidos em 24 h", href: "/admin/orders?status=cancelled" },
      ],
    },
    {
      key: "licenses",
      title: "Licenças",
      icon: "🔑",
      color: "violet",
      main: { label: "Licenças ativas", value: String(k.licenses.active), sub: `${k.licenses.lifetime} vitalícia · ${k.licenses.monthly} mensal · ${k.licenses.trial} passe`, href: "/admin/licenses", tone: "text-brand-accent" },
      cards: [
        { label: "Licenças total", value: String(k.licenses.total), sub: "todas já criadas", href: "/admin/licenses" },
        { label: "Vencidas", value: String(k.licenses.pending), sub: "esperando renovação", href: "/admin/licenses?filter=expired", tone: k.licenses.pending ? "text-amber-200" : undefined },
        { label: "Bloqueadas", value: String(k.licenses.banned), sub: "suspensas", href: "/admin/licenses?filter=suspended", tone: k.licenses.banned ? "text-red-300" : undefined },
      ],
    },
    {
      key: "clients",
      title: "Clientes",
      icon: "👥",
      color: "sky",
      main: { label: "Clientes com licença", value: String(k.clients.active), sub: `de ${k.clients.total} cadastrados · +${k.clients.week} em 7 dias`, href: "/admin/customers?filter=active", tone: "text-brand-accent" },
      cards: [
        { label: "Clientes total", value: String(k.clients.total), sub: `${k.clients.imported} importado(s) ainda sem email`, href: "/admin/customers" },
        { label: "Sem licença ativa", value: String(k.clients.pending), sub: "cadastrados sem licença valendo", href: "/admin/customers?filter=pending", tone: k.clients.pending ? "text-amber-200" : undefined },
        { label: "Bloqueados", value: String(k.clients.banned), sub: "só com licença bloqueada", href: "/admin/customers", tone: k.clients.banned ? "text-red-300" : undefined },
        { label: "No painel agora", value: String(k.clients.online), sub: "painel aberto (mesmo em segundo plano)", href: "/admin/customers?filter=online", accent: k.clients.online > 0 },
      ],
    },
    {
      key: "visits",
      title: "Visitas",
      icon: "🌍",
      color: "teal",
      main: { label: "Online agora", value: String(totalOnline), sub: `${k.visits.online} no site · ${k.clients.online} no painel`, href: "/admin/visitors", accent: totalOnline > 0 },
      cards: [
        { label: "Visitantes hoje", value: String(k.visits.d), sub: "dia de Brasília", href: "/admin/visitors" },
        { label: "Visitantes ontem", value: String(k.visits.y), sub: "pessoas diferentes", href: "/admin/visitors" },
        { label: "Esta semana", value: String(k.visits.w), sub: "desde segunda", href: "/admin/visitors" },
        { label: "Este mês", value: String(k.visits.m), sub: "desde o dia 1", href: "/admin/visitors" },
        { label: "Desde o início", value: String(k.visits.total), sub: "visitantes diferentes (desde 30/11)", href: "/admin/visitors" },
        { label: "Rede de indicação", value: String(aff.refs), sub: `indicados · +${aff.refs7} em 7 dias`, href: "/admin/affiliates" },
      ],
    },
    {
      key: "robot",
      title: "Robô PULSE RS",
      icon: "🤖",
      color: "cyan",
      alert: stopped.n > 0,
      main: { label: `Resultado hoje · ${scopeName}`, value: usd(k.robot.d.v, true), tone: tone(k.robot.d.v), sub: `${k.robot.d.n} operação(ões) · ${sumPct(k.robot.d.w, k.robot.d.n)} · dia UTC`, href: "/admin/trades" },
      cards: [
        { label: "Robôs online agora", value: String(robotsShown.length), sub: `${robotsOn} com AutoTrading · ${cc.system.accountsTotal} contas cadastradas`, href: "/admin/accounts?filter=running", accent: robotsShown.length > 0 },
        {
          label: "Robôs de clientes parados",
          value: String(stopped.n),
          sub: stopped.n ? "contas reais sem notícia há 30 min" : fxOpen ? "nenhuma conta real parada" : "mercado fechado (fim de semana)",
          href: "/admin/accounts",
          tone: stopped.n ? "text-red-300" : "text-brand-accent",
        },
        { label: "Resultado ontem", value: usd(k.robot.y.v, true), tone: tone(k.robot.y.v), sub: `${k.robot.y.n} op. · ${sumPct(k.robot.y.w, k.robot.y.n)}`, href: "/admin/trades" },
        { label: "Resultado da semana", value: usd(k.robot.w.v, true), tone: tone(k.robot.w.v), sub: `${k.robot.w.n} op. · ${sumPct(k.robot.w.w, k.robot.w.n)}`, href: "/admin/trades" },
        { label: "Resultado do mês", value: usd(k.robot.m.v, true), tone: tone(k.robot.m.v), sub: `${k.robot.m.n} op. · ${sumPct(k.robot.m.w, k.robot.m.n)}`, href: "/admin/trades" },
        { label: "Contas que operaram hoje", value: String(k.robot.accountsToday), sub: scopeName, href: "/admin/trades" },
        { label: "Versão atual", value: dlCurrent?.version ?? "-", sub: `${dlCurrent?.n ?? 0} cliente(s) já baixaram`, href: "/admin/robot-updates" },
      ],
    },
    {
      key: "room",
      title: "Sala de Sinais",
      icon: "📡",
      color: "indigo",
      main: { label: "Placar de hoje", value: pips(k.signals.d.v), tone: tone(k.signals.d.v), sub: `${k.signals.d.n} encerrado(s) · ${k.signals.running} em andamento`, href: "/admin/signals" },
      cards: [
        { label: "Em andamento", value: String(k.signals.running), sub: "sinais abertos na sala", href: "/admin/signals", accent: k.signals.running > 0 },
        { label: "Ontem", value: pips(k.signals.y.v), tone: tone(k.signals.y.v), sub: `${k.signals.y.n} encerrados · ${pct(k.signals.y.w, k.signals.y.n)}`, href: "/admin/signals" },
        { label: "Esta semana", value: pips(k.signals.w.v), tone: tone(k.signals.w.v), sub: `${k.signals.w.n} encerrados · ${pct(k.signals.w.w, k.signals.w.n)}`, href: "/admin/signals" },
        { label: "Este mês", value: pips(k.signals.m.v), tone: tone(k.signals.m.v), sub: `${k.signals.m.n} encerrados · ${pct(k.signals.m.w, k.signals.m.n)}`, href: "/admin/signals" },
      ],
    },
    {
      key: "connector",
      title: "Connector",
      icon: "🔌",
      color: "orange",
      main: { label: `Resultado real hoje · ${scopeName}`, value: usd(k.conn.d.v, true), tone: tone(k.conn.d.v), sub: `${k.conn.d.n} ordem(ns) · ${sumPct(k.conn.d.w, k.conn.d.n)}`, href: "/admin/signals" },
      cards: [
        { label: "Conectadas agora", value: String(connNow.n), sub: "contas com o Connector falando com o portal", href: "/admin/signals", accent: connNow.n > 0 },
        { label: "Ontem", value: usd(k.conn.y.v, true), tone: tone(k.conn.y.v), sub: `${k.conn.y.n} ordens · ${sumPct(k.conn.y.w, k.conn.y.n)}`, href: "/admin/signals" },
        { label: "Esta semana", value: usd(k.conn.w.v, true), tone: tone(k.conn.w.v), sub: `${k.conn.w.n} ordens · ${sumPct(k.conn.w.w, k.conn.w.n)}`, href: "/admin/signals" },
        { label: "Este mês", value: usd(k.conn.m.v, true), tone: tone(k.conn.m.v), sub: `${k.conn.m.n} ordens · ${sumPct(k.conn.m.w, k.conn.m.n)}`, href: "/admin/signals" },
      ],
    },
    {
      key: "referral",
      title: "Indicação",
      icon: "🎁",
      color: "pink",
      alert: aff.req_n > 0,
      main: { label: "Saques pedidos", value: String(aff.req_n), sub: aff.req_n ? `${usd(aff.req_v)} pra pagar` : "nenhum esperando", href: "/admin/affiliates", tone: aff.req_n ? "text-amber-200" : undefined },
      cards: [
        { label: "Indicados", value: String(aff.refs), sub: `+${aff.refs7} em 7 dias · ${aff.affs} cliente(s) indicando`, href: "/admin/affiliates" },
        { label: "Comissões a liberar", value: usd(aff.due + aff.held), sub: `${usd(aff.due)} já liberado · ${usd(aff.held)} no prazo`, href: "/admin/affiliates" },
        { label: "Já pago", value: usd(aff.paid), sub: "em USDT", href: "/admin/affiliates" },
      ],
    },
    {
      key: "system",
      title: "Sistema",
      icon: "⚙️",
      color: "slate",
      alert: (fxOpen && !engineOk) || !cryptoOk,
      main: {
        label: "Motores de sinais",
        value: engineOk && cryptoOk ? "ligados" : !cryptoOk && !engineOk ? "parados" : "1 parado",
        tone: engineOk && cryptoOk ? "text-brand-accent" : "text-red-300",
        sub: `principal ${engineOk ? "✓" : "✗"} · cripto ${cryptoOk ? "✓" : "✗"}`,
        href: "/admin/signals",
      },
      cards: [
        { label: "Motor principal (FP)", value: engineOk ? "ligado" : "parado", tone: engineOk ? "text-brand-accent" : "text-red-300", sub: hb ? `${ago(hb.at)} · ${hb.read} ativos · v${hb.version}` : "nunca deu sinal de vida", href: "/admin/signals" },
        { label: "Motor de cripto (Exness)", value: cryptoOk ? "ligado" : "parado", tone: cryptoOk ? "text-brand-accent" : "text-red-300", sub: hbC ? `${ago(hbC.at)} · ${hbC.read} criptos · v${hbC.version}` : "ainda não ligado", href: "/admin/signals" },
        { label: "Gasto da IA hoje", value: `$${aiToday.toFixed(2)}`, sub: aiB.daily > 0 ? `de $${aiB.daily.toFixed(2)} por dia (${Math.round(aiPct)}%)` : "sem limite", href: "/admin/settings/ai", tone: aiPct >= aiB.alertPct ? "text-amber-200" : undefined },
        {
          label: "Oferta de lançamento",
          value: offer.active || offer.upcoming ? `${offer.seatsLeft}/${offer.seats}` : "encerrada",
          sub: offer.active || offer.upcoming ? `vagas livres · cupom ${offer.couponLeft} usos` : "desligada ou fora do período",
          href: "/admin/settings/founder",
        },
      ],
    },
  ];
  // minigráfico de 7 dias em cada pilha
  const SPARK: Record<string, { kind: "count" | "net"; label: string }> = {
    sales: { kind: "count", label: "vendas em US$ por dia" },
    orders: { kind: "count", label: "pedidos criados por dia" },
    licenses: { kind: "count", label: "licenças novas por dia" },
    clients: { kind: "count", label: "cadastros novos por dia" },
    visits: { kind: "count", label: "visitantes por dia" },
    robot: { kind: "net", label: `resultado do robô por dia (${scopeName})` },
    room: { kind: "net", label: "pips da sala por dia" },
    connector: { kind: "net", label: `resultado do Connector por dia (${scopeName})` },
    referral: { kind: "count", label: "cliques nos links de indicação por dia" },
    system: { kind: "count", label: "gasto da IA em US$ por dia" },
  };
  for (const st of stacks) {
    const data = sparks[st.key === "connector" ? "conn" : st.key];
    if (data) Object.assign(st, { spark: data, sparkKind: SPARK[st.key]?.kind, sparkLabel: SPARK[st.key]?.label });
  }
  // 18/12: calendário (Hoje / Ontem / Semana desde segunda / Mês desde o dia 1) - lib/admin-period.ts
  const periodOpts = CAL_PERIODS.map((v) => ({ v, label: CAL_LABEL[v] }));
  const periodName = (p: string) => periodOpts.find((o) => o.v === p)?.label ?? p;

  return (
    <div>
      {/* Cabeçalho padrão do admin: ícone, título, filtro real/demo/tudo e o status com as pendências abertas embaixo
          (os pedidos aguardando confirmação aparecem aqui - antes ficavam num painel no fim da página) */}
      <AdminTop icon="dashboard" title="Dashboard" eyebrow="Centro de Comando" scope expandAlerts />
      <Flash msg={msg} />

      {/* Números principais: pilhas de cartões (toque abre) */}
      <CardStacks stacks={stacks} />

      {/* Gráficos */}
      <div className="mb-6 grid gap-4 xl:grid-cols-2">
        <Panel title={`Receita - ${periodName(revP)} · ${usd0(k.revenue.reduce((s, d) => s + d.v, 0))}`}>
          <div className="mb-3">
            <CookieChoice name={REV_COOKIE} value={revP} options={periodOpts} />
          </div>
          <DayBars bars={k.revenue} mode="revenue" />
        </Panel>
        <Panel title={`Resultado das operações - ${periodName(resP)} (dia da corretora) · ${scopeName} · ${usd(k.results.reduce((s, d) => s + d.v, 0), true)}`}>
          <div className="mb-3">
            <CookieChoice name={RES_COOKIE} value={resP} options={periodOpts} />
          </div>
          <DayBars bars={k.results} mode="net" />
        </Panel>
      </div>

      {/* Robôs ao vivo + atividade */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title={`Robô online agora · ${robotsShown.length} conta(s) · ${scopeName}`}>
          {robotsShown.length === 0 ? (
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
                  {robotsShown.map((r) => {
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
                      {i.kind === "signal" ? "Ai X Signals" : i.name || i.email || "Cliente"}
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
        <Panel title={`Pares de hoje (dia da corretora) · robô + sinais · ${scopeName}`}>
          {k.pairs.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhuma operação fechada.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {k.pairs.slice(0, 12).map((p) => (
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
    </div>
  );
}
