"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { EMAIL_RE, findOrCreateUser, isPlaceholderEmail, normalizeEmail, requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { approveOrder, extendLicense, loginsInUse, newLicenseKey, newOrderCode, setLicenseAccounts } from "@/lib/licensing";
import { MONTHLY_DAYS, PLAN_MAX_ACCOUNTS, PRODUCT, type PlanType } from "@/lib/plans";
import { notifyOrderPaid } from "@/lib/notify";
import { approveClaim, rejectClaim } from "@/lib/claims";
import { logEvent } from "@/lib/config";
import { cleanName } from "@/lib/names";
import { normalizePhone } from "@/lib/phone";
import { cleanTgUsername, syncTgUsername } from "@/lib/tg-link";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// Volta pra página de onde veio, com um aviso no topo (?msg=).
function back(form: FormData, msg: string): never {
  const target = field(form, "back") || "/admin";
  const safe = target.startsWith("/admin") ? target : "/admin";
  const url = new URL(safe, "http://x");
  url.searchParams.set("msg", msg);
  revalidatePath("/admin", "layout");
  redirect(url.pathname + url.search);
}

const splitLogins = (raw: string) => raw.split(/[\s,;]+/).filter(Boolean);

// Sucesso: registra no histórico (Configurações → Sistema) e volta com o aviso.
async function done(form: FormData, actor: string, action: string, detail: string, msg: string): Promise<never> {
  await logEvent(actor, action, detail);
  back(form, msg);
}

export async function approveOrderAction(form: FormData) {
  const admin = await requireAdmin();
  const result = await approveOrder(field(form, "orderId"), {
    method: field(form, "method") || "manual",
    ref: field(form, "ref") || undefined,
  });
  if (!result.ok) back(form, result.error === "notPending" ? "Esse pedido já não está pendente." : "Pedido não encontrado.");
  await notifyOrderPaid(field(form, "orderId"), "aprovação manual no admin");
  const [approved] = await db().select({ code: schema.orders.code }).from(schema.orders).where(eq(schema.orders.id, field(form, "orderId")));
  await done(
    form,
    admin.email,
    "order.approve",
    `${approved?.code ?? "-"} (manual)`,
    result.skippedLogins.length
      ? `Pedido aprovado. Atenção: as contas ${result.skippedLogins.join(", ")} já estavam em outra licença e não foram adicionadas.`
      : "Pedido aprovado e licença liberada."
  );
}

// Depósito da Binance que não bateu sozinho com um pedido (valor diferente, BTC/ETH...): o admin diz de qual pedido é.
export async function approveDepositAction(form: FormData) {
  const admin = await requireAdmin();
  const depositId = Number(field(form, "depositId"));
  const code = field(form, "orderCode").toUpperCase().replace(/^(AX)?-?/, "AX-");
  const [deposit] = await db().select().from(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.id, depositId));
  if (!deposit || deposit.status === "matched") back(form, "Depósito não encontrado ou já usado.");
  const [order] = await db().select().from(schema.orders).where(eq(schema.orders.code, code));
  if (!order) back(form, `Pedido ${code} não encontrado.`);
  const result = await approveOrder(order.id, { method: "binance", ref: deposit.externalId });
  if (!result.ok) back(form, `O pedido ${code} já não está pendente.`);
  await db()
    .update(schema.cryptoDeposits)
    .set({ status: "matched", orderId: order.id })
    .where(eq(schema.cryptoDeposits.id, deposit.id));
  await notifyOrderPaid(order.id, `Binance · ${deposit.amount} ${deposit.coin} (vinculado no admin)`);
  await done(form, admin.email, "deposit.link", `${code} ← ${Number(deposit.amount)} ${deposit.coin}`, `Pedido ${code} aprovado com o depósito de ${Number(deposit.amount)} ${deposit.coin}.`);
}

