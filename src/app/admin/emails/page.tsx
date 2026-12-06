import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { AdminTop } from "@/components/admin/AdminTop";
import { AdminEmails, type EmailClient } from "@/components/admin/AdminEmails";

export const dynamic = "force-dynamic";

// ADMIN → EMAILS (2026-12-05, pedido do Alesson): boas-vindas, email livre no modelo da marca e o histórico do que saiu.
export default async function AdminEmailsPage() {
  const [clients, history] = await Promise.all([
    db().execute<{ id: string; name: string | null; email: string; country: string | null; plan: string | null; active: boolean; welcomed: boolean; created_at: string }>(sql`
      select u.id::text, u.name, u.email, u.country, u.created_at::text,
             (select case when bool_or(l.plan = 'lifetime') then 'lifetime' when bool_or(l.plan = 'monthly') then 'monthly' when bool_or(l.plan = 'trial') then 'trial' end
                from licenses l where l.user_id = u.id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())) plan,
             exists (select 1 from licenses l where l.user_id = u.id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())) active,
             exists (select 1 from licenses l where l.user_id = u.id and l.notes ilike '%boas-vindas%') welcomed
      from users u where u.email not like '%@sem-email.invalid'
      order by u.created_at desc`),
    db()
      .select()
      .from(schema.adminEvents)
      .where(sql`${schema.adminEvents.action} like 'email.%'`)
      .orderBy(desc(schema.adminEvents.createdAt))
      .limit(60),
  ]);
  const list: EmailClient[] = clients.map((c) => ({ id: c.id, name: c.name, email: c.email, country: c.country, plan: c.plan, active: c.active, welcomed: c.welcomed, since: c.created_at }));
  return (
    <div>
      <AdminTop icon="mail" eyebrow="Clientes" title="Emails" description="Boas-vindas e emails no modelo da marca, pra um cliente ou um grupo. Sempre dá pra testar no seu email antes de mandar." />
      <AdminEmails clients={list} history={history.map((h) => ({ at: h.createdAt.toISOString(), action: h.action, detail: h.detail ?? "" }))} />
    </div>
  );
}
