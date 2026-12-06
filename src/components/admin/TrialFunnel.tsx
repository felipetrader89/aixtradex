import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// FUNIL DO TESTE GRÁTIS (2026-12-06): visitas na página /trial → ativou → robô conectou (relógio começou) → assinou.
// Mostra onde as pessoas param (no 1º dia: ativavam e não ligavam o robô).
export async function TrialFunnel({ days = 7 }: { days?: number }) {
  const [r] = await db().execute<{ visits: number; active: number; started: number; paid: number; mails: number }>(sql`
    select
      (select count(distinct visitor_id)::int from site_pageviews where path ~ '/trial' and created_at > now() - make_interval(days => ${days})) visits,
      (select count(*)::int from licenses where free_trial and created_at > now() - make_interval(days => ${days})) active,
      (select count(*)::int from licenses where free_trial and trial_started_at is not null and created_at > now() - make_interval(days => ${days})) started,
      (select count(distinct l.user_id)::int from licenses l where l.free_trial and l.created_at > now() - make_interval(days => ${days})
         and exists (select 1 from licenses p where p.user_id = l.user_id and not p.free_trial and p.created_at > l.created_at)) paid,
      (select count(*)::int from admin_events where action = 'trial.mail' and created_at > now() - make_interval(days => ${days})) mails`);
  const steps = [
    { label: "Visitaram /trial", n: r?.visits ?? 0, hint: "pessoas na página do teste" },
    { label: "Ativaram o teste", n: r?.active ?? 0, hint: "cadastro + código do email" },
    { label: "Ligaram o robô", n: r?.started ?? 0, hint: "conectou numa demo - relógio começou" },
    { label: "Assinaram", n: r?.paid ?? 0, hint: "Mensal ou Vitalícia depois do teste" },
  ];
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "-");
  return (
    <section className="mb-6 rounded-2xl border border-brand-accent/30 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-accent">🎁 Funil do teste grátis · {days} dias</p>
        <p className="text-[11px] text-brand-ink-dim">{r?.mails ?? 0} email(s) automático(s) do teste enviados</p>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <div key={s.label} className="relative rounded-xl border border-brand-hairline bg-brand-bg/50 p-3">
            <p className="text-[10px] uppercase tracking-wide text-brand-ink-dim">{s.label}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-brand-ink">{s.n}</p>
            <p className="text-[11px] text-brand-ink-dim">
              {i > 0 ? <b className="text-brand-accent">{pct(s.n, steps[i - 1].n)} </b> : null}
              {s.hint}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
