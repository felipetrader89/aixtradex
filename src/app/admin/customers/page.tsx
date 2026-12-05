import Link from "next/link";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PLACEHOLDER_EMAIL_DOMAIN, isPlaceholderEmail } from "@/lib/auth";
import { licenseState } from "@/lib/licensing";
import { displayPhone } from "@/lib/phone";
import { isoOf } from "@/lib/home-public";
import { adminBtn, adminInput, fmtDate, usd } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { RobotAvatar } from "@/components/brand/RobotAvatar";

type Props = { searchParams: Promise<{ q?: string; filter?: string; sort?: string }> };

const FILTERS = [
  { value: "all", label: "Todos" },
  { value: "online", label: "🟢 Online agora" },
  { value: "active", label: "Com licença ativa" },
  { value: "lifetime", label: "Vitalícia" },
  { value: "monthly", label: "Mensal" },
  { value: "expiring", label: "Vence em 7 dias" },
  { value: "pending", label: "Sem licença ativa" },
  { value: "nomt4", label: "Sem conta MT4" },
  { value: "noemail", label: "Sem email" },
] as const;
const SORTS = [
  { value: "recent", label: "Mais novos" },
  { value: "seen", label: "Último acesso" },
  { value: "paid", label: "Quem mais pagou" },
  { value: "name", label: "Nome" },
] as const;
export const dynamic = "force-dynamic";
const ago = (d: Date | null) => {
  if (!d) return "nunca entrou";
  const s = Math.round((new Date().getTime() - d.getTime()) / 1000);
  if (s < 300) return "online agora";
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
};
const flag = (cc: string | null) => (cc ? cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0))) : "🌍");

