import { and, desc, eq, gt, ilike, inArray, isNotNull, lte, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { licenseState, swapsLeft } from "@/lib/licensing";
import {
  createManualLicenseAction,
  extendLicenseAction,
  resetAccountSwapsAction,
  saveLicenseNotesAction,
  setLicenseAccountsAction,
  setLicenseOwnerAction,
  setLicenseStatusAction,
} from "@/app/actions/admin";
import { PLACEHOLDER_EMAIL_DOMAIN, isPlaceholderEmail } from "@/lib/auth";
import { Badge, Flash, Panel, adminBtn, adminBtnDanger, adminBtnGhost, adminInput, fmtDate, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";
import { LiveSearch } from "@/components/ui/LiveSearch";
import { TrialFunnel } from "@/components/admin/TrialFunnel";

type Props = { searchParams: Promise<{ q?: string; filter?: string; msg?: string }> };

const FILTERS = [
  { value: "all", label: "Todas", icon: "🌐" },
  { value: "expiring", label: "Vencem em 7 dias", icon: "⏰" },
  { value: "expired", label: "Vencidas", icon: "⌛" },
  { value: "suspended", label: "Bloqueadas", icon: "⛔" },
  { value: "noemail", label: "Sem email", icon: "✉️" },
  { value: "lifetime", label: "Vitalícias", icon: "♾️" },
  { value: "monthly", label: "Mensais", icon: "📅" },
  { value: "trial", label: "Passes", icon: "🎫" },
] as const;
const PLAN_LABEL: Record<string, string> = { monthly: "Mensal", lifetime: "Vitalícia", trial: "Passe de teste" };
const PLAN_CLS: Record<string, string> = {
  lifetime: "bg-amber-300/15 text-amber-200",
  monthly: "bg-sky-400/15 text-sky-300",
  trial: "bg-violet-400/15 text-violet-300",
};

const STATE = {
  active: { tone: "ok", label: "Ativa" },
  expired: { tone: "warn", label: "Vencida" },
  suspended: { tone: "bad", label: "Bloqueada" },
} as const;

export default async function AdminLicenses({ searchParams }: Props) {
  const { q = "", filter = "all", msg } = await searchParams;
  const term = q.trim();
  const now = new Date();

  const search = term
    ? or(
        ilike(schema.users.email, `%${term}%`),
        ilike(schema.users.name, `%${term}%`),
        ilike(schema.licenses.key, `%${term}%`),
        ilike(schema.licenses.notes, `%${term}%`),
        inArray(
          schema.licenses.id,
          db()
            .select({ id: schema.licenseAccounts.licenseId })
            .from(schema.licenseAccounts)
            .where(ilike(schema.licenseAccounts.login, `%${term}%`))
        )
      )
    : undefined;
  const filterSql =
    filter === "expiring"
      ? and(
          eq(schema.licenses.status, "active"),
          gt(schema.licenses.expiresAt, now),
          lte(schema.licenses.expiresAt, new Date(now.getTime() + 7 * 86_400_000))
        )
      : filter === "expired"
        ? and(isNotNull(schema.licenses.expiresAt), lte(schema.licenses.expiresAt, now))
        : filter === "suspended"
          ? eq(schema.licenses.status, "suspended")
          : filter === "noemail"
            ? ilike(schema.users.email, `%@${PLACEHOLDER_EMAIL_DOMAIN}`)
            : filter === "lifetime" || filter === "monthly" || filter === "trial"
              ? eq(schema.licenses.plan, filter)
              : undefined;

  const rows = await db()
    .select({ license: schema.licenses, user: schema.users })
    .from(schema.licenses)
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(search, filterSql))
    .orderBy(desc(schema.licenses.createdAt))
    .limit(200);
  const accounts = rows.length
    ? await db()
        .select()
        .from(schema.licenseAccounts)
        .where(
          inArray(
            schema.licenseAccounts.licenseId,
            rows.map((r) => r.license.id)
          )
        )
        .orderBy(schema.licenseAccounts.id)
    : [];

  const back = `/admin/licenses?filter=${filter}${term ? `&q=${encodeURIComponent(term)}` : ""}`;
  // 2026-12-02: números de todas as licenças (sem filtro) pro topo da página
  const [allLic, allAcc] = await Promise.all([
    db().select({ status: schema.licenses.status, plan: schema.licenses.plan, expiresAt: schema.licenses.expiresAt, maxAccounts: schema.licenses.maxAccounts }).from(schema.licenses),
    db().select({ lastCheckAt: schema.licenseAccounts.lastCheckAt }).from(schema.licenseAccounts),
  ]);
  const st = (l: (typeof allLic)[number]) => licenseState(l, now);
  const week = now.getTime() + 7 * 86_400_000;
  const kpis: { label: string; value: string; tone?: string; href?: string }[] = [
    { label: "Licenças", value: String(allLic.length), href: "/admin/licenses?filter=all" },
    { label: "Ativas", value: String(allLic.filter((l) => st(l) === "active").length), tone: "text-brand-accent" },
    { label: "Vitalícias", value: String(allLic.filter((l) => l.plan === "lifetime" && st(l) === "active").length), tone: "text-amber-200", href: "/admin/licenses?filter=lifetime" },
    { label: "Mensais", value: String(allLic.filter((l) => l.plan === "monthly" && st(l) === "active").length), tone: "text-sky-300", href: "/admin/licenses?filter=monthly" },
    { label: "Passes", value: String(allLic.filter((l) => l.plan === "trial" && st(l) === "active").length), tone: "text-violet-300", href: "/admin/licenses?filter=trial" },
    { label: "Vencem em 7 dias", value: String(allLic.filter((l) => st(l) === "active" && l.expiresAt && l.expiresAt.getTime() <= week).length), tone: "text-amber-300", href: "/admin/licenses?filter=expiring" },
    { label: "Bloqueadas", value: String(allLic.filter((l) => l.status === "suspended").length), tone: "text-red-300", href: "/admin/licenses?filter=suspended" },
    {
      label: "Contas MT4 (usadas / vagas)",
      value: `${allAcc.length} / ${allLic.filter((l) => st(l) === "active").reduce((a, l) => a + l.maxAccounts, 0)}`,
    },
    { label: "Robôs dando notícia (24 h)", value: String(allAcc.filter((a) => a.lastCheckAt && now.getTime() - a.lastCheckAt.getTime() < 86_400_000).length), tone: "text-brand-accent" },
  ];

  return (
    <div>
      <AdminTop icon="licenses" eyebrow="Vendas" title="Licenças" description="Licenças do Ai X PULSE RS: contas MT4 liberadas, vencimento e último contato do robô. Bloqueie, estenda ou troque contas." />
      <Flash msg={msg} />
      <TrialFunnel />
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
        {kpis.map((k) => {
          const body = (
            <>
              <p className="text-[10px] uppercase leading-tight tracking-wide text-brand-ink-dim">{k.label}</p>
              <p className={`mt-1 font-display text-xl font-extrabold ${k.tone ?? "text-brand-ink"}`}>{k.value}</p>
            </>
          );
          return k.href ? (
            <a key={k.label} href={k.href} className="rounded-xl border border-brand-hairline bg-brand-surface px-3 py-2.5 transition hover:border-brand-accent/50">
              {body}
            </a>
          ) : (
            <div key={k.label} className="rounded-xl border border-brand-hairline bg-brand-surface px-3 py-2.5">
              {body}
            </div>
          );
        })}
      </div>

      <details className="mb-6 rounded-2xl border border-brand-hairline bg-brand-surface p-5">
        <summary className="cursor-pointer text-sm font-semibold text-brand-accent">+ Criar licença manual</summary>
        <form action={createManualLicenseAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="back" value={back} />
          <input name="email" type="email" required placeholder="Email do cliente" className={adminInput} />
          <input name="name" placeholder="Nome e sobrenome" className={adminInput} />
          <input name="country" placeholder="País" className={adminInput} />
          <select name="plan" className={adminInput} defaultValue="monthly">
            <option value="monthly">Mensal (até 2 contas)</option>
            <option value="lifetime">Vitalícia (até 5 contas)</option>
            <option value="trial">Passe de teste (1 conta, até 30 dias)</option>
          </select>
          <input name="days" type="number" min={1} defaultValue={30} placeholder="Dias (mensal ou passe)" className={adminInput} />
          <input name="logins" placeholder="Contas MT4 (separadas por vírgula)" className={adminInput} />
          <input name="notes" placeholder="Anotação (opcional)" className={`${adminInput} sm:col-span-2`} />
          <div>
            <button type="submit" className={adminBtn}>
              Criar licença
            </button>
          </div>
        </form>
      </details>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className={tileGrid(8, 4)}>
          {FILTERS.map((f) => (
            <a key={f.value} href={`/admin/licenses?filter=${f.value}`} className={tileClass(filter === f.value, "accent", true)}>
              <TileBody icon={f.icon} label={f.label} />
            </a>
          ))}
        </div>
        <LiveSearch initial={term} placeholder="Email, nome, chave ou conta MT4" className="w-full sm:w-72" />
      </div>

      <Panel title={`Licenças (${rows.length})`}>
        {rows.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma licença encontrada.</p>}
        <ul className="flex flex-col divide-y divide-brand-hairline">
          {rows.map(({ license, user }) => {
            const state = STATE[licenseState(license, now)];
            const own = accounts.filter((a) => a.licenseId === license.id);
            return (
              <li key={license.id} className="py-3">
                <div className="grid gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-brand-ink">{user.name ?? "-"}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${PLAN_CLS[license.plan] ?? "bg-brand-surface-2 text-brand-ink-dim"}`}>
                        {license.freeTrial ? "Grátis" : license.tier === "start" ? "Start" : license.tier === "pro" ? "Pro" : license.plan === "monthly" ? "VIP" : (PLAN_LABEL[license.plan] ?? license.plan)}
                      </span>
                      <Badge tone={state.tone}>{state.label}</Badge>
                      {/* 2026-12-14: Vitalícia - prazo das ferramentas Pro (3 meses incluídos, depois US$29/mês) */}
                      {license.plan === "lifetime" && license.proUntil && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${license.proUntil.getTime() > now.getTime() ? "bg-violet-300/15 text-violet-200" : "bg-amber-300/15 text-amber-200"}`}>
                          Pro {license.proUntil.getTime() > now.getTime() ? "até" : "venceu"} {license.proUntil.toLocaleDateString("pt-BR", { timeZone: "UTC" })}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-brand-ink-dim">
                      <span className="font-mono text-brand-accent">{license.key}</span>
                      <span>· {user.country ?? "-"}</span>
                      <span className="truncate">· {isPlaceholderEmail(user.email) ? <Badge tone="warn">sem email</Badge> : user.email}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {own.length === 0 && <span className="text-[11px] text-brand-ink-dim">sem conta MT4</span>}
                    {own.map((a) => {
                      const on = a.lastCheckAt && now.getTime() - a.lastCheckAt.getTime() < 86_400_000;
                      return (
                        <span
                          key={a.id}
                          title={`${a.lastEaVersion ?? "sem versão"} · ${a.lastServer ?? "-"} · ${a.lastCheckAt ? fmtDateTime(a.lastCheckAt) : "nunca"}`}
                          className="inline-flex items-center gap-1 rounded-md border border-brand-hairline bg-brand-bg/40 px-1.5 py-0.5 font-mono text-[11px] text-brand-ink"
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-brand-accent" : "bg-brand-ink-dim/40"}`} />
                          {a.login}
                        </span>
                      );
                    })}
                    <span className="text-[10px] text-brand-ink-dim">
                      {own.length}/{license.maxAccounts}
                    </span>
                  </div>
                  <p className="text-[11px] text-brand-ink-dim md:text-right">
                    {license.expiresAt ? <>vence <b className="text-brand-ink">{fmtDate(license.expiresAt)}</b></> : <b className="text-amber-200">sem vencimento</b>}
                    <br className="hidden md:block" /> <span className="md:hidden">· </span>desde {fmtDate(license.createdAt)}
                  </p>
                </div>

                <details className="group mt-2">
                  <summary className="cursor-pointer list-none text-[11px] font-semibold text-brand-accent">
                    <span className="group-open:hidden">▸ Gerenciar</span>
                    <span className="hidden group-open:inline">▾ Fechar</span>
                  </summary>
                  <div className="mt-3 flex flex-col gap-3 rounded-xl bg-brand-surface-2 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {license.plan !== "lifetime" && (
                        <form action={extendLicenseAction} className="flex gap-1">
                          <input type="hidden" name="licenseId" value={license.id} />
                          <input type="hidden" name="back" value={back} />
                          <input name="days" type="number" min={1} defaultValue={30} className={`${adminInput} w-16`} />
                          <button type="submit" className={adminBtnGhost}>
                            + dias
                          </button>
                        </form>
                      )}
                      <form action={setLicenseStatusAction}>
                        <input type="hidden" name="licenseId" value={license.id} />
                        <input type="hidden" name="back" value={back} />
                        <input type="hidden" name="status" value={license.status === "suspended" ? "active" : "suspended"} />
                        <button type="submit" className={license.status === "suspended" ? adminBtnGhost : adminBtnDanger}>
                          {license.status === "suspended" ? "Reativar" : "Bloquear"}
                        </button>
                      </form>
                      {swapsLeft(license) > 0 ? (
                        <Badge tone="muted">troca de conta disponível</Badge>
                      ) : (
                        <form action={resetAccountSwapsAction} className="flex items-center gap-2">
                          <Badge tone="warn">troca de conta já usada</Badge>
                          <input type="hidden" name="licenseId" value={license.id} />
                          <input type="hidden" name="back" value={back} />
                          <button type="submit" className="text-[11px] underline hover:text-brand-accent">
                            liberar nova troca
                          </button>
                        </form>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] text-left text-xs">
                        <thead className="text-brand-ink-dim">
                          <tr>
                            <th className="py-1 pr-3 font-medium">Conta MT4</th>
                            <th className="py-1 pr-3 font-medium">Última checagem</th>
                            <th className="py-1 pr-3 font-medium">Versão</th>
                            <th className="py-1 pr-3 font-medium">Servidor</th>
                            <th className="py-1 font-medium">IP</th>
                          </tr>
                        </thead>
                        <tbody className="text-brand-ink">
                          {own.map((a) => (
                            <tr key={a.id} className="border-t border-brand-hairline">
                              <td className="py-1.5 pr-3 font-mono">{a.login}</td>
                              <td className="py-1.5 pr-3">{fmtDateTime(a.lastCheckAt)}</td>
                              <td className="py-1.5 pr-3">{a.lastEaVersion ?? "-"}</td>
                              <td className="py-1.5 pr-3">{a.lastServer ?? "-"}</td>
                              <td className="py-1.5">{a.lastIp ?? "-"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="grid gap-2 md:grid-cols-3">
                      <form action={setLicenseAccountsAction} className="flex gap-2">
                        <input type="hidden" name="licenseId" value={license.id} />
                        <input type="hidden" name="back" value={back} />
                        <input name="logins" defaultValue={own.map((a) => a.login).join(", ")} placeholder={`Até ${license.maxAccounts} contas`} className={`${adminInput} min-w-0 flex-1 font-mono`} />
                        <button type="submit" className={adminBtnGhost}>
                          Contas
                        </button>
                      </form>
                      <form action={setLicenseOwnerAction} className="flex flex-wrap gap-2">
                        <input type="hidden" name="licenseId" value={license.id} />
                        <input type="hidden" name="back" value={back} />
                        <input name="email" type="email" required defaultValue={isPlaceholderEmail(user.email) ? "" : user.email} placeholder="Email do cliente" className={`${adminInput} min-w-0 flex-1`} />
                        <button type="submit" className={adminBtnGhost}>
                          Email
                        </button>
                        {/* 2026-12-05: boas-vindas na hora (marcado quando o cliente ainda não tinha email) */}
                        <label className="flex w-full items-center gap-2 text-[11px] text-brand-ink-dim">
                          <input type="checkbox" name="welcome" value="1" defaultChecked={isPlaceholderEmail(user.email)} className="accent-[#33d6a0]" />
                          Enviar o email de boas-vindas agora
                        </label>
                      </form>
                      <form action={saveLicenseNotesAction} className="flex gap-2">
                        <input type="hidden" name="licenseId" value={license.id} />
                        <input type="hidden" name="back" value={back} />
                        <input name="notes" defaultValue={license.notes ?? ""} placeholder="Anotação interna" className={`${adminInput} min-w-0 flex-1`} />
                        <button type="submit" className={adminBtnGhost}>
                          Nota
                        </button>
                      </form>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
