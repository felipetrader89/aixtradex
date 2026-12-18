import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// Clientes (e você, como admin — o papel de admin vem da env ADMIN_EMAILS).
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  country: text("country"),
    // 2026-12-01: telefone no formato internacional (+5511961234567), obrigatório no cadastro
    phone: text("phone"),
    // 2026-12-02: avatar escolhido no Perfil (robozinho m1..m6 / f1..f6 - ver components/brand/RobotAvatar.tsx)
    avatar: text("avatar"),
  // Última vez que o cliente abriu o portal (atualizado no máximo 1x por minuto) - mostra quem está online no admin.
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  // Admin: até qual item do feed de atividade ele já viu (o sininho conta o que vier depois).
  activitySeenId: integer("activity_seen_id").notNull().default(0),
  // 2026-12-05 PROGRAMA DE INDICAÇÃO: quem indicou este cliente (users.id) e quando ficou ligado
  referredBy: uuid("referred_by"),
  referredAt: timestamp("referred_at", { withTimezone: true }),
  // 2026-12-16: cliente no IB da Exness (lib/exness-partner.ts syncExnessClients): ok | no | error, contas dele sob o parceiro
  exnessIb: text("exness_ib"),
  exnessAccounts: text("exness_accounts").array().notNull().default([]),
  exnessCheckedAt: timestamp("exness_checked_at", { withTimezone: true }),
  // 2026-12-17: pediu pra não receber emails de divulgação (semanal, funil Exness) pelo link do email
  mailOptOutAt: timestamp("mail_opt_out_at", { withTimezone: true }),
  // 2026-12-17: Telegram ligado ao cadastro pelo botão "Conectar Telegram" do Perfil (chat do bot) e se quer os avisos por lá
  tgChat: text("tg_chat"),
  tgNotify: boolean("tg_notify").notNull().default(true),
  // 2026-12-18: @ do Telegram digitado na ficha do cliente (sem o @), liga ao bot/grupos quando ele aparecer
  tgUsername: text("tg_username"),
  createdAt: createdAt(),
});

// Código de 6 dígitos enviado por email pro login (guardado só o hash).
export const loginCodes = pgTable(
  "login_codes",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("login_codes_email_idx").on(t.email)]
);

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

// Pedido feito no checkout. "pending" até o pagamento ser confirmado (manual no admin ou automático pela Binance).
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    product: text("product").notNull(),
    plan: text("plan", { enum: ["monthly", "lifetime", "trial"] }).notNull(),
    tier: text("tier", { enum: ["full", "start", "pro"] }).notNull().default("full"), // 2026-12-10: plano Start
    // Passe de teste: quantos dias esse pedido libera (1, 3 ou 7).
    passDays: integer("pass_days"),
    // Crédito de passes de teste descontado neste pedido (Mensal/Vitalícia).
    creditUsd: numeric("credit_usd", { precision: 12, scale: 2 }).notNull().default("0"),
    // 2026-11-29: oferta de fundador ("founder" = preço promocional do lançamento) e cupom usado (ex.: FUNDADOR).
    promo: text("promo"),
    coupon: text("coupon"),
    amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
    // Valor exato a pagar em USDT/USDC: preço + centavos únicos (ex.: 99.37), pra Binance achar o pedido pelo depósito.
    payAmount: numeric("pay_amount", { precision: 12, scale: 2 }),
    // Idioma do site na hora da compra (emails de confirmação saem nele).
    locale: text("locale"),
    broker: text("broker"),
    // 16/12: desconto da Exness conferido na API de parceiro (lib/exness-partner.ts): email usado lá e resultado ok/no/error
    brokerEmail: text("broker_email"),
    brokerCheck: text("broker_check"),
    mt4Logins: text("mt4_logins").array().notNull().default([]),
    // Renovação de uma licença mensal já existente.
    licenseId: uuid("license_id"),
    status: text("status", { enum: ["pending", "paid", "cancelled"] }).notNull().default("pending"),
    paymentMethod: text("payment_method"),
    paymentRef: text("payment_ref"),
    // 2026-12-05: pedido de ADICIONAL ("slot" = estratégias extras, "account" = contas MT4 extras) da licença license_id
    addon: text("addon"),
    qty: integer("qty").notNull().default(1),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("orders_user_idx").on(t.userId),
    index("orders_status_idx").on(t.status),
    // Dois pedidos pendentes nunca têm o mesmo valor exato.
    uniqueIndex("orders_pending_pay_amount_uq").on(t.payAmount).where(sql`status = 'pending'`),
  ]
);

export const licenses = pgTable(
  "licenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    product: text("product").notNull(),
    plan: text("plan", { enum: ["monthly", "lifetime", "trial"] }).notNull(),
    status: text("status", { enum: ["active", "suspended"] }).notNull().default("active"),
    maxAccounts: integer("max_accounts").notNull(),
    // Corretora parceira (IB) — mantém o desconto recorrente nas renovações da mensal.
    broker: text("broker"),
    // null = vitalícia.
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    // Quantas vezes o CLIENTE já trocou uma conta MT4 cadastrada por outra (limite em FREE_ACCOUNT_SWAPS).
    // Preencher vaga vazia não conta. Troca feita pelo admin não conta e o admin pode zerar.
    accountSwapsUsed: integer("account_swaps_used").notNull().default(0),
    // 2026-12-05 ADICIONAIS (lib/addons.ts): estratégias extras (US$10 cada por 30 dias, valem em todas as contas da licença)
    // e contas MT4 extras (US$49: todo mês na Mensal - entra na renovação -, uma vez só na Vitalícia).
    extraSlots: integer("extra_slots").notNull().default(0),
    extraSlotsUntil: timestamp("extra_slots_until", { withTimezone: true }),
    extraAccounts: integer("extra_accounts").notNull().default(0),
    // 2026-12-09: estratégias de bônus que não vencem (Vitalícia comprada na oferta de lançamento = +3; lib/offers.ts)
    bonusSlots: integer("bonus_slots").notNull().default(0),
    // 2026-12-10: "start" = plano Start (Mensal de entrada, US$49: 1 conta MT4, 3 estratégias, sem Ai X Signals); "full" = o resto
    tier: text("tier", { enum: ["full", "start", "pro"] }).notNull().default("full"),
    // 2026-12-06 TESTE GRÁTIS (lib/trial.ts): só em conta demo; o relógio de 72 h começa na 1ª conexão do robô
    freeTrial: boolean("free_trial").notNull().default(false),
    trialStartedAt: timestamp("trial_started_at", { withTimezone: true }),
    // etapas dos emails automáticos do teste já enviadas (lib/trial-nurture.ts)
    trialMail: text("trial_mail").array().notNull().default(sql`'{}'::text[]`),
    // 2026-12-08: emails do primeiro acesso já enviados (lib/onboarding-nudge.ts) e quando saiu o último (boas-vindas também marca)
    onboardMail: text("onboard_mail").array().notNull().default(sql`'{}'::text[]`),
    onboardMailAt: timestamp("onboard_mail_at", { withTimezone: true }),
    // 2026-12-14 (Alesson): VITALÍCIA = robô + 10 estratégias + 5 contas pra sempre; as FERRAMENTAS PRO (sala de sinais completa,
    // Mesa Pro, Price Action, estratégia de notícias) vêm incluídas por 3 meses e depois são US$29/mês (adicional "pro").
    // null = sem prazo (licença sem a regra). Quem já tinha a Vitalícia conta a partir de 18/12/2026. Lembretes em proMail.
    proUntil: timestamp("pro_until", { withTimezone: true }),
    proMail: text("pro_mail").array().notNull().default(sql`'{}'::text[]`),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("licenses_user_idx").on(t.userId)]
);

// Contas MT4 liberadas em cada licença. O robô consulta por aqui.
export const licenseAccounts = pgTable(
  "license_accounts",
  {
    id: serial("id").primaryKey(),
    licenseId: uuid("license_id")
      .notNull()
      .references(() => licenses.id, { onDelete: "cascade" }),
    product: text("product").notNull(),
    login: text("login").notNull(),
    lastCheckAt: timestamp("last_check_at", { withTimezone: true }),
    lastIp: text("last_ip"),
    lastEaVersion: text("last_ea_version"),
    lastServer: text("last_server"),
    // 2026-12-18: corretora informada pelo admin ao adicionar a conta na ficha (exness, tickmill...) - vale até o robô conectar
    brokerHint: text("broker_hint"),
    createdAt: createdAt(),
  },
  // Uma conta MT4 só pode estar em uma licença por produto.
  (t) => [uniqueIndex("license_accounts_product_login_uq").on(t.product, t.login)]
);

