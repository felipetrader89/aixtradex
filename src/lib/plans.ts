// pass1/pass3/pass7 = passe de teste (1, 3 ou 7 dias, 1 conta MT4, sem desconto de corretora).
// licenseStart (2026-12-10) = plano Start: é uma Mensal (plan "monthly") com tier "start" - US$49, 1 conta MT4, 3 estratégias, sem Ai X Signals.
// 2026-12-14 PLANOS NOVOS (aprovados pelo Alesson): Grátis (teste sem prazo, só demo) -> Start $29 -> Pro $49 -> VIP $99 (a antiga
// Mensal, plan "monthly" tier "full") -> Vitalícia $499. Os limites de cada um ficam em TIERS (lá embaixo) - fonte única.
export const PLAN_KEYS = ["licenseStart", "licensePro", "licenseMonthly", "licenseLifetime", "pass1", "pass3", "pass7"] as const;
export const PASS_KEYS = ["pass1", "pass3", "pass7"] as const;
export type PassKey = (typeof PASS_KEYS)[number];
export const isPassKey = (k: string | undefined): k is PassKey => PASS_KEYS.includes(k as PassKey);
export type PlanKey = (typeof PLAN_KEYS)[number];

export const PLAN_PATH: Record<PlanKey, string> = {
  licenseStart: "license.start",
  licensePro: "license.pro",
  licenseMonthly: "license.oneMonth",
  licenseLifetime: "license.lifetime",
  pass1: "pass.d1",
  pass3: "pass.d3",
  pass7: "pass.d7",
};

export const PLAN_ACCOUNTS: Record<PlanKey, number> = {
  licenseStart: 2,
  licensePro: 3,
  licenseMonthly: 5,
  licenseLifetime: 5,
  pass1: 1,
  pass3: 1,
  pass7: 1,
};

export function isPlanKey(value: string | undefined): value is PlanKey {
  return PLAN_KEYS.includes(value as PlanKey);
}

// Robô vendido pelo site (licença online checada pela conta MT4).
export const PRODUCT = { slug: "pulse-rs", name: "Ai X PULSE RS" } as const;

export type PlanType = "monthly" | "lifetime" | "trial";

export const PLAN_TYPE: Record<PlanKey, PlanType> = {
  licenseStart: "monthly",
  licensePro: "monthly",
  licenseMonthly: "monthly",
  licenseLifetime: "lifetime",
  pass1: "trial",
  pass3: "trial",
  pass7: "trial",
};

export const PLAN_KEY_BY_TYPE: Record<PlanType, PlanKey> = {
  monthly: "licenseMonthly",
  lifetime: "licenseLifetime",
  trial: "pass1",
};

// Valores em USD usados pelo servidor (o navegador não decide preço).
export const PLAN_PRICE_USD: Record<PlanType, number> = { monthly: 99, lifetime: 499, trial: 10 };
export const PLAN_DISCOUNT_USD: Record<PlanType, number> = { monthly: 30, lifetime: 50, trial: 0 };
export const PLAN_MAX_ACCOUNTS: Record<PlanType, number> = { monthly: 5, lifetime: 5, trial: 1 };
// 2026-12-10 PLANO START; 2026-12-14 + PRO. tier da licença: "start" | "pro" | "full" (full = VIP na mensal, a própria Vitalícia)
export type PlanTier = "full" | "start" | "pro";
export const PLAN_TIER: Record<PlanKey, PlanTier> = { licenseStart: "start", licensePro: "pro", licenseMonthly: "full", licenseLifetime: "full", pass1: "full", pass3: "full", pass7: "full" };
export const START_PRICE_USD = 29;
export const PRO_PRICE_USD = 49;
/** preço da mensalidade de cada tier (VIP = PLAN_PRICE_USD.monthly, com desconto de corretora) */
export const TIER_MONTHLY_PRICE: Record<"start" | "pro", number> = { start: START_PRICE_USD, pro: PRO_PRICE_USD };