// CLIENTES (refeito em 2026-12-05, pedido do Alesson: "simples demais, linha de link esquisita no nome"): cartões com avatar,
// bandeira, plano, online agora, contas operando, pago, indicação e botões claros (ficha, WhatsApp, licenças).
export default async function AdminCustomers({ searchParams }: Props) {
  const { q = "", filter = "all", sort = "recent" } = await searchParams;
  const term = q.trim();
  const search = term
    ? or(ilike(schema.users.email, `%${term}%`), ilike(schema.users.name, `%${term}%`), ilike(schema.users.country, `%${term}%`), ilike(schema.users.phone, `%${term.replace(/\D/g, "") || term}%`))
    : undefined;
  const noEmail = filter === "noemail" ? ilike(schema.users.email, `%@${PLACEHOLDER_EMAIL_DOMAIN}`) : undefined;

  const users = await db().select().from(schema.users).where(and(search, noEmail)).orderBy(desc(schema.users.createdAt)).limit(400);
  const ids = users.map((u) => u.id);
  const inIds = ids.length ? sql.join(ids.map((x) => sql`${x}`), sql`, `) : sql`null`;
  const [licenses, orders, accts, refs] = ids.length
    ? await Promise.all([
        db().select().from(schema.licenses).where(inArray(schema.licenses.userId, ids)),
        db()
          .select({ userId: schema.orders.userId, amountUsd: schema.orders.amountUsd })
          .from(schema.orders)
          .where(and(inArray(schema.orders.userId, ids), eq(schema.orders.status, "paid"))),
        db().execute<{ user_id: string; n: number; live: number }>(sql`
          select l.user_id, count(*)::int n, count(*) filter (where s.reported_at > now() - interval '15 minutes')::int live
          from license_accounts la join licenses l on l.id = la.license_id left join account_stats s on s.product = la.product and s.login = la.login
          where l.user_id in (${inIds}) group by 1`),
        db().execute<{ by: string; n: number }>(sql`select referred_by by, count(*)::int n from users where referred_by is not null group by 1`),
      ])
    : [[], [], [], []];
  const acctOf = new Map(accts.map((r) => [r.user_id, r]));
  const refN = new Map(refs.map((r) => [r.by, Number(r.n)]));
  const byId = new Map(users.map((u) => [u.id, u]));

  const now = new Date();
  const week = now.getTime() + 7 * 86_400_000;
  const all = users.map((user) => {
    const own = licenses.filter((l) => l.userId === user.id);
    const active = own.filter((l) => licenseState(l, now) === "active");
    const nextExpiry = active
      .map((l) => l.expiresAt)
      .filter((d): d is Date => Boolean(d))
      .sort((a, b) => a.getTime() - b.getTime())[0];
    const paid = orders.filter((o) => o.userId === user.id).reduce((sum, o) => sum + Number(o.amountUsd), 0);
    const lifetime = active.some((l) => l.plan === "lifetime");
    const monthly = !lifetime && active.some((l) => l.plan === "monthly");
    const trial = !lifetime && !monthly && active.some((l) => l.plan === "trial");
    const seen = user.lastSeenAt;
    const online = Boolean(seen && now.getTime() - seen.getTime() < 5 * 60_000);
    const acc = acctOf.get(user.id);
    return { user, total: own.length, active: active.length, lifetime, monthly, trial, nextExpiry, paid, online, seen, acc, expiring: !lifetime && Boolean(nextExpiry && nextExpiry.getTime() <= week) };
  });
  const match = (r: (typeof all)[number], f: string) =>
    f === "active" ? r.active > 0
      : f === "pending" ? r.active === 0
        : f === "expiring" ? r.expiring
          : f === "online" ? r.online
            : f === "lifetime" ? r.lifetime
              : f === "monthly" ? r.monthly
                : f === "nomt4" ? r.active > 0 && !r.acc?.n
                  : true;
  const rows = all
    .filter((r) => match(r, filter))
    .sort((a, b) =>
      sort === "paid" ? b.paid - a.paid
        : sort === "seen" ? (b.seen?.getTime() ?? 0) - (a.seen?.getTime() ?? 0)
          : sort === "name" ? (a.user.name ?? "").localeCompare(b.user.name ?? "")
            : 0
    );
  const revenue = all.reduce((t, r) => t + r.paid, 0);
  const qs = (f: string, s = sort) => `/admin/customers?filter=${f}&sort=${s}${term ? `&q=${encodeURIComponent(term)}` : ""}`;

  return (
    <div>
      <AdminTop icon="customers" eyebrow="Clientes" title="Clientes" description="Todo mundo que tem cadastro. Abra a ficha pra ver e editar cadastro, licenças, contas MT4 com resultado, pedidos, downloads, indicação e atividade." />

      <div className="stagger mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "Clientes", value: String(all.length), sub: "cadastrados" },
          { label: "Online agora", value: String(all.filter((r) => r.online).length), sub: "com o painel aberto", tone: "text-brand-accent" },
          { label: "Com licença ativa", value: String(all.filter((r) => r.active > 0).length), sub: `${all.filter((r) => r.lifetime).length} Vitalícia · ${all.filter((r) => r.monthly).length} Mensal`, tone: "text-brand-accent" },
          { label: "Vence em 7 dias", value: String(all.filter((r) => r.expiring).length), sub: "lembrar de renovar", tone: all.some((r) => r.expiring) ? "text-amber-200" : undefined },
          { label: "Pago pelo site", value: usd(revenue), sub: "soma dos pedidos pagos" },
        ].map((c) => (
          <div key={c.label} className="panel-card rounded-2xl border border-brand-hairline bg-gradient-to-b from-brand-surface-2 to-brand-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{c.label}</p>
            <p className={`mt-1.5 font-display text-2xl font-extrabold tabular-nums ${c.tone ?? "text-chrome"}`}>{c.value}</p>
            <p className="mt-1 text-[11px] text-brand-ink-dim">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-brand-hairline bg-brand-surface/70 p-3">
        <form className="flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="filter" value={filter} />
          <input type="hidden" name="sort" value={sort} />
          <input name="q" defaultValue={term} placeholder="🔍 Nome, email, país ou telefone" className={`${adminInput} min-w-0 flex-1`} />
          <button type="submit" className={adminBtn}>
            Buscar
          </button>
        </form>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={qs(f.value)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === f.value ? "bg-brand-accent text-brand-bg" : "border border-brand-hairline text-brand-ink-dim hover:border-brand-accent/50 hover:text-brand-ink"
              }`}
            >
              {f.label}
              {f.value !== "noemail" && <span className="ml-1 opacity-70">{all.filter((r) => match(r, f.value)).length}</span>}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-brand-ink-dim">
          Ordenar:
          {SORTS.map((s) => (
            <Link key={s.value} href={qs(filter, s.value)} className={`rounded-lg px-2.5 py-1 font-semibold ${sort === s.value ? "bg-brand-surface-2 text-brand-accent" : "hover:text-brand-ink"}`}>
              {s.label}
            </Link>
          ))}
        </div>
      </div>

      <p className="mb-3 text-xs text-brand-ink-dim">{rows.length} cliente(s)</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {rows.map(({ user, total, active, lifetime, monthly, trial, nextExpiry, paid, online, seen, acc, expiring }) => {
          const ph = displayPhone(user.phone);
          const noEmail = isPlaceholderEmail(user.email);
          const plan = lifetime ? { t: "Vitalícia", c: "bg-brand-accent text-brand-bg" } : monthly ? { t: "Mensal", c: "bg-sky-400/20 text-sky-200" } : trial ? { t: "Passe", c: "bg-violet-400/20 text-violet-200" } : total ? { t: "Vencida", c: "bg-red-500/15 text-red-300" } : { t: "Sem licença", c: "bg-brand-surface-2 text-brand-ink-dim" };
          const by = user.referredBy ? byId.get(user.referredBy) : null;
          return (
            <article
              key={user.id}
              className={`group relative flex flex-col gap-3 rounded-2xl border bg-gradient-to-b from-brand-surface-2 to-brand-surface p-4 transition duration-200 hover:-translate-y-0.5 hover:border-brand-accent/50 hover:shadow-[0_14px_30px_-18px_rgba(51,214,160,0.5)] ${
                online ? "border-brand-accent/40" : "border-brand-hairline"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="relative shrink-0">
                  <RobotAvatar id={user.avatar} size={48} />
                  {online && <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-brand-surface bg-brand-accent" aria-label="online" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/admin/customers/${user.id}`} className="min-w-0 truncate font-display text-base font-bold text-brand-ink no-underline transition-colors group-hover:text-brand-accent">
                      {user.name ?? "Sem nome"}
                    </Link>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${plan.c}`}>{plan.t}</span>
                  </div>
                  <p className="truncate text-xs text-brand-ink-dim">
                    {flag(isoOf(user.country))} {user.country ?? "-"} · {noEmail ? <span className="text-amber-200">sem email</span> : user.email}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-brand-bg/50 px-2 py-2">
                  <p className="font-display text-base font-bold text-brand-ink">
                    {acc?.n ?? 0}
                    {acc?.live ? <span className="text-xs text-brand-accent"> · {acc.live}🟢</span> : null}
                  </p>
                  <p className="text-[10px] text-brand-ink-dim">contas MT4</p>
                </div>
                <div className="rounded-xl bg-brand-bg/50 px-2 py-2">
                  <p className="font-display text-base font-bold text-brand-ink">{paid ? usd(paid) : "-"}</p>
                  <p className="text-[10px] text-brand-ink-dim">pago no site</p>
                </div>
                <div className="rounded-xl bg-brand-bg/50 px-2 py-2">
                  <p className={`font-display text-base font-bold ${expiring ? "text-amber-200" : "text-brand-ink"}`}>{lifetime ? "∞" : nextExpiry ? fmtDate(nextExpiry) : "-"}</p>
                  <p className="text-[10px] text-brand-ink-dim">{active ? "vence" : "licença"}</p>
                </div>
              </div>

              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-brand-ink-dim">
                <span className={online ? "font-semibold text-brand-accent" : ""}>⏱ {ago(seen)}</span>
                <span>📅 desde {fmtDate(user.createdAt)}</span>
                {by && <span>🤝 indicado por {by.name?.split(" ")[0] ?? by.email}</span>}
                {refN.get(user.id) ? <span className="text-brand-accent">🎁 indicou {refN.get(user.id)}</span> : null}
              </p>

              <div className="mt-auto flex flex-wrap gap-2">
                <Link href={`/admin/customers/${user.id}`} className="flex-1 rounded-xl bg-brand-accent px-3 py-2 text-center text-xs font-bold text-brand-bg no-underline transition hover:brightness-110">
                  Abrir ficha
                </Link>
                {ph && (
                  <a href={`https://wa.me/${ph.digits}`} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-emerald-400/40 px-3 py-2 text-xs font-semibold text-emerald-300 no-underline transition hover:bg-emerald-400/10" title={ph.text}>
                    WhatsApp
                  </a>
                )}
                <Link href={`/admin/licenses?q=${encodeURIComponent(noEmail ? (user.name ?? "") : user.email)}`} className="rounded-xl border border-brand-hairline px-3 py-2 text-xs font-semibold text-brand-ink no-underline transition hover:border-brand-accent/50">
                  Licenças
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