// Versões do robô pra download. O arquivo fica no próprio banco (base64), já que .ex4/.zip são pequenos.
export const productVersions = pgTable("product_versions", {
  id: serial("id").primaryKey(),
  product: text("product").notNull(),
  version: text("version").notNull(),
  notes: text("notes"),
  // Observações por idioma ({ pt, en, es }); o cliente vê a do idioma dele (cai em `notes` se faltar).
  notesI18n: jsonb("notes_i18n").$type<Partial<Record<"pt" | "en" | "es", string>>>(),
  fileName: text("file_name").notNull(),
  size: integer("size").notNull(),
  isCurrent: boolean("is_current").notNull().default(false),
  createdAt: createdAt(),
});

// Arquivo do robô por idioma (pt/en/es). lang "" = arquivo único, sem idioma (versões antigas).
export const productFiles = pgTable(
  "product_files",
  {
    versionId: integer("version_id")
      .notNull()
      .references(() => productVersions.id, { onDelete: "cascade" }),
    lang: text("lang").notNull().default(""),
    size: integer("size").notNull().default(0),
    dataBase64: text("data_base64").notNull(),
  },
  (t) => [primaryKey({ columns: [t.versionId, t.lang] })]
);

// 2026-12-01: quem baixou cada versão do robô (o aviso de atualização no painel do cliente some depois do download
// e da conta aparecer rodando a versão nova).
export const robotDownloads = pgTable(
  "robot_downloads",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    versionId: integer("version_id")
      .notNull()
      .references(() => productVersions.id, { onDelete: "cascade" }),
    lang: text("lang"),
    createdAt: createdAt(),
  },
  (t) => [index("robot_downloads_user_idx").on(t.userId, t.versionId)]
);

// Depósitos lidos da Binance (rede: USDT/USDC; Binance Pay). "matched" = pagou um pedido sozinho;
// "unmatched" = valor não bateu com nenhum pedido (admin decide); "ignored" = admin marcou como não sendo de cliente.
export const cryptoDeposits = pgTable(
  "crypto_deposits",
  {
    id: serial("id").primaryKey(),
    source: text("source", { enum: ["deposit", "pay", "chain", "manual"] }).notNull(), // manual = pagamento antigo registrado no admin (17/12)
    externalId: text("external_id").notNull().unique(),
    coin: text("coin").notNull(),
    network: text("network"),
    amount: numeric("amount", { precision: 20, scale: 8 }).notNull(),
    txId: text("tx_id"),
    sender: text("sender"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    status: text("status", { enum: ["matched", "unmatched", "ignored"] }).notNull().default("unmatched"),
    orderId: uuid("order_id").references(() => orders.id),
    createdAt: createdAt(),
  },
  (t) => [index("crypto_deposits_status_idx").on(t.status)]
);

// Configurações e estado simples (ex.: última leitura da Binance).
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Histórico do admin: quem mudou o quê (configurações, aprovações, licenças). Só leitura na aba Sistema.
export const adminEvents = pgTable(
  "admin_events",
  {
    id: serial("id").primaryKey(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    detail: text("detail"),
    createdAt: createdAt(),
  },
  (t) => [index("admin_events_created_idx").on(t.createdAt)]
);

// Últimos dados de cada conta MT4, enviados pelo robô junto com a consulta de licença (a cada 5 min).
// Dias pelo horário da corretora. Resultado = trades fechados; saldo no início do período já desconta depósitos/saques.
export const accountStats = pgTable(
  "account_stats",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    company: text("company"),
    server: text("server"),
    currency: text("currency"),
    leverage: integer("leverage"),
    balance: numeric("balance", { precision: 18, scale: 2 }).notNull(),
    equity: numeric("equity", { precision: 18, scale: 2 }).notNull(),
    floating: numeric("floating", { precision: 18, scale: 2 }).notNull(),
    openOrders: integer("open_orders").notNull(),
    pendingOrders: integer("pending_orders").notNull(),
    resultToday: numeric("result_today", { precision: 18, scale: 2 }).notNull(),
    resultYesterday: numeric("result_yesterday", { precision: 18, scale: 2 }).notNull(),
    resultWeek: numeric("result_week", { precision: 18, scale: 2 }).notNull(),
    resultMonth: numeric("result_month", { precision: 18, scale: 2 }).notNull(),
    balanceDayStart: numeric("balance_day_start", { precision: 18, scale: 2 }).notNull(),
    balanceWeekStart: numeric("balance_week_start", { precision: 18, scale: 2 }).notNull(),
    balanceMonthStart: numeric("balance_month_start", { precision: 18, scale: 2 }).notNull(),
    tradeAllowed: boolean("trade_allowed").notNull(),
    licenseStatus: text("license_status"),
    eaVersion: text("ea_version"),
    reportedAt: timestamp("reported_at", { withTimezone: true }).notNull(),
    // fuso da corretora em segundos (vem com as operações, robô v7+) - o painel "Hoje" usa pra saber quando o dia começa
    brokerGmt: integer("broker_gmt"),
  },
  (t) => [uniqueIndex("account_stats_product_login_uq").on(t.product, t.login)]
);

// Cliente antigo (importado do robô, sem email) pedindo acesso ao portal: informa email + conta MT4,
// o admin confere e aprova; aí as licenças do cadastro provisório passam pro email dele.
export const licenseClaims = pgTable(
  "license_claims",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    login: text("login").notNull(),
    licenseId: uuid("license_id")
      .notNull()
      .references(() => licenses.id, { onDelete: "cascade" }),
    locale: text("locale"),
    ip: text("ip"),
    status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("license_claims_status_idx").on(t.status, t.createdAt)]
);

// Configuração do robô por conta MT4 (o cliente escolhe na Área do cliente; o robô v6.7+ lê a cada 5 min).
export const robotSettings = pgTable(
  "robot_settings",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    // Pares que o robô opera (nome base, sem sufixo da corretora: XAUUSD, EURUSD...).
    symbols: text("symbols").array().notNull().default(sql`ARRAY['XAUUSD']::text[]`),
    riskProfile: text("risk_profile", { enum: ["conservative", "moderate", "aggressive", "custom"] }).notNull().default("moderate"),
    // Só no perfil "custom" (testes do admin): % do saldo arriscado por entrada.
    riskPct: numeric("risk_pct", { precision: 5, scale: 2 }),
    dailyGoalPct: numeric("daily_goal_pct", { precision: 5, scale: 2 }).notNull().default("10.5"),
    dailyLossPct: numeric("daily_loss_pct", { precision: 5, scale: 2 }).notNull().default("5.5"),
    recovery: boolean("recovery").notNull().default(true),
    recoveryLevels: integer("recovery_levels").notNull().default(10),
    newsFilter: boolean("news_filter").notNull().default(true),
    maxPositions: integer("max_positions").notNull().default(10),
    startHour: integer("start_hour").notNull().default(0),
    endHour: integer("end_hour").notNull().default(22),
    // v6.8+: configuração completa (geral + cada par). Sem isso (salvo na v6.7) vale o que está nas colunas acima.
    params: jsonb("params"),
    updatedBy: text("updated_by"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("robot_settings_product_login_idx").on(t.product, t.login)]
);

// v7 (Ai X Intelligence): toda configuração salva fica guardada, pra saber com quais parâmetros cada operação abriu.
export const robotConfigHistory = pgTable(
  "robot_config_history",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    params: jsonb("params").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("robot_config_history_login_idx").on(t.product, t.login, t.createdAt)]
);

