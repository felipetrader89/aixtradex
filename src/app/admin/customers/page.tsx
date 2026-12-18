import Link from "next/link";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PLACEHOLDER_EMAIL_DOMAIN, isPlaceholderEmail } from "@/lib/auth";
import { licenseState } from "@/lib/licensing";
import { displayPhone } from "@/lib/phone";
import { isoOf } from "@/lib/home-public";
import { Flash, fmtDate, usd } from "@/components/admin/ui";
import { FichaModal } from "@/components/admin/customer/FichaModal";
import { agoText, customerFicha } from "@/components/admin/customer/customerFicha";
import { AdminTop } from "@/components/admin/AdminTop";
import { RobotAvatar } from "@/components/brand/RobotAvatar";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { LiveSearch } from "@/components/ui/LiveSearch";
import { Flag } from "@/components/ui/Flag";

type Props = { searchParams: Promise<{ q?: string; filter?: string; sort?: string; ficha?: string; tab?: string; msg?: string; err?: string }> };

const FILTERS = [
  { value: "all", label: "Todos", icon: "🌐" },
  { value: "online", label: "Online agora", icon: "🟢" },
  { value: "active", label: "Com licença ativa", icon: "✅" },
  { value: "lifetime", label: "Vitalícia", icon: "♾️" },
  { value: "monthly", label: "Mensal", icon: "📅" },
  { value: "expiring", label: "Vence em 7 dias", icon: "⏰" },
  { value: "pending", label: "Sem licença ativa", icon: "⏳" },
  { value: "nomt4", label: "Sem conta MT4", icon: "🖥️" },
  { value: "away", label: "Sumidos 3+ dias", icon: "💤" },
  { value: "never", label: "Nunca entraram", icon: "🚪" },
  { value: "ib", label: "No seu IB Exness", icon: "🤝" },
  { value: "noemail", label: "Sem email", icon: "✉️" },
] as const;
const SORTS = [
  { value: "recent", label: "Mais novos", icon: "🆕" },
  { value: "seen", label: "Último acesso", icon: "👀" },
  { value: "paid", label: "Quem mais pagou", icon: "💰" },
  { value: "name", label: "Nome", icon: "🔤" },
] as const;
export const dynamic = "force-dynamic";