// Recebimento sem pedido (2026-11-30): o cliente pagou mas o pedido não foi gravado (ex.: checkout com a versão antiga do site
// aberta). O admin informa os dados (do Telegram) e o sistema cria o pedido com o valor recebido, aprova (licença com as contas
// MT4, receita, vaga de fundador) e manda o email de pagamento confirmado - igual a um pedido pago pela Binance.
export async function createOrderFromDepositAction(form: FormData) {
  const admin = await requireAdmin();
  const depositId = Number(field(form, "depositId"));
  const [deposit] = await db().select().from(schema.cryptoDeposits).where(eq(schema.cryptoDeposits.id, depositId));
  if (!deposit || deposit.status === "matched") back(form, "Recebimento não encontrado ou já usado.");
  const email = normalizeEmail(field(form, "email"));
  if (!EMAIL_RE.test(email) || isPlaceholderEmail(email)) back(form, "Email inválido.");
  const raw = field(form, "plan");
  const plan: PlanType = raw === "lifetime" ? "lifetime" : raw.startsWith("trial") ? "trial" : "monthly";
  const passDays = plan === "trial" ? Math.min(7, Math.max(1, Number(raw.split(":")[1]) || 1)) : null;
  const logins = [...new Set(splitLogins(field(form, "logins")))];
  const max = PLAN_MAX_ACCOUNTS[plan];
  if (!logins.length || logins.length > max || logins.some((l) => !/^\d{4,12}$/.test(l))) back(form, `Informe de 1 a ${max} contas MT4 (só números).`);
  // Conta MT4 que já tem licença = RENOVAÇÃO daquela licença (ex.: cliente importado do robô antigo pagando a Mensal).
  // Licença com email provisório (importada) passa pro email informado; licença de outro email real é recusada.
  const existing = await db()
    .select({ license: schema.licenses, owner: schema.users })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.licenseAccounts.product, PRODUCT.slug), inArray(schema.licenseAccounts.login, logins)));
  const licenseIds = [...new Set(existing.map((r) => r.license.id))];
  if (licenseIds.length > 1) back(form, "Essas contas estão em licenças diferentes. Renove uma de cada vez.");
  const renew = existing[0] ?? null;
  if (renew) {
    if (!isPlaceholderEmail(renew.owner.email) && renew.owner.email !== email) back(form, `A conta já é do cliente ${renew.owner.email}. Use o email dele.`);
    if (renew.license.plan === "lifetime") back(form, "Essa conta tem licença Vitalícia - não há o que renovar.");
    if (renew.license.plan !== plan) back(form, `A licença dessa conta é ${renew.license.plan === "trial" ? "Passe" : "Mensal"}. Escolha o mesmo plano pra renovar (troca de plano: fazer em Licenças).`);
  }
  const user = await findOrCreateUser(email, {
    name: field(form, "name") || renew?.owner.name || undefined,
    country: field(form, "country") || renew?.owner.country || undefined,
    track: true,
    fillOnly: true,
  });
  if (renew && renew.owner.id !== user.id) {
    // mesma troca de dono do "Trocar email" de Licenças: licenças e pedidos do cadastro provisório vão pro email real
    const oldOwner = renew.owner;
    await db().transaction(async (tx) => {
      await tx.update(schema.licenses).set({ userId: user.id }).where(eq(schema.licenses.userId, oldOwner.id));
      await tx.update(schema.orders).set({ userId: user.id }).where(eq(schema.orders.userId, oldOwner.id));
      await tx.delete(schema.users).where(eq(schema.users.id, oldOwner.id));
    });
  }
  const [order] = await db()
    .insert(schema.orders)
    .values({
      code: newOrderCode(),
      userId: user.id,
      product: PRODUCT.slug,
      licenseId: renew?.license.id ?? null,
      plan,
      amountUsd: Number(deposit.amount).toFixed(2),
      payAmount: null,
      locale: ["pt", "en", "es"].includes(field(form, "locale")) ? field(form, "locale") : "en",
      broker: null,
      mt4Logins: logins,
      passDays,
      creditUsd: "0.00",
      promo: form.get("founder") === "on" ? "founder" : null,
      coupon: null,
    })
    .returning();
  const result = await approveOrder(order.id, { method: "binance", ref: deposit.externalId });
  if (!result.ok) back(form, "Não deu pra aprovar o pedido criado.");
  await db().update(schema.cryptoDeposits).set({ status: "matched", orderId: order.id }).where(eq(schema.cryptoDeposits.id, deposit.id));
  await notifyOrderPaid(order.id, `Binance · ${deposit.amount} ${deposit.coin} (pedido criado no admin)`);
  const skipped = result.skippedLogins.length ? ` Contas já usadas, ficaram de fora: ${result.skippedLogins.join(", ")}.` : "";
  const what = renew ? `renovação da licença ${renew.license.key}${isPlaceholderEmail(renew.owner.email) ? " (importada, agora no email dele)" : ""}` : "licença nova";
  await done(form, admin.email, "deposit.order", `${order.code} ← ${Number(deposit.amount)} ${deposit.coin} · ${email} · ${what}`, `Pedido ${order.code} aprovado para ${email}: ${what}.${skipped}`);
}

