import Link from "next/link";
import { notFound } from "next/navigation";
import { cortexGet, STATUS_ICON, STATUS_LABEL } from "@/lib/cortex";
import { Badge, Flash, PageHeader, Panel, fmtDateTime } from "@/components/admin/ui";
import { CortexEditor, type CortexEditable } from "@/components/admin/CortexEditor";
import { lessonsFor } from "@/lib/cortex-journal";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> };

// Ai X CORTEX - ficha de uma estratégia: regras (editáveis), situação, fontes e provas (laboratório e ao vivo).
export default async function CortexStrategyPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { msg, err } = await searchParams;
  const s = await cortexGet(Number(id));
  if (!s) notFound();
  const lessons = await lessonsFor(s.slug);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={`🧠 ${s.name}`} description={`${STATUS_ICON[s.status]} ${STATUS_LABEL[s.status]} · ${s.assets.join(" · ") || "ativos não informados"}`}>
        <Link href="/admin/cortex" className="text-sm font-semibold text-brand-accent hover:underline">
          ← Ai X Cortex
        </Link>
      </PageHeader>
      <Flash msg={msg} err={err} />

      <Panel title="🧪 Provas (laboratório e ao vivo)">
        {s.lab.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Sem teste ainda. Mude a situação pra &quot;No laboratório&quot; e o teste entra na fila.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-brand-ink-dim">
                <tr>
                  <th className="py-1.5 pr-3">Quando</th>
                  <th className="py-1.5 pr-3">Teste</th>
                  <th className="py-1.5 pr-3">Onde</th>
                  <th className="py-1.5 pr-3">Operações</th>
                  <th className="py-1.5 pr-3">Acerto</th>
                  <th className="py-1.5 pr-3">Resultado</th>
                  <th className="py-1.5 pr-3">Veredito</th>
                </tr>
              </thead>
              <tbody>
                {s.lab.map((l, i) => (
                  <tr key={i} className="border-t border-brand-hairline align-top">
                    <td className="py-1.5 pr-3 text-brand-ink-dim">{fmtDateTime(new Date(l.at))}</td>
                    <td className="py-1.5 pr-3 text-brand-ink">
                      {l.title}
                      {l.note && <p className="text-[11px] text-brand-ink-dim">{l.note}</p>}
                    </td>
                    <td className="py-1.5 pr-3">{l.where}</td>
                    <td className="py-1.5 pr-3 font-mono">{l.trades || "-"}</td>
                    <td className="py-1.5 pr-3 font-mono">{l.winRate ? `${l.winRate}%` : "-"}</td>
                    <td className="py-1.5 pr-3 font-mono font-bold">{l.result}</td>
                    <td className="py-1.5 pr-3">{l.verdict === "pass" ? <Badge tone="ok">✅ passou</Badge> : l.verdict === "fail" ? <Badge tone="bad">❌ não passou</Badge> : <Badge tone="muted">ℹ️</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {lessons.length > 0 && (
        <Panel title={`💡 Lições do Diário do mercado (${lessons.length})`}>
          <ul className="flex flex-col gap-2 text-sm">
            {lessons.map((l, i) => (
              <li key={i} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
                <p className="text-brand-ink">{l.text}</p>
                {l.test && <p className="mt-1 text-xs text-brand-ink-dim">🧪 Testar: {l.test}</p>}
                <p className="mt-1 text-[11px] text-brand-ink-dim">
                  {l.day.split("-").reverse().join("/")} · {l.symbol}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="📋 Ficha da estratégia">
        <CortexEditor s={s as unknown as CortexEditable} />
      </Panel>

      <Panel title={`📎 Fontes (${s.sourcesList.length})`}>
        {s.sourcesList.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhuma fonte ligada. Adicione um vídeo, artigo, PDF ou texto na página do Cortex - a IA liga à ficha certa.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {s.sourcesList.map((r) => (
              <li key={r.id} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3 text-sm">
                <p className="font-semibold text-brand-ink">
                  {r.kind === "video" ? "🎥" : r.kind === "article" ? "🔗" : r.kind === "pdf" ? "📄" : r.kind === "research" ? "🌍" : "📝"} {r.title || r.url || "(texto)"}
                </p>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noreferrer" className="break-all text-xs text-brand-accent hover:underline">
                    {r.url}
                  </a>
                )}
                {r.summary && <p className="mt-1 text-xs text-brand-ink-dim">{r.summary}</p>}
                <p className="mt-1 text-[11px] text-brand-ink-dim">
                  {fmtDateTime(r.createdAt)} · {r.createdBy}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
