import "server-only";
import { randomInt } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { recordActivity } from "@/lib/activity";
import { LIFETIME_PRO_PRICE, PRODUCT, TIERS, lifetimeProPrice, tierOf, type PlanType } from "@/lib/plans";
import { partnerBrokers } from "@/lib/site-config";
const isPartner = (slug: string | null | undefined) => Boolean(slug && partnerBrokers.some((b) => b.slug === slug));
import { slotAddonPrice } from "@/lib/offers";

// ADICIONAIS (2026-12-05, preços aprovados pelo Alesson):
//  • estratégias por conta: Passe 3, Mensal 5, Vitalícia 5 (+ a estratégia de notícias e a Sala de Sinais à parte);
//    +1 estratégia = US$10 por 30 dias, vale pra TODAS as contas da licença, até 10 no total;
//  • +1 conta MT4 = US$49 - na Mensal entra em toda renovação; na Vitalícia é uma vez só. Até 20 contas por licença.
// Estratégias 4 a 10 precisam do robô v7.9.12 (o portal só manda até onde o robô entende).
// 2026-12-14: "pro" = mensalidade das ferramentas Pro da Vitalícia (US$29 por 30 dias, depois dos 3 meses incluídos)
export const ADDON_PRICE = { slot: 10, account: 49, pro: LIFETIME_PRO_PRICE } as const;
// 2026-12-10 (Alesson): conta MT4 extra na Mensal = US$25 por mês (entra na renovação); na Vitalícia continua US$49 uma vez só
// 2026-12-14 (planos novos): conta extra nos planos mensais (Start/Pro/VIP) = US$29 por mês
export const ACCOUNT_MONTHLY_PRICE = 29;
export type AddonKind = keyof typeof ADDON_PRICE;
/** @deprecated 2026-12-14 - as vagas vêm de TIERS (lib/plans.ts) */
export const BASE_SLOTS: Record<PlanType, number> = { trial: 3, monthly: 5, lifetime: 10 };
// 2026-12-15 (Alesson): o limite do plano (ex.: Vitalícia 10) não é o teto - dá pra comprar estratégias extras ACIMA dele.
// Teto por conta com adicionais = 20 (robô v7.9.22+ roda até 50; robô mais velho continua no máximo 10 - LEGACY_SLOTS).
export const MAX_SLOTS = 20;
export const LEGACY_SLOTS = 10;
export const MAX_ACCOUNTS_PER_LICENSE = 20;
export const ADDON_DAYS = 30;

type License = typeof schema.licenses.$inferSelect;

export const extraSlotsActive = (l: Pick<License, "extraSlots" | "extraSlotsUntil">, now = Date.now()) =>
  l.extraSlotsUntil && l.extraSlotsUntil.getTime() > now ? l.extraSlots : 0;
/** quantas estratégias essa licença libera por conta agora */
export const slotsFor = (l: Pick<License, "plan" | "extraSlots" | "extraSlotsUntil" | "bonusSlots" | "tier"> & { freeTrial?: boolean | null }, now = Date.now()) =>
  Math.min(MAX_SLOTS, baseSlotsOf(l) + extraSlotsActive(l, now));
/** estratégias que a licença tem sem pagar à parte: as do plano + o bônus que não vence (oferta de lançamento) */
// 2026-12-14: vagas pelo plano (lib/plans.ts TIERS): Grátis 1, Start 2, Pro 3, VIP 5, Vitalícia 10
export const baseSlotsOf = (l: Pick<License, "plan" | "bonusSlots" | "tier"> & { freeTrial?: boolean | null }) =>
  Math.min(MAX_SLOTS, TIERS[tierOf(l)].slots + (l.bonusSlots ?? 0));
/** preço de cada conta MT4 extra pra essa licença agora (Vitalícia na semana do lançamento = US$29) */
export async function accountAddonPrice(plan: PlanType) {
  if (plan === "monthly") return ACCOUNT_MONTHLY_PRICE;
  return ADDON_PRICE.account;   // 2026-12-15: preço de lançamento (US$29) era oferta antiga - saiu
}

/** estratégias liberadas pra uma conta MT4 (a melhor licença ativa que tem a conta); sem licença = 3 */
export async function slotsForLogin(login: string) {
  const rows = await db()
    .select({ l: schema.licenses })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login)));
  // 2026-12-14: só licença em dia conta (um teste antigo vencido não dá vaga a mais)
  const live = rows.filter((r) => r.l.status === "active" && (!r.l.expiresAt || r.l.expiresAt.getTime() > Date.now()));
  return live.length ? Math.max(...live.map((r) => slotsFor(r.l))) : TIERS.free.slots;
}

