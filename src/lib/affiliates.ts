import "server-only";
import { randomInt } from "node:crypto";
import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { getSetting } from "@/lib/config";

// PROGRAMA DE INDICAÇÃO (2026-12-05, APROVADO pelo Alesson):
//   nível 1 = 20% (Vitalícia uma vez; Mensal todo mês que o indicado pagar), nível 2 = 5%, nível 3 = 2%.
//   bônus no nível 1: +5% com 10 indicados diretos ativos, +10% com 25.
//   Passe de teste NÃO gera comissão. Comissão só sobre pedido PAGO (nunca sobre cadastro) - isso mantém longe de pirâmide.
//   Liberada 7 dias depois do pagamento; saque a partir de US$ 50 em USDT (TRC20 ou BEP20), o Alesson paga no admin.
//   Link: qualquer página com ?ref=CODIGO guarda o cookie aix_ref por 30 dias (vale o PRIMEIRO link - proxy.ts).
//   O cliente fica ligado a quem indicou no primeiro pedido (ou o admin liga à mão, pros clientes antigos).
export const REF_COOKIE = "aix_ref";
export const LEVEL_PCT = [20, 5, 2] as const;
export const BONUS_TIERS = [
  { min: 25, extra: 10 },
  { min: 10, extra: 5 },
] as const;
export const HOLD_DAYS = 7;
export const MIN_PAYOUT = 50;

// 2026-12-05: as regras acima são o PADRÃO; o Alesson muda em Admin → Configurações → Indique e ganhe (setting "affiliate").
export type AffiliateConfig = { enabled: boolean; levels: number[]; tiers: { min: number; extra: number }[]; holdDays: number; minPayout: number };
export const AFFILIATE_DEFAULT: AffiliateConfig = { enabled: true, levels: [...LEVEL_PCT], tiers: BONUS_TIERS.map((b) => ({ ...b })), holdDays: HOLD_DAYS, minPayout: MIN_PAYOUT };
export async function getAffiliateConfig(): Promise<AffiliateConfig> {
  const raw = (await getSetting("affiliate")) ?? {};
  const num = (v: unknown, d: number, min: number, max: number) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
  const lv = Array.isArray(raw.levels) ? raw.levels : AFFILIATE_DEFAULT.levels;
  const tiers = (Array.isArray(raw.tiers) ? raw.tiers : AFFILIATE_DEFAULT.tiers)
    .map((t) => ({ min: num(t?.min, 0, 1, 10000), extra: num(t?.extra, 0, 0, 50) }))
    .filter((t) => t.min > 0 && t.extra > 0)
    .sort((a, b) => b.min - a.min);
  return {
    enabled: raw.enabled !== false,
    levels: [0, 1, 2].map((i) => num(lv[i], AFFILIATE_DEFAULT.levels[i], 0, 50)),
    tiers,
    holdDays: num(raw.holdDays, HOLD_DAYS, 0, 60),
    minPayout: num(raw.minPayout, MIN_PAYOUT, 1, 10000),
  };
}
export const PAYOUT_NETWORKS = ["TRC20", "BEP20"] as const;
export const CODE_RE = /^[A-Z0-9]{4,16}$/;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// código do afiliado: as letras do primeiro nome (até 6) + 2 aleatórios; sem nome = 7 aleatórios
async function newCode(name: string | null) {
  const base = (name ?? "")
    .normalize("NFD")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 6);
  for (let i = 0; i < 20; i++) {
    const tail = Array.from({ length: base.length >= 3 ? 2 : 7 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    const code = (base.length >= 3 ? base : "") + tail;
    const [hit] = await db().select({ c: schema.affiliates.code }).from(schema.affiliates).where(eq(schema.affiliates.code, code));
    if (!hit) return code;
  }
  throw new Error("affiliate code");
}

export async function ensureAffiliate(userId: string) {
  const [row] = await db().select().from(schema.affiliates).where(eq(schema.affiliates.userId, userId));
  if (row) return row;
  const [u] = await db().select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, userId));
  const code = await newCode(u?.name ?? null);
  await db().insert(schema.affiliates).values({ userId, code }).onConflictDoNothing();
  const [made] = await db().select().from(schema.affiliates).where(eq(schema.affiliates.userId, userId));
  return made;
}

