"use client";

import { isValidFullName } from "@/lib/names";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { GlowCard } from "@/components/brand/GlowCard";
import { CopyButton } from "@/components/ui/CopyButton";
import { Link } from "@/i18n/navigation";
import { siteConfig, partnerBrokers } from "@/lib/site-config";
import { PLAN_ACCOUNTS, PLAN_PATH, isPassKey, planPrice, type PlanKey, type PriceKey, MIN_ACCOUNTS_LIFETIME } from "@/lib/plans";

// plano do checkout -> chave de preço (15/12: o desconto de corretora parceira vale em TODOS os planos - planPrice em lib/plans.ts)
const PRICE_KEY: Partial<Record<PlanKey, PriceKey>> = { licenseStart: "start", licensePro: "pro", licenseMonthly: "vip", licenseLifetime: "lifetime" };
import { AccountIdSlots } from "@/components/payment/AccountIdSlots";
import { InlineField } from "@/components/payment/InlineField";
import { CountryField } from "@/components/payment/CountryField";
import { PhoneField } from "@/components/ui/PhoneField";
import { getCountries } from "@/lib/countries";
import { PaymentMethods } from "@/components/payment/PaymentMethods";
import { checkCouponAction, createOrderAction, orderStatusAction, personalOfferAction } from "@/app/actions/checkout";
import { useFounder } from "@/components/founder/useFounder";
import type { PublicPaymentMethod } from "@/lib/payment-methods";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const STEPS = ["discount", "broker", "account", "payment"] as const;
type Step = (typeof STEPS)[number];
type BrokerSlug = (typeof partnerBrokers)[number]["slug"];

const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-brand-accent to-brand-accent-dark px-6 py-3 text-sm font-semibold text-brand-bg transition-[transform,filter] duration-200 hover:scale-[1.03] hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";
const secondaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full border border-brand-accent/40 px-6 py-3 text-sm font-semibold text-brand-ink transition-colors duration-200 hover:border-brand-accent hover:text-brand-accent";
const backBtn = "text-sm text-brand-ink-dim transition-colors hover:text-brand-accent";

