"use server";

import { revalidatePath } from "next/cache";
import { parseMenuStyle, parseMobileDefault } from "@/lib/panel";
import { redirect } from "next/navigation";
import { EMAIL_RE, normalizeEmail, requireAdmin } from "@/lib/auth";
import { fetchDepositAddress, fetchKeyPermissions } from "@/lib/binance";
import {
  getAdminEmails,
  getAiKey,
  getAiSettings,
  SCAN_DAILY_OPTIONS,
  BIAS_EVERY_OPTIONS,
  REVIEW_DAILY_OPTIONS,
  REVIEW_EVERY_OPTIONS,
  getBinanceCreds,
  getBinanceSettings,
  getSetting,
  getSmtpConfig,
  getWallets,
  logEvent,
  seal,
  setSetting,
  type BinanceCreds,
  type WalletSettings,
} from "@/lib/config";
import { brandEmail } from "@/lib/email-layout";
import { sendEmail, verifySmtp } from "@/lib/email";
import { maskTail } from "@/lib/secret-box";
import { aiErrorOf, callClaude } from "@/lib/ai-analysis";
import { PAYMENT_METHODS, METHOD_LABELS, type MethodKey } from "@/lib/payment-methods";
import { syncBinance, testBinanceConnection } from "@/lib/payments";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// Volta pra aba de onde veio com o aviso (verde) ou erro (vermelho) no topo.
function back(tab: string, msg: string, error = false): never {
  revalidatePath("/admin", "layout");
  redirect(`/admin/settings/${tab}?${error ? "err" : "msg"}=${encodeURIComponent(msg)}`);
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

//=== Binance ==========================================================================================================

// Salva a chave SÓ depois de conferir com a Binance que ela é de leitura: chave com saque/trade é recusada.
export async function saveBinanceKeyAction(form: FormData) {
  const admin = await requireAdmin();
  const saved = await getBinanceSettings();
  const apiKey = field(form, "apiKey") || saved.apiKey || "";
  const newSecret = field(form, "apiSecret");
  const current = await getBinanceCreds();
  const apiSecret = newSecret || (current?.source === "admin" ? current.apiSecret : "");
  if (!/^[A-Za-z0-9]{20,128}$/.test(apiKey)) back("binance", "API Key inválida - cole a chave inteira, sem espaços.", true);
  if (!/^[A-Za-z0-9]{20,128}$/.test(apiSecret)) back("binance", "Secret Key inválida - cole a Secret Key inteira.", true);

  const creds: BinanceCreds = { apiKey, apiSecret, source: "admin" };
  let permissions;
  try {
    permissions = await fetchKeyPermissions(creds);
  } catch (error) {
    back("binance", `A Binance recusou a chave: ${errorText(error)}`, true);
  }
  if (permissions.withdrawals || permissions.trading || permissions.transfers) {
    const bad = [permissions.withdrawals && "saque", permissions.trading && "trade", permissions.transfers && "transferência"]
      .filter(Boolean)
      .join(", ");
    back("binance", `Por segurança, essa chave NÃO foi salva: ela tem ${bad} habilitado. Edite a chave na Binance e deixe só "Habilitar leitura".`, true);
  }
  if (!permissions.reading) back("binance", 'Essa chave está sem "Habilitar leitura". Ligue essa permissão na Binance.', true);

  const test = await testBinanceConnection(creds);
  await setSetting("binance_config", {
    ...saved,
    apiKey,
    apiSecretBox: seal(apiSecret),
    autoPay: saved.autoPay ?? true,
    savedAt: new Date().toISOString(),
    savedBy: admin.email,
    lastTest: test,
  });
  await logEvent(admin.email, "binance.key", `Chave salva (…${apiKey.slice(-4)}), IP restrito: ${permissions.ipRestrict ? "sim" : "não"}`);
  // Primeira leitura na hora, pra o status do painel já sair atualizado.
  await syncBinance().catch((error) => console.error("primeira leitura da Binance", error));
  back(
    "binance",
    permissions.ipRestrict
      ? "Chave conectada e conferida: só leitura, com IP restrito. ✅"
      : "Chave conectada (só leitura). Recomendado: restringir a chave ao IP do servidor na Binance.",
  );
}

export async function testBinanceAction() {
  const admin = await requireAdmin();
  const creds = await getBinanceCreds();
  if (!creds) back("binance", "Nenhuma chave configurada ainda.", true);
  const test = await testBinanceConnection(creds);
  await setSetting("binance_config", { ...(await getBinanceSettings()), lastTest: test });
  await logEvent(admin.email, "binance.test", test.ok ? "Conexão OK" : `Falhou: ${test.error}`);
  if (!test.ok) back("binance", `Falhou: ${test.error}`, true);
  back("binance", `Conexão OK - ${test.deposits24h ?? 0} depósito(s) nas últimas 24h${test.payOk ? ", Binance Pay OK" : ", Binance Pay sem acesso"}.`);
}

export async function syncBinanceNowAction() {
  const admin = await requireAdmin();
  const state = await syncBinance();
  await logEvent(admin.email, "binance.sync", JSON.stringify(state));
  if (!state.ok) back("binance", `Leitura falhou: ${state.error}`, true);
  back("binance", `Leitura feita: ${state.newDeposits ?? 0} recebimento(s) novo(s), ${state.matched ?? 0} pedido(s) pago(s).`);
}

export async function setAutoPayAction(form: FormData) {
  const admin = await requireAdmin();
  const autoPay = field(form, "autoPay") === "on";
  await setSetting("binance_config", { ...(await getBinanceSettings()), autoPay });
  await logEvent(admin.email, "binance.autopay", autoPay ? "Ligado" : "Desligado");
  back("binance", autoPay ? "Confirmação automática LIGADA." : "Confirmação automática DESLIGADA - pedidos voltam a ser aprovados à mão.");
}

export async function removeBinanceKeyAction() {
  const admin = await requireAdmin();
  const saved = await getBinanceSettings();
  await setSetting("binance_config", { autoPay: saved.autoPay });
  await logEvent(admin.email, "binance.remove", "Chave removida do painel");
  back("binance", "Chave removida. Lembre de apagar a chave também na Binance, se não for mais usar.");
}

//=== Carteiras ========================================================================================================

const ADDRESS_RULES: Partial<Record<MethodKey, RegExp>> = {
  binancePay: /^\d{6,12}$/,
  usdtTrc20: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
  usdtBep20: /^0x[0-9a-fA-F]{40}$/,
  usdtErc20: /^0x[0-9a-fA-F]{40}$/,
  usdc: /^0x[0-9a-fA-F]{40}$/,
  eth: /^0x[0-9a-fA-F]{40}$/,
  btc: /^(bc1[0-9a-z]{20,80}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/,
  ltc: /^(ltc1[0-9a-z]{20,80}|[LM3][1-9A-HJ-NP-Za-km-z]{26,33})$/,
};

export async function saveWalletsAction(form: FormData) {
  const admin = await requireAdmin();
  const next: WalletSettings = {};
  const problems: string[] = [];
  for (const m of PAYMENT_METHODS) {
    const value = field(form, `value_${m.key}`);
    const enabled = field(form, `enabled_${m.key}`) === "on";
    const self = field(form, `self_${m.key}`) === "on";
    if (enabled && !value) problems.push(`${METHOD_LABELS[m.key]}: ligado mas sem endereço`);
    if (value && ADDRESS_RULES[m.key] && !ADDRESS_RULES[m.key]!.test(value)) problems.push(`${METHOD_LABELS[m.key]}: formato não parece válido`);
    next[m.key] = { value, enabled, ...(self ? { self } : {}) };
  }
  if (problems.length) back("wallets", `Nada foi salvo. ${problems.join(" · ")}`, true);
  if (!Object.values(next).some((w) => w?.enabled)) back("wallets", "Deixe pelo menos uma forma de pagamento ligada.", true);

  const before = await getWallets();
  const changed = PAYMENT_METHODS.filter((m) => {
    const old = before.find((b) => b.key === m.key)!;
    return old.value !== next[m.key]!.value || old.enabled !== next[m.key]!.enabled || old.self !== Boolean(next[m.key]!.self);
  }).map((m) => METHOD_LABELS[m.key]);
  await setSetting("wallets", next);
  await logEvent(admin.email, "wallets.save", changed.length ? `Alterado: ${changed.join(", ")}` : "Sem mudanças");
  back("wallets", changed.length ? `Carteiras salvas (${changed.length} alteração(ões)). O checkout já mostra os novos dados.` : "Nada mudou.");
}

// Chave grátis do TronGrid (leitura da rede Tron pra carteira própria). Fica criptografada; vazio = remove.
export async function saveTronKeyAction(form: FormData) {
  const admin = await requireAdmin();
  const key = field(form, "tronKey");
  if (key && !/^[0-9a-f-]{20,64}$/i.test(key)) back("wallets", "A chave do TronGrid não parece válida (copie de trongrid.io → API Keys).", true);
  await setSetting("chain", key ? { tronKeyBox: seal(key), tronKeyHint: maskTail(key), savedAt: new Date().toISOString(), savedBy: admin.email } : {});
  await logEvent(admin.email, "chain.tronKey", key ? "salva" : "removida");
  back("wallets", key ? "Chave do TronGrid salva." : "Chave do TronGrid removida.");
}

// Compara cada carteira com o endereço de depósito que a Binance informa pra conta conectada.
export async function verifyWalletsAction() {
  const admin = await requireAdmin();
  const creds = await getBinanceCreds();
  if (!creds) back("wallets", "Conecte a Binance primeiro (aba Binance) pra conferir as carteiras.", true);
  const wallets = await getWallets();
  const results: Partial<Record<MethodKey, "ok" | "different" | "error">> = {};
  const binanceAddresses: Partial<Record<MethodKey, string>> = {};
  for (const w of wallets) {
    if (!w.binance || !w.value || w.self) continue; // carteira própria não é da Binance
    try {
      const address = await fetchDepositAddress(creds, w.binance.coin, w.binance.network);
      binanceAddresses[w.key] = address;
      results[w.key] = address.toLowerCase() === w.value.toLowerCase() ? "ok" : "different";
    } catch {
      results[w.key] = "error";
    }
  }
  await setSetting("binance_config", {
    ...(await getBinanceSettings()),
    walletCheck: { at: new Date().toISOString(), results, binanceAddresses },
  });
  const different = Object.values(results).filter((r) => r === "different").length;
  await logEvent(admin.email, "wallets.verify", JSON.stringify(results));
  back("wallets", different ? `${different} carteira(s) diferente(s) do endereço atual da Binance - veja abaixo.` : "Conferido: as carteiras batem com a sua conta Binance. ✅", different > 0);
}

//=== Email ============================================================================================================

export async function saveSmtpAction(form: FormData) {
  const admin = await requireAdmin();
  const saved = (await getSetting("smtp")) ?? {};
  const host = field(form, "host");
  const port = Number(field(form, "port"));
  const user = normalizeEmail(field(form, "user"));
  const fromName = field(form, "fromName") || "Ai X TradeX";
  const pass = field(form, "pass");
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) back("email", "Servidor ou porta inválidos.", true);
  if (!EMAIL_RE.test(user)) back("email", "Email de envio inválido.", true);

  const current = await getSmtpConfig();
  const candidate = { host, port, user, pass: pass || current.pass, from: `${fromName} <${user}>`, source: "admin" as const };
  try {
    await verifySmtp(candidate);
  } catch (error) {
    back("email", `O servidor de email recusou: ${errorText(error)}. Nada foi salvo.`, true);
  }
  await setSetting("smtp", {
    host,
    port,
    user,
    from: candidate.from,
    passBox: pass ? seal(pass) : saved.passBox,
  });
  await logEvent(admin.email, "email.save", `${user} via ${host}:${port}${pass ? " (senha nova)" : ""}`);
  back("email", "Email salvo e conferido com o servidor. ✅");
}

export async function sendTestEmailAction(form: FormData) {
  const admin = await requireAdmin();
  const to = normalizeEmail(field(form, "to") || admin.email);
  if (!EMAIL_RE.test(to)) back("email", "Email de destino inválido.", true);
  try {
    await sendEmail({
      to,
      subject: "Teste de email - Ai X TradeX",
      text: "Se você recebeu esta mensagem, o envio de emails do portal está funcionando (códigos de login e confirmações de pagamento).",
      html: brandEmail({
        lang: "pt",
        preheader: "O envio de emails do portal está funcionando.",
        eyebrow: "Teste",
        title: "Email funcionando ✅",
        blocks: [{ kind: "p", html: "Se você recebeu esta mensagem, o envio de emails do portal está funcionando (códigos de login e confirmações de pagamento)." }],
      }),
    });
  } catch (error) {
    back("email", `Falhou: ${errorText(error)}`, true);
  }
  await logEvent(admin.email, "email.test", to);
  back("email", `Email de teste enviado pra ${to}. Confira a caixa de entrada (e o spam).`);
}

//=== Administradores ==================================================================================================

export async function addAdminAction(form: FormData) {
  const admin = await requireAdmin();
  const email = normalizeEmail(field(form, "email"));
  if (!EMAIL_RE.test(email)) back("admins", "Email inválido.", true);
  const { owners, extra } = await getAdminEmails();
  if (owners.includes(email) || extra.includes(email)) back("admins", "Esse email já é administrador.", true);
  await setSetting("admins", { emails: [...extra, email] });
  await logEvent(admin.email, "admins.add", email);
  back("admins", `${email} agora é administrador. Ele entra em app.aixtradex.com/admin com código no email.`);
}

export async function removeAdminAction(form: FormData) {
  const admin = await requireAdmin();
  const email = normalizeEmail(field(form, "email"));
  const { owners, extra } = await getAdminEmails();
  if (owners.includes(email)) back("admins", "Administrador principal (definido no servidor) não pode ser removido por aqui.", true);
  await setSetting("admins", { emails: extra.filter((e) => e !== email) });
  await logEvent(admin.email, "admins.remove", email);
  back("admins", `${email} não é mais administrador.`);
}

//=== IA (Claude) ======================================================================================================

// Chave da API da Anthropic (console.anthropic.com → API Keys). Testa com uma chamada curta antes de salvar; fica criptografada.
export async function saveAiKeyAction(form: FormData) {
  const admin = await requireAdmin();
  const key = field(form, "apiKey");
  if (!/^sk-ant-[A-Za-z0-9_-]{20,200}$/.test(key)) back("ai", "Chave inválida - cole a chave inteira (começa com sk-ant-).", true);
  // (o redirect do back() não pode ficar dentro do try: ele funciona lançando um erro)
  let problem = "";
  try {
    const r = await callClaude(key, "Responda só: OK", "Teste de conexão.");
    if (!r.ok) problem = "A API respondeu, mas sem texto. Tente de novo em alguns minutos.";
  } catch (error) {
    problem =
      aiErrorOf(error) === "auth"
        ? "A Anthropic recusou essa chave. Confira se copiou inteira e se a conta tem crédito."
        : `Não deu pra testar agora: ${errorText(error)}`;
  }
  if (problem) back("ai", problem, true);
  const saved = await getAiSettings();
  await setSetting("ai", { ...saved, apiKeyBox: seal(key), keyHint: key.slice(-4), savedAt: new Date().toISOString(), savedBy: admin.email, lastTest: { at: new Date().toISOString(), ok: true } });
  await logEvent(admin.email, "ai.key", `Chave da IA salva (…${key.slice(-4)})`);
  back("ai", "Chave conferida e salva. A análise por IA já está ligada. ✅");
}

export async function testAiAction() {
  const admin = await requireAdmin();
  const creds = await getAiKey();
  if (!creds) back("ai", "Nenhuma chave configurada ainda.", true);
  let test: { at: string; ok: boolean; error?: string };
  try {
    const r = await callClaude(creds!.key, "Responda só: OK", "Teste de conexão.");
    test = { at: new Date().toISOString(), ok: r.ok, error: r.ok ? undefined : r.error };
  } catch (error) {
    test = { at: new Date().toISOString(), ok: false, error: errorText(error).slice(0, 200) };
  }
  await setSetting("ai", { ...(await getAiSettings()), lastTest: test });
  await logEvent(admin.email, "ai.test", test.ok ? "Conexão OK" : `Falhou: ${test.error}`);
  back("ai", test.ok ? "Conexão com a IA OK." : `Falhou: ${test.error}`, !test.ok);
}

export async function saveAiLimitAction(form: FormData) {
  const admin = await requireAdmin();
  const n = Number(field(form, "clientDaily"));
  if (!Number.isInteger(n) || n < 0 || n > 20) back("ai", "Escolha de 0 a 20 análises por dia.", true);
  await setSetting("ai", { ...(await getAiSettings()), clientDaily: n });
  await logEvent(admin.email, "ai.limit", `Análises por conta a cada 24 h (clientes): ${n}`);
  back("ai", n === 0 ? "Clientes não geram análise (só você)." : `Clientes podem gerar até ${n} análise(s) por conta a cada 24 h.`);
}

export async function saveScanLimitAction(form: FormData) {
  const admin = await requireAdmin();
  const n = Number(field(form, "scanDaily"));
  if (!SCAN_DAILY_OPTIONS.includes(n)) back("ai", "Escolha um dos valores da lista.", true);
  await setSetting("ai", { ...(await getAiSettings()), scanDaily: n });
  await logEvent(admin.email, "ai.scanLimit", `Leituras de velas por conta a cada 24 h (clientes): ${n === 0 ? "sem limite" : n}`);
  back("ai", n === 0 ? "Leituras de velas sem limite pros clientes." : `Clientes podem pedir até ${n} leituras de pares por conta a cada 24 h.`);
}

export async function saveBiasEveryAction(form: FormData) {
  const admin = await requireAdmin();
  const n = Number(field(form, "biasEvery"));
  if (!BIAS_EVERY_OPTIONS.includes(n)) back("ai", "Escolha um dos valores da lista.", true);
  await setSetting("ai", { ...(await getAiSettings()), biasEvery: n });
  await logEvent(admin.email, "ai.bias", n === 0 ? "Trader sênior (viés do dia) desligado" : `Trader sênior relê cada ativo a cada ${n} h`);
  back("ai", n === 0 ? "Trader sênior desligado: a Mesa segue sem o viés do dia." : `Trader sênior relê cada ativo a cada ${n} h.`);
}

export async function saveUiAction(form: FormData) {
  const admin = await requireAdmin();
  const adminMenu = parseMenuStyle(field(form, "adminMenu"));
  const clientMenu = parseMenuStyle(field(form, "clientMenu"));
  // 2026-12-06: menu do celular de cada painel; "valer pra todos" troca o rev e as escolhas antigas de cada pessoa caem
  const adminMobile = parseMobileDefault(field(form, "adminMobile"));
  const clientMobile = parseMobileDefault(field(form, "clientMobile"));
  const force = field(form, "forceMobile") === "on";
  const prev = await getSetting("ui");
  const mobileRev = force ? Math.floor(Date.now() / 1000) : (prev?.mobileRev ?? 0);
  const feedDesktop = field(form, "feedDesktop") === "closed" ? "closed" : "open";
  // 2026-12-15: botão "Menu" flutuante da Home (computador) - posição e jeito de abrir
  const homeMenuPos = (["top", "right", "left", "bottom"] as const).find((v) => v === field(form, "homeMenuPos")) ?? "right";
  const homeMenuStyle = field(form, "homeMenuStyle") === "panel" ? "panel" : "drawer";
  await setSetting("ui", { adminMenu, clientMenu, adminMobile, clientMobile, mobileRev, feedDesktop, homeMenuPos, homeMenuStyle });
  await logEvent(
    admin.email,
    "ui.menu",
    `Menu no computador: admin ${adminMenu}, clientes ${clientMenu} · celular: admin ${adminMobile}, clientes ${clientMobile}${force ? " (valendo pra todos)" : ""} · faixa de notícias ${feedDesktop === "closed" ? "fechada" : "aberta"} · menu da Home ${homeMenuPos}/${homeMenuStyle}`
  );
  revalidatePath("/", "layout");
  back("appearance", force ? "Aparência salva e o menu do celular já vale pra todo mundo, inclusive quem tinha trocado." : "Aparência salva. Já vale no seu painel e no dos clientes.");
}

export async function saveBiasNewsAction(form: FormData) {
  const admin = await requireAdmin();
  const on = field(form, "biasNews") === "on";
  await setSetting("ai", { ...(await getAiSettings()), biasNews: on });
  await logEvent(admin.email, "ai.biasNews", on ? "Trader sênior lê notícias e calendário" : "Trader sênior sem notícias");
  back("ai", on ? "O trader sênior passa a ler as notícias quentes e o calendário antes de cada leitura." : "Notícias desligadas: o trader sênior lê só o gráfico.");
}

export async function saveReviewDailyAction(form: FormData) {
  const admin = await requireAdmin();
  const n = Number(field(form, "reviewDaily"));
  if (!REVIEW_DAILY_OPTIONS.includes(n)) back("ai", "Escolha um dos valores da lista.", true);
  await setSetting("ai", { ...(await getAiSettings()), reviewDaily: n });
  await logEvent(admin.email, "ai.review", n === 0 ? "Comentarista IA desligado" : `Comentarista IA: até ${n} comentários por conta a cada 24 h`);
  back("ai", n === 0 ? "Comentarista IA desligado." : `Comentarista IA: até ${n} comentários por conta a cada 24 h.`);
}

export async function saveReviewEveryAction(form: FormData) {
  const admin = await requireAdmin();
  const n = Number(field(form, "reviewEvery"));
  if (!REVIEW_EVERY_OPTIONS.includes(n)) back("ai", "Escolha um dos valores da lista.", true);
  await setSetting("ai", { ...(await getAiSettings()), reviewEvery: n });
  const what = n === 0 ? "um comentário por operação (e os momentos ao vivo)" : `um resumo das operações fechadas a cada ${n} minutos`;
  await logEvent(admin.email, "ai.reviewEvery", `Comentarista IA: ${what}`);
  back("ai", `Comentarista IA: ${what}.`);
}

export async function removeAiKeyAction() {
  const admin = await requireAdmin();
  const saved = await getAiSettings();
  await setSetting("ai", { clientDaily: saved.clientDaily, scanDaily: saved.scanDaily, biasEvery: saved.biasEvery, reviewDaily: saved.reviewDaily, reviewEvery: saved.reviewEvery, biasNews: saved.biasNews });
  await logEvent(admin.email, "ai.remove", "Chave da IA removida");
  back("ai", "Chave removida. Lembre de apagar a chave também no console da Anthropic, se não for mais usar.");
}

//=== Oferta de lançamento ===============================================================================================

export async function saveFounderAction(form: FormData) {
  const admin = await requireAdmin();
  // campos de data e hora chegam no horário de Brasília (UTC-3)
  const br = (v: string) => new Date(`${v}:00-03:00`);
  const startsAt = br(field(form, "startsAt"));
  const endsAt = br(field(form, "endsAt"));
  const num = (k: string) => Math.round(Number(field(form, k)));
  const value = {
    enabled: form.get("enabled") === "on",
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    seats: num("seats"),
    monthly: num("monthly"),
    lifetime: num("lifetime"),
    coupon: field(form, "coupon").toUpperCase(),
    couponOff: num("couponOff"),
    couponUses: num("couponUses"),
    audience: field(form, "audience") === "public" ? ("public" as const) : ("clients" as const),
  };
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) back("founder", "Confira as datas: o fim tem que ser depois do começo.", true);
  if (![value.seats, value.monthly, value.lifetime].every((n) => Number.isFinite(n) && n > 0)) back("founder", "Vagas e preços precisam ser maiores que zero.", true);
  if (!/^[A-Z0-9]{3,30}$/.test(value.coupon) || !(value.couponOff >= 0) || !(value.couponUses >= 0)) back("founder", "Confira o cupom (só letras e números).", true);
  await setSetting("founder", value);
  await logEvent(
    admin.email,
    "founder.save",
    `Oferta de lançamento ${value.enabled ? "ligada" : "desligada"} (${value.audience === "public" ? "todo mundo" : "só clientes ativos"}): Vitalícia $${value.lifetime}, Mensal $${value.monthly}, ${value.seats} vagas, cupom ${value.coupon} -$${value.couponOff} (${value.couponUses} usos)`
  );
  back("founder", "Oferta de lançamento salva.");
}

