import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { licenseState } from "@/lib/licensing";
import { connLabel, connOlder, currentConnector, currentRobotVersion, getConnectorSunset, getRobotSunset, isOutdated, versionLabel } from "@/lib/robot-update";
import { setConnectorSunsetAction, setRobotSunsetAction } from "@/app/actions/robot-sunset";
import { Badge, Flash, Panel, adminBtn, adminInput, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";
import { cookies } from "next/headers";
import { SCOPE_COOKIE, parseScope } from "@/lib/admin-kpis";

type Props = { searchParams: Promise<{ msg?: string; s?: string }> };
export const dynamic = "force-dynamic";

const RECENT_MS = 7 * 86_400_000;
type Status = "ok" | "install" | "old" | "silent";
const LABEL: Record<Status, string> = { ok: "Atualizado", install: "Baixou, falta instalar", old: "Desatualizado", silent: "Robô sem dar notícia (7 dias)" };
const TONE: Record<Status, "ok" | "warn" | "bad" | "muted"> = { ok: "ok", install: "warn", old: "bad", silent: "muted" };

// ATUALIZAÇÃO DO ROBÔ (2026-12-02): quem já baixou e está rodando a versão atual, quem baixou e não instalou, quem segue
// na antiga; e o prazo das versões antigas (aviso no painel do cliente + trava na licença depois do prazo).
export default async function AdminRobotUpdates({ searchParams }: Props) {
  const { msg, s: only } = await searchParams;
  const [current, sunset, jar] = await Promise.all([currentRobotVersion(), getRobotSunset(), cookies()]);
  // 2026-12-03: filtro Contas reais / demo / tudo do topo (o mesmo do admin inteiro)
  const scope = parseScope(jar.get(SCOPE_COOKIE)?.value);
  const inScope = (server: string | null | undefined) => {
    const demo = /demo|trial|contest/i.test(server ?? "");
    return scope === "all" || (scope === "demo" ? demo : !demo);
  };
  // 2026-12-03: Ai X Signals (Connector) - mesmo prazo e trava
  const [conn, connSunset, connRows] = await Promise.all([
    currentConnector(),
    getConnectorSunset(),
    db()
      .select({ login: schema.signalSettings.login, v: schema.signalSettings.connVersion, seen: schema.signalSettings.lastSeenAt, active: schema.signalSettings.active, email: schema.users.email, server: schema.accountStats.server })
      .from(schema.signalSettings)
      .innerJoin(schema.users, eq(schema.users.id, schema.signalSettings.userId))
      .leftJoin(schema.accountStats, and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, schema.signalSettings.login))),
  ]);
  const connShown = connRows.filter((r) => inScope(r.server));
  const rows = await db()
    .select({
      login: schema.licenseAccounts.login,
      lastVersion: schema.licenseAccounts.lastEaVersion,
      lastCheck: schema.licenseAccounts.lastCheckAt,
      license: schema.licenses,
      userId: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      server: schema.accountStats.server,
    })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .leftJoin(schema.accountStats, and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, schema.licenseAccounts.login)))
    .where(eq(schema.licenseAccounts.product, PRODUCT.slug));
  const userIds = [...new Set(rows.map((r) => r.userId))];
  const downloads =
    current && userIds.length
      ? await db()
          .select({ userId: schema.robotDownloads.userId, at: schema.robotDownloads.createdAt })
          .from(schema.robotDownloads)
          .where(and(eq(schema.robotDownloads.versionId, current.id), inArray(schema.robotDownloads.userId, userIds)))
      : [];
  const dlAt = new Map<string, Date>();
  for (const d of downloads) if (d.userId && (!dlAt.has(d.userId) || d.at > dlAt.get(d.userId)!)) dlAt.set(d.userId, d.at);
  const nowMs = new Date().getTime();

  const all = rows
    .filter((r) => inScope(r.server))
    .map((r) => {
      const seen = Boolean(r.lastCheck && nowMs - r.lastCheck.getTime() < RECENT_MS && r.lastVersion);
      const outdated = isOutdated(r.lastVersion, current?.version);
      const downloaded = dlAt.has(r.userId);
      const status: Status = !seen ? "silent" : !outdated ? "ok" : downloaded ? "install" : "old";
      return { ...r, seen, downloaded, status, state: licenseState(r.license) };
    })
    .sort((a, b) => ["old", "install", "silent", "ok"].indexOf(a.status) - ["old", "install", "silent", "ok"].indexOf(b.status));
  const count = (s: Status) => all.filter((x) => x.status === s && x.state === "active").length;
  const filterS = (["ok", "install", "old", "silent"] as string[]).includes(only ?? "") ? (only as Status) : null;
  const list = filterS ? all.filter((x) => x.status === filterS) : all;
  const deadline = sunset ? new Date(sunset.deadline) : null;
  const daysLeft = deadline ? Math.ceil((deadline.getTime() - nowMs) / 86_400_000) : null;

  return (
    <div className="flex flex-col gap-5">
      <AdminTop icon="update" eyebrow="Robô e contas" scope
        title="Atualização do robô"
        description={`Versão atual que o cliente baixa: ${current?.version ?? "nenhuma"}. Aqui você vê, conta por conta, quem já está rodando a versão atual, quem baixou e não instalou e quem segue na antiga.`}
      />
      <Flash msg={msg} />
      <div className="grid gap-3 sm:grid-cols-4">
        {(["ok", "install", "old", "silent"] as Status[]).map((s) => (
          <Link
            key={s}
            href={filterS === s ? "/admin/robot-updates" : `/admin/robot-updates?s=${s}`}
            scroll={false}
            className={`rounded-xl border p-3 transition-colors ${filterS === s ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-bg/40 hover:border-brand-accent/50"}`}
          >
            <p className="text-[11px] uppercase tracking-wide text-brand-accent">{LABEL[s]}</p>
            <p className="font-display text-2xl font-bold text-brand-ink">{count(s)}</p>
            <p className="text-[11px] text-brand-ink-dim">{filterS === s ? "filtrando a tabela · toque pra tirar" : "contas com licença ativa · toque pra filtrar"}</p>
          </Link>
        ))}
      </div>

      <Panel title="Prazo das versões antigas">
        <p className="text-sm text-brand-ink">
          {deadline ? (
            <>
              Versões abaixo da <b>{sunset!.version}</b> {sunset!.enforce ? "deixam de funcionar" : "recebem o aviso"} em <b>{fmtDateTime(deadline)}</b>
              {daysLeft !== null && daysLeft > 0 ? ` (faltam ${daysLeft} dia(s))` : " (prazo vencido)"}. Trava: <b>{sunset!.enforce ? "ligada" : "desligada"}</b>.
            </>
          ) : (
            "Sem prazo: o aviso de atualização aparece no painel, mas sem data e sem trava."
          )}
        </p>
        <p className="mt-1 text-xs text-brand-ink-dim">
          No fim do prazo, os arquivos das versões antigas são apagados de Arquivos do robô e dos Downloads do cliente: fica só a versão atual pra
          baixar. Com a trava ligada, o robô abaixo da versão atual recebe &quot;licença bloqueada&quot; e para de abrir ordem (as ordens abertas
          ficam com o stop e o alvo na corretora). O cliente baixa a versão nova no painel e volta a operar na hora. O aviso no painel do cliente mostra a
          contagem dos dias.
        </p>
        <form action={setRobotSunsetAction} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-brand-ink-dim">
            Prazo a partir de agora
            <select name="hours" defaultValue="48" className={adminInput}>
              <option value="24">24 horas</option>
              <option value="48">48 horas</option>
              <option value="72">72 horas</option>
              <option value="168">7 dias (máximo)</option>
              <option value="off">Sem prazo</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-brand-ink">
            <input type="checkbox" name="enforce" defaultChecked={sunset ? sunset.enforce : true} className="h-4 w-4" />
            Travar versões antigas depois do prazo
          </label>
          <button type="submit" className={adminBtn}>
            Salvar prazo
          </button>
        </form>
      </Panel>

      <Panel title={`Ai X Signals (Connector) - versão atual ${conn?.version ?? "-"}`}>
        <p className="text-sm text-brand-ink">
          {connSunset ? (
            <>
              Connector abaixo da <b>{connSunset.version}</b> {connSunset.enforce ? "para de abrir sinais" : "recebe o aviso"} em <b>{fmtDateTime(new Date(connSunset.deadline))}</b>. Trava:{" "}
              <b>{connSunset.enforce ? "ligada" : "desligada"}</b>.
            </>
          ) : (
            "Sem prazo pro Connector."
          )}
        </p>
        <p className="mt-1 text-xs text-brand-ink-dim">
          Quem tem a sala ligada vê o aviso no painel. No fim do prazo os arquivos antigos do Connector são apagados e, com a trava, o Connector antigo
          deixa de abrir sinal novo (as ordens abertas ficam com stop e alvo na corretora).
        </p>
        <form action={setConnectorSunsetAction} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-brand-ink-dim">
            Prazo a partir de agora
            <select name="hours" defaultValue="72" className={adminInput}>
              <option value="24">24 horas</option>
              <option value="48">48 horas</option>
              <option value="72">72 horas</option>
              <option value="168">7 dias (máximo)</option>
              <option value="off">Sem prazo</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-brand-ink">
            <input type="checkbox" name="enforce" defaultChecked={connSunset ? connSunset.enforce : true} className="h-4 w-4" />
            Travar Connector antigo depois do prazo
          </label>
          <button type="submit" className={adminBtn}>
            Salvar prazo do Connector
          </button>
        </form>
        <ul className="mt-3 grid gap-1 text-sm">
          {connShown.map((r) => (
            <li key={r.login} className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs">{r.login}</span>
              <span className="text-xs text-brand-ink-dim">{r.email}</span>
              <span className="font-mono text-xs">Connector {r.v ? connLabel(r.v) : r.seen ? "3.3 ou anterior" : "-"}</span>
              <Badge tone={!r.seen ? "muted" : !r.v || connOlder(r.v, conn?.version) ? "warn" : "ok"}>{!r.seen ? "nunca conectou" : !r.v || connOlder(r.v, conn?.version) ? "desatualizado" : "em dia"}</Badge>
              {!r.active && <span className="text-xs text-brand-ink-dim">(sala desligada)</span>}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={`Contas (${list.length}${filterS ? ` · ${LABEL[filterS]}` : ""})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-brand-surface text-xs text-brand-ink-dim">
              <tr>
                <th className="py-2 pr-3 font-medium">Cliente</th>
                <th className="py-2 pr-3 font-medium">Conta</th>
                <th className="py-2 pr-3 font-medium">Versão rodando</th>
                <th className="py-2 pr-3 font-medium">Última notícia</th>
                <th className="py-2 pr-3 font-medium">Baixou a {current?.version ?? "atual"}</th>
                <th className="py-2 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.login} className="border-t border-brand-hairline">
                  <td className="py-2 pr-3">
                    <Link href={`/admin/customers/${r.userId}`} className="text-brand-ink hover:text-brand-accent">
                      {r.name || r.email}
                    </Link>
                    <p className="text-[11px] text-brand-ink-dim">licença {r.state === "active" ? "ativa" : r.state}</p>
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">{r.login}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{r.lastVersion ? versionLabel(r.lastVersion) : "-"}</td>
                  <td className="py-2 pr-3 text-xs text-brand-ink-dim">{r.lastCheck ? fmtDateTime(r.lastCheck) : "nunca"}</td>
                  <td className="py-2 pr-3 text-xs">{r.downloaded ? `sim · ${fmtDateTime(dlAt.get(r.userId))}` : "não"}</td>
                  <td className="py-2">
                    <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
