import "flag-icons/css/flag-icons.min.css";
import { Fragment } from "react";
import { visitsDashboard } from "@/lib/visits";
import { onlineCustomers } from "@/lib/activity";
import { Panel } from "@/components/admin/ui";
import { DayBars } from "@/components/admin/DayBars";
import { AdminTop } from "@/components/admin/AdminTop";
import { cookies } from "next/headers";
import { CookieChoice } from "@/components/admin/CookieChoice";
import { VISITS_PERIODS, VISITS_PERIOD_COOKIE, parseVisitsPeriod, visitsInsights } from "@/lib/visits-insights";

// VISITAS AO VIVO (admin, 2026-11-30): quem está no site agora (país, página, tempo, aparelho, de onde veio),
// números do dia, gráficos, páginas, países e origens. Atualiza sozinho a cada 10 s.
export const dynamic = "force-dynamic";

const regionName = new Intl.DisplayNames(["pt-BR"], { type: "region" });
const countryName = (c: string | null) => {
  if (!c) return "País desconhecido";
  try {
    return regionName.of(c) ?? c;
  } catch {
    return c;
  }
};
function Flag({ c, className = "" }: { c: string | null; className?: string }) {
  if (!c || !/^[A-Z]{2}$/.test(c)) return <span className={`inline-flex h-[0.9em] w-[1.2em] items-center justify-center rounded-sm bg-brand-surface-2 text-[0.6em] ${className}`}>?</span>;
  return <span className={`fi fi-${c.toLowerCase()} rounded-[2px] shadow-sm ${className}`} title={countryName(c)} />;
}