// 2026-12-03: atalhos da oferta - prorrogar 1 ou 3 dias (a partir do fim atual, ou de agora se já acabou) ou encerrar agora.
export async function founderQuickAction(form: FormData) {
  const admin = await requireAdmin();
  const op = field(form, "op");
  const { founderConfig } = await import("@/lib/founder");
  const c = await founderConfig();
  const now = Date.now();
  let endsAt: Date;
  if (op === "plus1" || op === "plus3") {
    const from = Math.max(now, new Date(c.endsAt).getTime());
    endsAt = new Date(from + (op === "plus1" ? 1 : 3) * 86_400_000);
  } else if (op === "end") endsAt = new Date(now);
  else back("founder", "Ação desconhecida.", true);
  await setSetting("founder", { ...c, endsAt: endsAt.toISOString(), ...(op !== "end" ? { enabled: true } : {}) });
  const br = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(endsAt);
  await logEvent(admin.email, "founder.quick", op === "end" ? `Oferta encerrada agora (${br})` : `Oferta prorrogada até ${br}`);
  back("founder", op === "end" ? "Oferta encerrada agora." : `Oferta prorrogada até ${br} (horário de Brasília).`);
}

// 2026-11-30: limite diário de gasto da IA (US$) e o aviso no sininho ao chegar em X% dele.
export async function saveAiBudgetAction(form: FormData) {
  const admin = await requireAdmin();
  const daily = Number(String(field(form, "daily")).replace(",", "."));
  const alertPct = Number(field(form, "alertPct"));
  if (!Number.isFinite(daily) || daily < 0 || daily > 500) back("ai", "Limite inválido (de 0 a 500 dólares por dia; 0 = sem limite).", true);
  if (![50, 70, 80, 90].includes(alertPct)) back("ai", "Escolha um dos avisos da lista.", true);
  await setSetting("aiBudget", { daily, alertPct });
  await setSetting("aiBudgetState", {});
  await logEvent(admin.email, "ai.budget", daily ? `Limite da IA: $${daily.toFixed(2)}/dia, aviso em ${alertPct}%` : "Limite da IA desligado");
  back("ai", daily ? `Limite salvo: $${daily.toFixed(2)} por dia, aviso no sininho em ${alertPct}%.` : "Limite desligado: a IA não para por gasto.");
}

