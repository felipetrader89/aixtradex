import Link from "next/link";
import { cookies } from "next/headers";
import { AdminTop } from "@/components/admin/AdminTop";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { NotifTimeline, notifMoney } from "@/components/notifications/NotifCards";
import { TzCookie } from "@/components/notifications/TzCookie";
import { SCOPE_COOKIE, parseScope } from "@/lib/admin-kpis";
import { adminNotifications, notifSummary, parsePeriod, parseTzo, periodRange, type NotifCat } from "@/lib/notification-report";

// RELATÓRIO DAS NOTIFICAÇÕES DO ADMIN (2026-12-06): o "Ver tudo" do sininho. Período (hoje, ontem, semana, mês, 30 dias),
// tipo (vendas, operações, sinais, clientes, afiliados, sistema) e contas reais/demo/tudo (o filtro do admin inteiro, no topo).
type Props = { searchParams: Promise<{ p?: string; c?: string }> };
export const dynamic = "force-dynamic";

const CATS: [string, string, string][] = [
  ["all", "🔔", "Tudo"],
  ["sales", "💵", "Vendas"],
  ["trades", "💹", "Operações"],
  ["signals", "📡", "Sinais"],
  ["clients", "👥", "Clientes"],
  ["affiliates", "🤝", "Afiliados"],
  ["system", "🛠️", "Sistema"],
];
const PERIODS: [string, string, string][] = [
  ["today", "☀️", "Hoje"],
  ["yesterday", "🌙", "Ontem"],
  ["week", "🗓️", "Esta semana"],
  ["month", "📆", "Este mês"],
  ["30d", "📊", "30 dias"],
];