// v7: operações fechadas que o robô manda (só as dele, pelo Magic) + os ajustes do par quando a operação abriu.
export const robotTrades = pgTable(
  "robot_trades",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull(),
    symbol: text("symbol").notNull(), // nome base (XAUUSD, EURUSD...)
    brokerSymbol: text("broker_symbol").notNull(),
    side: integer("side").notNull(), // 0 = compra, 1 = venda
    lots: numeric("lots", { precision: 12, scale: 2 }).notNull(),
    openAt: timestamp("open_at", { withTimezone: true }).notNull(),
    closeAt: timestamp("close_at", { withTimezone: true }).notNull(),
    openPrice: numeric("open_price", { precision: 18, scale: 6 }).notNull(),
    closePrice: numeric("close_price", { precision: 18, scale: 6 }).notNull(),
    profit: numeric("profit", { precision: 18, scale: 2 }).notNull(),
    swap: numeric("swap", { precision: 18, scale: 2 }).notNull(),
    commission: numeric("commission", { precision: 18, scale: 2 }).notNull(),
    net: numeric("net", { precision: 18, scale: 2 }).notNull(),
    comment: text("comment"),
    eaVersion: text("ea_version"),
    params: jsonb("params"), // PairParams do par quando abriu (null = desconhecido)
    mesa: bigint("mesa", { mode: "number" }), // v7.5: nota + confluências da Mesa de Análise na entrada (máscara + (nota+32)×2^24)
    // v7.9.1: lucro máximo / perda máxima que a ordem chegou a ter (dinheiro da conta) e o stop/alvo na hora de fechar
    mfe: numeric("mfe", { precision: 18, scale: 2 }),
    mae: numeric("mae", { precision: 18, scale: 2 }),
    sl: numeric("sl", { precision: 18, scale: 6 }),
    slot: integer("slot").notNull().default(0), // v7.9.6: estratégia da conta (0 = 1ª, 1 = 2ª, 2 = 3ª, 9 = notícias)
    tp: numeric("tp", { precision: 18, scale: 6 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("robot_trades_ticket_uq").on(t.product, t.login, t.ticket),
    index("robot_trades_symbol_idx").on(t.product, t.symbol, t.closeAt),
  ]
);

// v7: estudo de velas pedido no portal e feito no terminal do cliente (o robô busca na consulta de 30 s).
export const robotScans = pgTable(
  "robot_scans",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    symbol: text("symbol").notNull(),
    spec: jsonb("spec").notNull(), // { bars?, days?, tf, tfs[], per[] }
    status: text("status", { enum: ["pending", "running", "done", "error", "expired"] }).notNull().default("pending"),
    requestedBy: text("requested_by"),
    error: text("error"),
    result: jsonb("result"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("robot_scans_login_idx").on(t.product, t.login, t.createdAt)]
);

// v7.1: ativos negociáveis da corretora de cada conta (o robô manda a cada 6 h). symbols = BrokerSymbol[] (src/lib/broker-symbols.ts).
export const brokerSymbols = pgTable(
  "broker_symbols",
  {
    product: text("product").notNull(),
    login: text("login").notNull(),
    company: text("company"),
    server: text("server"),
    prefix: text("prefix").notNull().default(""),
    suffix: text("suffix").notNull().default(""),
    symbols: jsonb("symbols").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    refreshRequestedAt: timestamp("refresh_requested_at", { withTimezone: true }), // portal pediu a lista de novo (linha "SYMS")
  },
  (t) => [primaryKey({ columns: [t.product, t.login] })]
);

// Análises escritas pela IA (Claude) em cima das estatísticas da Ai X Intelligence de uma conta.
export const robotAnalyses = pgTable(
  "robot_analyses",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    locale: text("locale").notNull(),
    text: text("text").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    requestedBy: text("requested_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("robot_analyses_login_idx").on(t.product, t.login, t.createdAt)]
);

// Assistente (Comece em 5 passos): o que o cliente escolheu pra conta e em que pé está.
// status: draft (preenchendo) → analyzing (robô lendo os pares) → ready (resultado pronto) → active (robô buscando a meta).
// Modo automático: todo dia útil, logo depois da meia-noite (UTC), o portal pede a leitura de novo e reaplica (pendingApply).
export const robotPlans = pgTable(
  "robot_plans",
  {
    product: text("product").notNull(),
    login: text("login").notNull(),
    mode: text("mode", { enum: ["auto", "manual"] }).notNull(),
    profile: text("profile").notNull().default("moderate"),
    goalPct: numeric("goal_pct", { precision: 5, scale: 2 }).notNull(),
    lossPct: numeric("loss_pct", { precision: 5, scale: 2 }).notNull(),
    pairGoals: jsonb("pair_goals").notNull().default({}), // { XAUUSD: 3, EURUSD: 1, ... }
    useAi: jsonb("use_ai").notNull().default([]), // manual: pares em que o cliente escolheu a combinação da IA
    symbols: jsonb("symbols").notNull().default([]), // 2026-11-28: pares que o cliente marcou no passo 1 (vazio = os de sempre)
    period: text("period").notNull().default("1m"), // 2026-11-28: período da leitura (1000 / 10000 velas, 1m, 3m, 6m)
    // 2026-11-29: alvo de cada operação: "auto" (o que a leitura da IA escolheu) ou uma fração da meta do par, em % do saldo
    tradeTarget: text("trade_target").notNull().default("auto"),
    status: text("status", { enum: ["draft", "analyzing", "ready", "active"] }).notNull().default("draft"),
    scanIds: jsonb("scan_ids").notNull().default([]),
    pendingApply: boolean("pending_apply").notNull().default(false),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    lastTryAt: timestamp("last_try_at", { withTimezone: true }),
    summary: jsonb("summary"), // última aplicação: { at, pairs: [{symbol, goal}], added, removed, note }
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.product, t.login] })]
);

// v7.5: viés do dia de cada ativo, lido pela IA no papel de trader sênior a partir do resumo de mercado que os robôs mandam
// (velas D1/H4/H1 + médias, RSI, ADX, ATR, máx/mín do dia e da semana). Vale pra todas as contas; renova a cada vela de H4.
// bias: buy | sell | both | none. O robô recebe como "ai" (1 compra, 2 venda, 3 os dois, 4 não operar) e usa na Mesa de Análise.
export const marketBias = pgTable(
  "market_bias",
  {
    id: serial("id").primaryKey(),
    symbol: text("symbol").notNull(),
    bias: text("bias", { enum: ["buy", "sell", "both", "none"] }).notNull(),
    confidence: integer("confidence").notNull(),
    analysis: jsonb("analysis").notNull(), // { pt, en, es, supports[], resistances[], invalidation, regime }
    snapshot: text("snapshot"),
    sourceLogin: text("source_login"),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("market_bias_symbol_idx").on(t.symbol, t.createdAt)]
);

