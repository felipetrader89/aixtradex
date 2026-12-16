import Link from "next/link";
import { and, desc, eq, inArray, isNotNull, ne, notLike, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAdminEmails, getAiKey, getBinanceCreds, getBinanceSettings, getSetting, getSmtpConfig } from "@/lib/config";
import { aiBudget, spentToday } from "@/lib/ai-usage";
import { brokerOfServer, getExnessSettings } from "@/lib/exness-partner";
import { applyPartnerDiscountAction, syncExnessNowAction } from "@/app/actions/settings";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, fmtDateTime } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };
type Tone = "ok" | "warn" | "bad";
type Item = { key: string; label: string; href: string; tone: Tone; line: string };

const TONE_DOT: Record<Tone, string> = { ok: "bg-brand-accent", warn: "bg-amber-400", bad: "bg-red-400" };
const TONE_LABEL: Record<Tone, string> = { ok: "OK", warn: "Pendente", bad: "Com erro" };
const BROKERS = [
  { key: "exness", label: "Exness", partner: true },
  { key: "fpmarkets", label: "FPMarkets", partner: true },
  { key: "tickmill", label: "Tickmill", partner: true },
  { key: "vantage", label: "Vantage", partner: true },
  { key: "other", label: "Outras corretoras", partner: false },
] as const;

const ago = (iso: string | undefined) => {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return null;
  return Math.round((Date.now() - t) / 60_000);
};

