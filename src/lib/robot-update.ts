import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";

// AVISO DE ATUALIZAÇÃO DO ROBÔ (2026-12-01, ideia do Alesson): quando sai versão nova, o painel do cliente mostra um aviso
// que só some quando a atualização foi feita de verdade:
//   • "update"  → alguma conta dele está rodando uma versão mais velha e ele ainda não baixou a nova;
//   • "install" → já baixou, mas alguma conta continua na versão velha (falta trocar no MT4);
//   • "first"   → nenhuma conta rodando o robô ainda e ele não baixou a versão atual (cliente novo / robô antigo sem relatório);
//   • null      → tudo em dia (contas na versão atual, ou baixou e ainda não ligou nenhuma conta).
// A versão de cada conta vem do próprio robô (account_stats.ea_version, a cada 5 min). Só contam contas vistas nos últimos 7 dias.

export type RobotUpdate = {
  kind: "update" | "install" | "first";
  deadline: string | null; // prazo das versões antigas (null = sem prazo)
  versionId: number;
  version: string;
  notes: string | null;
  outdated: { login: string; version: string }[];
};

const RECENT_MS = 7 * 24 * 3600_000;

// "PULSE RS v7.9.3 " → [7, 9, 3]
function parts(raw: string | null | undefined): number[] | null {
  const m = raw?.match(/v(\d+(?:\.\d+)*)/i);
  return m ? m[1].split(".").map(Number) : null;
}
function older(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}
export const versionLabel = (raw: string | null | undefined) => {
  const p = parts(raw);
  return p ? `v${p.join(".")}` : "?";
};

export async function robotUpdateFor(
  userId: string,
  locale: string,
  rows: { account: { login: string }; stats?: { eaVersion: string | null; reportedAt: Date } | null }[]
): Promise<RobotUpdate | null> {
  const [current] = await db()
    .select()
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, PRODUCT.slug), eq(schema.productVersions.isCurrent, true)))
    .orderBy(desc(schema.productVersions.createdAt))
    .limit(1);
  const target = parts(current?.version);
  if (!current || !target) return null;

  const now = Date.now();
  const running = rows.filter((r) => r.stats?.eaVersion && now - r.stats.reportedAt.getTime() < RECENT_MS && parts(r.stats.eaVersion));
  const outdated = running
    .filter((r) => older(parts(r.stats!.eaVersion)!, target))
    .map((r) => ({ login: r.account.login, version: versionLabel(r.stats!.eaVersion) }));

  const [dl] = await db()
    .select({ id: schema.robotDownloads.id })
    .from(schema.robotDownloads)
    .where(and(eq(schema.robotDownloads.userId, userId), eq(schema.robotDownloads.versionId, current.id)))
    .limit(1);
  const downloaded = Boolean(dl);

  let kind: RobotUpdate["kind"] | null = null;
  if (outdated.length) kind = downloaded ? "install" : "update";
  else if (!running.length && !downloaded) kind = "first";
  if (!kind) return null;

  const lang = (["pt", "en", "es"].includes(locale) ? locale : "en") as "pt" | "en" | "es";
  const sunset = await getRobotSunset();
  return { kind, deadline: sunset?.deadline ?? null, versionId: current.id, version: current.version, notes: current.notesI18n?.[lang] ?? current.notes, outdated };
}

// Registro do download (rota /api/download/[id]). Falha aqui nunca impede o download.
export async function logRobotDownload(userId: string, versionId: number, lang: string | null) {
  // 2026-12-05: o primeiro download de cada versão por cliente vira aviso no sininho do admin
  const [before] = await db()
    .select({ id: schema.robotDownloads.id })
    .from(schema.robotDownloads)
    .where(and(eq(schema.robotDownloads.userId, userId), eq(schema.robotDownloads.versionId, versionId)))
    .limit(1)
    .catch(() => [undefined]);
  await db()
    .insert(schema.robotDownloads)
    .values({ userId, versionId, lang: lang?.slice(0, 5) || null })
    .catch(() => {});
  if (before) return;
  try {
    const [v] = await db().select({ product: schema.productVersions.product, version: schema.productVersions.version }).from(schema.productVersions).where(eq(schema.productVersions.id, versionId));
    const [u] = await db().select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId));
    const { recordActivity } = await import("@/lib/activity");
    await recordActivity("download", { id: userId, email: u?.email }, `${v?.product === "pulse-connector" ? "Ai X Connector" : "robô"} v${v?.version ?? "?"}${lang ? ` (${lang.toUpperCase()})` : ""}`);
  } catch {}
}