// 2026-12-14 (planos novos): o checkout só abre logado (o site de fora não tem preço) e já vem preenchido com o cadastro e a conta demo do grátis
export type CheckoutPrefill = { name: string; email: string; country: string; phone: string; logins: string[] };
export function CheckoutFlow({ initialPlan, methods, ipCountry, prefill }: { initialPlan?: PlanKey; methods: PublicPaymentMethod[]; ipCountry?: string | null; prefill?: CheckoutPrefill }) {
  const t = useTranslations("Payment");
  const tFlow = useTranslations("Payment.flow");
  const tProducts = useTranslations("Products");
  const tFounder = useTranslations("Founder");
  const founder = useFounder();

  const [plan, setPlan] = useState<PlanKey | undefined>(initialPlan);
  const isDirect = (k?: PlanKey) => isPassKey(k);
  const [rawStep, setStep] = useState<Step>(isDirect(initialPlan) ? "account" : "discount");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; ok: boolean; price: number | null } | null>(null);
  const [checkingCoupon, startCoupon] = useTransition();
  const [wantsDiscount, setWantsDiscount] = useState(false);
  const [brokerSlug, setBrokerSlug] = useState<BrokerSlug | undefined>();
  const [accountIds, setAccountIds] = useState<string[]>(prefill?.logins ?? []);
  const [customerName, setCustomerName] = useState(prefill?.name ?? "");
  const [customerCountry, setCustomerCountry] = useState(prefill?.country ?? "");
  const [customerEmail, setCustomerEmail] = useState(prefill?.email ?? "");
  const [customerPhone, setCustomerPhone] = useState(prefill?.phone ?? "");
  const locale0 = useLocale();
  // país do telefone: o escolhido no cadastro; antes disso, o do acesso (IP)
  const phoneCountry = useMemo(
    () => getCountries(locale0).find((c) => c.name === customerCountry)?.code ?? ipCountry ?? null,
    [locale0, customerCountry, ipCountry]
  );
  // Pedido gravado no banco; a chave evita criar outro pedido se o cliente só voltou e avançou de novo.
  const [order, setOrder] = useState<{
    key: string;
    code: string;
    payAmount: string | null;
    amount: string;
    credit: string | null;
    recharge: boolean;
    offer?: "upgrade" | "trial" | "week1" | null;
    createdAt?: string;
  } | null>(null);
  // 2026-12-09: oferta pessoal de quem está logado (Mensal → Vitalícia com crédito / fim do teste grátis)
  const [offer, setOffer] = useState<{ plan: string; price: number; kind: "upgrade" | "trial" | "week1"; credit: number; until?: string } | null>(null);
  const [paid, setPaid] = useState(false);
  const [orderError, setOrderError] = useState<{ text: string; claimHref?: string; reload?: boolean; exness?: boolean } | null>(null);
  // 16/12: email da conta na Exness (quando o do cadastro não está no IB)
  const [brokerEmail, setBrokerEmail] = useState("");
  const locale = useLocale();
  const [saving, startSaving] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!plan || isPassKey(plan)) return;
    let alive = true;
    personalOfferAction(plan)
      .then((o) => alive && setOffer(o ? { plan, ...o } : null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [plan]);

  function goTo(next: Step) {
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Passe de teste: sem desconto de corretora, 1 conta MT4, vai direto pros dados da conta.
  const isPass = isPassKey(plan);
  // 15/12: Start e Pro também têm desconto de corretora parceira (só o passe vai direto)
  const direct = isPass;
  // Oferta de fundador valendo (Mensal/Vitalícia): pula o desconto de corretora (não soma; o de fundador é sempre o maior).
  const founderOn = Boolean(founder?.active) && Boolean(plan) && !direct;
  // 2026-12-15: oferta pessoal (1ª semana / Mensal → Vitalícia) mais barata que o desconto de corretora = a pergunta do desconto some
  // (não soma: vale o menor preço). Antes a Vitalícia da 1ª semana mostrava $399 e perguntava "pague $449 em vez de $499".
  // 15/12: preço com e sem parceira (já contando a 1ª semana); a pergunta só aparece quando a parceira sai mais barata
  const priceKey = plan ? PRICE_KEY[plan] : undefined;
  const week1 = Boolean(offer && offer.plan === plan && offer.kind === "week1");
  const noPartner = priceKey ? planPrice(priceKey, { partner: false, week1 }).price : 0;
  const withPartner = priceKey ? planPrice(priceKey, { partner: true, week1 }).price : 0;
  const offerBeatsBroker = !priceKey || withPartner >= noPartner;
  const skipDiscount = founderOn || offerBeatsBroker;
  const step: Step = (skipDiscount || direct) && (rawStep === "discount" || rawStep === "broker") ? "account" : rawStep;
  const isLifetime = plan === "licenseLifetime";
  const couponOk = founderOn && isLifetime && coupon?.ok ? coupon : null;
  const broker = partnerBrokers.find((b) => b.slug === brokerSlug);
  const discountApplied = !direct && !skipDiscount && wantsDiscount && Boolean(broker);
  const planPath = plan ? PLAN_PATH[plan] : undefined;
  const planLabel = planPath ? tProducts(`${planPath}.label`) : "";
  const fullPrice = planPath ? tProducts(`${planPath}.price`) : "";
  const discount = priceKey && !direct ? `$${noPartner - withPartner}` : "";
  const discountPrice = priceKey && !direct ? `$${withPartner}` : "";
  const founderValue = founderOn && founder ? (couponOk?.price ?? (isLifetime ? founder.lifetime : founder.monthly)) : null;
  const myOffer = offer && offer.plan === plan && !isPass && (founderValue == null || offer.price < founderValue) ? offer : null;
  const listPrice = discountApplied ? discountPrice : myOffer ? `$${myOffer.price}` : founderValue != null ? `$${founderValue}` : fullPrice;
  const period = planPath ? tProducts(`${planPath}.period`) : "";
  const maxAccounts = plan ? PLAN_ACCOUNTS[plan] : 0;
  // Ao trocar de vitalícia pra mensal, só as primeiras contas cabem no plano.
  const savedIds = accountIds.slice(0, maxAccounts).filter(Boolean);
  const accounts = savedIds.join(", ");
  const minAccounts = isLifetime ? MIN_ACCOUNTS_LIFETIME : 1;
  const accountStepDone = Boolean(customerName && customerCountry && customerEmail && customerPhone && savedIds.length >= minAccounts);
  const orderKey = JSON.stringify([plan, brokerSlug, customerEmail, customerName, customerCountry, customerPhone, savedIds, founderOn, couponOk?.code ?? ""]);
  const orderCode = order?.key === orderKey ? order.code : "";
  const payAmount = order?.key === orderKey ? order.payAmount : null;
  const credit = order?.key === orderKey ? order.credit : null;
  const orderOffer = order?.key === orderKey ? (order.offer ?? null) : null;
  const recharge = order?.key === orderKey && order.recharge;
  // Com crédito de passe de teste, o valor certo é o que o servidor calculou.
  const finalPrice = order?.key === orderKey ? `$${Number(order.amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}` : listPrice;

  // Pagamento automático (Binance): confere o pedido a cada 8s enquanto o cliente está na tela de pagamento.
  useEffect(() => {
    if (step !== "payment" || !orderCode || !payAmount || paid) return;
    const timer = setInterval(async () => {
      const status = await orderStatusAction(orderCode).catch(() => null);
      if (status === "paid") setPaid(true);
    }, 8000);
    return () => clearInterval(timer);
  }, [step, orderCode, payAmount, paid]);

  function submitAccountStep(opts: { noDiscount?: boolean } = {}) {
    if (orderCode && !opts.noDiscount) return goTo("payment");
    const withBroker = discountApplied && !opts.noDiscount;
    startSaving(async () => {
      const result = await createOrderAction({
        planKey: plan ?? "",
        email: customerEmail,
        name: customerName,
        country: customerCountry,
        phone: customerPhone,
        broker: withBroker ? brokerSlug : null,
        brokerEmail: withBroker && brokerSlug === "exness" && brokerEmail ? brokerEmail : undefined,
        logins: savedIds,
        locale,
        coupon: couponOk?.code,
      }).catch(() => "failed" as const);
      // A chamada nem chegou (site atualizado enquanto a página estava aberta, ou sem internet): não avança sem pedido gravado.
      if (result === "failed") {
        setOrderError({ text: tFlow("account.errors.reload"), reload: true });
        return;
      }
      // Dado recusado (nome, contas MT4, conta já licenciada, limite): mostra o motivo e não avança.
      if (result && !result.ok && result.error !== "server") {
        const logins = (result.logins ?? []).join(", ");
        // 16/12: a Exness disse que esse email não está no IB - outro email ou seguir sem o desconto
        if (result.error === "exness") {
          setBrokerEmail(result.brokerEmail ?? customerEmail);
          setOrderError({ text: tFlow("account.errors.exness", { email: result.brokerEmail ?? customerEmail }), exness: true });
          return;
        }
        setOrderError(
          result.error === "legacy"
            ? {
                text: tFlow("account.errors.legacy", { logins }),
                claimHref: `/claim?login=${encodeURIComponent(result.logins?.[0] ?? "")}&email=${encodeURIComponent(customerEmail)}`,
              }
            : { text: result.error === "inUse" ? tFlow("account.errors.inUse", { logins }) : tFlow(`account.errors.${result.error === "plan" ? "fields" : result.error}`) }
        );
        return;
      }
      setOrderError(null);
      // Se o banco falhar, o cliente segue mesmo assim: os dados vão na mensagem do Telegram.
      setOrder(
        result?.ok
          ? { key: orderKey, code: result.code, payAmount: result.payAmount, amount: result.amount, credit: result.credit, recharge: result.recharge, offer: result.offer, createdAt: new Date().toISOString() }
          : null
      );
      goTo("payment");
    });
  }

  const dmValues = {
    plan: planLabel,
    price: finalPrice,
    name: customerName,
    country: customerCountry,
    email: customerEmail,
    order: orderCode || "-",
    accounts,
  };
  const dmText = discountApplied
    ? t("dmMessageDiscount", { ...dmValues, broker: broker!.name })
    : t("dmMessage", dmValues);
  const dmHref = `${siteConfig.telegramDmUrl}?text=${encodeURIComponent(dmText)}`;

  const visibleSteps: readonly Step[] = direct || skipDiscount
    ? STEPS.filter((s) => s === "account" || s === "payment")
    : wantsDiscount
      ? STEPS
      : STEPS.filter((s) => s !== "broker");
  const choose = (key: PlanKey) => {
    setPlan(key);
    if (isDirect(key)) {
      setWantsDiscount(false);
      setStep("account");
    } else if (isDirect(plan)) setStep("discount");
  };
  const chip = (key: PlanKey) =>
    plan === key
      ? "rounded-full bg-brand-accent px-4 py-2 text-xs font-semibold text-brand-bg"
      : "rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink-dim transition-colors hover:border-brand-accent hover:text-brand-accent";
  const currentIndex = visibleSteps.indexOf(step);

  return (
    <div ref={topRef} translate="no" className="notranslate scroll-mt-24">
      {/* Plano selecionado */}
      <GlowCard className="mb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">
          {plan ? t("planLabel") : tFlow("choosePlan")}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {/* 2026-12-14: Start, Pro, VIP e Vitalícia (os passes saíram - o plano grátis toma o lugar) */}
          {(["licenseStart", "licensePro", "licenseMonthly", "licenseLifetime"] as const).map((key) => (
            <button key={key} type="button" onClick={() => choose(key)} className={chip(key)}>
              {tProducts(`${PLAN_PATH[key]}.label`)}
            </button>
          ))}
        </div>
        {plan && (
          <>
            <p className="mt-4 font-display text-3xl font-extrabold text-chrome">
              {(discountApplied || founderOn || myOffer || orderOffer) && (
                <span className="mr-2 text-lg font-medium text-brand-ink-dim line-through">
                  {fullPrice}
                </span>
              )}
              {finalPrice}
              <span className="text-sm font-medium text-brand-ink-dim"> {period}</span>
            </p>
            {discountApplied && (
              <p className="mt-1 text-xs font-semibold text-brand-accent">
                {tFlow("discountApplied", { discount, broker: broker!.name })}
              </p>
            )}
            {founderOn && (
              <>
                <p className="mt-2 inline-block rounded-full bg-amber-300/15 px-3 py-1 text-xs font-bold text-amber-200">🔥 {tFounder(isLifetime ? "badge" : "badgeMonthly")}</p>
                <p className="mx-auto mt-2 max-w-md text-xs text-brand-ink-dim">
                  {tFounder("checkoutNote")} {!isLifetime && tFounder("monthlyNote")}
                </p>
                {isLifetime && <p className="mx-auto mt-2 max-w-md text-xs font-semibold text-amber-200">🎁 {tFounder("lifetimeBonus")}</p>}
              </>
            )}
            {(orderOffer ?? myOffer?.kind) === "upgrade" ? (
              <p className="mx-auto mt-2 max-w-md rounded-xl bg-brand-accent/10 px-3 py-1.5 text-xs font-semibold text-brand-accent">
                ⭐ {tFlow("offerUpgrade", { credit: `$${credit ?? myOffer?.credit ?? 0}` })}
              </p>
            ) : (orderOffer ?? myOffer?.kind) === "week1" ? (
              <p className="mx-auto mt-2 max-w-md rounded-xl bg-amber-300/15 px-3 py-1.5 text-xs font-bold text-amber-200">⏳ {tFlow(isLifetime ? "offerWeek1Life" : "offerWeek1")}</p>
            ) : (orderOffer ?? myOffer?.kind) === "trial" ? (
              <p className="mx-auto mt-2 max-w-md rounded-xl bg-brand-accent/10 px-3 py-1.5 text-xs font-semibold text-brand-accent">🎁 {tFlow("offerTrial")}</p>
            ) : (
              credit && <p className="mt-1 text-xs font-semibold text-brand-accent">{tFlow("passCredit", { credit: `$${credit}` })}</p>
            )}
            {isPass && <p className="mx-auto mt-2 max-w-md text-xs text-brand-ink-dim">{tFlow("passNote")}</p>}
          </>
        )}
      </GlowCard>

      {plan && (
        <>
          {/* Indicador de etapas */}
          <ol className="mb-6 flex items-center justify-center gap-2 text-xs">
            {visibleSteps.map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                <span
                  className={
                    i <= currentIndex
                      ? "flex h-6 w-6 items-center justify-center rounded-full bg-brand-accent font-bold text-brand-bg"
                      : "flex h-6 w-6 items-center justify-center rounded-full border border-brand-hairline font-bold text-brand-ink-dim"
                  }
                >
                  {i + 1}
                </span>
                <span className={i === currentIndex ? "font-semibold text-brand-ink" : "hidden text-brand-ink-dim sm:inline"}>
                  {tFlow(`steps.${s}`)}
                </span>
                {i < visibleSteps.length - 1 && <span className="h-px w-4 bg-brand-hairline sm:w-6" />}
              </li>
            ))}
          </ol>

          {step === "discount" && (
            <GlowCard className="text-center">
              <p className="text-4xl">🎁</p>
              <h2 className="mt-3 font-display text-2xl font-extrabold text-chrome">
                {tFlow("discount.title", { discount })}
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm text-brand-ink-dim">
                {tFlow("discount.body", {
                  price: `$${noPartner}`,
                  discountPrice,
                  // 16/12: na 1ª semana o preço da parceira vale só no 1º mês; depois 20% sobre o normal
                  every: isLifetime
                    ? ""
                    : week1 && priceKey
                      ? tFlow("discount.firstMonth", { next: `$${planPrice(priceKey, { partner: true, week1: false }).price}`, regular: `$${planPrice(priceKey, { partner: false, week1: false }).price}` })
                      : tFlow("discount.everyMonth"),
                })}
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  className={primaryBtn}
                  onClick={() => {
                    setWantsDiscount(true);
                    goTo("broker");
                  }}
                >
                  {tFlow("discount.yes", { discount })}
                </button>
                <button
                  type="button"
                  className={secondaryBtn}
                  onClick={() => {
                    setWantsDiscount(false);
                    setBrokerSlug(undefined);
                    goTo("account");
                  }}
                >
                  {tFlow("discount.no")}
                </button>
              </div>
            </GlowCard>
          )}

          {step === "broker" && (
            <GlowCard>
              <h2 className="text-center font-display text-xl font-bold text-chrome">
                {tFlow("broker.title")}
              </h2>
              <p className="mt-2 text-center text-sm text-brand-ink-dim">{tFlow("broker.body")}</p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                {partnerBrokers.map((b) => (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => setBrokerSlug(b.slug)}
                    aria-pressed={brokerSlug === b.slug}
                    className={`flex h-20 items-center justify-center rounded-xl bg-white p-4 transition-transform duration-200 hover:scale-[1.03] ${
                      brokerSlug === b.slug ? "ring-4 ring-brand-accent" : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={`/brokers/${b.slug}.png`}
                      alt={b.name}
                      width={140}
                      height={48}
                      unoptimized
                      className="h-auto max-h-10 w-auto object-contain"
                    />
                  </button>
                ))}
              </div>

              {broker && (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-brand-surface-2 p-5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">
                      {tFlow("broker.newTitle")}
                    </p>
                    <p className="mt-2 text-sm text-brand-ink-dim">
                      {tFlow("broker.newBody", { broker: broker.name })}
                    </p>
                    <a
                      href={broker.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${primaryBtn} mt-4 w-full`}
                    >
                      {tFlow("broker.newCta", { broker: broker.name })} ↗
                    </a>
                    <p className="mt-2 text-center text-[11px] text-brand-ink-dim">{tFlow("broker.newTab")}</p>
                  </div>
                  <div className="rounded-xl bg-brand-surface-2 p-5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">
                      {tFlow("broker.switchTitle")}
                    </p>
                    <p className="mt-2 text-sm text-brand-ink-dim">
                      {tFlow("broker.switchBody", { broker: broker.name })}
                    </p>
                    <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-brand-accent/40 bg-brand-bg px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wide text-brand-ink-dim">
                          {tFlow("broker.ibLabel", { broker: broker.name })}
                        </p>
                        <p className="break-all font-mono text-base font-bold text-brand-accent">{broker.ibCode}</p>
                      </div>
                      <CopyButton value={broker.ibCode} label={t("copy")} copiedLabel={t("copied")} />
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 flex items-center justify-between gap-3">
                <button type="button" className={backBtn} onClick={() => goTo("discount")}>
                  {tFlow("back")}
                </button>
                <button type="button" className={primaryBtn} disabled={!broker} onClick={() => goTo("account")}>
                  {tFlow("broker.next")}
                </button>
              </div>
            </GlowCard>
          )}

          {step === "account" && (
            <GlowCard>
              <h2 className="text-center font-display text-xl font-bold text-chrome">
                {tFlow("account.title")}
              </h2>
              <p className="mt-2 text-center text-sm text-brand-ink-dim">
                {isPass
                  ? tFlow("account.bodyPass")
                  : discountApplied
                    ? tFlow("account.bodyBroker", { broker: broker!.name })
                    : tFlow("account.body")}
              </p>
              <dl className="mx-auto mt-5 grid max-w-md gap-3">
                {(["platform", "leverage", "deposit", "type"] as const).map((key) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-4 border-b border-brand-hairline pb-3 text-sm last:border-none last:pb-0"
                  >
                    <dt className="text-brand-ink-dim">{tFlow(`account.${key}`)}</dt>
                    <dd className="font-mono font-semibold text-brand-accent">{tFlow(`account.${key}Value`)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mx-auto mt-5 max-w-md rounded-lg bg-brand-surface-2 p-3 text-xs text-brand-ink-dim">
                💡 {tFlow("account.note")}
              </p>
              <div className="mx-auto mt-6 max-w-md">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-accent">
                  {tFlow("account.customerTitle")}
                </p>
                <div className="flex flex-col gap-2">
                  <InlineField
                    label={tFlow("account.nameLabel")}
                    emptyText={tFlow("account.nameEmpty")}
                    value={customerName}
                    placeholder={tFlow("account.namePlaceholder")}
                    autoComplete="name"
                    validate={(v) => (isValidFullName(v) ? null : tFlow("account.nameInvalid"))}
                    onSave={setCustomerName}
                  />
                  <CountryField value={customerCountry} onSave={setCustomerCountry} />
                  <InlineField
                    label={tFlow("account.emailLabel")}
                    emptyText={tFlow("account.emailEmpty")}
                    value={customerEmail}
                    placeholder={tFlow("account.emailPlaceholder")}
                    inputMode="email"
                    autoComplete="email"
                    sanitize={(raw) => raw.replace(/\s/g, "").toLowerCase()}
                    validate={(v) => (EMAIL_RE.test(v) ? null : tFlow("account.emailInvalid"))}
                    onSave={setCustomerEmail}
                  />
                  <div className="mt-1">
                    <p className="mb-1.5 text-xs text-brand-ink-dim">{tFlow("account.phoneLabel")}</p>
                    <PhoneField value={customerPhone} onChange={setCustomerPhone} defaultCountry={phoneCountry} />
                  </div>
                </div>
              </div>
              <AccountIdSlots max={maxAccounts} ids={accountIds} onChange={setAccountIds} />
              {founderOn && isLifetime && (founder?.couponLeft ?? 0) > 0 && (
                <div className="mx-auto mt-5 max-w-md">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-accent">{tFounder("couponLabel")}</p>
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase().replace(/\s/g, ""))}
                      placeholder={tFounder("couponPlaceholder")}
                      maxLength={30}
                      className="min-w-0 flex-1 rounded-xl border border-brand-hairline bg-brand-bg px-4 py-2.5 font-mono text-sm text-brand-ink outline-none focus:border-brand-accent"
                    />
                    <button
                      type="button"
                      className={secondaryBtn}
                      disabled={!couponInput || checkingCoupon}
                      onClick={() =>
                        startCoupon(async () => {
                          const r = await checkCouponAction(couponInput).catch(() => ({ ok: false, price: null }));
                          setCoupon({ code: couponInput, ok: r.ok, price: r.price });
                        })
                      }
                    >
                      {tFounder("couponApply")}
                    </button>
                  </div>
                  {coupon && (
                    <p className={`mt-2 text-xs font-semibold ${coupon.ok ? "text-brand-accent" : "text-red-300"}`}>
                      {coupon.ok ? tFounder("couponOk", { off: founder?.couponOff ?? 0 }) : tFounder("couponBad")}
                    </p>
                  )}
                </div>
              )}
              <p className="mx-auto mt-3 max-w-md rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
                ⚠️ {tFlow("account.lockNote")}
              </p>
              {!accountStepDone && (
                <p className="mt-3 text-center text-xs text-brand-ink-dim">{tFlow(isLifetime ? "account.requiredLifetime" : "account.required")}</p>
              )}
              {orderError && (
                <div role="alert" className={`mx-auto mt-3 max-w-md rounded-xl border px-4 py-3 text-center text-sm ${orderError.claimHref || orderError.exness ? "border-brand-accent/50 bg-brand-accent/10 text-brand-ink" : "border-red-400/40 bg-red-500/10 text-red-200"}`}>
                  <p>{orderError.text}</p>
                  {orderError.exness && broker && (
                    <div className="mt-3 flex flex-col gap-2 text-left">
                      <p className="text-xs text-brand-ink-dim">{tFlow("account.errors.exnessHelp", { code: broker.ibCode })}</p>
                      <label className="text-xs font-semibold text-brand-ink" htmlFor="brokerEmail">
                        {tFlow("account.errors.exnessEmail")}
                      </label>
                      <input
                        id="brokerEmail"
                        type="email"
                        translate="no"
                        value={brokerEmail}
                        onChange={(e) => setBrokerEmail(e.target.value)}
                        className="w-full rounded-lg border border-brand-hairline bg-brand-bg px-3 py-2 text-sm text-brand-ink focus:border-brand-accent focus:outline-none"
                      />
                      <div className="mt-1 flex flex-wrap justify-center gap-2">
                        <button type="button" disabled={saving} onClick={() => submitAccountStep()} className="rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg hover:brightness-110">
                          {tFlow("account.errors.exnessRetry")}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setWantsDiscount(false);
                            setOrderError(null);
                            submitAccountStep({ noDiscount: true });
                          }}
                          className="rounded-full border border-brand-hairline px-4 py-2 text-xs font-semibold text-brand-ink hover:border-brand-accent/60"
                        >
                          {tFlow("account.errors.exnessSkip")}
                        </button>
                      </div>
                      <a href={broker.link} target="_blank" rel="noopener noreferrer" className="text-center text-xs text-brand-accent underline">
                        {tFlow("broker.newCta", { broker: broker.name })} ↗
                      </a>
                    </div>
                  )}
                  {orderError.reload && (
                    <button type="button" onClick={() => window.location.reload()} className="mt-3 inline-block rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg hover:brightness-110">
                      {tFlow("account.errors.reloadCta")}
                    </button>
                  )}
                  {orderError.claimHref && (
                    <Link href={orderError.claimHref} className="mt-3 inline-block rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg hover:brightness-110">
                      {tFlow("account.errors.legacyCta")} →
                    </Link>
                  )}
                </div>
              )}
              <div className={`mt-6 flex items-center gap-3 ${direct || skipDiscount ? "justify-end" : "justify-between"}`}>
                {!direct && !skipDiscount && (
                  <button type="button" className={backBtn} onClick={() => goTo(wantsDiscount ? "broker" : "discount")}>
                    {tFlow("back")}
                  </button>
                )}
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={!accountStepDone || saving}
                  onClick={() => submitAccountStep()}
                >
                  {saving ? tFlow("account.saving") : tFlow("account.next")}
                </button>
              </div>
            </GlowCard>
          )}

          {step === "payment" && paid && (
            <GlowCard className="text-center">
              <h2 className="font-display text-2xl font-bold text-chrome">{t("auto.paidTitle")}</h2>
              <p className="mx-auto mt-3 max-w-md text-sm text-brand-ink-dim">
                {t("auto.paidBody", { email: customerEmail })}
              </p>
              <Link href="/account" className={`${primaryBtn} mt-6`}>
                {t("auto.paidCta")}
              </Link>
            </GlowCard>
          )}

          {step === "payment" && !paid && (
            <div>
              <GlowCard className="mb-4 text-center">
                <h2 className="font-display text-xl font-bold text-chrome">
                  {tFlow("payment.title", { price: finalPrice })}
                </h2>
                <p className="mt-2 text-sm text-brand-ink-dim">{tFlow(payAmount ? "payment.bodyAuto" : "payment.body")}</p>
                {recharge && <p className="mt-2 text-xs font-semibold text-brand-accent">{tFlow("payment.recharge")}</p>}
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <p className="rounded-full bg-brand-accent/10 px-3 py-1 text-xs font-semibold text-brand-accent">
                    {customerName} · {customerCountry}
                  </p>
                  <p className="rounded-full bg-brand-accent/10 px-3 py-1 font-mono text-xs font-semibold text-brand-accent">
                    {tFlow("payment.accounts", { ids: savedIds.join(" · ") })}
                  </p>
                  {orderCode && (
                    <p className="rounded-full bg-brand-accent px-3 py-1 font-mono text-xs font-bold text-brand-bg">
                      {tFlow("payment.order", { code: orderCode })}
                    </p>
                  )}
                </div>
                {orderCode && (
                  <p className="mx-auto mt-3 max-w-md text-xs text-brand-ink-dim">
                    {tFlow("payment.accountHint", { email: customerEmail })}
                  </p>
                )}
                {/* 2026-11-30: a Binance passou a pedir nome, sobrenome e país de quem envia cripto - o nome do pedido precisa bater */}
                <p className="mx-auto mt-4 max-w-md rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-left text-xs text-amber-100">
                  🪪 {tFlow("payment.senderNote", { name: customerName || "-" })}
                </p>
              </GlowCard>

              <PaymentMethods dmHref={dmHref} methods={methods} exactAmount={payAmount} orderCode={orderCode} createdAt={order?.createdAt} />

              {payAmount && (
                <p className="mb-6 mt-2 flex items-center justify-center gap-2 text-center text-xs text-brand-ink-dim">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-brand-accent" />
                  {t("auto.waiting")}
                </p>
              )}

              <div className="mt-4 flex flex-col items-center gap-4">
                <button type="button" className={backBtn} onClick={() => goTo("account")}>
                  {tFlow("back")}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <div className="mt-8 text-center">
        <a href={`/${locale}/account/plans`} className="text-sm text-brand-ink-dim hover:text-brand-accent">
          {t("backToPlans")}
        </a>
      </div>
    </div>
  );
}