// sobe a corrente de quem indicou (até 3 níveis)
async function chainOf(userId: string, depth = 3) {
  const out: string[] = [];
  let cur = userId;
  for (let i = 0; i < depth; i++) {
    const [u] = await db().select({ by: schema.users.referredBy }).from(schema.users).where(eq(schema.users.id, cur));
    if (!u?.by || out.includes(u.by) || u.by === userId) break;
    out.push(u.by);
    cur = u.by;
  }
  return out;
}

// liga o cliente a quem indicou (só se ainda não tem; sem auto-indicação nem volta na corrente)
export async function attachReferral(userId: string, code: string | null | undefined, force = false) {
  const c = (code ?? "").trim().toUpperCase();
  if (!CODE_RE.test(c)) return false;
  const [aff] = await db().select().from(schema.affiliates).where(and(eq(schema.affiliates.code, c), eq(schema.affiliates.status, "active")));
  if (!aff || aff.userId === userId) return false;
  const [u] = await db().select({ by: schema.users.referredBy }).from(schema.users).where(eq(schema.users.id, userId));
  if (!u || (u.by && !force)) return false;
  if ((await chainOf(aff.userId, 10)).includes(userId)) return false; // não deixa fechar ciclo
  await db().update(schema.users).set({ referredBy: aff.userId, referredAt: new Date() }).where(eq(schema.users.id, userId));
  const [who] = await db().select({ email: schema.users.email, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, aff.userId));
  const { recordActivity } = await import("@/lib/activity");
  await recordActivity("referral", { id: userId }, `indicado por ${who?.name || who?.email || aff.code} (código ${aff.code})`);
  return true;
}

// indicados diretos com licença Mensal/Vitalícia ativa (conta pro bônus)
export async function activeDirects(userId: string) {
  const [r] = await db().execute<{ n: number }>(sql`
    select count(distinct u.id)::int n from users u
    join licenses l on l.user_id = u.id
    where u.referred_by = ${userId} and l.product = ${PRODUCT.slug} and l.status = 'active' and l.plan in ('monthly','lifetime')
      and (l.expires_at is null or l.expires_at > now())`);
  return Number(r?.n ?? 0);
}

export const level1Pct = (actives: number, cfg: AffiliateConfig = AFFILIATE_DEFAULT) => cfg.levels[0] + (cfg.tiers.find((b) => actives >= b.min)?.extra ?? 0);

// pedido pago -> comissões (chamado depois do approveOrder; repetir não duplica)
export async function commissionsForOrder(orderId: string) {
  const [order] = await db().select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!order || order.status !== "paid" || order.plan === "trial") return 0;
  const cfg = await getAffiliateConfig();
  if (!cfg.enabled) return 0;
  const base = Number(order.payAmount ?? order.amountUsd);
  if (!(base > 0)) return 0;
  const chain = await chainOf(order.userId, 3);
  const availableAt = new Date((order.paidAt ?? new Date()).getTime() + cfg.holdDays * 86_400_000);
  let made = 0;
  for (let i = 0; i < chain.length; i++) {
    const [aff] = await db().select({ status: schema.affiliates.status }).from(schema.affiliates).where(eq(schema.affiliates.userId, chain[i]));
    if (aff?.status === "blocked") continue;
    const pct = i === 0 ? level1Pct(await activeDirects(chain[i]), cfg) : cfg.levels[i];
    if (!(pct > 0)) continue;
    const amount = Math.floor(base * pct) / 100;
    const res = await db()
      .insert(schema.commissions)
      .values({ orderId, beneficiaryId: chain[i], buyerId: order.userId, level: i + 1, plan: order.plan, baseUsd: base.toFixed(2), pct: pct.toFixed(2), amountUsd: amount.toFixed(2), availableAt })
      .onConflictDoNothing()
      .returning({ id: schema.commissions.id });
    made += res.length;
    if (res.length) {
      const [b] = await db().select({ email: schema.users.email, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, chain[i]));
      const { recordActivity } = await import("@/lib/activity");
      await recordActivity("commission", { id: chain[i], email: b?.email }, `$${amount.toFixed(2)} pra ${b?.name || b?.email || "afiliado"} · nível ${i + 1} · pedido ${order.code} (${order.plan})`);
    }
  }
  return made;
}

