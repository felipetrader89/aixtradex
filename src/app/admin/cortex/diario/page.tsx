import Link from "next/link";
import { journalList } from "@/lib/cortex-journal";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";
import { JournalRun } from "@/components/admin/JournalRun";

export const dynamic = "force-dynamic";
export const metadata = { title: "Diário do mercado" };
type Props = { searchParams: Promise<{ s?: string; d?: string }> };

// 2026-12-11 DIÁRIO DO MERCADO (Ai X Cortex): o dia de cada ativo lido pela IA - o que aconteceu, se o viés acertou, por que as
// operações deram certo ou errado, padrões e lições (lição = teste pro laboratório). O trader sênior lê as últimas lições do ativo.
export default async function JournalPage({ searchParams }: Props) {
  const { s, d } = await searchParams;
  const rows = await journalList({ symbol: s, days: Number(d) || 14 });
  const symbols = [...new Set(rows.map((r) => r.symbol))].sort();
  const days = [...new Set(rows.map((r) => r.day))];
  const href = (sym?: string) => `/admin/cortex/diario${sym ? `?s=${sym}` : ""}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="📓 Diário do mercado"
        description="Todo dia às 21:20 UTC a IA lê o dia de cada ativo com os números exatos (velas, viés do trader sênior, operações do robô e sinais da sala): o que aconteceu, por que cada operação deu certo ou errado, padrões e lições. Lição vira teste no laboratório, nunca regra direto. O trader sênior lê as últimas lições de cada ativo."
      >
        <Link href="/admin/cortex" className="text-sm font-semibold text-brand-accent hover:underline">
          ← Ai X Cortex
        </Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={href()} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${!s ? "border-brand-accent text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}>
          todos os ativos
        </Link>
        {symbols.map((x) => (
          <Link key={x} href={href(x)} className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${s === x ? "border-brand-accent text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}>
            {x}
          </Link>
        ))}
        <span className="ml-auto">
          <JournalRun />
        </span>
      </div>

      {days.length === 0 && (
        <Panel title="Ainda sem diário">
          <p className="text-sm text-brand-ink-dim">O primeiro sai hoje às 21:20 UTC. Ou toque em &quot;Ler o dia de hoje agora&quot;.</p>
        </Panel>
      )}

      {days.map((day) => (
        <Panel key={day} title={`📅 ${day.split("-").reverse().join("/")}`}>
          <div className="grid gap-3 xl:grid-cols-2">
            {rows
              .filter((r) => r.day === day)
              .map((r) => {
                const st = r.stats as Record<string, number | string>;
                return (
                  <article key={r.id} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-brand-hairline bg-brand-bg/40 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-base font-bold text-brand-ink">{r.symbol}</p>
                      <span className="flex flex-wrap gap-1.5">
                        {r.status === "pending" && <Badge tone="warn">⏳ lendo...</Badge>}
                        {r.status === "error" && <Badge tone="bad">erro: {(r.error ?? "").slice(0, 60)}</Badge>}
                        {st.trades != null && (
                          <Badge tone={Number(st.net) > 0 ? "ok" : Number(st.net) < 0 ? "bad" : "muted"}>
                            🤖 {st.wins}/{st.trades} op · {st.accounts} conta(s)
                          </Badge>
                        )}
                        {Number(st.signals) > 0 && (
                          <Badge tone="muted">
                            📡 {st.signalWins}/{st.signals} sinais
                          </Badge>
                        )}
                        {st.bias && st.bias !== "-" && <Badge tone="muted">viés {String(st.bias)}</Badge>}
                      </span>
                    </div>
                    {r.summary && <p className="text-brand-ink">{r.summary}</p>}
                    {r.biasCheck && (
                      <p className="text-xs text-brand-ink-dim">
                        <b className="text-brand-ink">🎯 Viés do trader sênior:</b> {r.biasCheck}
                      </p>
                    )}
                    {r.tradesReview && (
                      <p className="text-xs text-brand-ink-dim">
                        <b className="text-brand-ink">🔍 Operações:</b> {r.tradesReview}
                      </p>
                    )}
                    {r.patterns && (
                      <p className="text-xs text-brand-ink-dim">
                        <b className="text-brand-ink">🧩 Padrões:</b> {r.patterns}
                      </p>
                    )}
                    {r.lessons.length > 0 && (
                      <ul className="mt-1 flex flex-col gap-1.5 rounded-xl border border-brand-accent/30 bg-brand-accent/5 p-3 text-xs">
                        {r.lessons.map((l, i) => (
                          <li key={i}>
                            <b className="text-brand-accent">💡 {l.text}</b>
                            {l.strategy && <span className="ml-1 font-mono text-[10px] text-brand-ink-dim">[{l.strategy}]</span>}
                            {l.test && <p className="text-[11px] text-brand-ink-dim">🧪 Testar: {l.test}</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
          </div>
        </Panel>
      ))}
    </div>
  );
}
