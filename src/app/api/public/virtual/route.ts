import { publicVirtual, syncVirtualAccounts, virtualDetail } from "@/lib/virtual-signals";

// Conta virtual "da casa" do Ai X Signals (2026-12-05): a sala executada no servidor com o gerenciamento padrão.
// Página pública de Sinais. 5 min em memória (a sala muda devagar).
let memo: { at: number; body: string } | null = null;
export async function GET() {
  if (memo && Date.now() - memo.at < 5 * 60_000) return new Response(memo.body, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" } });
  await syncVirtualAccounts().catch(() => {});
  const acc = await publicVirtual();
  if (!acc) return Response.json({ ok: false });
  const d = await virtualDetail(acc);
  const body = JSON.stringify({
    ok: true,
    start: Number(acc.startBalance),
    risk: Number(acc.riskPct),
    mode: acc.mode,
    since: acc.startedAt.toISOString(),
    balance: d.balance,
    profit: d.profit,
    profitPct: d.profitPct,
    trades: d.trades,
    winRate: d.winRate,
    pf: Number.isFinite(d.profitFactor) ? d.profitFactor : null,
    maxDd: d.maxDd,
    open: d.open.length,
    curve: d.curve,
  });
  memo = { at: Date.now(), body };
  return new Response(body, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" } });
}