// 2026-12-06: Ai X Book - quais contas do admin aparecem na página pública /book (lib/book.ts confere de novo que são do admin)
export async function saveBookAction(form: FormData) {
  const admin = await requireAdmin();
  const { bookCandidates } = await import("@/lib/book");
  const allowed = new Set((await bookCandidates()).map((c) => c.login));
  const chosen = form.getAll("on").map(String).filter((l) => allowed.has(l)).slice(0, 12);
  const accounts = chosen.map((login) => {
    const label = String(form.get(`label_${login}`) ?? "").trim().slice(0, 60);
    const since = String(form.get(`since_${login}`) ?? "").trim();
    return { login, label, ...(/^\d{4}-\d{2}-\d{2}$/.test(since) ? { since } : {}) };
  });
  await setSetting("book", { accounts });
  await logEvent(admin.email, "book.save", accounts.length ? `Ai X Book: ${accounts.map((a) => `${a.login}${a.label ? ` (${a.label})` : ""}`).join(", ")}` : "Ai X Book sem contas publicadas");
  revalidatePath("/", "layout");
  back("book", accounts.length ? `Ai X Book salvo: ${accounts.length} conta(s) publicada(s).` : "Ai X Book salvo sem contas (a página mostra só a conta virtual dos sinais).");
}