// Depósito que não é de cliente (ex.: transferência sua) — some da lista de pendências.
export async function ignoreDepositAction(form: FormData) {
  const admin = await requireAdmin();
  const status = field(form, "status") === "unmatched" ? "unmatched" : "ignored";
  await db()
    .update(schema.cryptoDeposits)
    .set({ status })
    .where(and(eq(schema.cryptoDeposits.id, Number(field(form, "depositId"))), ne(schema.cryptoDeposits.status, "matched")));
  await done(form, admin.email, "deposit.ignore", `#${field(form, "depositId")} → ${status}`, status === "ignored" ? "Depósito marcado como não sendo de cliente." : "Depósito voltou pra lista.");
}

export async function cancelOrderAction(form: FormData) {
  const admin = await requireAdmin();
  await db()
    .update(schema.orders)
    .set({ status: "cancelled" })
    .where(eq(schema.orders.id, field(form, "orderId")));
  const [cancelled] = await db().select({ code: schema.orders.code }).from(schema.orders).where(eq(schema.orders.id, field(form, "orderId")));
  await done(form, admin.email, "order.cancel", cancelled?.code ?? "-", "Pedido cancelado.");
}

async function loadLicense(form: FormData) {
  const [license] = await db().select().from(schema.licenses).where(eq(schema.licenses.id, field(form, "licenseId")));
  if (!license) back(form, "Licença não encontrada.");
  return license;
}

export async function setLicenseStatusAction(form: FormData) {
  const admin = await requireAdmin();
  const license = await loadLicense(form);
  const status = field(form, "status") === "suspended" ? "suspended" : "active";
  await db().update(schema.licenses).set({ status }).where(eq(schema.licenses.id, license.id));
  await done(form, admin.email, "license.status", `${license.key} → ${status === "suspended" ? "bloqueada" : "ativa"}`, status === "suspended" ? "Licença bloqueada." : "Licença reativada.");
}

export async function extendLicenseAction(form: FormData) {
  const admin = await requireAdmin();
  const license = await loadLicense(form);
  if (license.plan === "lifetime") back(form, "Licença vitalícia não vence.");
  const days = Math.min(Math.max(Number(field(form, "days")) || MONTHLY_DAYS, 1), 3650);
  const until = await extendLicense(license, days);
  await done(form, admin.email, "license.extend", `${license.key} +${days} dias`, `Licença estendida até ${until.toLocaleDateString("pt-BR")}.`);
}

export async function setLicenseAccountsAction(form: FormData) {
  const admin = await requireAdmin();
  const license = await loadLicense(form);
  const result = await setLicenseAccounts(license, splitLogins(field(form, "logins")));
  if (result.ok) return done(form, admin.email, "license.accounts", `${license.key}: ${splitLogins(field(form, "logins")).join(", ") || "nenhuma"}`, "Contas MT4 atualizadas.");
  const reason = {
    tooMany: `Máximo de ${license.maxAccounts} contas nessa licença.`,
    invalid: "Número de conta MT4 inválido (só dígitos, 4 a 12).",
    inUse: `Já estão em outra licença: ${result.logins?.join(", ")}`,
    locked: "Troca bloqueada.",
  }[result.error];
  back(form, reason);
}

// Pedido de acesso de cliente antigo ("Já sou cliente").
export async function approveClaimAction(form: FormData) {
  const admin = await requireAdmin();
  const result = await approveClaim(field(form, "claimId"), admin.email);
  if (!result.ok) back(form, result.reason);
  await done(form, admin.email, "claim.approve", result.email, `Acesso liberado pra ${result.email}. O cliente recebeu um email com o passo a passo.`);
}

export async function rejectClaimAction(form: FormData) {
  const admin = await requireAdmin();
  const result = await rejectClaim(field(form, "claimId"), admin.email);
  if (!result.ok) back(form, result.reason);
  await done(form, admin.email, "claim.reject", result.email, `Pedido de ${result.email} recusado. O cliente recebeu um email pra falar com você no Telegram.`);
}