// mesmo esquema de valor exato do checkout (lib/licensing.ts): preço + centavos que nenhum pedido pendente usa
async function freePayAmount(price: number) {
  const pending = await db().select({ value: schema.orders.payAmount }).from(schema.orders).where(and(eq(schema.orders.status, "pending"), isNotNull(schema.orders.payAmount)));
  const used = new Set(pending.map((r) => Number(r.value).toFixed(2)));
  const free: string[] = [];
  for (let cents = 1; cents <= 99; cents++) {
    const v = (price + cents / 100).toFixed(2);
    if (!used.has(v)) free.push(v);
  }
  return free.length ? free[randomInt(free.length)] : null;
}
const code = () => `AX-${Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)]).join("")}`;

export type AddonError = "license" | "plan" | "qty" | "server";
/** cria o pedido pendente do adicional (o cliente paga igual a um plano: valor exato em USDT/USDC) */
export async function createAddonOrder(userId: string, licenseId: string, kind: AddonKind, qty: number, locale?: string): Promise<{ ok: true; code: string } | { ok: false; error: AddonError }> {
  const [l] = await db().select().from(schema.licenses).where(and(eq(schema.licenses.id, licenseId), eq(schema.licenses.userId, userId)));
  if (!l || l.status !== "active" || (l.expiresAt && l.expiresAt.getTime() < Date.now())) return { ok: false, error: "license" };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, error: "qty" };
  if (kind === "pro") {
    if (l.plan !== "lifetime" || qty > 12) return { ok: false, error: l.plan !== "lifetime" ? "plan" : "qty" };
  } else if (kind === "account") {
    if (l.plan === "trial") return { ok: false, error: "plan" };   // grátis/passe: mais contas = assinar um plano
    if (l.maxAccounts + qty > MAX_ACCOUNTS_PER_LICENSE) return { ok: false, error: "qty" };
  } else if (l.plan === "trial" || baseSlotsOf(l) + qty > MAX_SLOTS) return { ok: false, error: l.plan === "trial" ? "plan" : "qty" };
  // um adicional pendente por licença e tipo (refazer = troca o anterior)
  await db()
    .update(schema.orders)
    .set({ status: "cancelled" })
    .where(and(eq(schema.orders.licenseId, l.id), eq(schema.orders.status, "pending"), eq(schema.orders.addon, kind)));
  // 2026-12-09: pacote de 5 estratégias = US$39; conta extra da Vitalícia na semana do lançamento = US$29
  // 15/12: ferramentas Pro da Vitalícia com 20% a menos pra quem opera numa corretora parceira (licenses.broker)
  const price = kind === "slot" ? slotAddonPrice(qty) : kind === "pro" ? lifetimeProPrice(isPartner(l.broker)) * qty : (await accountAddonPrice(l.plan)) * qty;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [o] = await db()
        .insert(schema.orders)
        .values({
          code: code(),
          userId,
          product: PRODUCT.slug,
          plan: l.plan,
          amountUsd: price.toFixed(2),
          payAmount: await freePayAmount(price),
          locale: locale?.slice(0, 5) ?? null,
          mt4Logins: [],
          licenseId: l.id,
          addon: kind,
          qty,
        })
        .returning();
      const [u] = await db().select({ id: schema.users.id, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId));
      await recordActivity("order", u ?? null, `${o.code} · adicional ${kind === "slot" ? `+${qty} estratégia(s) por 30 dias` : kind === "pro" ? `ferramentas Pro da Vitalícia · ${qty * 30} dias` : `+${qty} conta(s) MT4`} $${o.amountUsd}`);
      return { ok: true, code: o.code };
    } catch (error) {
      if ((error as { code?: string }).code !== "23505") {
        console.error("createAddonOrder", error);
        return { ok: false, error: "server" };
      }
    }
  }
  return { ok: false, error: "server" };
}

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
/** pagamento confirmado de um adicional (chamado dentro da transação do approveOrder) */
export async function applyAddon(tx: Tx, order: typeof schema.orders.$inferSelect) {
  const [l] = await tx.select().from(schema.licenses).where(eq(schema.licenses.id, order.licenseId!));
  if (!l) return;
  const qty = Math.max(1, order.qty);
  if (order.addon === "slot") {
    // o pacote comprado vale por 30 dias a partir de agora (ou do fim do pacote atual, se for a mesma quantidade)
    const now = Date.now();
    const active = extraSlotsActive(l, now);
    const base = active === qty && l.extraSlotsUntil ? l.extraSlotsUntil.getTime() : now;
    await tx
      .update(schema.licenses)
      .set({ extraSlots: Math.min(MAX_SLOTS - baseSlotsOf(l), qty), extraSlotsUntil: new Date(base + ADDON_DAYS * 86_400_000) })
      .where(eq(schema.licenses.id, l.id));
  } else if (order.addon === "pro") {
    // ferramentas Pro da Vitalícia: +30 dias por mês pago, a partir do fim do prazo atual (ou de agora, se já venceu)
    const base = Math.max(Date.now(), l.proUntil?.getTime() ?? 0);
    await tx
      .update(schema.licenses)
      .set({ proUntil: new Date(base + qty * ADDON_DAYS * 86_400_000), proMail: [] })
      .where(eq(schema.licenses.id, l.id));
  } else if (order.addon === "account") {
    await tx
      .update(schema.licenses)
      .set({ maxAccounts: Math.min(MAX_ACCOUNTS_PER_LICENSE, l.maxAccounts + qty), extraAccounts: l.extraAccounts + qty })
      .where(eq(schema.licenses.id, l.id));
  }
}