//=== Exness parceiro (16/12) ============================================================================================
// Login da área de parceiro da Exness: confere se o cliente está vinculado ao IB (desconto de corretora parceira).

export async function saveExnessAction(form: FormData) {
  const admin = await requireAdmin();
  const { exnessLogin, forgetExnessToken, getExnessSettings } = await import("@/lib/exness-partner");
  const login = field(form, "login");
  const password = String(form.get("password") ?? "");
  if (!login || !password) back("exness", "Preencha o email e a senha da área de parceiro.", true);
  const r = await exnessLogin(login, password);
  if (!r.ok) {
    back("exness", r.auth ? `A Exness recusou esse login. Confira o email e a senha da área de parceiro (my.exnessaffiliates.com). ${r.error}` : `Não deu pra falar com a Exness agora: ${r.error}`, true);
  }
  forgetExnessToken();
  const saved = await getExnessSettings();
  await setSetting("exness_partner", { ...saved, login, passBox: seal(password), savedAt: new Date().toISOString(), savedBy: admin.email, lastTest: { at: new Date().toISOString(), ok: true } });
  await logEvent(admin.email, "exness.save", `Login da área de parceiro Exness salvo (${maskTail(login, 6)})`);
  back("exness", "Login conferido com a Exness e salvo (senha criptografada). ✅");
}

