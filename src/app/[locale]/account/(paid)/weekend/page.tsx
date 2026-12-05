import type { Metadata } from "next";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { STRATEGY_BANK, bankText } from "@/lib/strategy-bank";
import { listSignals } from "@/lib/signals";
import { db, schema } from "@/lib/db";
import { CryptoWizard } from "@/components/account/CryptoWizard";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.cryptoWiz" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const CRYPTO = /^(BTC|ETH|LTC|XRP|SOL)/;

// FIM DE SEMANA COM CRIPTO (2026-12-05, pedido do Alesson): passo a passo como o Assistente - escolhe robô, sinais ou os dois;
// no robô mostra só as estratégias prontas que operam cripto (aplicar com 1 toque); nos sinais mostra os sinais de cripto e liga
// os sinais de cripto na conta com 1 toque.
export default async function CryptoWeekendPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.cryptoWiz");
  const [{ rows }, jar, sigs] = await Promise.all([loadAccountsWithStats(user.id), cookies(), listSignals(120)]);
  const accounts = rows.map((r) => ({ login: r.account.login, label: `${r.account.login}${r.stats?.company ? ` · ${r.stats.company}` : ""}` }));
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const login = (rows.find((r) => r.account.login === chosen) ?? rows[0])?.account.login ?? null;
  const [settings] = login ? await db().select().from(schema.signalSettings).where(eq(schema.signalSettings.login, login)) : [];
  const strategies = STRATEGY_BANK.filter((s) => s.symbols.some((x) => CRYPTO.test(x))).map((s) => ({
    id: s.id,
    name: bankText(s.name, locale),
    desc: bankText(s.how, locale),
    symbols: s.symbols.filter((x) => CRYPTO.test(x)),
    others: s.symbols.filter((x) => !CRYPTO.test(x)),
  }));
  const crypto = sigs.filter((s) => s.market === "crypto");
  const RUN = ["open", "tp1", "tp2", "tp3", "tp4"];
  const view = (s: (typeof crypto)[number]) => ({
    id: s.id,
    symbol: s.symbol,
    side: s.side,
    status: s.status,
    entry: Number(s.entry),
    digits: s.digits,
    pips: s.resultPips == null ? null : Number(s.resultPips),
    at: s.createdAt.toISOString(),
  });
  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="coin" title={t("title")} intro={t("intro")} />
      <CryptoWizard
        accounts={accounts}
        login={login}
        strategies={strategies}
        running={crypto.filter((s) => RUN.includes(s.status)).map(view)}
        recent={crypto.filter((s) => !RUN.includes(s.status) && s.status !== "cancelled").slice(0, 6).map(view)}
        signalsOn={Boolean(settings?.active)}
        cryptoOn={Boolean(settings?.active && (settings.markets ?? []).includes("crypto"))}
        strategiesHref={`/${locale}/account/strategies`}
        signalsHref={`/${locale}/account/signals#connector`}
      />
    </div>
  );
}