// ---- LIMITES DE CADA PLANO (fonte única: vagas de estratégia, contas, sinais por dia e ferramentas) ----
// "lifebase" = Vitalícia depois dos 3 meses das ferramentas Pro sem a mensalidade de US$29 (robô + 10 estratégias + 5 contas, 1 sinal/dia)
export type TierKey = "free" | "start" | "pro" | "vip" | "lifetime" | "lifebase" | "pass";
export type TierLimits = {
  accounts: number; // contas MT4 da licença
  slots: number; // estratégias ao mesmo tempo por conta
  signalsDay: number; // sinais do Ai X Signals por dia no Connector (-1 = sala completa)
  mesa: boolean; // Mesa Pro e ferramentas Pro
  pa: boolean; // Price Action
  news: boolean; // estratégia de notícias
  demoOnly: boolean; // só conta demo
};
export const TIERS: Record<TierKey, TierLimits> = {
  free: { accounts: 1, slots: 1, signalsDay: 1, mesa: false, pa: false, news: false, demoOnly: true },
  start: { accounts: 2, slots: 2, signalsDay: 2, mesa: false, pa: false, news: false, demoOnly: false },
  pro: { accounts: 3, slots: 3, signalsDay: 5, mesa: true, pa: true, news: false, demoOnly: false },
  vip: { accounts: 5, slots: 5, signalsDay: -1, mesa: true, pa: true, news: true, demoOnly: false },
  lifetime: { accounts: 5, slots: 10, signalsDay: -1, mesa: true, pa: true, news: true, demoOnly: false },
  lifebase: { accounts: 5, slots: 10, signalsDay: 1, mesa: false, pa: false, news: false, demoOnly: false },
  pass: { accounts: 1, slots: 3, signalsDay: -1, mesa: true, pa: true, news: true, demoOnly: false }, // passe pago antigo (não se vende mais)
};
export const TIER_RANK: Record<TierKey, number> = { free: 0, pass: 1, start: 1, pro: 2, lifebase: 2.5, vip: 3, lifetime: 4 };
export const TIER_PLAN_KEY: Partial<Record<TierKey, PlanKey>> = { start: "licenseStart", pro: "licensePro", vip: "licenseMonthly", lifetime: "licenseLifetime" };
/** tier de uma licença (18/12: grátis com pro_until no futuro = Pro - prêmio do desafio da semana; depois volta ao grátis) */
export const tierOf = (l: { plan: string; tier?: string | null; freeTrial?: boolean | null; proUntil?: Date | null }, now = Date.now()): TierKey =>
  l.freeTrial ? (l.proUntil && l.proUntil.getTime() > now ? "pro" : "free") : l.plan === "lifetime" ? (lifetimeProActive(l, now) ? "lifetime" : "lifebase") : l.plan === "trial" ? "pass" : l.tier === "start" ? "start" : l.tier === "pro" ? "pro" : "vip";
// 2026-12-14 (Alesson): FERRAMENTAS PRO DA VITALÍCIA = 3 meses incluídos (quem já tinha: a partir de 18/12/2026), depois US$29/mês.
export const LIFETIME_PRO_DAYS = 90;
export const LIFETIME_PRO_PRICE = 29;
export const LIFETIME_PRO_EXISTING_UNTIL = new Date("2027-03-18T00:00:00Z");
/** a Vitalícia está com as ferramentas Pro ligadas? (sem data = ligadas) */
export const lifetimeProActive = (l: { proUntil?: Date | null }, now = Date.now()) => !l.proUntil || l.proUntil.getTime() > now;
/** prazo das ferramentas Pro de uma Vitalícia nova (comprada antes do lançamento da v8 ganha o mesmo prazo dos antigos) */
export const newLifetimeProUntil = (now = Date.now()) => new Date(Math.max(now + LIFETIME_PRO_DAYS * 86_400_000, LIFETIME_PRO_EXISTING_UNTIL.getTime()));
/** o menor plano que libera um recurso */
export const tierFor = (f: "mesa" | "pa" | "news"): TierKey => (f === "news" ? "vip" : "pro");
// 1ª SEMANA (dentro do painel, 7 dias a partir da 1ª conexão do robô na demo grátis): 1º mês mais barato e Vitalícia US$399
export const WEEK1_DAYS = 7;
export const WEEK1_PRICE: Record<"start" | "pro" | "vip" | "lifetime", number> = { start: 19, pro: 29, vip: 69, lifetime: 399 };

