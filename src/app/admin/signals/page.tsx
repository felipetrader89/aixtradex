import { desc, eq, sql } from "drizzle-orm";
import { fmtScore } from "@/lib/score-unit";
import { cookies } from "next/headers";
import { PRODUCT } from "@/lib/plans";
import { statsFor } from "@/lib/account-stats";
import { SCOPE_COOKIE, parseScope } from "@/lib/admin-kpis";
import { db, schema } from "@/lib/db";
import { RUNNING, engineHeartbeat, listSignals, periodStarts, signalReport, type Report } from "@/lib/signals";
import { adminCloseSignalAction, publishSignalAction } from "@/app/actions/signals";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDateTime } from "@/components/admin/ui";
import { brokerDate, brokerNowDate, inCal } from "@/lib/admin-period";
import { AdminTop } from "@/components/admin/AdminTop";

type Props = { searchParams: Promise<{ msg?: string }> };
export const dynamic = "force-dynamic";

const ST: Record<string, string> = { open: "aguardando", tp1: "TP1 ✓", tp2: "TP2 ✓", tp3: "TP3 ✓", tp4: "TP4 ✓", tp5: "TP5 ✓", be: "TP + stop subiu", sl: "stop", closed: "fechado", cancelled: "cancelado" };

// Ai X Signals (2026-12-01): sala de sinais. O motor (Ai X Signal Engine, MT4 da demo FP) publica e acompanha; aqui o admin publica
// sinais próprios, fecha/cancela e vê o relatório em pips.
export default async function AdminSignals({ searchParams }: Props) {
  const { msg } = await searchParams;
  const per = periodStarts();
  const nowMs = new Date().getTime();
  const [list, day, week, month, settings, connector, hb, hbC] = await Promise.all([
    listSignals(60),
    signalReport(per.day),
    signalReport(per.week),
    signalReport(per.month),
    db()
      .select({ login: schema.signalSettings.login, active: schema.signalSettings.active, mode: schema.signalSettings.mode, seen: schema.signalSettings.lastSeenAt, email: schema.users.email })
      .from(schema.signalSettings)
      .innerJoin(schema.users, eq(schema.users.id, schema.signalSettings.userId))
      .orderBy(desc(schema.signalSettings.updatedAt)),
    db().select({ version: schema.productVersions.version }).from(schema.productVersions).where(eq(schema.productVersions.product, "pulse-connector")),
    engineHeartbeat(),
    engineHeartbeat(true),
  ]);
  // 2026-12-03: cada conta com o Connector - abertas agora (ordens que ele mandou nos últimos 3 min) e resultado real de hoje/7 dias.
  // Data vai como texto ISO: o driver do sql`` cru não aceita objeto Date (quebrava a página inteira).
  const bd = brokerDate(sql`c.close_at`, sql`s.broker_gmt`), bn = brokerNowDate(sql`s.broker_gmt`);
  const [openBy, resBy] = await Promise.all([
    db().execute<{ login: string; n: number; pl: number }>(sql`select login, count(*)::int n, coalesce(sum(profit), 0)::float8 pl from connector_open where updated_at > now() - interval '3 minutes' group by 1`),
    db().execute<{ login: string; d: number; dn: number; w: number; wn: number; cur: string | null }>(sql`
      -- 18/12: Hoje e Semana no calendário DA CORRETORA de cada conta (igual ao painel do cliente; antes 7 dias corridos)
      select c.login, coalesce(sum(c.profit) filter (where ${inCal("today", bd, bn)}), 0)::float8 d, (count(*) filter (where ${inCal("today", bd, bn)}))::int dn,
             coalesce(sum(c.profit) filter (where ${inCal("week", bd, bn)}), 0)::float8 w, (count(*) filter (where ${inCal("week", bd, bn)}))::int wn, max(c.currency) cur
      from connector_trades c left join account_stats s on s.product = ${PRODUCT.slug} and s.login = c.login
      where c.close_at > now() - interval '8 days' group by 1`),
  ]);
  const openOf = new Map(openBy.map((r) => [r.login, r]));
  const resOf = new Map(resBy.map((r) => [r.login, r]));
  // 2026-12-03: filtro Contas reais / demo / tudo do topo, valendo na tabela das contas com o Connector
  const [jar, accStats] = await Promise.all([cookies(), statsFor(PRODUCT.slug, settings.map((x) => x.login))]);
  const scope = parseScope(jar.get(SCOPE_COOKIE)?.value);
  const isDemo = (login: string) => /demo|trial|contest/i.test(accStats.get(login)?.server ?? "");
  const shown = settings.filter((x) => scope === "all" || (scope === "demo" ? isDemo(x.login) : !isDemo(x.login)));
  const hbAgeMin = hb ? Math.round((nowMs - new Date(hb.at).getTime()) / 60000) : null;
  const hbOk = hbAgeMin != null && hbAgeMin <= 20;
  const rep = (label: string, r: Report) => (
    <div className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-sm">
      <p className="text-[11px] uppercase tracking-wide text-brand-accent">{label}</p>
      <p className="font-display text-xl font-bold text-brand-ink">
        {fmtScore(r.net, r.unit, "pt")}
      </p>
      <p className="text-xs text-brand-ink">
        Real (1 ordem, parciais iguais, resto onde o sinal fechou; sem os em teste): <b className={r.real >= 0 ? "text-brand-accent" : "text-red-300"}>{fmtScore(r.real, r.unit, "pt")}</b>
      </p>
      <p className="text-xs text-brand-ink-dim">
        {fmtScore(r.won, r.unit, "pt")} / {fmtScore(-r.lost, r.unit, "pt")} · {r.signals} sinais · {r.closed ? Math.round((r.wins / r.closed) * 100) : 0}% · TP1 {r.tp1} · TP2 {r.tp2} · TP3 {r.tp3} · TP4 {r.tp4} · TP5 {r.tp5}
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <AdminTop icon="signal" eyebrow="Ai X Signals" scope
        title="Ai X Signals"
        description="Sala de sinais: entrada, stop, até 5 alvos (TP1 a TP5) e a análise. O Ai X Signal Engine (MT4 da demo FP) publica e acompanha o preço; aqui você publica sinais seus e fecha/cancela. O Connector dos clientes executa com o gerenciamento de cada um."
      />
      <Flash msg={msg} />
      {/* sinal de vida do motor: manda a cada varredura de 15 min; mais de 20 min sem notícia = parado */}
      <div className={`rounded-xl border p-3 text-sm ${hbOk ? "border-brand-accent/40 bg-brand-accent/5" : "border-red-500/40 bg-red-500/5"}`}>
        <p className="font-semibold text-brand-ink">
          {hbOk ? "🟢 Motor de sinais analisando" : "🔴 Motor de sinais sem dar notícia"}
          {hb && <span className="font-normal text-brand-ink-dim"> · última varredura há {hbAgeMin} min ({fmtDateTime(new Date(hb.at))}) · conta {hb.login} · v{hb.version}</span>}
        </p>
        {hb ? (
          <p className="mt-1 text-xs text-brand-ink-dim">
            {hb.read} ativos lidos · {hb.noData} sem histórico ainda · {hb.session ? "dentro do horário (moedas, metais, índices, ações e cripto)" : "fora do horário: só cripto"}
            {hb.missing ? ` · a corretora não tem: ${hb.missing}` : ""}
            {hb.stale ? ` · ⚠️ sem vela nova há mais de 1 h: ${hb.stale}` : ""}
          </p>
        ) : (
          <p className="mt-1 text-xs text-brand-ink-dim">O motor ainda não mandou o primeiro sinal de vida (precisa da versão 1.1 no MT4 da demo FP).</p>
        )}
      </div>
      {/* 2026-12-05: motor 1.6 só de cripto na Exness (a FP não recebe preço de cripto no fim de semana) */}
      {(() => {
        const ageC = hbC ? Math.round((nowMs - new Date(hbC.at).getTime()) / 60000) : null;
        const okC = ageC !== null && ageC <= 20;
        return (
          <div className={`rounded-xl border p-3 text-sm ${okC ? "border-brand-accent/40 bg-brand-accent/5" : "border-red-500/40 bg-red-500/5"}`}>
            <p className="font-semibold text-brand-ink">
              {okC ? "🟢 Motor de cripto analisando (24 h, todo dia)" : "🔴 Motor de cripto sem dar notícia"}
              {hbC && <span className="font-normal text-brand-ink-dim"> · última varredura há {ageC} min ({fmtDateTime(new Date(hbC.at))}) · conta {hbC.login} · v{hbC.version}</span>}
            </p>
            {hbC ? (
              <p className="mt-1 text-xs text-brand-ink-dim">
                {hbC.read} criptos lidas{hbC.missing ? ` · a corretora não tem: ${hbC.missing}` : ""}{hbC.stale ? ` · ⚠️ preço parado: ${hbC.stale}` : ""}
              </p>
            ) : (
              <p className="mt-1 text-xs text-brand-ink-dim">Ainda não mandou o primeiro sinal de vida (motor 1.6 com &quot;Markets_Scope = 1&quot; na demo Exness).</p>
            )}
          </div>
        );
      })()}
      <div className="grid gap-3 sm:grid-cols-3">
        {rep("Hoje (UTC)", day)}
        {rep("Semana", week)}
        {rep("Mês", month)}
      </div>

      <Panel title={`Sinais (${list.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs text-brand-ink-dim">
              <tr>
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Sinal</th>
                <th className="py-2 pr-3 font-medium">Entrada / SL / TP1 a TP5</th>
                <th className="py-2 pr-3 font-medium">Estado</th>
                <th className="py-2 pr-3 font-medium">Pips</th>
                <th className="py-2 font-medium">Ação</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-t border-brand-hairline align-top">
                  <td className="py-2 pr-3 font-mono text-xs text-brand-ink-dim">{s.id}</td>
                  <td className="py-2 pr-3">
                    <p className="font-semibold text-brand-ink">
                      {s.side === 0 ? "🟢 Compra" : "🔴 Venda"} {s.symbol}
                    </p>
                    <p className="text-[11px] text-brand-ink-dim">
                      {fmtDateTime(s.createdAt)} · {s.method ?? "-"} {s.timeframe ?? ""} · {s.source === "admin" ? "manual" : "motor"}
                    </p>
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">
                    {Number(s.entry).toFixed(s.digits)} / {Number(s.sl).toFixed(s.digits)} / {Number(s.tp1).toFixed(s.digits)} · {Number(s.tp2).toFixed(s.digits)} · {Number(s.tp3).toFixed(s.digits)}
                    {s.tp4 ? ` · ${Number(s.tp4).toFixed(s.digits)}` : ""}
                    {s.tp5 ? ` · ${Number(s.tp5).toFixed(s.digits)}` : ""}
                  </td>
                  <td className="py-2 pr-3">
                    <Badge tone={s.status === "sl" ? "bad" : ["tp1", "tp2", "tp3", "tp4", "tp5", "be"].includes(s.status) ? "ok" : "muted"}>{ST[s.status] ?? s.status}</Badge>
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">{s.resultPips == null ? "-" : `${Number(s.resultPips) > 0 ? "+" : ""}${s.resultPips}`}</td>
                  <td className="py-2">
                    {RUNNING.includes(s.status) && !(s.status === "tp3" && !s.tp4) && !(s.status === "tp4" && !s.tp5) && (
                      <form action={adminCloseSignalAction} className="flex flex-wrap items-center gap-1.5">
                        <input type="hidden" name="id" value={s.id} />
                        <input name="price" placeholder="preço" className={`${adminInput} w-24`} />
                        <select name="status" className={adminInput} defaultValue="closed">
                          <option value="closed">Fechar no preço</option>
                          <option value="cancelled">Cancelar (não valeu)</option>
                        </select>
                        <button type="submit" className={adminBtnGhost}>
                          OK
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Publicar sinal (análise sua)">
        <form action={publishSignalAction} className="grid gap-3 sm:grid-cols-4">
          <label>
            <span className={adminLabel}>Ativo</span>
            <input name="symbol" placeholder="XAUUSD" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>Direção</span>
            <select name="side" className={`${adminInput} w-full`}>
              <option value="0">Compra</option>
              <option value="1">Venda</option>
            </select>
          </label>
          <label>
            <span className={adminLabel}>Tempo gráfico</span>
            <input name="tf" placeholder="M15" className={`${adminInput} w-full`} />
          </label>
          <label>
            <span className={adminLabel}>Entrada</span>
            <input name="entry" inputMode="decimal" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>Stop (SL)</span>
            <input name="sl" inputMode="decimal" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>TP1</span>
            <input name="tp1" inputMode="decimal" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>TP2</span>
            <input name="tp2" inputMode="decimal" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>TP3</span>
            <input name="tp3" inputMode="decimal" className={`${adminInput} w-full`} required />
          </label>
          <label>
            <span className={adminLabel}>TP4 (opcional)</span>
            <input name="tp4" inputMode="decimal" className={`${adminInput} w-full`} />
          </label>
          <label>
            <span className={adminLabel}>TP5 (opcional)</span>
            <input name="tp5" inputMode="decimal" className={`${adminInput} w-full`} />
          </label>
          <label className="sm:col-span-4">
            <span className={adminLabel}>Análise (PT)</span>
            <textarea name="analysis_pt" rows={2} className={`${adminInput} w-full`} />
          </label>
          <label className="sm:col-span-2">
            <span className={adminLabel}>Análise (EN, opcional)</span>
            <textarea name="analysis_en" rows={2} className={`${adminInput} w-full`} />
          </label>
          <label className="sm:col-span-2">
            <span className={adminLabel}>Análise (ES, opcional)</span>
            <textarea name="analysis_es" rows={2} className={`${adminInput} w-full`} />
          </label>
          <div className="sm:col-span-4">
            <button type="submit" className={adminBtn}>
              Publicar sinal
            </button>
          </div>
        </form>
      </Panel>

      <Panel title={`Clientes com o Connector configurado (${shown.length}${shown.length !== settings.length ? ` de ${settings.length}` : ""})`}>
        <p className="mb-2 text-xs text-brand-ink-dim">Connector publicado: {connector.map((c) => c.version).sort((x, y) => y.localeCompare(x, undefined, { numeric: true })).join(", ") || "nenhum"}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
              <tr>
                <th className="py-1.5 pr-3">Conta</th>
                <th className="py-1.5 pr-3">Cliente</th>
                <th className="py-1.5 pr-3">Situação</th>
                <th className="py-1.5 pr-3">Modo</th>
                <th className="py-1.5 pr-3 text-right">Abertas agora</th>
                <th className="py-1.5 pr-3 text-right">Hoje</th>
                <th className="py-1.5 text-right">Semana</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => {
                const on = x.seen && x.seen.getTime() > nowMs - 120_000;
                const o = openOf.get(x.login);
                const r = resOf.get(x.login);
                const m = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}${r?.cur ? ` ${r.cur}` : ""}`;
                const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
                return (
                  <tr key={x.login} className="border-t border-brand-hairline">
                    <td className="py-1.5 pr-3 font-mono">
                      {x.login}
                      <span className={`ml-1 rounded px-1 text-[9px] font-bold uppercase ${isDemo(x.login) ? "bg-amber-400/15 text-amber-300" : "bg-brand-accent/15 text-brand-accent"}`}>
                        {isDemo(x.login) ? "demo" : "real"}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 text-xs">{x.email}</td>
                    <td className="py-1.5 pr-3 text-xs">
                      {on ? "🟢 conectado" : `⚪ ${x.seen ? fmtDateTime(x.seen) : "nunca conectou"}`} · {x.active ? "ligado" : "desligado no site"}
                    </td>
                    <td className="py-1.5 pr-3 font-mono text-xs">{x.mode}</td>
                    <td className={`py-1.5 pr-3 text-right font-mono text-xs ${tone(o?.pl ?? 0)}`}>{o ? `${o.n} · ${m(o.pl)}` : "-"}</td>
                    <td className={`py-1.5 pr-3 text-right font-mono text-xs ${tone(r?.d ?? 0)}`}>{r?.dn ? `${m(r.d)} (${r.dn})` : "-"}</td>
                    <td className={`py-1.5 text-right font-mono text-xs ${tone(r?.w ?? 0)}`}>{r?.wn ? `${m(r.w)} (${r.wn})` : "-"}</td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={7} className="py-2 text-brand-ink-dim">{settings.length ? "Nenhuma conta neste filtro (troque em Conta real / Conta demo / Todas, no topo)." : "Ninguém ainda."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