// ---------------------------------------------------------------- PRAZO DAS VERSÕES ANTIGAS (2026-12-02, ideia do Alesson)
// O admin define até quando a versão antiga funciona. O aviso do painel mostra "deixa de funcionar em X dias" e, se a trava
// estiver ligada, depois do prazo a checagem de licença responde SUSPENDED pra robô abaixo da versão atual (o robô para e
// mostra a mensagem; o cliente baixa a versão nova e volta na hora). settings.robot_sunset = { deadline, enforce, version }.
export type RobotSunset = { deadline: string; enforce: boolean; version: string };

// 2026-12-03 (Alesson): o mesmo prazo vale pro Ai X Signals (Connector) - chave settings.connector_sunset.
type SunsetKey = "robot_sunset" | "connector_sunset";
async function getSunset(key: SunsetKey): Promise<RobotSunset | null> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, key));
  const v = row?.value as RobotSunset | undefined;
  return v?.deadline ? v : null;
}
async function setSunset(key: SunsetKey, value: RobotSunset | null) {
  if (!value) {
    await db().delete(schema.settings).where(eq(schema.settings.key, key));
    return;
  }
  await db()
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}
export const getRobotSunset = () => getSunset("robot_sunset");
export const setRobotSunset = (v: RobotSunset | null) => setSunset("robot_sunset", v);
export const getConnectorSunset = () => getSunset("connector_sunset");
export const setConnectorSunset = (v: RobotSunset | null) => setSunset("connector_sunset", v);

// Versão atual publicada (a que o cliente baixa).
export async function currentRobotVersion() {
  const [current] = await db()
    .select()
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, PRODUCT.slug), eq(schema.productVersions.isCurrent, true)))
    .orderBy(desc(schema.productVersions.createdAt))
    .limit(1);
  return current ?? null;
}

// true = a versão informada pelo robô é mais velha que a atual (versão que não dá pra ler = não trava)
export function isOutdated(raw: string | null | undefined, current: string | null | undefined) {
  const a = parts(raw);
  const b = parts(current);
  return Boolean(a && b && older(a, b));
}

// Trava na checagem de licença: prazo vencido + trava ligada + robô abaixo da versão DO PRAZO. Memória de 60 s.
// 2026-12-03: compara com a versão gravada no prazo (antes era a atual: publicar uma versão nova sem prazo novo travaria todo
// mundo no fim do prazo anterior).
let sunsetMemo: { at: number; sunset: RobotSunset | null } | null = null;
export async function blockedBySunset(product: string, eaVersion: string | null | undefined): Promise<boolean> {
  if (product !== PRODUCT.slug || !eaVersion) return false;
  if (!sunsetMemo || Date.now() - sunsetMemo.at > 60_000) sunsetMemo = { at: Date.now(), sunset: await getRobotSunset() };
  const s = sunsetMemo.sunset;
  if (!s?.enforce || Date.now() < new Date(s.deadline).getTime()) return false;
  return isOutdated(eaVersion, s.version);
}

// Fim do prazo (2026-12-02, Alesson): os arquivos das versões abaixo da atual são APAGADOS (somem de Admin → Arquivos do robô e
// dos Downloads do cliente; o histórico de download delas vai junto). Fica só a versão atual pra baixar. Roda na rotina de
// cada minuto (/api/cron/binance); depois do prazo não acha mais nada pra apagar.
export async function purgeOldRobotFiles(): Promise<string[]> {
  return [
    ...(await purgeBelow(PRODUCT.slug, await getRobotSunset(), isOutdated)),
    ...(await purgeBelow(CONNECTOR, await getConnectorSunset(), connOlder)),
    ...(await keepLatestVersions(PRODUCT.slug, KEEP_ROBOT_VERSIONS)),
    ...(await keepLatestVersions(CONNECTOR, KEEP_VERSIONS)),
  ];
}

