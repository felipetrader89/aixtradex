import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { proMarket } from "@/lib/market-pro";
import { assetName } from "@/lib/market-assets";
import { nearestLevels } from "@/lib/market-tech";
import { priceOrdersFor } from "@/lib/price-orders";
import { robotAtLeast } from "@/lib/robot-version";
import { PriceActionWizard, type PaAsset, type PaActive } from "@/components/portal/PriceActionWizard";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.paWiz" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

// PRICE ACTION - PASSO A PASSO (2026-12-10, regra do Alesson: TODA estratégia se ativa num passo a passo com Parabéns + confete,
// mostrando o que já está ativo pra não ativar 2x). Conta = a do seletor do topo. Passos: ativo (por mercado) -> nível e jeito
// (retração = limit / rompimento = stop) -> stop, risco e validade -> revisar e enviar -> Parabéns. Mesmo motor do painel da Mesa
// Pro (createPriceOrderAction): o robô v7.9.13+ põe 3 pendentes (TP1/TP2/TP3) e sobe o stop pra entrada no TP1. Até 10 por conta.
export default async function PriceActionPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.paWiz");
  const [{ rows }, jar, assets] = await Promise.all([loadAccountsWithStats(user.id), cookies(), proMarket().catch(() => [])]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const row = rows.find((r) => r.account.login === chosen) ?? rows[0];
  if (!row) {
    return (
      <div className="flex flex-col gap-5">
        <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />
        <p className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5 text-sm text-amber-100">{t("noAccount")}</p>
      </div>
    );
  }
  const login = row.account.login;
  const ea = row.stats?.eaVersion ?? row.account.lastEaVersion ?? null;
  const now = new Date().getTime();
  const orders = await priceOrdersFor(login);
  const active: PaActive[] = orders
    .filter((o) => (o.status === "pending" || o.status === "sent") && (!o.expiresAt || o.expiresAt.getTime() > now))
    .map((o) => ({ id: o.id, symbol: o.symbol, level: o.level, side: o.side, kind: o.kind, price: Number(o.price) }));
  const list: PaAsset[] = assets
    .filter((a) => a.price > 0)
    .map((a) => {
      const d1 = a.bars.D1 ?? [];
      const prevD = d1.length >= 2 ? d1[d1.length - 2] : null;
      const near = nearestLevels(a);
      const levels = [
        a.ind.pdh != null ? { key: "pdh", v: a.ind.pdh } : null,
        a.ind.pdl != null ? { key: "pdl", v: a.ind.pdl } : null,
        prevD ? { key: "pdo", v: prevD.o } : null,
        prevD ? { key: "pdc", v: prevD.c } : null,
        a.ind.pwh != null ? { key: "pwh", v: a.ind.pwh } : null,
        a.ind.pwl != null ? { key: "pwl", v: a.ind.pwl } : null,
        near.resistance != null ? { key: "res", v: near.resistance } : null,
        near.support != null ? { key: "sup", v: near.support } : null,
      ].filter((x): x is { key: string; v: number } => Boolean(x));
      return { symbol: a.symbol, name: assetName(a.symbol, locale), pair: a.pair, cls: a.cls, digits: a.digits, price: a.price, atr: a.ind.atrh1 ?? null, levels };
    })
    .filter((a) => a.levels.length > 0);
  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="intel" title={t("title")} intro={t("intro")} />
      <PriceActionWizard login={login} robotOk={robotAtLeast(ea, [7, 9, 13])} assets={list} active={active} max={10} links={{ downloads: `/${locale}/account/downloads`, tools: `/${locale}/account/tools` }} />
    </div>
  );
}
