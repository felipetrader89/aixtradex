import "server-only";
import { and, desc, eq } from "drizzle-orm";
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
  await db()
    .insert(schema.robotDownloads)
    .values({ userId, versionId, lang: lang?.slice(0, 5) || null })
    .catch(() => {});
}

// ---------------------------------------------------------------- PRAZO DAS VERSÕES ANTIGAS (2026-12-02, ideia do Alesson)
// O admin define até quando a versão antiga funciona. O aviso do painel mostra "deixa de funcionar em X dias" e, se a trava
// estiver ligada, depois do prazo a checagem de licença responde SUSPENDED pra robô abaixo da versão atual (o robô para e
// mostra a mensagem; o cliente baixa a versão nova e volta na hora). settings.robot_sunset = { deadline, enforce, version }.
export type RobotSunset = { deadline: string; enforce: boolean; version: string };

export async function getRobotSunset(): Promise<RobotSunset | null> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, "robot_sunset"));
  const v = row?.value as RobotSunset | undefined;
  return v?.deadline ? v : null;
}

export async function setRobotSunset(value: RobotSunset | null) {
  if (!value) {
    await db().delete(schema.settings).where(eq(schema.settings.key, "robot_sunset"));
    return;
  }
  await db()
    .insert(schema.settings)
    .values({ key: "robot_sunset", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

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

// Trava na checagem de licença: prazo vencido + trava ligada + robô abaixo da versão atual. Memória de 60 s.
let sunsetMemo: { at: number; sunset: RobotSunset | null; current: string | null } | null = null;
export async function blockedBySunset(product: string, eaVersion: string | null | undefined): Promise<boolean> {
  if (product !== PRODUCT.slug || !eaVersion) return false;
  if (!sunsetMemo || Date.now() - sunsetMemo.at > 60_000) {
    const [sunset, current] = await Promise.all([getRobotSunset(), currentRobotVersion()]);
    sunsetMemo = { at: Date.now(), sunset, current: current?.version ?? null };
  }
  const s = sunsetMemo.sunset;
  if (!s?.enforce || Date.now() < new Date(s.deadline).getTime()) return false;
  return isOutdated(eaVersion, sunsetMemo.current);
}

// Fim do prazo (2026-12-02, Alesson): os arquivos das versões abaixo da atual são APAGADOS (somem de Admin → Arquivos do robô e
// dos Downloads do cliente; o histórico de download delas vai junto). Fica só a versão atual pra baixar. Roda na rotina de
// cada minuto (/api/cron/binance); depois do prazo não acha mais nada pra apagar.
export async function purgeOldRobotFiles(): Promise<string[]> {
  const sunset = await getRobotSunset();
  if (!sunset || Date.now() < new Date(sunset.deadline).getTime()) return [];
  const current = await currentRobotVersion();
  if (!current) return [];
  const old = await db()
    .select({ id: schema.productVersions.id, version: schema.productVersions.version })
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, PRODUCT.slug), eq(schema.productVersions.isCurrent, false)));
  const gone = old.filter((v) => isOutdated(v.version, current.version));
  for (const v of gone) await db().delete(schema.productVersions).where(eq(schema.productVersions.id, v.id));
  return gone.map((v) => v.version);
}