// 16/12 (Alesson): VISÃO GERAL das Configurações - antes o clique caía direto na Binance. Mostra o que está ok, pendente ou com erro,
// e as corretoras parceiras: clientes no IB da Exness (conferidos pela API de parceiro), contas MT4 por corretora e o desconto.
export default async function SettingsOverview({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [binCreds, binance, smtp, ai, exness, wallets, budget, today, hbMain, hbCrypto, current] = await Promise.all([
    getBinanceCreds(),
    getBinanceSettings(),
    getSmtpConfig(),
    getAiKey(),
    getExnessSettings(),
    getSetting("wallets"),
    aiBudget(),
    spentToday(),
    db().select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, "signal_engine_hb")),
    db().select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, "signal_engine_hb_crypto")),
    db().select({ version: schema.productVersions.version, at: schema.productVersions.createdAt }).from(schema.productVersions).where(and(eq(schema.productVersions.product, "pulse-rs"), eq(schema.productVersions.isCurrent, true))).orderBy(desc(schema.productVersions.createdAt)).limit(1),
  ]);

  const walletChecks = Object.values(binance.walletCheck?.results ?? {});
  const hbAge = (rows: { value: unknown }[]) => ago((rows[0]?.value as { at?: string } | undefined)?.at);
  const mainAge = hbAge(hbMain);
  const cryptoAge = hbAge(hbCrypto);
  const weekend = [0, 6].includes(new Date().getUTCDay());
  const items: Item[] = [
    {
      key: "binance",
      label: "Binance",
      href: "/admin/settings/binance",
      tone: !binCreds ? "warn" : binance.lastTest && !binance.lastTest.ok ? "bad" : "ok",
      line: !binCreds ? "Sem chave - pagamentos conferidos à mão" : binance.lastTest && !binance.lastTest.ok ? "O último teste falhou" : "Chave ligada, pagamentos automáticos",
    },
    {
      key: "wallets",
      label: "Carteiras",
      href: "/admin/settings/wallets",
      tone: walletChecks.length === 0 ? "warn" : walletChecks.every((r) => r === "ok") ? "ok" : "warn",
      line: `${Object.values(wallets ?? {}).filter((w) => w?.enabled !== false).length || "Todos os"} endereço(s) no checkout${walletChecks.some((r) => r !== "ok") ? " · confira os avisos" : ""}`,
    },
    { key: "email", label: "Email", href: "/admin/settings/email", tone: smtp.pass ? "ok" : "bad", line: smtp.pass ? `Enviando como ${smtp.user}` : "Sem senha do email - códigos de login não saem" },
    {
      key: "ai",
      label: "IA",
      href: "/admin/settings/ai",
      tone: !ai ? "warn" : budget.daily > 0 && today >= budget.daily ? "bad" : "ok",
      line: !ai ? "Sem chave da Anthropic" : `Gasto hoje $${today.toFixed(2)}${budget.daily > 0 ? ` de $${budget.daily}` : ""}`,
    },
    {
      key: "exness",
      label: "Exness parceiro",
      href: "/admin/settings/exness",
      tone: !exness.passBox ? "warn" : exness.lastTest && !exness.lastTest.ok ? "bad" : "ok",
      line: !exness.passBox ? "Sem login - não confere o IB" : exness.lastTest && !exness.lastTest.ok ? "O último teste falhou" : "Conferindo o IB na compra e na renovação",
    },
    {
      key: "robot",
      label: "Robô atual",
      href: "/admin/robot-updates",
      tone: current[0] ? "ok" : "warn",
      line: current[0] ? `${current[0].version.startsWith("v") ? "" : "v"}${current[0].version} desde ${fmtDateTime(current[0].at)}` : "Nenhuma versão marcada como atual",
    },
    {
      key: "engine",
      label: "Motor de sinais",
      href: "/admin/signals",
      tone: mainAge == null ? "warn" : mainAge <= 15 || weekend ? "ok" : "bad",
      line: mainAge == null ? "Nunca mandou sinal de vida" : `Último sinal de vida há ${mainAge < 120 ? `${mainAge} min` : `${Math.round(mainAge / 60)} h`}${weekend && mainAge > 15 ? " (fim de semana)" : ""}`,
    },
    {
      key: "engineCrypto",
      label: "Motor de cripto",
      href: "/admin/signals",
      tone: cryptoAge == null ? "warn" : cryptoAge <= 15 ? "ok" : "bad",
      line: cryptoAge == null ? "Nunca mandou sinal de vida" : `Último sinal de vida há ${cryptoAge < 120 ? `${cryptoAge} min` : `${Math.round(cryptoAge / 60)} h`}`,
    },
  ];
  const count = (t: Tone) => items.filter((i) => i.tone === t).length;

  // ===== corretoras parceiras =====
  const accounts = await db()
    .select({ server: schema.licenseAccounts.lastServer, userId: schema.licenses.userId })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenses.status, "active"), isNotNull(schema.licenseAccounts.lastServer)));
  const byBroker = new Map<string, number>();
  const exnessServerUsers = new Set<string>();
  for (const a of accounts) {
    const b = brokerOfServer(a.server) ?? "other";
    byBroker.set(b, (byBroker.get(b) ?? 0) + 1);
    if (b === "exness") exnessServerUsers.add(a.userId);
  }
  const totalAcc = accounts.length;
  const partnerAcc = BROKERS.filter((b) => b.partner).reduce((s, b) => s + (byBroker.get(b.key) ?? 0), 0);
  const maxBar = Math.max(1, ...BROKERS.map((b) => byBroker.get(b.key) ?? 0));

  const admins = new Set((await getAdminEmails()).all);
  const allPeople = await db()
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, ib: schema.users.exnessIb, accounts: schema.users.exnessAccounts, checkedAt: schema.users.exnessCheckedAt })
    .from(schema.users)
    .where(notLike(schema.users.email, "%.invalid"));
  const people = allPeople.filter((p) => !admins.has(p.email.toLowerCase()));
  const checked = people.filter((p) => p.ib === "ok" || p.ib === "no").length;
  const inIb = people.filter((p) => p.ib === "ok");
  const ids = [...new Set([...inIb.map((p) => p.id), ...exnessServerUsers])];
  const lic = ids.length
    ? await db()
        .select({ id: schema.licenses.id, userId: schema.licenses.userId, plan: schema.licenses.plan, tier: schema.licenses.tier, broker: schema.licenses.broker, freeTrial: schema.licenses.freeTrial })
        .from(schema.licenses)
        .where(and(inArray(schema.licenses.userId, ids), eq(schema.licenses.status, "active")))
        .orderBy(desc(schema.licenses.createdAt))
    : [];
  const licOf = (uid: string) => lic.find((l) => l.userId === uid && !l.freeTrial) ?? lic.find((l) => l.userId === uid);
  const discounted = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.licenses)
    .where(and(eq(schema.licenses.status, "active"), isNotNull(schema.licenses.broker), ne(schema.licenses.plan, "trial")));
  // Exness no MT4, mas a API diz que não está no seu IB = vale pedir a troca de IB
  const outside = people.filter((p) => exnessServerUsers.has(p.id) && p.ib === "no");
  const planLabel = (l: (typeof lic)[number] | undefined) =>
    !l ? "Sem licença" : l.freeTrial || l.plan === "trial" ? "Grátis" : l.plan === "lifetime" ? "Vitalícia" : l.tier === "start" ? "Start" : l.tier === "pro" ? "Pro" : "VIP";

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      {/* ===== SITUAÇÃO ===== */}
      <Panel title="Situação do portal">
        <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
            {(["ok", "warn", "bad"] as Tone[]).map((t) => (
              <div key={t} className="rounded-xl border border-brand-hairline bg-brand-surface-2 px-3 py-2.5">
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">
                  <span className={`h-2 w-2 rounded-full ${TONE_DOT[t]}`} />
                  {TONE_LABEL[t]}
                </p>
                <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-brand-ink">{count(t)}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {items.map((i) => (
              <Link key={i.key} href={i.href} className="group rounded-xl border border-brand-hairline bg-brand-surface-2 p-3 transition hover:border-brand-accent/60">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-brand-ink group-hover:text-brand-accent">{i.label}</span>
                  <Badge tone={i.tone}>{TONE_LABEL[i.tone]}</Badge>
                </span>
                <span className="mt-1.5 block text-xs leading-snug text-brand-ink-dim">{i.line}</span>
              </Link>
            ))}
          </div>
        </div>
      </Panel>

      {/* ===== CORRETORAS PARCEIRAS ===== */}
      <Panel title="Corretoras parceiras (seu IB)">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi label="No seu IB da Exness" value={String(inIb.length)} sub={exness.passBox ? `${checked} de ${people.length} cadastros conferidos` : "Ligue o Exness parceiro"} accent />
          <Kpi label="Contas MT4 em parceira" value={totalAcc ? `${Math.round((partnerAcc / totalAcc) * 100)}%` : "-"} sub={`${partnerAcc} de ${totalAcc} contas com o robô ligado`} />
          <Kpi label="Licenças com desconto" value={String(discounted[0]?.n ?? 0)} sub="corretora parceira marcada na licença" />
          <Kpi label="Exness fora do seu IB" value={String(outside.length)} sub="MT4 na Exness, mas sem o seu IB" warn={outside.length > 0} />
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">Contas MT4 por corretora (pelo servidor que o robô manda)</p>
            <ul className="flex flex-col gap-2">
              {BROKERS.map((b) => {
                const n = byBroker.get(b.key) ?? 0;
                return (
                  <li key={b.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm" title={`${b.label}: ${n} conta(s)`}>
                    <span className="truncate text-brand-ink">{b.label}</span>
                    <span className="h-3 overflow-hidden rounded bg-brand-surface-2">
                      <span className={`block h-full rounded ${b.partner ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`} style={{ width: `${(n / maxBar) * 100}%` }} />
                    </span>
                    <span className="text-right font-mono text-xs text-brand-ink">{n}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-brand-ink-dim">Verde = parceira (você ganha comissão). Cinza = outras corretoras.</p>
            <form action={syncExnessNowAction} className="mt-4">
              <button type="submit" className={exness.passBox ? adminBtnGhost : `${adminBtnGhost} opacity-60`}>
                Conferir todos na Exness agora
              </button>
              <p className="mt-1 text-xs text-brand-ink-dim">O portal já confere sozinho aos poucos e repete a cada 3 dias.</p>
            </form>
          </div>

          <div className="min-w-0">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">Clientes no seu IB da Exness</p>
            {inIb.length === 0 ? (
              <p className="rounded-xl border border-dashed border-brand-hairline p-4 text-sm text-brand-ink-dim">
                {exness.passBox ? "Ainda nenhum confirmado - a conferência roda sozinha a cada minuto." : "Ligue o Exness parceiro pra ver quem está no seu IB."}
              </p>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                    <tr>
                      <th className="px-2 pb-2">Cliente</th>
                      <th className="px-2 pb-2">Contas na Exness</th>
                      <th className="px-2 pb-2">Plano</th>
                      <th className="px-2 pb-2">Desconto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inIb.map((p) => {
                      const l = licOf(p.id);
                      return (
                        <tr key={p.id} className="border-t border-brand-hairline/60 align-top">
                          <td className="px-2 py-2">
                            <Link href={`/admin/customers?ficha=${p.id}`} className="font-semibold text-brand-ink hover:text-brand-accent">
                              {p.name ?? p.email}
                            </Link>
                            <span className="block text-xs text-brand-ink-dim">{p.email}</span>
                          </td>
                          <td className="px-2 py-2 font-mono text-xs text-brand-ink" title={p.accounts.join(", ")}>
                            {p.accounts.length ? `${p.accounts.slice(0, 4).join(", ")}${p.accounts.length > 4 ? ` +${p.accounts.length - 4}` : ""}` : "-"}
                          </td>
                          <td className="px-2 py-2 text-xs text-brand-ink">{planLabel(l)}</td>
                          <td className="px-2 py-2 text-xs">
                            {!l || l.plan === "trial" || l.freeTrial ? (
                              <span className="text-brand-ink-dim">Vale quando assinar</span>
                            ) : l.plan === "lifetime" ? (
                              <span className="text-brand-ink-dim">Vitalícia: só na compra</span>
                            ) : l.broker ? (
                              <Badge tone="ok">Aplicado</Badge>
                            ) : (
                              <form action={applyPartnerDiscountAction}>
                                <input type="hidden" name="licenseId" value={l.id} />
                                <button type="submit" className={`${adminBtn} !px-3 !py-1 text-xs`}>
                                  Aplicar 20%
                                </button>
                              </form>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {outside.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
                <p className="text-xs font-semibold text-amber-200">MT4 na Exness, mas fora do seu IB - vale pedir a troca de IB:</p>
                <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {outside.map((p) => (
                    <li key={p.id}>
                      <Link href={`/admin/customers?ficha=${p.id}`} className="text-brand-ink hover:text-brand-accent">
                        {p.name ?? p.email}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function Kpi({ label, value, sub, accent, warn }: { label: string; value: string; sub: string; accent?: boolean; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-brand-hairline bg-brand-surface-2 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{label}</p>
      <p className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${warn ? "text-amber-200" : accent ? "text-brand-accent" : "text-brand-ink"}`}>{value}</p>
      <p className="mt-0.5 text-xs text-brand-ink-dim">{sub}</p>
    </div>
  );
}