// 2026-12-11 (Alesson: "deixe sempre as 2 últimas versões, isso vai ajudar a manter os clientes atualizando"): robô e Connector
// ficam só com as 2 versões mais novas pra baixar (a atual sempre fica); as mais velhas são apagadas pela rotina de cada minuto -
// publicar versão nova já tira a 3ª da lista.
export const KEEP_VERSIONS = 2;
// 2026-12-14 (Alesson: "deixando apenas essa última versão, pra não ter o risco dos clientes baixar e ter perdas"): o ROBÔ fica só
// com a versão ATUAL pra baixar; o Connector continua com as 2 últimas.
export const KEEP_ROBOT_VERSIONS = 1;
async function keepLatestVersions(product: string, n: number): Promise<string[]> {
  const rows = await db()
    .select({ id: schema.productVersions.id, version: schema.productVersions.version, isCurrent: schema.productVersions.isCurrent })
    .from(schema.productVersions)
    .where(eq(schema.productVersions.product, product))
    .orderBy(desc(schema.productVersions.createdAt), desc(schema.productVersions.id));
  const keep = new Set(rows.slice(0, n).map((r) => r.id));
  for (const r of rows) if (r.isCurrent) keep.add(r.id);
  const gone = rows.filter((r) => !keep.has(r.id));
  for (const v of gone) await db().delete(schema.productVersions).where(eq(schema.productVersions.id, v.id));
  return gone.map((v) => `${product} ${v.version}`);
}
async function purgeBelow(product: string, sunset: RobotSunset | null, olderFn: (a: string, b: string) => boolean): Promise<string[]> {
  if (!sunset || Date.now() < new Date(sunset.deadline).getTime()) return [];
  const old = await db()
    .select({ id: schema.productVersions.id, version: schema.productVersions.version })
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, product), eq(schema.productVersions.isCurrent, false)));
  const gone = old.filter((v) => olderFn(v.version, sunset.version));
  for (const v of gone) await db().delete(schema.productVersions).where(eq(schema.productVersions.id, v.id));
  return gone.map((v) => `${product} ${v.version}`);
}

// ---------------------------------------------------------------- Ai X Signals (Connector): aviso, prazo e trava (2026-12-03)
export const CONNECTOR = "pulse-connector";
// "Connector3.3" / "3.4" / "v3.4" -> [3, 4]
function connParts(raw: string | null | undefined): number[] | null {
  const m = raw?.match(/(\d+(?:\.\d+)+)/);
  return m ? m[1].split(".").map(Number) : null;
}
export function connOlder(raw: string | null | undefined, target: string | null | undefined) {
  const a = connParts(raw);
  const b = connParts(target);
  return Boolean(a && b && older(a, b));
}
export const connLabel = (raw: string | null | undefined) => {
  const p = connParts(raw);
  return p ? p.join(".") : "?";
};
export async function currentConnector() {
  const [current] = await db()
    .select()
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, CONNECTOR), eq(schema.productVersions.isCurrent, true)))
    .orderBy(desc(schema.productVersions.createdAt))
    .limit(1);
  return current ?? null;
}
let connMemo: { at: number; sunset: RobotSunset | null } | null = null;
// Connector abaixo da versão do prazo, com o prazo vencido e a trava ligada: o pacote de sinais responde ERR|UPDATE.
export async function connectorBlocked(version: string | null | undefined): Promise<boolean> {
  if (!connMemo || Date.now() - connMemo.at > 60_000) connMemo = { at: Date.now(), sunset: await getConnectorSunset() };
  const s = connMemo.sunset;
  if (!s?.enforce || Date.now() < new Date(s.deadline).getTime()) return false;
  return !connParts(version) || connOlder(version, s.version);
}
// Aviso no painel de quem usa o Ai X Signals (alguma conta com a sala ligada): mesma lógica do aviso do robô.
export async function connectorUpdateFor(userId: string, locale: string, logins: string[]): Promise<RobotUpdate | null> {
  if (!logins.length) return null;
  const current = await currentConnector();
  if (!current) return null;
  const rows = await db()
    .select({ login: schema.signalSettings.login, active: schema.signalSettings.active, v: schema.signalSettings.connVersion, seen: schema.signalSettings.lastSeenAt })
    .from(schema.signalSettings)
    .where(inArray(schema.signalSettings.login, logins));
  const users = rows.filter((r) => r.active);
  if (!users.length) return null;
  const now = Date.now();
  const running = users.filter((r) => r.seen && now - r.seen.getTime() < RECENT_MS);
  // conectou sem informar a versão = Connector antigo (até 3.3)
  const outdated = running.filter((r) => !r.v || connOlder(r.v, current.version)).map((r) => ({ login: r.login, version: r.v ? connLabel(r.v) : "3.3" }));
  const [dl] = await db()
    .select({ id: schema.robotDownloads.id })
    .from(schema.robotDownloads)
    .where(and(eq(schema.robotDownloads.userId, userId), eq(schema.robotDownloads.versionId, current.id)))
    .limit(1);
  let kind: RobotUpdate["kind"] | null = null;
  if (outdated.length) kind = dl ? "install" : "update";
  else if (!running.length && !dl) kind = "first";
  if (!kind) return null;
  const lang = (["pt", "en", "es"].includes(locale) ? locale : "en") as "pt" | "en" | "es";
  const sunset = await getConnectorSunset();
  return { kind, deadline: sunset?.deadline ?? null, versionId: current.id, version: current.version, notes: current.notesI18n?.[lang] ?? current.notes, outdated };
}
