import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getAdminEmails } from "@/lib/config";
import { addAdminAction, removeAdminAction } from "@/app/actions/settings";
import { Badge, Flash, Panel, adminBtn, adminBtnDanger, adminInput, fmtDateTime } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

export const dynamic = "force-dynamic";

export default async function AdminsSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const { owners, extra } = await getAdminEmails();
  // 2026-12-03: último acesso de cada administrador (última sessão aberta) e se ainda tem sessão valendo
  const all = [...owners, ...extra].map((e) => e.toLowerCase());
  const seen = all.length
    ? await db().execute<{ email: string; last: string | null; live: number }>(sql`
        select lower(u.email) email, max(s.created_at)::text last, count(*) filter (where s.expires_at > now())::int live
        from users u left join sessions s on s.user_id = u.id
        where lower(u.email) in (${sql.join(all.map((e) => sql`${e}`), sql`, `)}) group by 1`)
    : [];
  const seenOf = new Map(seen.map((r) => [r.email, r]));
  const lastLine = (email: string) => {
    const r = seenOf.get(email.toLowerCase());
    if (!r) return "ainda não tem conta (entra com o código que chega no email)";
    if (!r.last) return "nunca entrou";
    return `último acesso ${fmtDateTime(new Date(r.last))}${r.live ? ` · ${r.live} sessão(ões) aberta(s)` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      <Panel title={`Administradores (${owners.length + extra.length})`}>
        <ul className="flex flex-col divide-y divide-brand-hairline">
          {owners.map((email) => (
            <li key={email} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="min-w-0">
                <span className="block text-sm text-brand-ink">{email}</span>
                <span className="block text-[11px] text-brand-ink-dim">{lastLine(email)}</span>
              </span>
              <Badge tone="ok">Principal</Badge>
            </li>
          ))}
          {extra.map((email) => (
            <li key={email} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="min-w-0">
                <span className="block text-sm text-brand-ink">{email}</span>
                <span className="block text-[11px] text-brand-ink-dim">{lastLine(email)}</span>
              </span>
              <form action={removeAdminAction}>
                <input type="hidden" name="email" value={email} />
                <button type="submit" className={adminBtnDanger}>
                  Remover
                </button>
              </form>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-brand-ink-dim">
          O principal é definido no servidor e não pode ser removido por aqui. Administradores têm acesso total ao painel: pedidos,
          licenças, clientes e configurações.
        </p>
      </Panel>

      <Panel title="Adicionar administrador">
        <form action={addAdminAction} className="flex flex-wrap gap-2">
          <input name="email" type="email" required placeholder="email@exemplo.com" className={`${adminInput} min-w-0 flex-1`} />
          <button type="submit" className={adminBtn}>
            Adicionar
          </button>
        </form>
        <p className="mt-2 text-xs text-brand-ink-dim">A pessoa entra em app.aixtradex.com/admin com o código que chega nesse email.</p>
      </Panel>
    </div>
  );
}