// O que os clientes fazem no portal, pro sininho do admin: cadastro, entrou no portal, pedido, pagamento, pedido de acesso.
export const activity = pgTable(
  "activity",
  {
    id: serial("id").primaryKey(),
    kind: text("kind", { enum: ["signup", "online", "order", "paid", "claim", "ai", "signal", "signalNew", "payout", "commission", "referral", "download", "engine", "offline", "trial"] }).notNull(), // ai = gasto da IA chegando no limite (2026-11-30); signal = resultado de um sinal da sala (2026-12-03)
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    email: text("email"),
    detail: text("detail"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_created_idx").on(t.createdAt)]
);

// 2026-12-01 Ai X SIGNALS = sala de sinais (entrada, stop, TP1/TP2/TP3 + análise; relatório em pips do dia/semana/mês).
// Os sinais vêm do "motor de sinais" (Ai X Signal Engine, MT4 da Ai X) ou do admin. O Ai X Connector (MT4 do cliente)
// executa os sinais com o gerenciamento que o cliente escolhe no painel (signal_settings).
export const signals = pgTable(
  "signals",
  {
    id: serial("id").primaryKey(),
    symbol: text("symbol").notNull(), // nome base (XAUUSD, EURUSD, US30, BTCUSD...)
    market: text("market").notNull(), // forex, metals, indices, crypto, stocks, energy
    side: integer("side").notNull(), // 0 compra, 1 venda
    entry: numeric("entry", { precision: 18, scale: 6 }).notNull(),
    sl: numeric("sl", { precision: 18, scale: 6 }).notNull(),
    tp1: numeric("tp1", { precision: 18, scale: 6 }).notNull(),
    tp2: numeric("tp2", { precision: 18, scale: 6 }).notNull(),
    tp3: numeric("tp3", { precision: 18, scale: 6 }).notNull(),
    tp4: numeric("tp4", { precision: 18, scale: 6 }), // 2026-12-02: alvos extras (opcionais) pra escada do stop
    tp5: numeric("tp5", { precision: 18, scale: 6 }),
    digits: integer("digits").notNull().default(5),
    pip: numeric("pip", { precision: 18, scale: 8 }).notNull(), // tamanho de 1 pip em preço (relatório em pips)
    method: text("method"), // fimathe, open, sweep, impulse, turtle, manual
    timeframe: text("timeframe"),
    analysis: jsonb("analysis").$type<{ pt: string; en: string; es: string }>(),
    source: text("source").notNull().default("engine"), // engine | admin
    // open = aguardando alvo; tp1/tp2 = bateu e segue; final: tp3, sl, be (voltou na entrada depois do TP1), closed, cancelled
    status: text("status").notNull().default("open"),
    tp1At: timestamp("tp1_at", { withTimezone: true }),
    tp2At: timestamp("tp2_at", { withTimezone: true }),
    tp3At: timestamp("tp3_at", { withTimezone: true }),
    tp4At: timestamp("tp4_at", { withTimezone: true }),
    tp5At: timestamp("tp5_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closePrice: numeric("close_price", { precision: 18, scale: 6 }),
    resultPips: numeric("result_pips", { precision: 12, scale: 1 }), // +pips do maior alvo atingido; -pips do stop
    createdAt: createdAt(),
  },
  (t) => [index("signals_created_idx").on(t.createdAt), index("signals_status_idx").on(t.status)]
);

// Gerenciamento do Connector por conta MT4 do cliente.
export const signalSettings = pgTable("signal_settings", {
  login: text("login").primaryKey(),
  connVersion: text("conn_version"), // 2026-12-03: versão do Connector que essa conta está rodando (vem no pacote de sinais)
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  active: boolean("active").notNull().default(true),
  mode: text("mode").notNull().default("split123"), // tp1..tp5 | split12 | split123 | split1234 | split12345
  breakEven: boolean("break_even").notNull().default(true), // stop pra entrada depois do TP1
  // 2026-12-02: filtro de notícia (padrão ligado: não abre sinal publicado perto de notícia forte, nem perto de uma) e
  // escada do stop por alvos ("seguir o preço"): no TP2 o stop vai pro meio entre TP1 e TP2 (half) ou pro TP1 (full), e assim por diante
  newsFilter: boolean("news_filter").notNull().default(true),
  newsMedium: boolean("news_medium").notNull().default(false),
  newsBefore: integer("news_before").notNull().default(30),
  newsAfter: integer("news_after").notNull().default(30),
  trail: boolean("trail").notNull().default(true),
  trailMode: text("trail_mode").notNull().default("half"),
  // 2026-12-02 proteções extras do Connector (todas ligadas por padrão, 0 = desligado):
  maxRiskPct: numeric("max_risk_pct", { precision: 5, scale: 2 }).notNull().default("3"), // risco somado dos sinais abertos
  currencyGuard: boolean("currency_guard").notNull().default(true), // mesma moeda no mesmo sentido só uma vez (ex.: dólar dobrado)
  dailyLossPct: numeric("daily_loss_pct", { precision: 5, scale: 2 }).notNull().default("3"), // bateu: fecha e para até amanhã
  dailyGoalPct: numeric("daily_goal_pct", { precision: 5, scale: 2 }).notNull().default("0"), // bateu: não abre mais hoje
  cbLosses: integer("cb_losses").notNull().default(3), // N sinais seguidos no prejuízo...
  cbMinutes: integer("cb_minutes").notNull().default(120), // ...pausam por M minutos
  maxSpreadPct: integer("max_spread_pct").notNull().default(15), // spread no máximo X% da distância do stop
  weekendClose: boolean("weekend_close").notNull().default(true), // sexta 20h UTC fecha e não abre até segunda (menos cripto)
  avoidRollover: boolean("avoid_rollover").notNull().default(true), // sem entrada nova entre 21h e 23h UTC (spread da virada)
  maxHoldHours: integer("max_hold_hours").notNull().default(12), // fecha o que ficou aberto mais que isso
  partialPct: integer("partial_pct").notNull().default(50), // modos "parcial": % do lote no TP1, o resto segue a escada
  // 2026-12-05: o cliente escolhe quais métodos e quais ativos seguir (vazio = todos). O portal marca o resto como "não abrir".
  methods: text("methods").array().notNull().default(sql`'{}'::text[]`),
  symbols: text("symbols").array().notNull().default(sql`'{}'::text[]`),
  riskPct: numeric("risk_pct", { precision: 5, scale: 2 }).notNull().default("1"), // % do saldo arriscado por sinal (0 = lote fixo)
  fixedLot: numeric("fixed_lot", { precision: 8, scale: 2 }).notNull().default("0"),
  markets: text("markets").array().notNull().default(sql`ARRAY['forex','metals','indices','crypto','stocks','energy']::text[]`),
  maxOpen: integer("max_open").notNull().default(5),
  maxDelayMin: integer("max_delay_min").notNull().default(10), // não entra em sinal publicado há mais que isso
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }), // última busca do Connector
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// 2026-12-02: operações que o Ai X Connector fechou em cada conta (o resultado REAL do cliente, não só o placar da sala).
export const connectorTrades = pgTable(
  "connector_trades",
  {
    login: text("login").notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull(),
    signalId: integer("signal_id"),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(),
    lots: numeric("lots", { precision: 12, scale: 2 }).notNull(),
    openPrice: numeric("open_price", { precision: 18, scale: 6 }).notNull(),
    closePrice: numeric("close_price", { precision: 18, scale: 6 }).notNull(),
    openAt: timestamp("open_at", { withTimezone: true }).notNull(),
    closeAt: timestamp("close_at", { withTimezone: true }).notNull(),
    profit: numeric("profit", { precision: 14, scale: 2 }).notNull(), // dinheiro da conta, com swap e comissão
    currency: text("currency"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("connector_trades_uq").on(t.login, t.ticket), index("connector_trades_login_idx").on(t.login, t.closeAt)]
);

// 2026-12-03 Connector 3.4: ordens de sinal ABERTAS agora em cada conta (o Connector manda a lista inteira a cada 30 s; a lista
// nova substitui a anterior). Aparecem na Sala de Operações (Ai X Signals) e no Dashboard.
export const connectorOpen = pgTable(
  "connector_open",
  {
    login: text("login").notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull(),
    signalId: integer("signal_id"),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(),
    lots: numeric("lots", { precision: 12, scale: 2 }).notNull(),
    openPrice: numeric("open_price", { precision: 18, scale: 6 }).notNull(),
    sl: numeric("sl", { precision: 18, scale: 6 }),
    tp: numeric("tp", { precision: 18, scale: 6 }),
    profit: numeric("profit", { precision: 14, scale: 2 }).notNull(),
    currency: text("currency"),
    openAt: timestamp("open_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("connector_open_uq").on(t.login, t.ticket)]
);

export type User = typeof users.$inferSelect;
export type Activity = typeof activity.$inferSelect;
export type RobotSettings = typeof robotSettings.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type License = typeof licenses.$inferSelect;
export type LicenseAccount = typeof licenseAccounts.$inferSelect;
export type ProductVersion = typeof productVersions.$inferSelect;
export type CryptoDeposit = typeof cryptoDeposits.$inferSelect;
export type AccountStats = typeof accountStats.$inferSelect;
export type RobotTrade = typeof robotTrades.$inferSelect;
export type RobotScan = typeof robotScans.$inferSelect;
export type LicenseClaim = typeof licenseClaims.$inferSelect;
export type BrokerSymbolsRow = typeof brokerSymbols.$inferSelect;

// 2026-11-28 Comentarista IA (trader sênior): comentário de cada operação. event = "close" (análise de conclusão depois de fechar) ou,
// com o robô v7.9.1 mandando as ordens abertas, os momentos ao vivo: "open", "half" (meio caminho do alvo), "be" (stop no zero a zero),
// "risk" (meio caminho do stop). analysis = { title: {pt,en,es}, pt, en, es }.
export const tradeReviews = pgTable(
  "trade_reviews",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull(),
    symbol: text("symbol").notNull(),
    event: text("event").notNull(),
    grade: integer("grade"), // 0 a 10 (só no "close")
    analysis: jsonb("analysis").notNull(),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("trade_reviews_event_uq").on(t.product, t.login, t.ticket, t.event),
    index("trade_reviews_login_idx").on(t.product, t.login, t.createdAt),
  ]
);

// v7.9.1: ordens abertas agora (o robô manda a cada 30 s). Some quando a ordem fecha.
export const openPositions = pgTable(
  "open_positions",
  {
    product: text("product").notNull(),
    login: text("login").notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull(),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(), // 0 compra, 1 venda
    lots: numeric("lots", { precision: 12, scale: 2 }).notNull(),
    openAt: timestamp("open_at", { withTimezone: true }).notNull(),
    openPrice: numeric("open_price", { precision: 18, scale: 6 }).notNull(),
    sl: numeric("sl", { precision: 18, scale: 6 }),
    tp: numeric("tp", { precision: 18, scale: 6 }),
    price: numeric("price", { precision: 18, scale: 6 }).notNull(),
    profit: numeric("profit", { precision: 18, scale: 2 }).notNull(),
    mfe: numeric("mfe", { precision: 18, scale: 2 }),
    mae: numeric("mae", { precision: 18, scale: 2 }),
    slot: integer("slot").notNull().default(0), // v7.9.6: estratégia (0, 1, 2 ou 9 = notícias)
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.product, t.login, t.ticket] })]
);

// 18/12: stop de ENTRADA de cada ordem do robô (1ª vez que ela aparece com stop nas ordens abertas) - régua interna em R
// (lib/trade-r.ts). Não some quando a ordem fecha: o stop que chega com a operação fechada já pode ter ido pro zero a zero.
export const tradeRisk = pgTable(
  "trade_risk",
  {
    product: text("product").notNull(),
    login: text("login").notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull(),
    openPrice: numeric("open_price", { precision: 18, scale: 6 }).notNull(),
    sl0: numeric("sl0", { precision: 18, scale: 6 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "trade_risk_pk", columns: [t.product, t.login, t.ticket] })]
);

// v7.9.3: comandos do painel pro robô (pausar, retomar, fechar uma ordem ou todas). O robô busca na consulta de 30 s
// (linha "CMD|id|ação|ticket|assinatura"), executa e avisa o último que fez (&cd=id). Pendente há mais de 10 min = vence.
export const robotCommands = pgTable(
  "robot_commands",
  {
    id: serial("id").primaryKey(),
    product: text("product").notNull(),
    login: text("login").notNull(),
    action: text("action", { enum: ["pause", "resume", "close", "closeall"] }).notNull(),
    ticket: bigint("ticket", { mode: "number" }).notNull().default(0),
    status: text("status", { enum: ["pending", "done", "expired"] }).notNull().default("pending"),
    requestedBy: text("requested_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp("done_at", { withTimezone: true }),
  },
  (t) => [index("robot_commands_login_idx").on(t.product, t.login, t.id)]
);

// 2026-11-29: aparelhos do cliente que recebem aviso de operação fechada mesmo com o app/painel fechado (Web Push).
// Um por navegador/aparelho (endpoint do serviço de push). Some sozinho quando o aparelho cancela (o envio volta 404/410).
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    locale: text("locale").notNull().default("pt"),
    // 2026-12-05: 'admin' = app do admin (recebe tudo); 'client' = painel do cliente
    scope: text("scope", { enum: ["client", "admin"] }).notNull().default("client"),
    lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)]
);

