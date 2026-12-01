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
  return { kind, versionId: current.id, version: current.version, notes: current.notesI18n?.[lang] ?? current.notes, outdated };
}

// Registro do download (rota /api/download/[id]). Falha aqui nunca impede o download.
export async function logRobotDownload(userId: string, versionId: number, lang: string | null) {
  await db()
    .insert(schema.robotDownloads)
    .values({ userId, versionId, lang: lang?.slice(0, 5) || null })
    .catch(() => {});
}