export async function testExnessAction() {
  const admin = await requireAdmin();
  const { exnessTest, forgetExnessToken, getExnessSettings } = await import("@/lib/exness-partner");
  forgetExnessToken();
  const r = await exnessTest();
  const test = { at: new Date().toISOString(), ok: r.ok, error: r.ok ? undefined : r.error.slice(0, 200) };
  await setSetting("exness_partner", { ...(await getExnessSettings()), lastTest: test });
  await logEvent(admin.email, "exness.test", r.ok ? "Conexão OK" : `Falhou: ${test.error}`);
  back("exness", r.ok ? "Conexão com a Exness OK." : `Falhou: ${test.error}`, !r.ok);
}

export async function removeExnessAction() {
  const admin = await requireAdmin();
  const { forgetExnessToken } = await import("@/lib/exness-partner");
  forgetExnessToken();
  await setSetting("exness_partner", {});
  await logEvent(admin.email, "exness.remove", "Login da área de parceiro Exness removido");
  back("exness", "Login removido do portal.");
}

export async function checkExnessClientAction(form: FormData) {
  await requireAdmin();
  const { exnessAffiliation } = await import("@/lib/exness-partner");
  const email = normalizeEmail(field(form, "email"));
  if (!EMAIL_RE.test(email)) back("exness", "Email inválido.", true);
  const r = await exnessAffiliation(email, true);
  if (!r.ok) back("exness", `Não deu pra conferir: ${r.error}`, true);
  const ok = r as Extract<typeof r, { ok: true }>;
  back(
    "exness",
    ok.affiliated
      ? `✅ ${email} está no seu IB${ok.accounts.length ? ` · contas: ${ok.accounts.join(", ")}` : ""}`
      : `${email} NÃO está vinculado ao seu IB na Exness.`,
    !ok.affiliated
  );
}