export default async function AdminNotifications({ searchParams }: Props) {
  const sp = await searchParams;
  const jar = await cookies();
  const scope = parseScope(jar.get(SCOPE_COOKIE)?.value);
  const tzoCookie = parseTzo(jar.get("aix_tzo")?.value);
  const tzo = tzoCookie ?? 180; // padrão: horário de Brasília
  const period = parsePeriod(sp.p);
  const cat = CATS.some(([k]) => k === sp.c) ? (sp.c as string) : "all";
  const { from, to } = periodRange(period, tzo);
  const all = await adminNotifications(from, to, scope);
  const sum = notifSummary(all);
  const rows = cat === "all" ? all : all.filter((r) => r.cat === (cat as NotifCat));
  const href = (o: { p?: string; c?: string }) => {
    const q = new URLSearchParams();
    const p = o.p ?? period;
    const c = o.c ?? cat;
    if (p !== "today") q.set("p", p);
    if (c !== "all") q.set("c", c);
    const s = q.toString();
    return s ? `/admin/notifications?${s}` : "/admin/notifications";
  };
  const count = (c: string) => (c === "all" ? sum.total : c === "trades" ? sum.trades : (sum[c as keyof typeof sum] as number));
  const net = sum.net[0];
  const paid = all.filter((r) => r.key.startsWith("a") && r.title === "Pagamento confirmado").length;
  const signups = all.filter((r) => r.title === "Cadastro novo" || r.title === "Teste grátis ativado").length;
  const scopeName = scope === "real" ? "contas reais" : scope === "demo" ? "contas demo" : "todas as contas";

  return (
    <div>
      <TzCookie current={tzoCookie} />
      <AdminTop
        icon="bell"
        eyebrow="Notificações"
        scope
        title="Relatório das notificações"
        description="Tudo o que o sininho avisou, sem limite: vendas, operações de todas as contas, sinais, clientes, afiliados e avisos do sistema. Toque num aviso pra abrir."
      />

      {/* telão dourado do período */}
      <section className="relative mb-5 overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-br from-amber-300/10 via-brand-surface-2 to-brand-surface p-5 shadow-[0_0_40px_-12px_rgba(252,211,77,0.4)] sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-300/10 blur-3xl" aria-hidden />
        <div className="relative grid gap-4 lg:grid-cols-[1.1fr_1.4fr]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-200">
              {PERIODS.find(([k]) => k === period)?.[1]} {PERIODS.find(([k]) => k === period)?.[2]} · {scopeName}
            </p>
            <p className={`mt-1 font-mono text-4xl font-extrabold sm:text-5xl ${!net || net[1] >= 0 ? "text-brand-accent drop-shadow-[0_0_18px_rgba(51,214,160,0.55)]" : "text-red-300 drop-shadow-[0_0_18px_rgba(248,113,113,0.5)]"}`}>
              {notifMoney(net?.[1] ?? 0, net?.[0] ?? null, "pt-BR")}
            </p>
            {sum.net.slice(1, 3).map(([c, v]) => (
              <p key={c} className={`font-mono text-sm font-bold ${v >= 0 ? "text-brand-accent" : "text-red-300"}`}>
                {notifMoney(v, c, "pt-BR")}
              </p>
            ))}
            <p className="mt-1 text-xs text-brand-ink-dim">Resultado das operações fechadas (robô + Ai X Signals) no período, {scopeName}.</p>
            {sum.trades > 0 && (
              <div className="mt-3">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-brand-bg/60">
                  <span className="bg-[#33D6A0] shadow-[0_0_10px_rgba(51,214,160,0.8)]" style={{ width: `${(sum.wins / sum.trades) * 100}%` }} />
                  <span className="bg-red-400" style={{ width: `${(sum.losses / sum.trades) * 100}%` }} />
                </div>
                <p className="mt-1.5 flex justify-between text-[11px] text-brand-ink-dim">
                  <span>
                    <b className="text-brand-accent">{sum.wins}</b> no lucro · <b className="text-red-300">{sum.losses}</b> na perda
                  </span>
                  <span>
                    Acerto <b className="text-brand-ink">{sum.rate}%</b>
                  </span>
                </p>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 self-start sm:grid-cols-4">
            {(
              [
                ["💰", "Pagamentos", paid],
                ["✨", "Cadastros e testes", signups],
                ["💹", "Operações", sum.trades],
                ["📡", "Sinais", sum.signals],
                ["💵", "Vendas (avisos)", sum.sales],
                ["👥", "Clientes", sum.clients],
                ["🤝", "Afiliados", sum.affiliates],
                ["🛠️", "Sistema", sum.system],
              ] as [string, string, number][]
            ).map(([i, l, v]) => (
              <div key={l} className="rounded-2xl border border-brand-hairline bg-brand-bg/40 px-3 py-2.5">
                <p className="truncate text-[11px] text-brand-ink-dim">
                  {i} {l}
                </p>
                <p className="font-mono text-xl font-extrabold text-brand-ink">{v}</p>
              </div>
            ))}
            {sum.best && (sum.best.net ?? 0) > 0 && (
              <div className="col-span-2 rounded-2xl border border-[#33D6A0]/30 bg-[#33D6A0]/5 px-3 py-2 text-[11px] text-brand-ink-dim">
                🏅 Melhor: <b className="font-mono text-brand-ink">{sum.best.title}</b> <b className="font-mono text-brand-accent">{notifMoney(sum.best.net ?? 0, sum.best.currency, "pt-BR")}</b> · conta {sum.best.login}
              </div>
            )}
            {sum.worst && (sum.worst.net ?? 0) < 0 && (
              <div className="col-span-2 rounded-2xl border border-red-400/30 bg-red-400/5 px-3 py-2 text-[11px] text-brand-ink-dim">
                🧯 Pior: <b className="font-mono text-brand-ink">{sum.worst.title}</b> <b className="font-mono text-red-300">{notifMoney(sum.worst.net ?? 0, sum.worst.currency, "pt-BR")}</b> · conta {sum.worst.login}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mb-5 flex flex-col gap-3 rounded-2xl border border-brand-hairline bg-brand-surface p-3 sm:p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">Período</p>
        <div className={tileGrid(5)}>
          {PERIODS.map(([k, i, l]) => (
            <Link key={k} href={href({ p: k })} scroll={false} className={tileClass(period === k, "accent", true)}>
              <TileBody icon={i} label={l} />
            </Link>
          ))}
        </div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">Tipo</p>
        <div className={tileGrid(7, 4)}>
          {CATS.map(([k, i, l]) => (
            <Link key={k} href={href({ c: k })} scroll={false} className={tileClass(cat === k, "accent", true)}>
              <TileBody icon={i} label={l} sub={String(count(k))} />
            </Link>
          ))}
        </div>
        <p className="text-[11px] text-brand-ink-dim">Contas reais / demo / tudo: escolha no topo da página (vale pro admin inteiro). Os avisos que não são de conta (vendas, clientes...) aparecem sempre.</p>
      </section>

      <NotifTimeline rows={rows} locale="pt-BR" tzo={tzo} labels={{ account: "conta", demo: "demo", real: "real", empty: "Nenhuma notificação neste período.", dayTotal: "resultado", more: "Mostrando as {n} mais recentes de {total}. Escolha um período menor ou um tipo pra ver o resto." }} />
    </div>
  );
}
