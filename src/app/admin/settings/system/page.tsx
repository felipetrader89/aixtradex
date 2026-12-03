import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getBinanceCreds, getSmtpConfig, recentEvents } from "@/lib/config";
import { getBinanceState } from "@/lib/payments";
import { licenseServerUrl } from "@/lib/site-config";
import { PRODUCT } from "@/lib/plans";
import Link from "next/link";
import { Badge, InfoRow, Panel, fmtDateTime } from "@/components/admin/ui";
import { engineHeartbeat } from "@/lib/signals";
import { aiBudget, spentToday } from "@/lib/ai-usage";

const BACKUP_DIR = "/srv/pulse/backups";

async function latestBackup() {
  try {
    const files = await Promise.all(
      (await readdir(BACKUP_DIR)).map(async (name) => ({ name, ...(await stat(path.join(BACKUP_DIR, name))) }))
    );
    const latest = files.filter((f) => f.isFile()).sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
    return latest ? { name: latest.name, at: latest.mtime, size: latest.size, total: files.length } : null;
  } catch {
    return null;
  }
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const ACTION_LABELS: Record<string, string> = {
  "binance.key": "Chave da Binance",
  "binance.test": "Teste da Binance",
  "binance.sync": "Leitura manual da Binance",
  "binance.autopay": "Confirmação automática",
  "binance.remove": "Chave da Binance removida",
  "wallets.save": "Carteiras",
  "wallets.verify": "Conferência de carteiras",
  "email.save": "Email de envio",
  "email.test": "Email de teste",
  "admins.add": "Admin adicionado",
  "admins.remove": "Admin removido",
  "order.approve": "Pedido aprovado",
  "order.cancel": "Pedido cancelado",
  "deposit.link": "Recebimento vinculado",
  "deposit.ignore": "Recebimento ignorado",
  "license.create": "Licença criada",
  "license.status": "Licença bloqueada/reativada",
  "license.extend": "Licença estendida",
  "license.accounts": "Contas MT4 alteradas",
  "license.owner": "Dono da licença trocado",
  "files.upload": "Versão do robô enviada",
  "files.current": "Versão atual do robô",
  "files.delete": "Versão do robô apagada",
  // 2026-12-03: as ações que entraram depois
  "order.expire": "Pedidos vencidos cancelados",
  "order.deleted": "Pedido de teste apagado",
  "founder.save": "Oferta de lançamento",
  "founder.quick": "Oferta: prorrogada/encerrada",
  "chain.tronKey": "Chave do TronGrid",
  "ui.menu": "Aparência (menus)",
  "ai.key": "Chave da IA",
  "ai.remove": "Chave da IA removida",
  "ai.test": "Teste da IA",
  "ai.limit": "IA: limite do Assistente",
  "ai.scanLimit": "IA: limite de leituras",
  "ai.bias": "IA: intervalo do trader sênior",
  "ai.biasNews": "IA: notícias do trader sênior",
  "ai.review": "IA: Comentarista",
  "ai.reviewEvery": "IA: intervalo do Comentarista",
  "ai.budget": "IA: limite de gasto",
  "robot.admin": "Robô: padrões e permissões",
  "robot.settings": "Robô: configuração de conta",
  "robot.command": "Robô: comando pelo painel",
  "robot.intel": "Robô: Ai X Intelligence",
  "robot.plan": "Robô: Assistente IA",
  "robot.scan": "Robô: leitura de velas",
  "robot.purge": "Robô: limpeza de versões",
  "robot.sunset": "Robô: prazo de atualização",
  "robot.defaultStrategy": "Robô: estratégia padrão",
  "robot.defaultStrategy.applyAll": "Robô: estratégia padrão em todas as contas",
  "connector.sunset": "Connector: prazo de atualização",
  "signals.publish": "Sinal publicado",
  "signals.update": "Sinal fechado/cancelado",
  "signals.defaults": "Ai X Signals: padrões",
  "signals.defaults.applyAll": "Ai X Signals: padrões em todas as contas",
};

// filtro do histórico por assunto (?f=)
const GROUPS: { key: string; label: string; match: (a: string) => boolean }[] = [
  { key: "all", label: "Tudo", match: () => true },
  { key: "sales", label: "Vendas e pagamentos", match: (a) => /^(order|deposit|binance|wallets|chain|founder)\./.test(a) },
  { key: "licenses", label: "Licenças e arquivos", match: (a) => /^(license|files)\./.test(a) },
  { key: "robot", label: "Robô", match: (a) => /^robot\./.test(a) },
  { key: "signals", label: "Sinais e Connector", match: (a) => /^(signals|connector)\./.test(a) },
  { key: "ai", label: "IA", match: (a) => /^ai\./.test(a) },
  { key: "config", label: "Configurações e admins", match: (a) => /^(email|admins|ui)\./.test(a) },
];

type Props = { searchParams: Promise<{ f?: string }> };
export const dynamic = "force-dynamic";

export default async function SystemSettings({ searchParams }: Props) {
  const { f = "all" } = await searchParams;
  const group = GROUPS.find((g) => g.key === f) ?? GROUPS[0];
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 86_400_000);
  const [backup, creds, smtp, state, allEvents, [checks], [dbSize], hb, [live], budget, aiToday] = await Promise.all([
    latestBackup(),
    getBinanceCreds(),
    getSmtpConfig(),
    getBinanceState(),
    recentEvents(300),
    db()
      .select({ n: count() })
      .from(schema.licenseAccounts)
      .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), gte(schema.licenseAccounts.lastCheckAt, dayAgo))),
    db().execute<{ size: string }>(sql`select pg_size_pretty(pg_database_size(current_database())) as size`),
    engineHeartbeat(),
    db().execute<{ robots: number; conn: number; snap: string | null }>(sql`
      select (select count(*) from account_stats where reported_at > now() - interval '15 minutes')::int robots,
             (select count(*) from signal_settings where last_seen_at > now() - interval '2 minutes')::int conn,
             (select max(updated_at)::text from market_snapshots) snap`),
    aiBudget(),
    spentToday(true),
  ]);
  const events = allEvents.filter((e) => group.match(e.action)).slice(0, 80);
  const release = path.basename(process.cwd());
  const backupOld = !backup || now.getTime() - backup.at.getTime() > 36 * 3_600_000;
  const hbMin = hb ? Math.round((now.getTime() - new Date(hb.at).getTime()) / 60000) : null;
  const snapMin = live?.snap ? Math.round((now.getTime() - new Date(live.snap).getTime()) / 60000) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Panel title="Saúde do portal">
          <InfoRow label="Site">
            <Badge tone="ok">No ar</Badge> <span className="ml-1 font-mono text-xs text-brand-ink-dim">{release}</span>
          </InfoRow>
          <InfoRow label="Servidor de licença">
            <span className="font-mono text-xs">{licenseServerUrl}</span>
          </InfoRow>
          <InfoRow label="Robôs que consultaram (24h)">{checks.n} conta(s) MT4</InfoRow>
          <InfoRow label="Leitura da Binance">
            {!creds ? (
              <Badge tone="muted">Sem chave</Badge>
            ) : state?.ok ? (
              <Badge tone="ok">OK · {fmtDateTime(new Date(state.lastRunAt))}</Badge>
            ) : (
              <Badge tone="bad">Erro</Badge>
            )}
          </InfoRow>
          <InfoRow label="Email de envio">{smtp.pass ? <Badge tone="ok">{smtp.user}</Badge> : <Badge tone="bad">Sem senha</Badge>}</InfoRow>
          <InfoRow label="Chave de criptografia das configurações">
            {process.env.SETTINGS_KEY ? <Badge tone="ok">Própria</Badge> : <Badge tone="warn">Derivada da chave de licença</Badge>}
          </InfoRow>
        </Panel>

        <Panel title="Robôs, sinais e IA agora">
          <InfoRow label="Robôs mandando dados (15 min)">
            <Badge tone={live?.robots ? "ok" : "warn"}>{live?.robots ?? 0} conta(s)</Badge>
          </InfoRow>
          <InfoRow label="Resumo de mercado dos robôs">
            <Badge tone={snapMin != null && snapMin <= 45 ? "ok" : "warn"}>{snapMin == null ? "nunca" : snapMin < 1 ? "agora" : `há ${snapMin} min`}</Badge>
          </InfoRow>
          <InfoRow label="Motor de sinais (MT4 da demo FP)">
            <Badge tone={hbMin != null && hbMin <= 20 ? "ok" : "bad"}>
              {hbMin == null ? "nunca deu sinal" : `${hbMin <= 20 ? "ligado" : "parado"} · há ${hbMin} min${hb ? ` · v${hb.version}` : ""}`}
            </Badge>
          </InfoRow>
          <InfoRow label="Connector conectado agora">
            <Badge tone={live?.conn ? "ok" : "muted"}>{live?.conn ?? 0} conta(s)</Badge>
          </InfoRow>
          <InfoRow label="Gasto da IA hoje">
            <Badge tone={budget.daily > 0 && aiToday >= budget.daily ? "bad" : budget.daily > 0 && (aiToday / budget.daily) * 100 >= budget.alertPct ? "warn" : "ok"}>
              ${aiToday.toFixed(2)}
              {budget.daily > 0 ? ` de $${budget.daily.toFixed(2)}` : " (sem limite)"}
            </Badge>
          </InfoRow>
        </Panel>

        <Panel title="Banco de dados e backup">
          <InfoRow label="Tamanho do banco">{dbSize?.size ?? "-"}</InfoRow>
          <InfoRow label="Último backup">
            {backup ? (
              <Badge tone={backupOld ? "warn" : "ok"}>{fmtDateTime(backup.at)}</Badge>
            ) : (
              <Badge tone="bad">Não encontrado</Badge>
            )}
          </InfoRow>
          {backup && (
            <>
              <InfoRow label="Arquivo">
                <span className="font-mono text-xs">
                  {backup.name} · {mb(backup.size)}
                </span>
              </InfoRow>
              <InfoRow label="Backups guardados">{backup.total} (últimos 14 dias)</InfoRow>
            </>
          )}
          <p className="mt-3 text-xs text-brand-ink-dim">
            O backup roda sozinho todo dia às 02:15 (horário de Brasília) e fica no próprio servidor.
          </p>
        </Panel>
      </div>

      <Panel title={`Histórico de alterações · ${group.label}`}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <Link
              key={g.key}
              href={g.key === "all" ? "/admin/settings/system" : `/admin/settings/system?f=${g.key}`}
              scroll={false}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${g.key === group.key ? "border-brand-accent bg-brand-accent/15 text-brand-accent" : "border-brand-hairline text-brand-ink-dim hover:text-brand-ink"}`}
            >
              {g.label}
            </Link>
          ))}
        </div>
        {events.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nada registrado ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-brand-ink-dim">
                <tr>
                  <th className="py-2 pr-4 font-medium">Quando</th>
                  <th className="py-2 pr-4 font-medium">Quem</th>
                  <th className="py-2 pr-4 font-medium">O quê</th>
                  <th className="py-2 font-medium">Detalhe</th>
                </tr>
              </thead>
              <tbody className="text-brand-ink">
                {events.map((e) => (
                  <tr key={e.id} className="border-t border-brand-hairline align-top">
                    <td className="whitespace-nowrap py-2 pr-4">{fmtDateTime(e.createdAt)}</td>
                    <td className="py-2 pr-4">{e.actor}</td>
                    <td className="whitespace-nowrap py-2 pr-4">{ACTION_LABELS[e.action] ?? e.action}</td>
                    <td className="break-all py-2 text-brand-ink-dim">{e.detail ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