// CLIENTES (refeito em 2026-12-05, pedido do Alesson: "simples demais, linha de link esquisita no nome"): cartões com avatar,
// bandeira, plano, online agora, contas operando, pago, indicação e botões claros (ficha, WhatsApp, licenças).
export default async function AdminCustomers({ searchParams }: Props) {
  const { q = "", filter = "all", sort = "recent", ficha, tab, msg, err } = await searchParams;
  const term = q.trim();
  const search = term
    ? or(ilike(schema.users.email, `%${term}%`), ilike(schema.users.name, `%${term}%`), ilike(schema.users.country, `%${term}%`), ilike(schema.users.phone, `%${term.replace(/\D/g, "") || term}%`), ilike(schema.users.tgUsername, `%${term.replace(/^@/, "")}%`))
    : undefined;
  const noEmail = filter === "noemail" ? ilike(schema.users.email, `%@${PLACEHOLDER_EMAIL_DOMAIN}`) : undefined;

  const users = await db().select().from(schema.users).where(and(search, noEmail)).orderBy(desc(schema.users.createdAt)).limit(400);
  const ids = users.map((u) => u.id);
  const inIds = ids.length ? sql.join(ids.map((x) => sql`${x}`), sql`, `) : sql`null`;
  const [licenses, orders, accts] = ids.length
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
      ])
    : [[], [], []];
  const acctOf = new Map(accts.map((r) => [r.user_id, r]));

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
                  : f === "away" ? Boolean(r.seen && now.getTime() - r.seen.getTime() >= 3 * 86_400_000)
                    : f === "never" ? !r.seen
                      : f === "ib" ? r.user.exnessIb === "ok"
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
  // 16/12: ficha numa janela (?ficha=<id>) - fechar volta pra mesma lista (filtro, ordem e busca)
  const listHref = qs(filter);
  const fichaOf = (id: string) => `${listHref}&ficha=${id}`;
  const open = ficha && /^[0-9a-f-]{36}$/.test(ficha) ? await customerFicha(ficha, fichaOf(ficha)) : null;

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
        <LiveSearch initial={term} placeholder="Nome, email, país ou telefone" className="flex-1" />
        {/* 2026-12-05: grade de quadrados (antes a fileira rolava de lado no celular) */}
        <div className={tileGrid(5, 3)}>
          {FILTERS.map((f) => (
            <Link key={f.value} href={qs(f.value)} className={tileClass(filter === f.value, "accent", true)}>
              <TileBody icon={f.icon} label={f.label} sub={f.value !== "noemail" ? all.filter((r) => match(r, f.value)).length : undefined} />
            </Link>
          ))}
        </div>
        <p className="-mb-1 text-[11px] font-semibold uppercase tracking-wider text-brand-ink-dim">Ordenar</p>
        <div className={tileGrid(4, 4)}>
          {SORTS.map((x) => (
            <Link key={x.value} href={qs(filter, x.value)} className={tileClass(sort === x.value, "sky", true)}>
              <TileBody icon={x.icon} label={x.label} />
            </Link>
          ))}
        </div>
      </div>

      <p className="mb-3 text-xs text-brand-ink-dim">{rows.length} cliente(s) · toque no título da coluna pra ordenar</p>
      {/* 16/12 (Alesson): tabela no lugar dos cartões grandes; a ficha abre numa janela com abas */}
      <div className="overflow-x-auto rounded-2xl border border-brand-hairline bg-brand-surface/70">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="whitespace-nowrap text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
            <tr className="border-b border-brand-hairline">
              <th className="px-3 py-2.5">Cliente</th>
              <th className="px-3 py-2.5">País</th>
              <th className="px-3 py-2.5">Plano</th>
              <th className="px-3 py-2.5 text-right">Contas</th>
              <th className="px-3 py-2.5 text-right">Pago</th>
              <th className="px-3 py-2.5">Vence</th>
              <th className="px-3 py-2.5">Acesso</th>
              <th className="px-3 py-2.5">IB</th>
              <th className="px-3 py-2.5" data-nosort>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ user, total, lifetime, monthly, trial, nextExpiry, paid, online, seen, acc, expiring }) => {
              const ph = displayPhone(user.phone);
              const noEmail = isPlaceholderEmail(user.email);
              const plan = lifetime ? { t: "Vitalícia", c: "bg-brand-accent text-brand-bg" } : monthly ? { t: "Mensal", c: "bg-sky-400/20 text-sky-200" } : trial ? { t: "Grátis", c: "bg-violet-400/20 text-violet-200" } : total ? { t: "Vencida", c: "bg-red-500/15 text-red-300" } : { t: "Sem licença", c: "bg-brand-surface-2 text-brand-ink-dim" };
              const away = seen ? Math.floor((now.getTime() - seen.getTime()) / 86_400_000) : null;
              return (
                <tr key={user.id} className={`border-t border-brand-hairline/60 transition-colors hover:bg-brand-accent/5 ${ficha === user.id ? "bg-brand-accent/10" : ""}`}>
                  <td className="px-3 py-2" data-sort={user.name ?? user.email}>
                    <Link href={fichaOf(user.id)} scroll={false} className="flex min-w-0 items-center gap-2.5 no-underline">
                      <span className="relative shrink-0">
                        <RobotAvatar id={user.avatar} size={32} />
                        {online && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-brand-surface bg-brand-accent" aria-label="online" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-brand-ink hover:text-brand-accent">{user.name ?? "Sem nome"}</span>
                        <span className="block max-w-[13rem] truncate text-[11px] text-brand-ink-dim">{noEmail ? "sem email" : user.email}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-xs text-brand-ink" data-sort={user.country ?? ""} title={user.country ?? ""}>
                    <span className="flex max-w-[7.5rem] items-center gap-1.5">
                      <Flag code={isoOf(user.country)} className="!h-3 !w-4 shrink-0" /> <span className="truncate">{user.country ?? "-"}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${plan.c}`}>{plan.t}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-xs text-brand-ink" data-sort={String(acc?.n ?? 0)}>
                    {acc?.n ?? 0}
                    {acc?.live ? <span className="text-brand-accent"> · {acc.live} on</span> : null}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-xs text-brand-ink" data-sort={String(paid)}>
                    {paid ? usd(paid) : "-"}
                  </td>
                  <td className={`px-3 py-2 text-xs ${expiring ? "text-amber-200" : "text-brand-ink"}`} data-sort={lifetime ? "9999999999999" : String(nextExpiry?.getTime() ?? 0)}>
                    {lifetime ? "∞" : nextExpiry ? fmtDate(nextExpiry) : "-"}
                  </td>
                  <td className={`px-3 py-2 text-xs ${online ? "font-semibold text-brand-accent" : away == null ? "text-red-300" : away >= 3 ? "text-amber-200" : "text-brand-ink"}`} data-sort={String(seen?.getTime() ?? 0)}>
                    {agoText(seen)}
                  </td>
                  <td className="px-3 py-2 text-xs" data-sort={user.exnessIb ?? ""}>
                    {user.exnessIb === "ok" ? <span className="font-semibold text-brand-accent">✓ seu IB</span> : user.exnessIb === "no" ? <span className="text-brand-ink-dim">fora</span> : <span className="text-brand-ink-dim/60">-</span>}
                  </td>
                  <td className="px-3 py-2">
                    <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {ph && (
                        <a href={`https://wa.me/${ph.digits}`} target="_blank" rel="noopener noreferrer" title={`WhatsApp ${ph.text}`} aria-label={`WhatsApp ${ph.text}`} className="rounded-lg border border-emerald-400/40 px-2 py-1 text-[11px] font-bold text-emerald-300 no-underline hover:bg-emerald-400/10">
                          WA
                        </a>
                      )}
                      {user.tgUsername && (
                        <a href={`https://t.me/${user.tgUsername}`} target="_blank" rel="noopener noreferrer" title={`Telegram @${user.tgUsername}`} aria-label={`Telegram @${user.tgUsername}`} className="rounded-lg border border-sky-400/40 px-2 py-1 text-[11px] font-bold text-sky-300 no-underline hover:bg-sky-400/10">
                          TG
                        </a>
                      )}
                      <Link href={fichaOf(user.id)} scroll={false} className="rounded-lg bg-brand-accent px-2.5 py-1 text-[11px] font-bold text-brand-bg no-underline hover:brightness-110">
                        Ver ficha
                      </Link>
                    </span>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-sm text-brand-ink-dim">
                  Nenhum cliente neste filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {open && (
        <FichaModal
          title={open.title}
          subtitle={open.subtitle}
          head={open.head}
          tabs={open.tabs}
          panels={open.panels}
          initialTab={tab}
          closeHref={listHref}
          flash={msg || err ? <div className="mb-4"><Flash msg={msg} err={err} tight /></div> : null}
        />
      )}
    </div>
  );
}
