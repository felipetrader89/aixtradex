import Link from "next/link";
import { cortexList, cortexRecentSources, STATUS_ICON, STATUS_LABEL, CORTEX_STATUS, ADVANCE_RULES, type CortexStatus } from "@/lib/cortex";
import { Badge, Flash, PageHeader, Panel, fmtDateTime } from "@/components/admin/ui";
import { CortexAdd } from "@/components/admin/CortexAdd";
import { CortexNew } from "@/components/admin/CortexNew";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ai X Cortex" };

type Props = { searchParams: Promise<{ s?: string; a?: string; q?: string; msg?: string; err?: string }> };
const TONE: Record<CortexStatus, "ok" | "warn" | "bad" | "muted"> = { study: "muted", lab: "warn", tuning: "warn", demo: "warn", approved: "ok" };

// Ai X CORTEX (2026-12-11): o cérebro da Ai X - cada estratégia com fundamento, regras, fontes e provas. Nada vira estratégia ativa
// sem passar no teste (laboratório com custo, ajuste + prova, depois demos ao vivo).
export default async function CortexPage({ searchParams }: Props) {
  const { s, a, q, msg, err } = await searchParams;
  const [all, recent] = await Promise.all([cortexList(), cortexRecentSources(8)]);
  const assets = [...new Set(all.flatMap((x) => x.assets))].sort();
  const list = all.filter(
    (x) =>
      (!s || x.status === s) &&
      (!a || x.assets.includes(a)) &&
      (!q || `${x.name} ${x.method ?? ""} ${x.fundamentals ?? ""}`.toLowerCase().includes(q.toLowerCase())),
  );
  const count = (st: CortexStatus) => all.filter((x) => x.status === st).length;
  const qs = (k: string, v: string | undefined) => {
    const p = new URLSearchParams();
    if (s && k !== "s") p.set("s", s);
    if (a && k !== "a") p.set("a", a);
    if (q && k !== "q") p.set("q", q);
    if (v) p.set(k, v);
    const t = p.toString();
    return `/admin/cortex${t ? `?${t}` : ""}`;
  };
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="🧠 Ai X Cortex" description="O cérebro da Ai X: cada estratégia com fundamento, ativos, horários, confluências, regras, fontes e provas. Nada vira estratégia ativa sem passar no teste.">
        <Link href="/admin/cortex/diario" className="rounded-xl border border-brand-accent/40 bg-brand-accent/10 px-3 py-2 text-sm font-semibold text-brand-accent hover:bg-brand-accent/20">
          📓 Diário do mercado
        </Link>
      </PageHeader>
      <Flash msg={msg} err={err} />

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Link href={qs("s", undefined)} className={`rounded-xl border p-3 text-center ${!s ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-surface"}`}>
          <p className="text-lg">🧠</p>
          <p className="font-display text-xl font-extrabold text-brand-ink">{all.length}</p>
          <p className="text-[11px] text-brand-ink-dim">Todas</p>
        </Link>
        {CORTEX_STATUS.map((st) => (
          <Link key={st} href={qs("s", st)} className={`rounded-xl border p-3 text-center ${s === st ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-surface"}`}>
            <p className="text-lg">{STATUS_ICON[st]}</p>
            <p className="font-display text-xl font-extrabold text-brand-ink">{count(st)}</p>
            <p className="text-[11px] text-brand-ink-dim">{STATUS_LABEL[st]}</p>
          </Link>
        ))}
      </div>

      <Panel title="🧭 Como uma estratégia avança">
        <ol className="grid gap-2 md:grid-cols-5">
          {ADVANCE_RULES.map((r, i) => (
            <li key={r.st} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-xs text-brand-ink-dim">
              <p className="mb-1 text-sm font-bold text-brand-ink">
                {i + 1}. {STATUS_ICON[r.st]} {STATUS_LABEL[r.st]}
              </p>
              {r.text}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-brand-ink-dim">
          Quem faz o quê: a IA do Cortex lê as fontes e monta as regras; o laboratório (Claude, no computador da Ai X, em lote) testa no histórico e anota o resultado na ficha; o portal avalia sozinho o resultado ao vivo das estratégias nas demos e aprovadas (1x por hora) e move a situação. O Diário do mercado sugere lições que viram novos testes.
        </p>
      </Panel>

      <Panel title="➕ Adicionar ao Cortex">
        <CortexAdd />
      </Panel>

      <Panel title={`📚 Estratégias (${list.length})`}>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <form action="/admin/cortex" className="flex gap-1.5">
            {s && <input type="hidden" name="s" value={s} />}
            {a && <input type="hidden" name="a" value={a} />}
            <input name="q" defaultValue={q ?? ""} placeholder="Buscar..." className="rounded-lg border border-brand-hairline bg-brand-bg/60 px-3 py-1.5 text-sm text-brand-ink" />
          </form>
          <Link href={qs("a", undefined)} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${!a ? "border-brand-accent text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}>
            todos os ativos
          </Link>
          {assets.map((x) => (
            <Link key={x} href={qs("a", x)} className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${a === x ? "border-brand-accent text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}>
              {x}
            </Link>
          ))}
          <span className="ml-auto">
            <CortexNew />
          </span>
        </div>
        {list.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhuma estratégia aqui ainda. Adicione um link, texto, PDF ou peça uma pesquisa acima.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((x) => {
              const last = x.lab?.[0];
              return (
                <li key={x.id} className="min-w-0">
                  <Link href={`/admin/cortex/${x.id}`} className="flex h-full flex-col gap-1.5 rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4 transition hover:border-brand-accent/50">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-base font-bold text-brand-ink">{x.name}</p>
                      <Badge tone={TONE[x.status]}>
                        {STATUS_ICON[x.status]} {STATUS_LABEL[x.status]}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-brand-ink-dim">
                      {x.method ?? "método não informado"} · {x.timeframe ?? "-"}
                    </p>
                    {x.assets.length > 0 && <p className="font-mono text-[11px] text-brand-accent">{x.assets.join(" · ")} <span className="text-brand-ink-dim">({x.assets.length})</span></p>}
                    {x.fundamentals && <p className="line-clamp-2 text-xs text-brand-ink-dim">{x.fundamentals}</p>}
                    <p className="mt-auto pt-1 text-[11px] text-brand-ink-dim">
                      📎 {x.sources} fonte(s)
                      {last ? ` · 🧪 ${last.verdict === "pass" ? "✅" : last.verdict === "fail" ? "❌" : "ℹ️"} ${last.result}` : " · sem teste ainda"}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="🕒 Últimas fontes adicionadas">
        {recent.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhuma fonte ainda.</p>
        ) : (
          <ul className="grid gap-1.5 text-xs">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-bg/50 px-3 py-2">
                <span className="min-w-0 truncate">
                  {r.kind === "video" ? "🎥" : r.kind === "article" ? "🔗" : r.kind === "pdf" ? "📄" : r.kind === "research" ? "🌍" : "📝"} {r.title || r.url || "(texto)"}
                </span>
                <span className="flex items-center gap-2">
                  {r.status === "error" ? <Badge tone="bad">erro: {(r.error ?? "").slice(0, 60)}</Badge> : r.status === "pending" ? <Badge tone="warn">lendo...</Badge> : r.strategyId ? <Link href={`/admin/cortex/${r.strategyId}`} className="text-brand-accent hover:underline">ver ficha →</Link> : null}
                  <span className="text-brand-ink-dim">{fmtDateTime(r.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