// Devolve ao cliente a troca de conta MT4 (ex.: trocou de corretora e pediu no suporte).
export async function resetAccountSwapsAction(form: FormData) {
  const admin = await requireAdmin();
  const license = await loadLicense(form);
  await db().update(schema.licenses).set({ accountSwapsUsed: 0 }).where(eq(schema.licenses.id, license.id));
  await done(form, admin.email, "license.swapReset", license.key, "Troca liberada: o cliente pode trocar as contas 1 vez em Minha Conta.");
}

// Troca o dono da licença pelo email informado (cliente importado do robô sem email, ou cliente que mudou de email).
// Se o dono antigo era provisório (@sem-email.invalid) e ficou sem licença, os pedidos dele passam pro novo e ele é apagado.
export async function setLicenseOwnerAction(form: FormData) {
  const admin = await requireAdmin();
  const license = await loadLicense(form);
  const email = normalizeEmail(field(form, "email"));
  if (!EMAIL_RE.test(email) || isPlaceholderEmail(email)) back(form, "Email inválido.");

  const [oldOwner] = await db().select().from(schema.users).where(eq(schema.users.id, license.userId));
  const owner = await findOrCreateUser(email, { name: oldOwner?.name ?? undefined });
  if (owner.id === license.userId) back(form, "Essa licença já é desse email.");

  await db().transaction(async (tx) => {
    await tx.update(schema.licenses).set({ userId: owner.id }).where(eq(schema.licenses.id, license.id));
    if (oldOwner && isPlaceholderEmail(oldOwner.email)) {
      const [left] = await tx
        .select({ id: schema.licenses.id })
        .from(schema.licenses)
        .where(eq(schema.licenses.userId, oldOwner.id))
        .limit(1);
      if (!left) {
        await tx.update(schema.orders).set({ userId: owner.id }).where(eq(schema.orders.userId, oldOwner.id));
        await tx.delete(schema.users).where(eq(schema.users.id, oldOwner.id));
      }
    }
  });
  // 2026-12-05: boas-vindas na hora, se marcado (Admin → Licenças)
  let welcomeNote = "";
  if (form.get("welcome") === "1") {
    const { sendWelcome } = await import("@/lib/welcome");
    const [w] = await sendWelcome([email]).catch((e) => [{ email, ok: false, error: String(e) }]);
    welcomeNote = w?.ok ? " Email de boas-vindas enviado." : ` Boas-vindas NÃO enviado (${w?.error ?? "erro"}) - mande em Admin → Emails.`;
    const { logEvent } = await import("@/lib/config");
    if (w?.ok) await logEvent(admin.email, "email.welcome", `Boas-vindas: ${email} (na troca de dono da licença)`);
  }
  await done(form, admin.email, "license.owner", `${license.key} → ${email}`, `Licença ${license.key} agora é de ${email}. O cliente já pode entrar em Minha Conta com esse email.${welcomeNote}`);
}

export async function saveLicenseNotesAction(form: FormData) {
  await requireAdmin();
  const license = await loadLicense(form);
  await db()
    .update(schema.licenses)
    .set({ notes: field(form, "notes").slice(0, 2000) || null })
    .where(eq(schema.licenses.id, license.id));
  back(form, "Anotação salva.");
}

// Licença criada à mão (cliente que pagou por fora, cortesia, teste).
export async function createManualLicenseAction(form: FormData) {
  const admin = await requireAdmin();
  const email = field(form, "email").toLowerCase();
  const raw = field(form, "plan");
  const plan: PlanType = raw === "lifetime" ? "lifetime" : raw === "trial" ? "trial" : "monthly";
  const days = Math.min(Math.max(Number(field(form, "days")) || MONTHLY_DAYS, 1), 3650);
  const logins = splitLogins(field(form, "logins"));
  if (!EMAIL_RE.test(email)) back(form, "Email inválido.");
  const max = PLAN_MAX_ACCOUNTS[plan];
  if (logins.length > max || logins.some((l) => !/^\d{4,12}$/.test(l))) {
    back(form, `Contas MT4 inválidas (máximo ${max}, só dígitos).`);
  }
  const taken = await loginsInUse(logins);
  if (taken.length) back(form, `Já estão em outra licença: ${taken.join(", ")}`);

  const user = await findOrCreateUser(email, {
    name: field(form, "name") || undefined,
    country: field(form, "country") || undefined,
  });
  const [license] = await db()
    .insert(schema.licenses)
    .values({
      key: newLicenseKey(),
      userId: user.id,
      product: PRODUCT.slug,
      plan,
      maxAccounts: max,
      expiresAt: plan === "lifetime" ? null : new Date(Date.now() + (plan === "trial" ? Math.min(days, 30) : days) * 86_400_000),
      notes: field(form, "notes") || "Criada manualmente no admin",
    })
    .returning();
  if (logins.length) {
    await db()
      .insert(schema.licenseAccounts)
      .values(logins.map((login) => ({ licenseId: license.id, product: PRODUCT.slug, login })));
  }
  await done(form, admin.email, "license.create", `${license.key} · ${plan} · ${email}`, `Licença ${license.key} criada para ${email}.`);
}

