import type { Metadata } from "next";
import { cookies } from "next/headers";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { loadAccountsWithStats, requireCustomer } from "@/lib/portal";
import { ACCOUNT_COOKIE } from "@/lib/panel";
import { PortalHeader } from "@/components/portal/ui";
import { currentRobotVersion, versionLabel } from "@/lib/robot-update";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Portal.backtest" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const minutesSince = (d: Date) => Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));

// BACKTEST NO PAINEL (2026-12-06, pedido do Alesson: "o passo a passo do backtest no painel diminui o suporte").
// Como funciona (robô v6.9+, AiXTradeX_LicenseOnline.mqh): rodando de verdade, o robô guarda a configuração do portal na pasta
// COMUM dos MT4 do computador (Terminal\Common\Files\aixtradex_config_<conta>.dat); no testador ele lê de lá. Sem o arquivo usa o
// padrão do robô. O cliente também pode baixar o arquivo aqui (/api/robot/config/<conta>).
export default async function BacktestPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal.backtest");
  // nome do arquivo da versão Atual no exemplo do testador (antes estava fixo "v7.9.12")
  const cur = await currentRobotVersion();
  const eaFile = `Ai X PULSE RS ${cur ? versionLabel(cur.version) : ""} ${locale.toUpperCase()}.ex4`.replace(/\s+/g, " ");
  const [{ rows }, jar] = await Promise.all([loadAccountsWithStats(user.id), cookies()]);
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const row = rows.find((r) => r.account.login === chosen) ?? rows[0];
  const login = row?.account.login ?? null;
  const seen = row?.account.lastCheckAt ?? null;
  const mins = seen ? minutesSince(seen) : null;
  const base = `/${locale}/account`;
  const steps = ["s1", "s2", "s3", "s4", "s5", "s6", "s7"] as const;
  const card = "rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5";

  return (
    <div className="flex flex-col gap-5">
      <PortalHeader icon="backtest" title={t("title")} intro={t("intro")} />

      {/* situação da conta escolhida */}
      <section className={`${card} ${mins != null && mins <= 10 ? "border-brand-accent/50 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface" : "border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-brand-surface-2 to-brand-surface"}`}>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink-dim">{t("statusTitle", { login: login ?? "-" })}</p>
        {login == null ? (
          <p className="mt-2 text-sm text-brand-ink-dim">{t("noAccount")}</p>
        ) : mins != null && mins <= 10 ? (
          <p className="mt-2 text-sm font-semibold text-brand-ink">✅ {t("ready", { min: mins })}</p>
        ) : (
          <p className="mt-2 text-sm font-semibold text-amber-200">⚠ {mins == null ? t("never") : t("stale", { min: mins })}</p>
        )}
        {login && (
          <div className="mt-3 flex flex-wrap gap-2">
            <NextLink href={`${base}/strategies`} className="rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110">
              {t("configure")}
            </NextLink>
            <a href={`/api/robot/config/${login}`} className="rounded-xl border border-brand-hairline px-4 py-2.5 text-sm font-semibold text-brand-ink hover:border-brand-accent/60">
              ⬇ {t("download")}
            </a>
          </div>
        )}
        <p className="mt-2 text-[11px] text-brand-ink-dim">{t("downloadHint")}</p>
      </section>

      {/* passo a passo */}
      <section className={card}>
        <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("stepsTitle")}</p>
        <ol className="grid gap-3 md:grid-cols-2">
          {steps.map((k, i) => (
            <li key={k} className="flex gap-3 rounded-2xl border border-brand-hairline bg-brand-bg/40 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 font-display text-sm font-extrabold text-brand-accent">{i + 1}</span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-brand-ink">{t(`${k}.t`)}</p>
                <p className="mt-1 text-xs leading-relaxed text-brand-ink-dim">{t(`${k}.b`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* tela do testador desenhada */}
      <section className={card}>
        <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("mockTitle")}</p>
        <div className="overflow-x-auto">
          <div className="min-w-[560px] rounded-xl border border-slate-500/40 bg-[#ece9d8] p-3 font-sans text-[12px] text-slate-800 shadow-inner">
            <div className="mb-2 flex items-center gap-2 border-b border-slate-400/50 pb-1.5 text-[11px] font-bold text-slate-600">{t("mock.window")}</div>
            <div className="grid grid-cols-[110px_1fr_auto] items-center gap-x-3 gap-y-2">
              <span>{t("mock.expert")}</span>
              <span className="rounded border border-slate-400 bg-white px-2 py-1">{eaFile}</span>
              <span className="rounded border border-slate-400 bg-slate-100 px-2 py-1">{t("mock.props")}</span>
              <span>{t("mock.symbol")}</span>
              <span className="rounded border border-slate-400 bg-white px-2 py-1">XAUUSD, Gold</span>
              <span className="rounded bg-amber-300 px-1.5 text-[10px] font-bold">1</span>
              <span>{t("mock.model")}</span>
              <span className="rounded border border-slate-400 bg-white px-2 py-1">{t("mock.everyTick")}</span>
              <span className="rounded bg-amber-300 px-1.5 text-[10px] font-bold">2</span>
              <span>{t("mock.dates")}</span>
              <span className="rounded border border-slate-400 bg-white px-2 py-1">2026.09.01 → 2026.12.04</span>
              <span className="rounded bg-amber-300 px-1.5 text-[10px] font-bold">3</span>
              <span>{t("mock.period")}</span>
              <span className="rounded border border-slate-400 bg-white px-2 py-1">M5</span>
              <span className="rounded bg-amber-300 px-1.5 text-[10px] font-bold">4</span>
            </div>
            <div className="mt-3 flex justify-end">
              <span className="rounded border border-emerald-700 bg-emerald-600 px-4 py-1 font-bold text-white">{t("mock.start")} ▶</span>
            </div>
          </div>
        </div>
        <ol className="mt-3 grid gap-1 text-xs text-brand-ink-dim sm:grid-cols-2">
          {(["m1", "m2", "m3", "m4"] as const).map((k, i) => (
            <li key={k}>
              <b className="text-amber-200">{i + 1}.</b> {t(`mock.${k}`)}
            </li>
          ))}
        </ol>
      </section>

      {/* como saber que deu certo + dúvidas */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("checkTitle")}</p>
          <p className="mt-2 rounded-lg bg-brand-bg/60 px-3 py-2 font-mono text-[11px] text-brand-accent">BACKTEST - {t("checkPortal")}</p>
          <p className="mt-2 text-xs leading-relaxed text-brand-ink-dim">{t("checkBody")}</p>
          <p className="mt-2 rounded-lg bg-brand-bg/60 px-3 py-2 font-mono text-[11px] text-amber-200">BACKTEST - {t("checkDefault")}</p>
          <p className="mt-2 text-xs leading-relaxed text-brand-ink-dim">{t("checkFix")}</p>
        </div>
        <div className={card}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-accent">{t("faqTitle")}</p>
          <ul className="mt-2 grid gap-3">
            {(["f1", "f2", "f3", "f4"] as const).map((k) => (
              <li key={k}>
                <p className="text-sm font-semibold text-brand-ink">{t(`${k}.q`)}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-brand-ink-dim">{t(`${k}.a`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <p className="text-center text-[11px] text-brand-ink-dim">{t("risk")}</p>
    </div>
  );
}