export type AffiliateSummary = Awaited<ReturnType<typeof affiliateSummary>>;
export async function affiliateSummary(userId: string) {
  const aff = await ensureAffiliate(userId);
  const cfg = await getAffiliateConfig();
  const [comms, directs, actives, payoutsList] = await Promise.all([
    db().select().from(schema.commissions).where(eq(schema.commissions.beneficiaryId, userId)).orderBy(desc(schema.commissions.createdAt)).limit(200),
    db()
      .select({ id: schema.users.id, name: schema.users.name, country: schema.users.country, at: schema.users.referredAt })
      .from(schema.users)
      .where(eq(schema.users.referredBy, userId))
      .orderBy(desc(schema.users.referredAt))
      .limit(200),
    activeDirects(userId),
    db().select().from(schema.payouts).where(eq(schema.payouts.userId, userId)).orderBy(desc(schema.payouts.createdAt)).limit(50),
  ]);
  const ids = directs.map((d) => d.id);
  const lvl2 = ids.length ? await db().select({ id: schema.users.id }).from(schema.users).where(inArray(schema.users.referredBy, ids)) : [];
  const lvl3 = lvl2.length ? await db().select({ id: schema.users.id }).from(schema.users).where(inArray(schema.users.referredBy, lvl2.map((x) => x.id))) : [];
  const now = Date.now();
  const sum = (f: (c: (typeof comms)[number]) => boolean) => comms.filter(f).reduce((a, c) => a + Number(c.amountUsd), 0);
  return {
    code: aff.code,
    network: aff.payoutNetwork,
    address: aff.payoutAddress,
    blocked: aff.status === "blocked",
    directs: directs.map((d) => ({ name: (d.name ?? "").split(" ")[0] || "-", country: d.country, at: d.at?.toISOString() ?? null })),
    counts: { l1: directs.length, l2: lvl2.length, l3: lvl3.length, active: actives },
    pct1: level1Pct(actives, cfg),
    nextTier: [...cfg.tiers].reverse().find((b) => actives < b.min) ?? null,
    cfg,
    available: sum((c) => c.status === "pending" && c.availableAt.getTime() <= now),
    holding: sum((c) => c.status === "pending" && c.availableAt.getTime() > now),
    requested: sum((c) => c.status === "requested"),
    paid: sum((c) => c.status === "paid"),
    commissions: comms.slice(0, 50).map((c) => ({ id: c.id, level: c.level, plan: c.plan, base: Number(c.baseUsd), pct: Number(c.pct), amount: Number(c.amountUsd), status: c.status, availableAt: c.availableAt.toISOString(), at: c.createdAt.toISOString() })),
    payouts: payoutsList.map((p) => ({ id: p.id, amount: Number(p.amountUsd), network: p.network, status: p.status, txid: p.txid, at: p.createdAt.toISOString() })),
  };
}

// pedido de saque: junta as comissões liberadas num saque (mínimo US$ 50)
export async function requestPayout(userId: string) {
  const [aff] = await db().select().from(schema.affiliates).where(eq(schema.affiliates.userId, userId));
  if (!aff?.payoutAddress || !aff.payoutNetwork) return { ok: false as const, error: "address" as const };
  if (aff.status === "blocked") return { ok: false as const, error: "blocked" as const };
  return db().transaction(async (tx) => {
    const ready = await tx
      .select()
      .from(schema.commissions)
      .where(and(eq(schema.commissions.beneficiaryId, userId), eq(schema.commissions.status, "pending"), lte(schema.commissions.availableAt, new Date())));
    const total = ready.reduce((a, c) => a + Number(c.amountUsd), 0);
    if (total < (await getAffiliateConfig()).minPayout) return { ok: false as const, error: "min" as const };
    const [p] = await tx
      .insert(schema.payouts)
      .values({ userId, amountUsd: total.toFixed(2), network: aff.payoutNetwork!, address: aff.payoutAddress! })
      .returning({ id: schema.payouts.id });
    await tx.update(schema.commissions).set({ status: "requested", payoutId: p.id }).where(inArray(schema.commissions.id, ready.map((c) => c.id)));
    const { recordActivity } = await import("@/lib/activity");
    await recordActivity("payout", { id: userId }, `$${total.toFixed(2)} via ${aff.payoutNetwork} · pagar em Admin → Rede de indicação`);
    return { ok: true as const, amount: total };
  });
}