export async function setCurrentVersionAction(form: FormData) {
  const admin = await requireAdmin();
  const id = Number(field(form, "versionId"));
  const [version] = await db().select().from(schema.productVersions).where(eq(schema.productVersions.id, id));
  if (!version) back(form, "Versão não encontrada.");
  await db().transaction(async (tx) => {
    await tx
      .update(schema.productVersions)
      .set({ isCurrent: false })
      .where(eq(schema.productVersions.product, version.product));
    await tx.update(schema.productVersions).set({ isCurrent: true }).where(eq(schema.productVersions.id, id));
  });
  await done(form, admin.email, "files.current", version.version, `Versão ${version.version} marcada como atual.`);
}

export async function deleteVersionAction(form: FormData) {
  const admin = await requireAdmin();
  const id = Number(field(form, "versionId"));
  const [removed] = await db()
    .delete(schema.productVersions)
    .where(eq(schema.productVersions.id, id))
    .returning({ version: schema.productVersions.version });
  await done(form, admin.email, "files.delete", removed?.version ?? `#${id}`, "Versão apagada.");
}

// 2026-12-01: Admin → Clientes → cliente: editar o cadastro (nome, email, telefone, país).
export async function updateCustomerAction(form: FormData) {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, id));
  if (!user) back(form, "Cliente não encontrado.");
  const name = cleanName(field(form, "name")) || null;
  const country = field(form, "country").slice(0, 60) || null;
  const rawPhone = field(form, "phone");
  const phone = rawPhone ? normalizePhone(rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`) : null;
  if (rawPhone && !phone) back(form, "Telefone inválido: use o formato internacional, ex.: +55 11 96123-4567.");
  let email = normalizeEmail(field(form, "email"));
  if (!email) email = user.email;
  if (email !== user.email) {
    if (!EMAIL_RE.test(email) || isPlaceholderEmail(email)) back(form, "Email inválido.");
    const [other] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
    if (other) back(form, `Já existe outro cadastro com ${email}. Pra juntar as licenças, use "Trocar email" em Licenças.`);
  }
  // 18/12 (Alesson): @ do Telegram do cliente (liga aos grupos/funil do bot e aprova a entrada no grupo de clientes)
  const rawTg = field(form, "tg");
  const tgUsername = rawTg ? cleanTgUsername(rawTg) : null;
  if (rawTg && !tgUsername) back(form, "Telegram inválido: use o @ do cliente (ex.: @earthpk) ou o link t.me/earthpk.");
  if (tgUsername && tgUsername.toLowerCase() !== (user.tgUsername ?? "").toLowerCase()) {
    const [other] = await db().select({ email: schema.users.email }).from(schema.users).where(and(sql`lower(${schema.users.tgUsername}) = ${tgUsername.toLowerCase()}`, ne(schema.users.id, id)));
    if (other) back(form, `O Telegram @${tgUsername} já está no cadastro de ${other.email}.`);
  }
  await db().update(schema.users).set({ name, country, phone, email, tgUsername }).where(eq(schema.users.id, id));
  const tgSt = tgUsername ? await syncTgUsername(id, tgUsername) : null;
  const changes = [
    name !== user.name && `nome: ${user.name ?? "-"} → ${name ?? "-"}`,
    email !== user.email && `email: ${user.email} → ${email}`,
    phone !== user.phone && `telefone: ${user.phone ?? "-"} → ${phone ?? "-"}`,
    country !== user.country && `país: ${user.country ?? "-"} → ${country ?? "-"}`,
    (tgUsername ?? "") !== (user.tgUsername ?? "") && `telegram: ${user.tgUsername ? `@${user.tgUsername}` : "-"} → ${tgUsername ? `@${tgUsername}` : "-"}`,
  ].filter(Boolean);
  const tgMsg = tgSt
    ? ` Telegram @${tgUsername}: ${tgSt.groups ? `está em ${tgSt.groups} grupo(s) do bot` : "ainda não está nos grupos do bot"}${tgSt.started ? ", já abriu o bot" : ""}; o pedido pra entrar no grupo de clientes é aprovado pelo @.${tgSt.linked ? "" : " Pra ligar os avisos e o login pelo Telegram, mande pra ele o link de “Ligar o Telegram” (aba Contato)."}`
    : "";
  await done(form, admin.email, "customer.edit", `${email}: ${changes.join(" · ") || "sem mudança"}`, changes.length ? `Cadastro salvo.${tgMsg}` : "Nada mudou.");
}

// Desconecta o cliente de todos os aparelhos (ele entra de novo com o código no email).
export async function logoutCustomerAction(form: FormData) {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const [user] = await db().select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, id));
  if (!user) back(form, "Cliente não encontrado.");
  await db().delete(schema.sessions).where(eq(schema.sessions.userId, id));
  await done(form, admin.email, "customer.logout", user.email, "Cliente desconectado de todos os aparelhos.");
}

// 18/12 (Alesson): ficha do cliente → Contas MT4 → adicionar conta(s) que o cliente passou (ex.: Exness e Tickmill no seu IB).
// Liga na licença escolhida, guarda a corretora informada (vale até o robô conectar e mostrar o servidor). Licença cheia:
// só passa se marcar "aumentar o limite".
const ACC_BROKERS = ["exness", "tickmill", "fpmarkets", "vantage", "other"];
export async function addCustomerAccountsAction(form: FormData) {
  const admin = await requireAdmin();
  const userId = field(form, "userId");
  const [license] = await db().select().from(schema.licenses).where(eq(schema.licenses.id, field(form, "licenseId")));
  if (!license || license.userId !== userId) back(form, "Escolha uma licença deste cliente.");
  const logins = [...new Set(splitLogins(field(form, "logins")))];
  if (!logins.length) back(form, "Digite o número da conta MT4 (só os dígitos).");
  if (logins.some((l) => !/^\d{4,12}$/.test(l))) back(form, "Número de conta MT4 inválido: só dígitos, de 4 a 12.");
  const broker = ACC_BROKERS.includes(field(form, "broker")) ? field(form, "broker") : null;
  const current = await db().select({ login: schema.licenseAccounts.login }).from(schema.licenseAccounts).where(eq(schema.licenseAccounts.licenseId, license.id));
  const fresh = logins.filter((l) => !current.some((c) => c.login === l));
  if (!fresh.length) back(form, "Essas contas já estão nessa licença.");
  const taken = await loginsInUse(fresh, license.id);
  if (taken.length) back(form, `Já estão em outra licença: ${taken.join(", ")} (veja em Licenças).`);
  const need = current.length + fresh.length;
  const raise = field(form, "raise") === "1";
  if (need > license.maxAccounts && !raise) back(form, `A licença ${license.key} aceita ${license.maxAccounts} conta(s) e ficaria com ${need}. Marque "aumentar o limite" pra adicionar assim mesmo.`);
  await db().transaction(async (tx) => {
    if (need > license.maxAccounts) await tx.update(schema.licenses).set({ maxAccounts: need }).where(eq(schema.licenses.id, license.id));
    await tx.insert(schema.licenseAccounts).values(fresh.map((login) => ({ licenseId: license.id, product: license.product, login, brokerHint: broker })));
  });
  await done(
    form,
    admin.email,
    "license.accounts",
    `${license.key}: + ${fresh.join(", ")}${broker ? ` (${broker})` : ""}${need > license.maxAccounts ? ` · limite ${license.maxAccounts} → ${need}` : ""}`,
    `Conta(s) ${fresh.join(", ")} adicionada(s) à licença ${license.key}${need > license.maxAccounts ? ` (limite subiu pra ${need})` : ""}. O robô já funciona nelas.`,
  );
}