// 16/12: Visão geral das Configurações - clientes no IB da Exness
export async function syncExnessNowAction() {
  const admin = await requireAdmin();
  const { syncExnessClients } = await import("@/lib/exness-partner");
  const r = await syncExnessClients(60);
  await logEvent(admin.email, "exness.sync", `Conferência dos clientes na Exness: ${r.checked}`);
  revalidatePath("/admin", "layout");
  redirect(`/admin/settings?msg=${encodeURIComponent(`Conferi ${r.checked} cadastro(s) na Exness.`)}`);
}

// Mensal de cliente confirmado no IB da Exness: marca a licença com a corretora = a renovação sai com o desconto de parceira
export async function applyPartnerDiscountAction(form: FormData) {
  const admin = await requireAdmin();
  const { db, schema } = await import("@/lib/db");
  const { and, eq } = await import("drizzle-orm");
  const licenseId = field(form, "licenseId");
  const [row] = await db()
    .select({ plan: schema.licenses.plan, broker: schema.licenses.broker, ib: schema.users.exnessIb, email: schema.users.email })
    .from(schema.licenses)
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(eq(schema.licenses.id, licenseId));
  let msg = "";
  if (!row) msg = "Licença não encontrada.";
  else if (row.plan !== "monthly") msg = "Só a Mensal tem desconto na renovação.";
  else if (row.ib !== "ok") msg = "A Exness não confirmou esse cliente no seu IB.";
  if (msg) redirect(`/admin/settings?err=${encodeURIComponent(msg)}`);
  await db().update(schema.licenses).set({ broker: "exness" }).where(and(eq(schema.licenses.id, licenseId), eq(schema.licenses.plan, "monthly")));
  await logEvent(admin.email, "exness.discount", `Desconto de parceira Exness ligado na Mensal de ${row!.email}`);
  revalidatePath("/admin", "layout");
  redirect(`/admin/settings?msg=${encodeURIComponent(`Desconto ligado: a próxima renovação de ${row!.email} sai 20% mais barata.`)}`);
}