// CORRETORA PARCEIRA (15/12, Alesson - ele ganha comissão das parceiras FPMarkets, Tickmill, Vantage e Exness):
// - planos mensais (Start, Pro, VIP): 20% a menos todo mês enquanto a conta real estiver na parceira;
//   16/12 (Alesson aprovou a recomendação A): na 1ª semana o 1º mês sai 20% abaixo da oferta da 1ª semana ($19/29/69 -> $15/23/55);
//   do 2º mês em diante (renovação) volta pros 20% sobre o preço normal ($23/39/79) enquanto a conta estiver na parceira;
// - Vitalícia: US$100 a menos, uma vez, e SOMA com a 1ª semana ($399 - $100 = $299);
// - ferramentas Pro da Vitalícia (US$29/mês): 20% a menos.
// Sempre vale o MENOR preço entre o normal, o da 1ª semana e o da parceira. Fonte única: planPrice() - checkout, servidor e Planos.
export const PARTNER_PCT = 0.2;
export const PARTNER_PCT_WEEK1 = 0.2;   // em cima do preço da 1ª semana (só o 1º mês)
export const PARTNER_LIFETIME_OFF = 100;
export const LIFETIME_PRO_PARTNER_PCT = 0.2;
export type PriceKey = "start" | "pro" | "vip" | "lifetime";
export const REGULAR_PRICE: Record<PriceKey, number> = { start: 29, pro: 49, vip: 99, lifetime: 499 };
export function planPrice(k: PriceKey, o: { partner: boolean; week1: boolean }): { price: number; regular: number; promo: "week1" | "partner" | "week1+partner" | null } {
  const regular = REGULAR_PRICE[k];
  if (k === "lifetime") {
    const base = o.week1 ? WEEK1_PRICE.lifetime : regular;
    const price = o.partner ? base - PARTNER_LIFETIME_OFF : base;
    return { price, regular, promo: o.week1 && o.partner ? "week1+partner" : o.week1 ? "week1" : o.partner ? "partner" : null };
  }
  const w1 = o.week1 ? WEEK1_PRICE[k] : Infinity;
  const pt = o.partner ? (o.week1 ? Math.round(WEEK1_PRICE[k] * (1 - PARTNER_PCT_WEEK1)) : Math.round(regular * (1 - PARTNER_PCT))) : Infinity;
  const price = Math.min(regular, w1, pt);
  return { price, regular, promo: price === regular ? null : o.week1 && o.partner && price === pt ? "week1+partner" : price === pt ? "partner" : "week1" };
}
/** quanto a parceira economiza além do que o cliente já teria (0 = não compensa perguntar) */
export const partnerSaving = (k: PriceKey, week1: boolean) => planPrice(k, { partner: false, week1 }).price - planPrice(k, { partner: true, week1 }).price;
export const lifetimeProPrice = (partner: boolean) => (partner ? Math.round(LIFETIME_PRO_PRICE * (1 - LIFETIME_PRO_PARTNER_PCT)) : LIFETIME_PRO_PRICE);

// Passe de teste: dias e preço de cada um. Recargas somam dias na mesma licença.
export const PASS_DAYS: Record<PassKey, number> = { pass1: 1, pass3: 3, pass7: 7 };
export const PASS_PRICE_USD: Record<PassKey, number> = { pass1: 10, pass3: 25, pass7: 49 };
export const passKeyByDays = (days: number | null | undefined): PassKey | null =>
  (PASS_KEYS.find((k) => PASS_DAYS[k] === days) ?? null);
// O que foi pago em passes nos últimos PASS_CREDIT_DAYS vira desconto no Mensal/Vitalícia (até metade do preço).
export const PASS_CREDIT_DAYS = 7;
export const PASS_CREDIT_MAX_SHARE = 0.5;
export const MONTHLY_DAYS = 30;

// Trocas de conta MT4 que o cliente pode fazer sozinho por licença (pra corrigir número errado da compra).
// Depois disso, só o admin troca - evita usar uma licença em contas infinitas.
export const FREE_ACCOUNT_SWAPS = 1;

// Nome do plano pro admin (português).
export const planLabelPt = (plan: string, passDays?: number | null, tier?: string | null) =>
  plan === "lifetime" ? "Vitalícia" : plan === "trial" ? `Passe ${passDays ?? 1} dia${(passDays ?? 1) > 1 ? "s" : ""}` : tier === "start" ? "Start" : tier === "pro" ? "Pro" : "VIP";

export const MT4_LOGIN = /^\d{4,12}$/;

// 2026-12-01 (Alesson): a Vitalícia é vendida com pelo menos 2 contas MT4.
// 2026-12-14: com o plano grátis a conta demo já vem junto - mínimo 1.
export const MIN_ACCOUNTS_LIFETIME = 1;