// 2026-11-29: último resumo de mercado de cada ativo que os robôs mandam (a cada 15 min, v7.9.2+).
// Alimenta as páginas públicas de Cotações e Análise do dia (preço, variação, faixa de 24 h, minigráfico). Uma linha por ativo.
export const marketSnapshots = pgTable("market_snapshots", {
  symbol: text("symbol").primaryKey(),
  text: text("text").notNull(),
  sourceLogin: text("source_login"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// 2026-11-30: estratégias salvas pelo cliente ("Estratégia 1", "Estratégia 2"...): a configuração completa do robô (geral + cada par)
// guardada com um nome, pra aplicar de novo na mesma conta ou em outra conta dele sem refazer tudo.
export const robotStrategies = pgTable(
  "robot_strategies",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    product: text("product").notNull(),
    name: text("name").notNull(),
    config: jsonb("config").notNull(),
    sourceLogin: text("source_login"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("robot_strategies_user_idx").on(t.userId, t.product)]
);

// Alertas de preço (Mesa Pro, 2026-11-30): o cliente escolhe um preço; quando o resumo de mercado do robô (de 15 em 15 min, com as velas
// de M15) mostra que o preço tocou nele, o alerta dispara no sininho e no aparelho. direction = de que lado o preço estava quando criou.
export const priceAlerts = pgTable(
  "price_alerts",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    price: numeric("price", { precision: 18, scale: 6 }).notNull(),
    direction: text("direction", { enum: ["above", "below"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    triggeredAt: timestamp("triggered_at", { withTimezone: true }),
  },
  (t) => [index("price_alerts_user_idx").on(t.userId), index("price_alerts_open_idx").on(t.symbol, t.triggeredAt)]
);

// VISITAS DO SITE (2026-11-30, admin → Visitas ao vivo): um registro por navegador (id aleatório guardado no próprio navegador)
// e um por página aberta. O país sai do IP na hora (base local geoip-country); o IP NÃO é guardado.
export const siteVisitors = pgTable(
  "site_visitors",
  {
    id: text("id").primaryKey(), // id aleatório do navegador
    country: text("country"), // código ISO (BR, US...)
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }), // cliente logado, se for
    device: text("device"), // mobile | tablet | desktop
    browser: text("browser"),
    os: text("os"),
    lang: text("lang"),
    referrer: text("referrer"), // de onde veio na 1ª visita (domínio)
    landing: text("landing"), // 1ª página
    currentPath: text("current_path"),
    sessionStart: timestamp("session_start", { withTimezone: true }).notNull().defaultNow(), // começo da visita atual (30 min sem sinal = visita nova)
    sessionPages: integer("session_pages").notNull().default(0),
    visits: integer("visits").notNull().default(1),
    pages: integer("pages").notNull().default(0),
    firstSeen: timestamp("first_seen", { withTimezone: true }).notNull().defaultNow(),
    lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
    refCode: text("ref_code"), // 2026-12-05: código de indicação do 1º link (?ref=) que trouxe o navegador
    utmSource: text("utm_source"), // ?utm_source= da 1ª visita (telegram, instagram...)
    utmCampaign: text("utm_campaign"),
  },
  (t) => [index("site_visitors_last_idx").on(t.lastSeen)]
);

// 2026-12-05 (Alesson: "não sabemos quais links foram acessados, quantos cliques"): cada abertura de link de indicação (?ref=)
export const affiliateClicks = pgTable(
  "affiliate_clicks",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    visitorId: text("visitor_id"),
    path: text("path"),
    referrer: text("referrer"), // domínio de onde veio (t.me, instagram.com...)
    country: text("country"),
    device: text("device"),
    utmSource: text("utm_source"),
    utmCampaign: text("utm_campaign"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("affiliate_clicks_code_idx").on(t.code, t.createdAt), index("affiliate_clicks_at_idx").on(t.createdAt)]
);

export const sitePageviews = pgTable(
  "site_pageviews",
  {
    id: serial("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    path: text("path").notNull(),
    referrer: text("referrer"),
    country: text("country"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("site_pageviews_at_idx").on(t.createdAt), index("site_pageviews_visitor_idx").on(t.visitorId)]
);

// GASTO DA IA (2026-11-30): toda chamada ao Claude, por função, com tokens, buscas na web e o custo estimado em US$
// (preços oficiais por milhão de tokens). Serve pro painel de gasto e pro limite diário (Admin → Configurações → IA).
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: serial("id").primaryKey(),
    feature: text("feature").notNull(), // bias | news | review | analysis
    model: text("model"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    searches: integer("searches").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 5 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_usage_at_idx").on(t.createdAt)]
);


// 2026-12-05 PROGRAMA DE INDICAÇÃO (aprovado pelo Alesson): afiliado = cadastro com código próprio (link ?ref=CODIGO).
export const affiliates = pgTable(
  "affiliates",
  {
    userId: uuid("user_id").primaryKey(),
    code: text("code").notNull(),
    payoutNetwork: text("payout_network"), // "TRC20" | "BEP20"
    payoutAddress: text("payout_address"),
    status: text("status").notNull().default("active"), // active | blocked
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("affiliates_code_uq").on(t.code)]
);
// Comissão de cada pedido pago (Mensal ou Vitalícia; passe não entra), até 3 níveis. Liberada 7 dias depois do pagamento.
export const commissions = pgTable(
  "commissions",
  {
    id: serial("id").primaryKey(),
    orderId: uuid("order_id").notNull(),
    beneficiaryId: uuid("beneficiary_id").notNull(),
    buyerId: uuid("buyer_id").notNull(),
    level: integer("level").notNull(),
    plan: text("plan").notNull(),
    baseUsd: numeric("base_usd", { precision: 12, scale: 2 }).notNull(),
    pct: numeric("pct", { precision: 5, scale: 2 }).notNull(),
    amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
    status: text("status").notNull().default("pending"), // pending | requested | paid | void
    availableAt: timestamp("available_at", { withTimezone: true }).notNull(),
    payoutId: integer("payout_id"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("commissions_order_benef_uq").on(t.orderId, t.beneficiaryId), index("commissions_benef_idx").on(t.beneficiaryId)]
);
export const payouts = pgTable("payouts", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull(),
  amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
  network: text("network").notNull(),
  address: text("address").notNull(),
  txid: text("txid"),
  status: text("status").notNull().default("requested"), // requested | paid | rejected
  createdAt: createdAt(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
});

// 2026-12-05 AVISOS DO CLIENTE no sininho (sinal novo, alvo, meta do dia, robô parado, notícia forte, licença, atualização, comissão).
// key = identidade do aviso (um aviso só por acontecimento); params = valores pro texto (montado no idioma do cliente na hora de mostrar).
export const userNotices = pgTable(
  "user_notices",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    params: jsonb("params").$type<Record<string, string | number>>().notNull().default({}),
    href: text("href"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("user_notices_uq").on(t.userId, t.key), index("user_notices_user_idx").on(t.userId, t.createdAt)]
);

// 2026-12-05 CONTA VIRTUAL DO Ai X SIGNALS (lib/virtual-signals.ts): o servidor "executa" os sinais da sala com o gerenciamento
// escolhido - sem MT4, sem computador ligado. Até 3 por cliente (comparar gerenciamentos). is_public = a conta da casa no site.
export const virtualAccounts = pgTable(
  "virtual_accounts",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    startBalance: numeric("start_balance", { precision: 14, scale: 2 }).notNull(),
    riskPct: numeric("risk_pct", { precision: 5, scale: 2 }).notNull().default("1"),
    mode: text("mode").notNull().default("split12345"),
    partialPct: integer("partial_pct").notNull().default(50),
    markets: text("markets").array().notNull(),
    maxOpen: integer("max_open").notNull().default(5),
    // 2026-12-08 (Alesson: editar a conta da casa - ativos e métodos): vazio = todos
    symbols: text("symbols").array().notNull().default(sql`'{}'::text[]`),
    methods: text("methods").array().notNull().default(sql`'{}'::text[]`),
    // 2026-12-08: escada do stop (half = meio canal, full = um alvo atrás, be2 = zero a zero no TP2) e filtro de notícia
    trailMode: text("trail_mode").notNull().default("half"),
    newsFilter: boolean("news_filter").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    isPublic: boolean("is_public").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("virtual_accounts_user_idx").on(t.userId)]
);
export const virtualTrades = pgTable(
  "virtual_trades",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id").notNull(),
    signalId: integer("signal_id").notNull(),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(),
    market: text("market"),
    riskUsd: numeric("risk_usd", { precision: 14, scale: 2 }).notNull(),
    status: text("status").notNull().default("open"), // open | closed
    r: numeric("r", { precision: 10, scale: 4 }),
    pnl: numeric("pnl", { precision: 14, scale: 2 }),
    level: integer("level"), // maior alvo atingido
    exit: text("exit"), // como o sinal terminou (tp5, be, sl, closed)
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("virtual_trades_uq").on(t.accountId, t.signalId), index("virtual_trades_acc_idx").on(t.accountId)]
);

// CENTRAL DE NOTÍCIAS COM IA (2026-12-06): o plano de cada notícia forte que vem pela frente (lib/news-center.ts).
// brief = { pt|en|es: { what, up, down, pairs[], plan } }
export const newsBriefs = pgTable(
  "news_briefs",
  {
    key: text("key").primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    country: text("country").notNull(),
    title: text("title").notNull(),
    impact: text("impact").notNull(),
    forecast: text("forecast"),
    previous: text("previous"),
    brief: jsonb("brief").$type<Record<string, { what: string; up: string; down: string; pairs: string[]; plan: string }>>().notNull(),
    model: text("model"),
    createdAt: createdAt(),
  },
  (t) => [index("news_briefs_at_idx").on(t.at)]
);

// Ai X CALENDAR (2026-12-06): calendário econômico próprio (lib/calendar.ts) - os eventos ficam guardados (histórico de
// semanas e meses) e cada cliente cria alertas por evento (chegam como aviso "notícia chegando" no sininho e no celular).
export const calendarEvents = pgTable(
  "calendar_events",
  {
    key: text("key").primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    country: text("country").notNull(),
    title: text("title").notNull(),
    impact: text("impact").notNull(),
    forecast: text("forecast"),
    previous: text("previous"),
    actual: text("actual"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("calendar_events_at_idx").on(t.at)]
);
export const calendarAlerts = pgTable(
  "calendar_alerts",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventKey: text("event_key").notNull(),
    minutes: integer("minutes").notNull().default(15),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("calendar_alerts_user_event_uq").on(t.userId, t.eventKey)]
);

// PRICE ACTION (2026-12-06, aprovado pelo Alesson): ordem pendente criada no gráfico da Mesa Pro; o robô v7.9.13 recebe a linha
// assinada PO|... e põe 3 pendentes (TP1/TP2/TP3), Magic base+11 (lib/price-orders.ts). kind 0 = limit (retração), 1 = stop.
export const priceOrders = pgTable(
  "price_orders",
  {
    id: serial("id").primaryKey(),
    login: text("login").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(),
    kind: integer("kind").notNull(),
    price: numeric("price", { precision: 18, scale: 6 }).notNull(),
    sl: numeric("sl", { precision: 18, scale: 6 }).notNull(),
    tp1: numeric("tp1", { precision: 18, scale: 6 }).notNull(),
    tp2: numeric("tp2", { precision: 18, scale: 6 }).notNull(),
    tp3: numeric("tp3", { precision: 18, scale: 6 }).notNull(),
    riskPct: numeric("risk_pct", { precision: 6, scale: 2 }).notNull().default("0"),
    lots: numeric("lots", { precision: 10, scale: 2 }).notNull().default("0"),
    level: text("level"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    status: text("status", { enum: ["pending", "sent", "cancelled"] }).notNull().default("pending"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("price_orders_login_idx").on(t.login, t.createdAt)]
);

// 2026-12-08 (pente fino dos sinais): o que o Ai X Connector 3.8 fez com CADA sinal em cada conta - entrou (OPEN) ou o motivo
// de não entrar (MARKET, TEST, BEFORE, LATE, MOVED, PASSED, SPREAD, CURRENCY, MAXOPEN, MAXRISK, LOTMIN, NOSYM, NODATA, REFUSED,
// BLOCKED, OFF, ACCGOAL, DAYGOAL, DAYLOSS, BREAKER, WEEKEND, ROLLOVER). Uma linha por conta e sinal (o último motivo vale;
// OPEN nunca é trocado; "expirou" marca que o atraso máximo passou ainda esperando). Painel: lib/signal-audit.ts.
export const connectorEvents = pgTable(
  "connector_events",
  {
    login: text("login").notNull(),
    signalId: integer("signal_id").notNull(),
    code: text("code").notNull(),
    detail: text("detail"),
    expired: boolean("expired").notNull().default(false),
    at: timestamp("at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "connector_events_pk", columns: [t.login, t.signalId] }), index("connector_events_signal_idx").on(t.signalId)]
);

// 2026-12-08 (Alesson): META DO DIA DA CONTA - lucro da conta inteira (robô + sinais + notícias) no dia. Bateu = robô (v7.9.14+)
// e Connector (3.8+) fecham as ordens deles e param até o dia seguinte. null = padrão (3% conta real, 5% demo). 0 = sem meta.
export const accountPrefs = pgTable("account_prefs", {
  login: text("login").primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  dayGoalPct: numeric("day_goal_pct", { precision: 5, scale: 2 }),
  dayLossPct: numeric("day_loss_pct", { precision: 5, scale: 2 }), // 2026-12-10: limite de perda do dia da conta (null = padrão)
  maxRiskPct: numeric("max_risk_pct", { precision: 5, scale: 2 }), // 2026-12-18: proteção de banca pequena - % máx do saldo por operação (null/0 = desligada)
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// 2026-12-08: o que a ESTRATÉGIA DE NOTÍCIAS fez em cada conta (robô v7.9.14+, ?nev=1): armed = pôs as 2 pendentes,
// cancel = apagou (não disparou a tempo / a outra abriu / desligada), open = uma ponta abriu, skip = não armou (motivo).
export const newsEvents = pgTable(
  "news_events",
  {
    id: serial("id").primaryKey(),
    login: text("login").notNull(),
    evtAt: timestamp("evt_at", { withTimezone: true }),
    currency: text("currency"),
    symbol: text("symbol"),
    kind: text("kind").notNull(),
    detail: text("detail"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("news_events_login_idx").on(t.login, t.at)]
);

// PLANOS ARMADOS (2026-12-09, pedido do Alesson: "a sala postava a análise antes: se perder esse suporte e confirmar no pullback,
// entramos vendido"). O motor 1.8 publica o plano quando o ouro rompe um nível a favor do H4; vira sinal (método retest) quando o
// reteste com rejeição acontece, ou é cancelado (voltou com força) / expira (não testou a tempo).
export const signalPlans = pgTable(
  "signal_plans",
  {
    id: serial("id").primaryKey(),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(), // 0 compra, 1 venda
    level: numeric("level", { precision: 18, scale: 8 }).notNull(),
    kind: text("kind").notNull(), // pd = máxima/mínima de ontem, h1 = das 20 velas de H1
    digits: integer("digits").notNull().default(2),
    tp1: numeric("tp1", { precision: 18, scale: 8 }),
    tp2: numeric("tp2", { precision: 18, scale: 8 }),
    tp3: numeric("tp3", { precision: 18, scale: 8 }),
    text: jsonb("text").$type<{ pt: string; en: string; es: string }>().notNull(),
    status: text("status").notNull().default("armed"), // armed | triggered | cancelled | expired
    signalId: integer("signal_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("signal_plans_status_idx").on(t.status, t.createdAt)]
);

// 2026-12-11 Ai X CORTEX (o cérebro da Ai X): ficha de cada estratégia + as fontes de onde ela veio. Ver src/lib/cortex.ts.
export type CortexLab = { at: string; title: string; where: string; trades: number; winRate: number; result: string; verdict: "pass" | "fail" | "info"; note?: string };
export const cortexStrategies = pgTable(
  "cortex_strategies",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    status: text("status", { enum: ["study", "lab", "tuning", "demo", "approved"] }).notNull().default("study"),
    method: text("method"),
    assets: text("assets").array().notNull().default(sql`'{}'::text[]`),
    timeframe: text("timeframe"),
    sessions: text("sessions"),
    fundamentals: text("fundamentals"),
    confluences: text("confluences"),
    entry: text("entry"),
    exits: text("exits"),
    management: text("management"),
    weak: text("weak"),
    bankId: text("bank_id"),
    signalMethod: text("signal_method"),
    lab: jsonb("lab").$type<CortexLab[]>().notNull().default(sql`'[]'::jsonb`),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cortex_strategies_slug_uq").on(t.slug)],
);
export const cortexSources = pgTable(
  "cortex_sources",
  {
    id: serial("id").primaryKey(),
    strategyId: integer("strategy_id").references(() => cortexStrategies.id, { onDelete: "set null" }),
    kind: text("kind", { enum: ["video", "article", "pdf", "text", "research"] }).notNull(),
    title: text("title"),
    url: text("url"),
    summary: text("summary"),
    extracted: jsonb("extracted").$type<Record<string, unknown>>(),
    status: text("status", { enum: ["pending", "done", "error"] }).notNull().default("pending"),
    error: text("error"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cortex_sources_strategy_idx").on(t.strategyId)],
);

// 2026-12-11 DIÁRIO DO MERCADO (Ai X Cortex): o dia de cada ativo lido pela IA no fim do dia - o que aconteceu, se o viés do trader
// sênior acertou, por que cada operação/sinal deu certo ou errado, padrões e lições (lição = hipótese pro laboratório, não regra).
export type CortexLesson = { text: string; strategy?: string | null; test?: string | null };
export const cortexJournal = pgTable(
  "cortex_journal",
  {
    id: serial("id").primaryKey(),
    day: date("day", { mode: "string" }).notNull(),
    symbol: text("symbol").notNull(),
    status: text("status", { enum: ["pending", "done", "error"] }).notNull().default("pending"),
    summary: text("summary"),
    biasCheck: text("bias_check"),
    tradesReview: text("trades_review"),
    patterns: text("patterns"),
    lessons: jsonb("lessons").$type<CortexLesson[]>().notNull().default([]),
    stats: jsonb("stats").$type<Record<string, number | string>>().notNull().default({}),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cortex_journal_day_symbol_uq").on(t.day, t.symbol), index("cortex_journal_symbol_idx").on(t.symbol, t.day)],
);

// 2026-12-16 CONTATO COM O CLIENTE: histórico de cada tentativa (email automático de retorno, WhatsApp/Telegram aberto pelo admin,
// anotação). key = chave única dos automáticos (marca ANTES de enviar - lição de 06/12); manual fica sem key.
export const contactLog = pgTable(
  "contact_log",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channel: text("channel", { enum: ["email", "whatsapp", "telegram", "note"] }).notNull(),
    kind: text("kind").notNull(), // away3 | away7 | away14 | manual
    key: text("key").unique(),
    by: text("by").notNull(), // "auto" ou email do admin
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contact_log_user_idx").on(t.userId, t.createdAt)]
);

// 2026-12-16 CENTRAL DE ATENDIMENTO (Admin → Atendimento): conversas do bot do Telegram e do formulário de Contato do site,
// organizadas por situação (new = chegou, pending = esperando você, answered = esperando o cliente, done = resolvido).
export const conversations = pgTable(
  "conversations",
  {
    id: serial("id").primaryKey(),
    channel: text("channel", { enum: ["telegram", "site", "whatsapp"] }).notNull(),
    externalId: text("external_id").notNull(), // chat id do Telegram, email do formulário, número do WhatsApp
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name"),
    username: text("username"),
    email: text("email"),
    phone: text("phone"),
    lang: text("lang"),
    status: text("status", { enum: ["new", "pending", "answered", "done"] }).notNull().default("new"),
    unread: integer("unread").notNull().default(0),
    lastText: text("last_text"),
    lastAt: timestamp("last_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // 2026-12-18: atendimento com IA (lib/chat-ai.ts) - etiquetas, próximo passo pro Alesson, precisa dele, retomada em 24 h
    tags: text("tags").array(),
    aiNote: text("ai_note"),
    needsHuman: boolean("needs_human").notNull().default(false),
    followupAt: timestamp("followup_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("conversations_channel_ext_uq").on(t.channel, t.externalId), index("conversations_status_idx").on(t.status, t.lastAt)]
);

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: text("direction", { enum: ["in", "out", "bot"] }).notNull(),
    text: text("text").notNull(),
    by: text("by"), // admin que respondeu
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_conv_idx").on(t.conversationId, t.createdAt)]
);

// 17/12: Ai X Cloud - conta da plataforma Exness operada pelo servidor pela API de negociação.
// key_box = chave privada Ed25519 criptografada (secret-box); user_id nulo = conta de teste do admin.
export type CloudState = { balance?: string; equity?: string; usedMargin?: string; positions?: number; orders?: number; at?: string };
export const cloudAccounts = pgTable(
  "cloud_accounts",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    broker: text("broker").notNull().default("exness"),
    // 17/12: função da conta - test, signals (motor da sala), strategies (motor das estratégias em teste), approved (só as aprovadas), client
    role: text("role", { enum: ["test", "signals", "strategies", "approved", "client"] }).notNull().default("test"),
    accountId: text("account_id").notNull().unique(),
    label: text("label"),
    gateway: text("gateway").notNull(),
    apiKey: text("api_key").notNull(),
    keyBox: text("key_box").notNull(),
    accessPoint: text("access_point"),
    isDemo: boolean("is_demo"),
    currency: text("currency"),
    leverage: text("leverage"),
    status: text("status", { enum: ["ok", "error", "paused"] }).notNull().default("ok"),
    lastError: text("last_error"),
    lastCheckAt: timestamp("last_check_at", { withTimezone: true }),
    state: jsonb("state").$type<CloudState>().notNull().default({}),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cloud_accounts_user_idx").on(t.userId)]
);

export const cloudEvents = pgTable(
  "cloud_events",
  {
    id: serial("id").primaryKey(),
    cloudAccountId: integer("cloud_account_id").notNull().references(() => cloudAccounts.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // connect, check, order, close, error
    ok: boolean("ok").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cloud_events_acc_idx").on(t.cloudAccountId, t.createdAt)]
);

// 17/12: Ai X Cloud - cada parte de um sinal executada numa conta da nuvem (uma posição por alvo, o alvo fica na corretora).
// status: sending (gravado ANTES de mandar) -> open -> closed; failed = a Exness recusou; skipped (part 0) = sinal pulado com motivo.
export const cloudTrades = pgTable(
  "cloud_trades",
  {
    id: serial("id").primaryKey(),
    cloudAccountId: integer("cloud_account_id").notNull().references(() => cloudAccounts.id, { onDelete: "cascade" }),
    signalId: integer("signal_id").notNull(),
    part: integer("part").notNull(),
    instrument: text("instrument").notNull(),
    side: integer("side").notNull(),
    volume: text("volume").notNull(),
    sl: text("sl"),
    tp: text("tp"),
    idem: text("idem").notNull().unique(),
    operationId: text("operation_id"),
    positionId: text("position_id"),
    status: text("status", { enum: ["sending", "open", "closed", "failed", "skipped"] }).notNull().default("sending"),
    error: text("error"),
    profit: numeric("profit", { precision: 14, scale: 2 }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cloud_trades_acc_sig_part_uq").on(t.cloudAccountId, t.signalId, t.part), index("cloud_trades_status_idx").on(t.cloudAccountId, t.status)]
);

// 17/12: comprovante de pagamento de um pedido (pedido antigo registrado à mão na ficha do cliente)
export const orderReceipts = pgTable("order_receipts", {
  orderId: uuid("order_id").primaryKey().references(() => orders.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  dataBase64: text("data_base64").notNull(),
  by: text("by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// 17/12: motor de sinais NA NUVEM (lib/cloud-engine.ts). Fase "shadow": anota o sinal que publicaria (sem publicar) pra comparar
// com o motor do MT4 (matched_signal_id = o sinal real equivalente). bar_key = método|ativo|vela (nunca anota 2x o mesmo sinal).
export const cloudEngineSignals = pgTable(
  "cloud_engine_signals",
  {
    id: serial("id").primaryKey(),
    method: text("method").notNull(),
    symbol: text("symbol").notNull(),
    side: integer("side").notNull(),
    entry: numeric("entry", { precision: 18, scale: 6 }).notNull(),
    sl: numeric("sl", { precision: 18, scale: 6 }).notNull(),
    tp1: numeric("tp1", { precision: 18, scale: 6 }).notNull(),
    tp2: numeric("tp2", { precision: 18, scale: 6 }).notNull(),
    tp3: numeric("tp3", { precision: 18, scale: 6 }).notNull(),
    tp4: numeric("tp4", { precision: 18, scale: 6 }),
    tp5: numeric("tp5", { precision: 18, scale: 6 }),
    barKey: text("bar_key").notNull().unique(),
    mode: text("mode").notNull().default("shadow"),
    note: text("note"),
    matchedSignalId: integer("matched_signal_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cloud_engine_signals_created_idx").on(t.createdAt)]
);

// 2026-12-18: bot do Telegram nos GRUPOS - o grupo aberto (os 4 mil+) e o de clientes. role: open | clients | null (ainda não
// escolhido no admin). rights = permissões que o bot recebeu; settings = horários/tópico/moderação do grupo (lib/tg-groups.ts).
export type TgRights = { admin?: boolean; post?: boolean; delete?: boolean; ban?: boolean; invite?: boolean; pin?: boolean; topics?: boolean };
export type TgGroupSettings = { posts?: boolean; thread?: number | null; clean?: boolean; antiLink?: boolean; welcome?: boolean; approve?: boolean; faq?: boolean; polls?: boolean };
export const tgGroups = pgTable("tg_groups", {
  chatId: text("chat_id").primaryKey(),
  title: text("title"),
  username: text("username"),
  type: text("type"),
  isForum: boolean("is_forum").notNull().default(false),
  role: text("role"),
  lang: text("lang").notNull().default("pt"),
  botStatus: text("bot_status"),
  rights: jsonb("rights").$type<TgRights>(),
  settings: jsonb("settings").$type<TgGroupSettings>(),
  members: integer("members"),
  membersAt: timestamp("members_at", { withTimezone: true }),
  inviteLink: text("invite_link"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const tgGroupDays = pgTable(
  "tg_group_days",
  {
    chatId: text("chat_id").notNull(),
    day: date("day").notNull(),
    members: integer("members"),
    joins: integer("joins").notNull().default(0),
    leaves: integer("leaves").notNull().default(0),
  },
  (t) => [primaryKey({ name: "tg_group_days_pk", columns: [t.chatId, t.day] })]
);
// quem entrou/saiu (via = nome do link de convite usado; by_license = entrou no grupo de clientes aprovado pela licença)
export const tgMembers = pgTable(
  "tg_members",
  {
    chatId: text("chat_id").notNull(),
    tgUser: text("tg_user").notNull(),
    status: text("status").notNull(),
    firstName: text("first_name"),
    username: text("username"),
    via: text("via"),
    byLicense: boolean("by_license").notNull().default(false),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    leftAt: timestamp("left_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "tg_members_pk", columns: [t.chatId, t.tgUser] }), index("tg_members_user_idx").on(t.userId)]
);
// FUNIL: cada pessoa que chegou ao bot ou ao grupo (source = de onde veio: p<post>, join, group, organic...)
export const tgLeads = pgTable(
  "tg_leads",
  {
    tgUser: text("tg_user").primaryKey(),
    firstName: text("first_name"),
    username: text("username"),
    lang: text("lang"),
    source: text("source"),
    lastSource: text("last_source"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    dripStep: integer("drip_step").notNull().default(0),
    dripAt: timestamp("drip_at", { withTimezone: true }),
    blockedAt: timestamp("blocked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tg_leads_source_idx").on(t.source)]
);
// posts do bot nos grupos (key única = marca ANTES de enviar; starts = quantos tocaram no botão e abriram o bot)
export const tgPosts = pgTable(
  "tg_posts",
  {
    id: serial("id").primaryKey(),
    key: text("key").notNull(),
    chatId: text("chat_id").notNull(),
    kind: text("kind").notNull(),
    lang: text("lang"),
    messageId: integer("message_id"),
    status: text("status").notNull().default("sending"),
    error: text("error"),
    caption: text("caption"),
    starts: integer("starts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tg_posts_key_uq").on(t.key), index("tg_posts_chat_idx").on(t.chatId, t.createdAt)]
);