// "/pt/products" → "Planos" (nome que o Alesson reconhece) + idioma
const PAGES: [RegExp, string][] = [
  [/^\/?$/, "Início"],
  [/^\/how-it-works/, "Como funciona"],
  [/^\/results/, "Resultados"],
  [/^\/products/, "Planos"],
  [/^\/about/, "Sobre"],
  [/^\/faq/, "FAQ"],
  [/^\/payment/, "Pagamento (checkout)"],
  [/^\/login/, "Login"],
  [/^\/claim/, "Pedido de acesso"],
  [/^\/legal|^\/terms|^\/privacy|^\/risk/, "Termos / privacidade"],
  [/^\/tools\/calculators/, "Ferramentas · Calculadoras"],
  [/^\/tools\/market-sessions/, "Ferramentas · Sessões"],
  [/^\/tools\/quotes/, "Ferramentas · Cotações"],
  [/^\/tools\/economic-calendar/, "Ferramentas · Calendário"],
  [/^\/tools\/ai-analysis/, "Ferramentas · Análise do dia IA"],
  [/^\/tools\/market-news/, "Ferramentas · Notícias"],
  [/^\/tools/, "Ferramentas"],
  [/^\/signals/, "Ai X Signals (página pública)"],
  [/^\/blog/, "Blog"],
  [/^\/account\/tools/, "Painel · Mesa Pro"],
  [/^\/account\/room/, "Painel · Sala de Operações"],
  [/^\/account\/ranking/, "Painel · Ranking"],
  [/^\/account\/strategies/, "Painel · Ai X Estratégias"],
  [/^\/account\/signals/, "Painel · Ai X Signals"],
  [/^\/account\/profile/, "Painel · Perfil"],
  [/^\/account\/accounts\/\d+\/intelligence/, "Painel · Ai X Intelligence da conta"],
  [/^\/account\/accounts\/\d+/, "Painel · Configurar conta"],
  [/^\/account\/accounts/, "Painel · Contas MT4"],
  [/^\/account\/start/, "Painel · Assistente IA"],
  [/^\/account\/licenses/, "Painel · Licenças"],
  [/^\/account\/orders/, "Painel · Pedidos"],
  [/^\/account\/downloads/, "Painel · Downloads"],
  [/^\/account\/guide/, "Painel · Guia"],
  [/^\/account/, "Painel · Dashboard"],
];
function pageName(path: string | null) {
  if (!path) return { name: "-", lang: "" };
  const m = /^\/(pt|en|es)(\/.*)?$/.exec(path);
  const lang = m ? m[1].toUpperCase() : "";
  const rest = m ? m[2] ?? "/" : path;
  const hit = PAGES.find(([re]) => re.test(rest));
  return { name: hit ? hit[1] : rest, lang };
}
const since = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  return `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};
const hm = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "America/Sao_Paulo" });
const serverNow = () => Date.now();
const DEVICE: Record<string, string> = { mobile: "📱 Celular", tablet: "📱 Tablet", desktop: "💻 Computador" };

function BarList({ rows, empty = "Sem visitas no período." }: { rows: { k: string | null; v: number; sub?: string }[]; empty?: string }) {
  const mx = Math.max(1, ...rows.map((r) => r.v));
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((r, i) => (
        <li key={`${r.k}-${i}`}>
          <div className="flex justify-between gap-2">
            <span className="truncate text-brand-ink">
              {r.k || "-"}
              {r.sub && <span className="ml-1.5 text-[11px] text-brand-ink-dim">{r.sub}</span>}
            </span>
            <span className="font-mono text-xs text-brand-ink-dim">{r.v}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-accent to-sky-400" style={{ width: `${(r.v / mx) * 100}%` }} />
          </div>
        </li>
      ))}
      {!rows.length && <li className="text-brand-ink-dim">{empty}</li>}
    </ul>
  );
}

export default async function AdminVisitors() {
  const jar = await cookies();
  const period = parseVisitsPeriod(jar.get(VISITS_PERIOD_COOKIE)?.value);
  const [d, ins, custOn] = await Promise.all([visitsDashboard(), visitsInsights(period), onlineCustomers()]);
  // 2026-12-04: cliente com o painel aberto em segundo plano (app instalado, aba escondida) não manda o "ainda estou aqui" do
  // site, mas o sininho dele continua falando com o servidor - o Centro de Comando contava ele e esta tela não. Agora entra aqui
  // também, sem repetir quem já está na lista do site.
  const liveEmails = new Set(d.live.map((v) => v.email).filter(Boolean));
  const panelOnly = custOn.filter((c) => !liveEmails.has(c.email));
  const onlineTotal = d.live.length + panelOnly.length;
  const now = serverNow();
  const live = d.live;
  const byCountryNow = Object.entries(
    live.reduce<Record<string, number>>((m, v) => ((m[v.country ?? "?"] = (m[v.country ?? "?"] ?? 0) + 1), m), {})
  ).sort((a, b) => b[1] - a[1]);
  // 15 dias de visitantes, com os dias vazios
  const dayMap = new Map(d.days.map((x) => [x.d, x]));
  const days = Array.from({ length: 15 }, (_, i) => {
    const day = new Date(now - (14 - i) * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const r = dayMap.get(day);
    return { d: day, v: r?.v ?? 0, n: r?.n ?? 0 };
  });
  const hourMap = new Map(d.hours.map((x) => [x.h, x.v]));
  const nowHour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" })) % 24;
  const hourMax = Math.max(1, ...d.hours.map((x) => x.v));
  const countryMax = Math.max(1, ...ins.countries.map((x) => x.v));
  const pageMax = Math.max(1, ...ins.pages.map((x) => x.n));
  const pName = VISITS_PERIODS[period];
  const funnelTop = Math.max(1, ins.funnel[0].v);
  const devTotal = Math.max(1, ins.devices.reduce((s, x) => s + x.v, 0));
  const langTotal = Math.max(1, ins.langs.reduce((s, x) => s + x.v, 0));
  const LANG: Record<string, { label: string; flag: string | null }> = {
    pt: { label: "Português", flag: "BR" },
    en: { label: "Inglês", flag: "US" },
    es: { label: "Espanhol", flag: "ES" },
    outro: { label: "Sem idioma no endereço", flag: null },
  };

  const cards = [
    { label: "Online agora", value: String(onlineTotal), sub: onlineTotal ? `${live.length} no site · ${panelOnly.length} só no painel` : "ninguém no momento", live: onlineTotal > 0 },
    { label: `Visitantes · ${pName}`, value: String(ins.visitors), sub: `${ins.fresh} novo(s) · ${ins.returning} voltaram` },
    { label: `Páginas vistas · ${pName}`, value: String(ins.views), sub: `${ins.avgPages.toFixed(1)} por visitante` },
    { label: "Tempo médio por visita", value: ins.avgMin > 0 ? (ins.avgMin >= 1 ? `${ins.avgMin.toFixed(1)} min` : `${Math.round(ins.avgMin * 60)} s`) : "-", sub: "visitas com 2+ páginas" },
    { label: `Países · ${pName}`, value: String(ins.countryCount), sub: "pelo IP, sem guardar o IP" },
    { label: `Vendas · ${pName}`, value: String(ins.funnel[4].v), sub: `$${ins.revenue.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} recebidos` },
    { label: "Saíram na 1ª página", value: `${Math.round(ins.bounce * 100)}%`, sub: "viram uma página só e foram embora" },
    { label: `Viraram cadastro · ${pName}`, value: String(ins.signedUp), sub: ins.visitors ? `${((ins.signedUp / ins.visitors) * 100).toFixed(1)}% dos visitantes` : "-" },
  ];
  const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const heatMax = Math.max(1, ...ins.heat.map((x) => x.v));
  const heatAt = new Map(ins.heat.map((x) => [`${x.dow}-${x.h}`, x.v]));

  return (
    <div>
      <AdminTop icon="globe" eyebrow="Ao vivo" title="Visitas ao vivo" description="Quem está no site agora, de que país, em qual página e de onde veio - e quantos viram os planos, abriram o pagamento e compraram. Atualiza sozinho a cada 10 segundos.">
        <CookieChoice name={VISITS_PERIOD_COOKIE} value={period} size="md" options={(Object.keys(VISITS_PERIODS) as (keyof typeof VISITS_PERIODS)[]).map((v) => ({ v, label: VISITS_PERIODS[v] }))} />
      </AdminTop>

      <div className="stagger mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className={`panel-card rounded-2xl border p-4 ${c.live ? "border-brand-accent/50 bg-gradient-to-br from-brand-accent/15 to-brand-surface/90" : "border-brand-hairline bg-brand-surface/90"}`}
          >
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">
              {c.label === "Online agora" && <span className={`h-2 w-2 rounded-full ${onlineTotal ? "animate-pulse bg-brand-accent" : "bg-brand-ink-dim"}`} />}
              {c.label}
            </p>
            <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-chrome">{c.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Online agora */}
      <Panel title={`Online agora · ${onlineTotal}`} className="mb-6">
        {byCountryNow.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {byCountryNow.map(([c, n]) => (
              <span key={c} className="inline-flex items-center gap-2 rounded-full bg-brand-surface-2 px-3 py-1 text-xs text-brand-ink">
                <Flag c={c === "?" ? null : c} /> {countryName(c === "?" ? null : c)} <b className="font-mono">{n}</b>
              </span>
            ))}
          </div>
        )}
        {onlineTotal === 0 ? (
          <p className="py-6 text-center text-sm text-brand-ink-dim">Ninguém navegando no site neste momento.</p>
        ) : live.length === 0 ? (
          <p className="pb-3 text-sm text-brand-ink-dim">Ninguém com o site na tela agora - só cliente com o painel aberto (abaixo).</p>
        ) : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {live.map((v) => {
              const pg = pageName(v.current_path);
              return (
                <li key={v.id} className="flex gap-3 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
                  <Flag c={v.country} className="mt-0.5 text-2xl" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="font-semibold text-brand-ink">{countryName(v.country)}</span>
                      {v.email ? (
                        // 2026-12-06: "CLIENTE" só com licença; cadastro sem compra (ex.: criado pelo login antigo) aparece como tal
                        v.buyer ? (
                          <span className="rounded bg-brand-accent/15 px-1.5 text-[10px] font-bold text-brand-accent">CLIENTE · {v.name || v.email}</span>
                        ) : (
                          <span className="rounded bg-slate-400/15 px-1.5 text-[10px] font-bold text-slate-300">SEM COMPRA · {v.email}</span>
                        )
                      ) : v.visits > 1 ? (
                        <span className="rounded bg-sky-400/15 px-1.5 text-[10px] font-bold text-sky-300">VOLTOU · {v.visits}ª visita</span>
                      ) : (
                        <span className="rounded bg-amber-400/15 px-1.5 text-[10px] font-bold text-amber-200">NOVO</span>
                      )}
                    </p>
                    <p className="mt-1 truncate text-sm text-brand-ink">
                      <span className="mr-1 text-brand-accent">▸</span>
                      {pg.name}
                      {pg.lang && <span className="ml-1.5 rounded bg-brand-surface-2 px-1 text-[10px] text-brand-ink-dim">{pg.lang}</span>}
                    </p>
                    <p className="mt-1 text-[11px] text-brand-ink-dim">
                      {since(v.session_start)} no site · {v.session_pages} página(s) · {DEVICE[v.device ?? ""] ?? v.device} ({v.browser}, {v.os})
                    </p>
                    <p className="text-[11px] text-brand-ink-dim">
                      Veio de: <span className="text-brand-ink">{v.referrer || "acesso direto"}</span>
                      {v.landing && <> · entrou por {pageName(v.landing).name}</>}
                    </p>
                    <p className="text-[11px] text-brand-ink-dim">
                      {v.pages} página(s) no total · conhece o site desde {new Date(v.first_seen).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                      {v.ref_code && <span className="ml-1.5 rounded bg-violet-400/15 px-1.5 font-mono text-[10px] font-bold text-violet-200">🎁 link {v.ref_code}</span>}
                      {v.utm_source && <span className="ml-1.5 rounded bg-sky-400/15 px-1.5 text-[10px] font-bold text-sky-200">📣 {v.utm_source}</span>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {panelOnly.length > 0 && (
          <ul className={`grid gap-2 lg:grid-cols-2 ${live.length ? "mt-2" : ""}`}>
            {panelOnly.map((c) => (
              <li key={c.id} className="flex gap-3 rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
                <span className="mt-0.5 text-2xl">👤</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="truncate font-semibold text-brand-ink">{c.name || c.email}</span>
                    <span className="rounded bg-brand-accent/15 px-1.5 text-[10px] font-bold text-brand-accent">CLIENTE · PAINEL ABERTO</span>
                  </p>
                  <p className="mt-1 text-[11px] text-brand-ink-dim">
                    Painel aberto em segundo plano (app instalado ou aba escondida) · último sinal há {c.lastSeenAt ? since(c.lastSeenAt.toISOString()) : "-"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Funil de vendas + aparelhos e idiomas (período escolhido no topo) */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title={`Funil de vendas · ${pName}`}>
          <ol className="flex flex-col gap-2.5">
            {ins.funnel.map((f, i) => {
              const prev = i > 0 ? ins.funnel[i - 1].v : null;
              const step = prev ? Math.round((f.v / prev) * 100) : null;
              return (
                <li key={f.label}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-brand-ink">
                      <span className="mr-2 font-mono text-xs text-brand-ink-dim">{i + 1}</span>
                      {f.label}
                    </span>
                    <span className="font-mono text-brand-ink">
                      <b>{f.v}</b>
                      {step != null && <span className="ml-2 text-[11px] text-brand-ink-dim">{prev ? `${step}% do passo anterior` : ""}</span>}
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-brand-surface-2">
                    <div
                      className={`h-full rounded-full ${i === ins.funnel.length - 1 ? "bg-amber-300" : "bg-brand-accent"}`}
                      style={{ width: `${Math.max(f.v ? 2 : 0, (f.v / funnelTop) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[11px] text-brand-ink-dim">
            Passos 1 a 3 contam visitantes diferentes; 4 e 5 contam pedidos do período. {ins.panelVisitors} visitante(s) entraram no painel do cliente.
          </p>
        </Panel>
        <Panel title={`Aparelhos e idiomas · ${pName}`}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <ul className="space-y-2 text-sm">
              {ins.devices.map((x) => (
                <li key={x.device ?? "?"}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="text-brand-ink">{DEVICE[x.device ?? ""] ?? x.device ?? "Desconhecido"}</span>
                    <span className="font-mono text-brand-ink-dim">
                      {x.v} · {Math.round((x.v / devTotal) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
                    <div className="h-full rounded-full bg-brand-accent" style={{ width: `${(x.v / devTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
              {!ins.devices.length && <li className="text-brand-ink-dim">Sem visitas no período.</li>}
            </ul>
            <ul className="space-y-2 text-sm">
              {ins.langs.map((x) => (
                <li key={x.lang}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 text-brand-ink">
                      {LANG[x.lang]?.flag && <Flag c={LANG[x.lang]!.flag} />}
                      {LANG[x.lang]?.label ?? x.lang}
                    </span>
                    <span className="font-mono text-brand-ink-dim">
                      {x.v} · {Math.round((x.v / langTotal) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
                    <div className="h-full rounded-full bg-sky-400" style={{ width: `${(x.v / langTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <div className="mb-6 grid gap-4 xl:grid-cols-2">
        <Panel title="Visitantes por dia - 15 dias">
          <DayBars bars={days} mode="count" />
        </Panel>
        <Panel title="Hoje, hora a hora (Brasília)">
          <div className="mb-2 h-9 text-xs text-brand-ink-dim">Visitantes únicos em cada hora.</div>
          <div className="flex h-[150px] items-end gap-[3px]">
            {Array.from({ length: 24 }, (_, h) => {
              const v = hourMap.get(h) ?? 0;
              return (
                <div key={h} className="relative flex h-full flex-1 items-end" title={`${String(h).padStart(2, "0")}h · ${v} visitante(s)`}>
                  <div
                    className={`w-full rounded-[3px] ${h === nowHour ? "bg-amber-300" : v ? "bg-brand-accent" : "bg-brand-hairline"}`}
                    style={{ height: v ? `${Math.max(4, (v / hourMax) * 100)}%` : "2px" }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-brand-ink-dim">
            <span>00h</span>
            <span>06h</span>
            <span>12h</span>
            <span>18h</span>
            <span>23h</span>
          </div>
        </Panel>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Panel title={`Páginas mais vistas · ${pName}`}>
          <ul className="space-y-2 text-sm">
            {ins.pages.map((p) => {
              const pg = pageName(p.path);
              return (
                <li key={p.path}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate text-brand-ink">
                      {pg.name} {pg.lang && <span className="text-brand-ink-dim">· {pg.lang}</span>}
                    </span>
                    <span className="shrink-0 font-mono text-brand-ink-dim">
                      {p.n} · {p.v} pess.
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
                    <div className="h-full rounded-full bg-brand-accent" style={{ width: `${(p.n / pageMax) * 100}%` }} />
                  </div>
                </li>
              );
            })}
            {!ins.pages.length && <li className="text-brand-ink-dim">Sem visitas no período.</li>}
          </ul>
        </Panel>
        <Panel title={`Países · ${pName}`}>
          <ul className="space-y-2 text-sm">
            {ins.countries.map((c) => (
              <li key={c.country ?? "?"}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-brand-ink">
                    <Flag c={c.country} /> {countryName(c.country)}
                  </span>
                  <span className="font-mono text-brand-ink-dim">{c.v} visitante(s)</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-surface-2">
                  <div className="h-full rounded-full bg-sky-400" style={{ width: `${(c.v / countryMax) * 100}%` }} />
                </div>
              </li>
            ))}
            {!ins.countries.length && <li className="text-brand-ink-dim">Sem visitas no período.</li>}
          </ul>
        </Panel>
        <Panel title={`De onde vieram · ${pName}`}>
          <ul className="space-y-1.5 text-sm">
            {ins.refs.map((r) => (
              <li key={r.referrer ?? ""} className="flex justify-between gap-2">
                <span className="truncate text-brand-ink">{r.referrer || "Acesso direto / app"}</span>
                <span className="font-mono text-xs text-brand-ink-dim">{r.v}</span>
              </li>
            ))}
            {!ins.refs.length && <li className="text-brand-ink-dim">Sem visitas no período.</li>}
          </ul>
        </Panel>
      </div>

      {/* 2026-12-05: mais dados - entrada/saída, navegador/sistema, campanhas, links de indicação e mapa de calor */}
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title={`Entraram por · ${pName}`}>
          <BarList rows={ins.entries.map((x) => ({ k: pageName(x.k).name, v: x.v, sub: pageName(x.k).lang }))} />
        </Panel>
        <Panel title={`Saíram por · ${pName}`}>
          <BarList rows={ins.exits.map((x) => ({ k: pageName(x.k).name, v: x.v, sub: pageName(x.k).lang }))} />
        </Panel>
        <Panel title={`Navegadores e sistemas · ${pName}`}>
          <div className="grid grid-cols-2 gap-4">
            <BarList rows={ins.browsers} />
            <BarList rows={ins.oses} />
          </div>
        </Panel>
        <Panel title={`Campanhas (utm) · ${pName}`}>
          <BarList rows={ins.campaigns.map((c) => ({ k: c.k, v: c.v, sub: c.c ?? undefined }))} empty="Nenhuma visita com utm_source no período. Exemplo de link: app.aixtradex.com/?utm_source=telegram" />
        </Panel>
        <Panel title={`Links de indicação · ${pName}`}>
          <BarList rows={ins.refCodes.map((c) => ({ k: c.k, v: c.v, sub: c.signed ? `${c.signed} cadastro(s)` : undefined }))} empty="Ninguém entrou por link de indicação no período." />
        </Panel>
        <Panel title="Mapa de calor · dia × hora (Brasília)">
          <div className="grid gap-[2px]" style={{ gridTemplateColumns: "2.2rem repeat(24, minmax(0, 1fr))" }}>
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="text-center text-[8px] text-brand-ink-dim">
                {h % 3 === 0 ? h : ""}
              </span>
            ))}
            {[1, 2, 3, 4, 5, 6, 0].map((dw) => (
              <Fragment key={dw}>
                <span className="text-[10px] leading-4 text-brand-ink-dim">{DOW[dw]}</span>
                {Array.from({ length: 24 }, (_, h) => {
                  const v = heatAt.get(`${dw}-${h}`) ?? 0;
                  return <span key={h} title={`${DOW[dw]} ${h}h: ${v} visitante(s)`} className="h-4 rounded-[2px]" style={{ background: v ? `rgba(51,214,160,${0.15 + 0.85 * (v / heatMax)})` : "rgba(255,255,255,0.04)" }} />;
                })}
              </Fragment>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-brand-ink-dim">Visitantes por hora nos últimos 7 dias (ou no período, se maior). Quanto mais verde, mais gente.</p>
        </Panel>
      </div>

      <Panel title="Últimas páginas abertas">
        <div className="-mx-2 max-h-[30rem] overflow-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="sticky top-0 z-10 bg-brand-surface text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
              <tr>
                <th className="px-2 pb-2">Hora</th>
                <th className="px-2 pb-2">País</th>
                <th className="px-2 pb-2">Página</th>
                <th className="px-2 pb-2">Veio de</th>
                <th className="px-2 pb-2">Visitante</th>
              </tr>
            </thead>
            <tbody>
              {d.recent.map((r) => {
                const pg = pageName(r.path);
                return (
                  <tr key={r.id} className="border-t border-brand-hairline/60">
                    <td className="px-2 py-1.5 font-mono text-xs text-brand-ink-dim">{hm(r.created_at)}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-2 text-xs">
                        <Flag c={r.country} /> {countryName(r.country)}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-brand-ink">
                      {pg.name} {pg.lang && <span className="text-[10px] text-brand-ink-dim">{pg.lang}</span>}
                    </td>
                    <td className="px-2 py-1.5 text-xs text-brand-ink-dim">{r.referrer || "-"}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-brand-ink-dim">{r.email ?? `#${r.visitor_id.slice(0, 6)}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