// Estratégias extras só são vendidas quando a versão ATUAL do robô (a que todos baixam) já roda até 10 estratégias.
export const SLOTS_MIN_ROBOT = [7, 9, 12];
export async function slotsOnSale() {
  const [cur] = await db()
    .select({ v: schema.productVersions.version })
    .from(schema.productVersions)
    .where(and(eq(schema.productVersions.product, PRODUCT.slug), eq(schema.productVersions.isCurrent, true)))
    .limit(1);
  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(cur?.v ?? "");
  if (!m) return false;
  const v = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  for (let i = 0; i < 3; i++) if (v[i] !== SLOTS_MIN_ROBOT[i]) return v[i] > SLOTS_MIN_ROBOT[i];
  return true;
}

// Estratégias que uma conta pode usar AGORA: o que a licença libera, mas só 3 enquanto o robô dela for anterior ao v7.9.12.
// 2026-12-14 (Alesson, versão final v8): as contas dele (licença de um e-mail de administrador) ficam ILIMITADAS = 50 estratégias,
// pra rodar as 40 estratégias aprovadas nas demos. Robô abaixo da v7.9.22 entende no máximo 10 (o v7.9.12-21) ou 3.
export const ADMIN_SLOTS = 50;
const V8_ROBOT = [7, 9, 22];
export async function loginIsAdmin(login: string) {
  const { getAdminEmails } = await import("@/lib/config");
  const admins = (await getAdminEmails()).all;
  if (!admins.length) return false;
  const rows = await db()
    .select({ e: schema.users.email })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), eq(schema.licenseAccounts.login, login)));
  return rows.some((r) => admins.includes((r.e ?? "").trim().toLowerCase()));
}
export async function allowedSlotsForLogin(login: string) {
  const [byLicense, [st], admin] = await Promise.all([
    slotsForLogin(login),
    db().select({ v: schema.accountStats.eaVersion }).from(schema.accountStats).where(and(eq(schema.accountStats.product, PRODUCT.slug), eq(schema.accountStats.login, login))),
    loginIsAdmin(login),
  ]);
  const lim = admin ? ADMIN_SLOTS : byLicense;
  if (!robotSupportsSlots(st?.v)) return Math.min(3, lim);
  return robotAtLeastV(st?.v, V8_ROBOT) ? lim : Math.min(LEGACY_SLOTS, lim);
}
function robotAtLeastV(version: string | null | undefined, min: number[]) {
  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(version ?? "");
  if (!m) return false;
  const v = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i] > min[i];
  return true;
}
export function robotSupportsSlots(version: string | null | undefined) {
  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(version ?? "");
  if (!m) return false;
  const v = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  for (let i = 0; i < 3; i++) if (v[i] !== SLOTS_MIN_ROBOT[i]) return v[i] > SLOTS_MIN_ROBOT[i];
  return true;
}
