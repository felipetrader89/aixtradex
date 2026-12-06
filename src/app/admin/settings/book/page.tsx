import { bookCandidates, bookConfig } from "@/lib/book";
import { saveBookAction } from "@/app/actions/settings";
import { Flash, Panel, adminBtn, adminInput } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };
export const dynamic = "force-dynamic";

// Admin → Configurações → Ai X Book (2026-12-06): quais contas SUAS aparecem na página pública /book (resultados verificados).
export default async function BookSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [cands, cfg] = await Promise.all([bookCandidates(), bookConfig()]);
  const on = new Map(cfg.accounts.map((a) => [a.login, a]));
  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />
      <form action={saveBookAction} className="flex flex-col gap-6">
        <Panel title="📒 Contas publicadas no Ai X Book">
          <p className="mb-4 text-sm text-brand-ink-dim">
            A página pública <a href="/pt/book" target="_blank" className="text-brand-accent underline">/book</a> mostra a curva do saldo, ganho, rebaixamento máximo, acerto, fator de lucro e as últimas
            operações - tudo enviado pelo robô direto da corretora. Só aparecem aqui as contas das SUAS licenças (nunca de clientes). O número da conta sai mascarado (ex.: 74••••38).
            &quot;Contar desde&quot; = a data em que a conta começou a valer pro Book (deixe vazio = últimos 90 dias).
          </p>
          {cands.length === 0 ? (
            <p className="text-sm text-brand-ink-dim">Nenhuma conta nas suas licenças ainda.</p>
          ) : (
            <div className="grid gap-3">
              {cands.map((c) => {
                const cur = on.get(c.login);
                return (
                  <div key={c.login} className="grid gap-2 rounded-xl border border-brand-hairline p-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-center">
                    <label className="flex items-center gap-2 text-sm font-semibold text-brand-ink">
                      <input type="checkbox" name="on" value={c.login} defaultChecked={Boolean(cur)} className="h-4 w-4 accent-[var(--color-brand-accent)]" />
                      <span className="font-mono">{c.login}</span>
                    </label>
                    <input name={`label_${c.login}`} defaultValue={cur?.label ?? ""} placeholder={`Nome no Book (ex.: ${c.company ?? "Corretora"} · Ouro)`} className={adminInput} />
                    <input name={`since_${c.login}`} type="date" defaultValue={cur?.since?.slice(0, 10) ?? ""} className={adminInput} />
                    <span className="text-xs text-brand-ink-dim">
                      {c.company ?? "-"} · {c.server ?? "-"} · {c.balance ? `${Number(c.balance).toFixed(2)} ${c.currency ?? ""}` : "sem dados"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
        <div>
          <button type="submit" className={adminBtn}>
            Salvar o Ai X Book
          </button>
        </div>
      </form>
    </div>
  );
}
