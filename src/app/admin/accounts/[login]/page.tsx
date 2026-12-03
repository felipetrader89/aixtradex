import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { liveState, statsFor } from "@/lib/account-stats";
import { PRODUCT } from "@/lib/plans";
import { getRobotConfig } from "@/lib/robot-settings";
import { SYMBOL_LABEL } from "@/lib/robot-options";
import { bankText, slotBankMatch } from "@/lib/strategy-bank";
import { IntelPanel } from "@/components/intel/IntelPanel";
import { pairSummary } from "@/components/intel/strategy-text";
import { Badge, InfoRow, Panel, adminBtn, adminBtnGhost, fmtDateTime } from "@/components/admin/ui";
import { AdminTop } from "@/components/admin/AdminTop";

type Props = { params: Promise<{ login: string }> };

const money = (v: string | number, cur?: string | null) =>
  `${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${cur ? ` ${cur}` : ""}`;

// Detalhe de uma conta MT4: quem é, como está, os parâmetros em uso e a Ai X Intelligence (resultados, leitura, sugestões).
export default async function AdminAccountDetail({ params }: Props) {
  await requireAdmin();
  const { login } = await params;
  const [row] = await db()
    .select({ account: schema.licenseAccounts, license: schema.licenses, user: schema.users })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login)));
  if (!row) notFound();
  const [stats, config, [sig]] = await Promise.all([
    statsFor(PRODUCT.slug, [login]),
    getRobotConfig(PRODUCT.slug, login),
    db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login)),
  ]);
  const s = stats.get(login);
  const state = liveState(s);
  const STATE = { running: ["operando", "ok"], autotradingOff: ["AutoTrading desligado", "warn"], inactive: ["sem sinal", "bad"], waiting: ["sem dados ainda", "muted"] } as const;
  // 2026-12-03: as 3 estratégias da conta (antes só aparecia a 1) com a estratégia do banco reconhecida
  const slots = [
    { k: "1", name: "Estratégia 1", symbols: config.symbols, pairs: config.pairs },
    ...(["2", "3"] as const).filter((k) => config.slots?.[k]).map((k) => ({ k, name: config.slots![k]!.name || `Estratégia ${k}`, symbols: config.slots![k]!.symbols, pairs: config.slots![k]!.pairs })),
  ];
  const tone = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-300" : "text-brand-ink-dim");
  const sigOn = sig?.lastSeenAt && new Date().getTime() - sig.lastSeenAt.getTime() < 120_000;

  return (
    <div className="flex flex-col gap-5">
      <AdminTop icon="accounts" eyebrow="Robô e contas" title={`Conta ${login}`} description={`${row.user.name ?? row.user.email} · licença ${row.license.key}`}>
        <div className="flex flex-wrap gap-2">
          <Link href={`/pt/account/accounts/${login}`} className={adminBtn}>
            Editar configuração do robô
          </Link>
          <Link href={`/admin/trades?l=${login}`} className={adminBtnGhost}>
            Operações desta conta
          </Link>
          <Link href={`/admin/customers/${row.user.id}`} className={adminBtnGhost}>
            Ficha do cliente
          </Link>
          <Link href="/admin/accounts" className={adminBtnGhost}>
            ← Contas MT4
          </Link>
        </div>
      </AdminTop>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Conta">
          <InfoRow label="Situação">
            <Badge tone={STATE[state][1]}>{STATE[state][0]}</Badge>
          </InfoRow>
          <InfoRow label="Cliente">{row.user.email}</InfoRow>
          <InfoRow label="Corretora">{s ? `${s.company ?? "-"} · ${s.server ?? ""}` : (row.account.lastServer ?? "-")}</InfoRow>
          <InfoRow label="Saldo / capital">{s ? `${money(s.balance, s.currency)} / ${money(s.equity, s.currency)}` : "-"}</InfoRow>
          <InfoRow label="Robô">{s?.eaVersion ?? row.account.lastEaVersion ?? "-"}</InfoRow>
          <InfoRow label="Último sinal">{fmtDateTime(s?.reportedAt ?? row.account.lastCheckAt)}</InfoRow>
          {s && (
            <InfoRow label="Resultado hoje / semana / mês">
              <span className="font-mono text-xs">
                <span className={tone(Number(s.resultToday))}>{money(s.resultToday)}</span> / <span className={tone(Number(s.resultWeek))}>{money(s.resultWeek)}</span> /{" "}
                <span className={tone(Number(s.resultMonth))}>{money(s.resultMonth)}</span> {s.currency}
              </span>
            </InfoRow>
          )}
          {s && (
            <InfoRow label="Abertas agora">
              {s.openOrders} posição(ões) · {s.pendingOrders} pendente(s) · flutuante <span className={tone(Number(s.floating))}>{money(s.floating, s.currency)}</span>
            </InfoRow>
          )}
          <InfoRow label="Ai X Signals (Connector)">
            {sig ? (
              <span className="text-xs">
                <Badge tone={sig.active ? (sigOn ? "ok" : "warn") : "muted"}>{sig.active ? (sigOn ? "ligado e conectado" : "ligado, sem conexão agora") : "desligado"}</Badge>{" "}
                {sig.connVersion ? `Connector ${sig.connVersion}` : ""} · {sig.mode} · risco {Number(sig.riskPct) || `lote ${sig.fixedLot}`}
                {Number(sig.riskPct) ? "%" : ""}
              </span>
            ) : (
              "não configurado"
            )}
          </InfoRow>
        </Panel>
        <Panel title="Configuração da conta">
          <InfoRow label="Pares ligados">{config.symbols.map((x) => SYMBOL_LABEL[x] ?? x).join(", ")}</InfoRow>
          <InfoRow label="Operações simultâneas">{config.maxPositions}</InfoRow>
          <InfoRow label="Rebaixamento máximo">{config.ddPct ? `${config.ddPct}%` : "desligado"}</InfoRow>
          <InfoRow label="Meta / perda do dia">{`${config.dailyGoalPct || "-"}% / ${config.dailyLossPct || "-"}%`}</InfoRow>
          <InfoRow label="Horário">{`${config.startHour}h às ${config.endHour}h`}</InfoRow>
          <InfoRow label="Notícias">{config.newsFilter ? `pausa ${config.newsBefore} min antes / ${config.newsAfter} depois` : "desligado"}</InfoRow>
          <InfoRow label="Salvo por">{config.updatedAt ? `${config.admin ? "admin" : "cliente"} em ${fmtDateTime(config.updatedAt)}` : "padrões (nunca salvo)"}</InfoRow>
        </Panel>
      </div>

      {slots.map((sl) => {
        const bank = sl.symbols.length ? slotBankMatch(sl.symbols, sl.pairs) : null;
        return (
          <Panel key={sl.k} title={`${sl.name}${sl.k !== "1" ? ` (lugar ${sl.k})` : ""} · ${sl.symbols.length ? `${sl.symbols.length} par(es)` : "removida (sem pares)"}${bank ? ` · ${bankText(bank.name, "pt")}` : ""}`}>
            {sl.symbols.length === 0 ? (
              <p className="text-sm text-brand-ink-dim">O robô não abre nada nesta estratégia.</p>
            ) : (
              <div className="grid gap-5 lg:grid-cols-2">
                {sl.symbols.map((sym) => (
                  <div key={sym} className="rounded-xl bg-brand-surface-2/40 p-4">
                    <p className="mb-2 text-sm font-bold text-brand-ink">{SYMBOL_LABEL[sym] ?? sym}</p>
                    {sl.pairs[sym] &&
                      pairSummary(sl.pairs[sym]).map(([k, v]) => (
                        <InfoRow key={k} label={k}>
                          <span className="text-xs">{v}</span>
                        </InfoRow>
                      ))}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        );
      })}

      <IntelPanel login={login} locale="pt" policy={null} />
    </div>
  );
}
