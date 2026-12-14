"use client";

import { useState, useTransition } from "react";
import type { SlotKey } from "@/lib/robot-options";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { removeStrategySlotAction, toggleNewsStrategyAction, toggleSignalsAction } from "@/app/actions/strategies";
import { cancelPriceOrderAction } from "@/app/actions/price-orders";
import { symbolLabel } from "@/lib/robot-options";

export type SlotView = { slot: string; name: string | null; symbols: string[] };
// v7.9.11: estratégia de notícias (on null = nunca salva pelo portal; viaChart = operou notícias pelo gráfico do MT4)
export type NewsView = { on: boolean | null; viaChart: boolean; pairs: string[]; href: string };
// 2026-12-08 (Alesson: "o Price Action está ativo e não aparece em Gerenciar estratégias"): ordens do gráfico da Mesa Pro (Magic +11)
export type PaView = { ids: number[]; open: number; symbols: string[]; trades30: number; net30: number; currency: string | null; href: string };

// "Estratégias desta conta" (2026-12-02, Alesson: "como removo uma estratégia? quero só ativar os sinais"):
// um cartão pra cada lugar da conta - Estratégia 1, 2, 3 e o Ai X Signals - com o que está rodando e botões simples:
// remover, trocar/escolher (lista abaixo), ajustar à mão, e ligar/desligar os sinais.
export function StrategySlotsManager({
  login,
  slots,
  signalsOn,
  adjustHref,
  signalsHref,
  news,
  pa,
  locked,
  newsLock,
  paLock,
}: {
  // 2026-12-14 planos: Notícias (VIP) e Price Action (Pro) fora do plano = cadeado no lugar do "Ligar" (nome do plano que libera)
  newsLock?: string;
  paLock?: string;
  // 2026-12-14 planos: a próxima vaga com cadeado + o plano que libera (vitrine trancada)
  locked?: { slot: string; plan: string; href: string };
  pa?: PaView;
  login: string;
  slots: SlotView[];
  signalsOn: boolean;
  adjustHref: string;
  signalsHref: string;
  news?: NewsView;
}) {
  const t = useTranslations("Portal.slotsMgr");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const remove = (s: SlotView) => {
    if (!window.confirm(t("confirmRemove", { n: s.slot }))) return;
    setBusy(s.slot);
    start(async () => {
      const r = await removeStrategySlotAction(login, s.slot as "1" | SlotKey);
      setMsg(r.ok ? t("removed", { n: s.slot }) : t("error"));
      setBusy(null);
      router.refresh();
    });
  };
  const toggle = (on: boolean) => {
    setBusy("sig");
    start(async () => {
      const r = await toggleSignalsAction(login, on);
      setMsg(r.ok ? t(on ? "sigOn" : "sigOff") : t("error"));
      setBusy(null);
      router.refresh();
    });
  };
  const toggleNews = (on: boolean) => {
    setBusy("news");
    start(async () => {
      const r = await toggleNewsStrategyAction(login, on);
      setMsg(r.ok ? t(on ? "newsOnMsg" : "newsOffMsg") : t("error"));
      setBusy(null);
      router.refresh();
    });
  };
  const newsOn = news ? news.on === true || (news.on === null && news.viaChart) : false;
  const cancelPa = () => {
    if (!pa || !window.confirm(t("paConfirm", { n: pa.ids.length }))) return;
    setBusy("pa");
    start(async () => {
      for (const id of pa.ids) await cancelPriceOrderAction(id, login).catch(() => null);
      setMsg(t("paCancelled"));
      setBusy(null);
      router.refresh();
    });
  };
  const card = "flex flex-col gap-2 rounded-2xl border p-4";
  const btn = "rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-50";
  return (
    <section className="overflow-hidden rounded-2xl border border-brand-accent/40 bg-gradient-to-r from-brand-accent/10 via-brand-surface-2 to-brand-surface p-4 sm:p-5">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-accent">
        <span className="live-dot" aria-hidden /> {t("title", { login })}
      </p>
      <p className="mt-1 text-xs text-brand-ink-dim">{t("intro")}</p>
      <div className={`mt-3 grid gap-3 sm:grid-cols-2 ${news || pa ? "xl:grid-cols-3" : "xl:grid-cols-4"}`}>
        {slots.map((s) => {
          const empty = s.symbols.length === 0;
          return (
            <div key={s.slot} className={`${card} ${empty ? "border-dashed border-brand-hairline bg-brand-bg/30" : "border-brand-accent/40 bg-brand-bg/50"}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-brand-ink-dim">🤖 {t("slot", { n: s.slot })}</p>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${empty ? "bg-brand-surface-2 text-brand-ink-dim" : "bg-brand-accent/20 text-brand-accent"}`}>
                  {empty ? t("empty") : t("on")}
                </span>
              </div>
              {empty ? (
                <p className="text-sm text-brand-ink-dim">{t("emptyText")}</p>
              ) : (
                <>
                  <p className="font-display text-base font-bold text-brand-ink">{s.name || t("custom")}</p>
                  <p className="font-mono text-[11px] text-brand-accent">{s.symbols.map(symbolLabel).join(" · ")}</p>
                </>
              )}
              <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                {/* 2026-12-10 (Alesson): toda vaga se ativa no passo a passo completo (Assistente) até o Parabéns */}
                <NextLink href={`/${locale}/account/start?slot=${s.slot}`} className={`${btn} bg-brand-accent text-brand-bg hover:brightness-110`}>
                  {empty ? t("choose") : t("swap")}
                </NextLink>
                {!empty && (
                  <>
                    <NextLink href={s.slot === "1" ? adjustHref : `${adjustHref}?e=${s.slot}`} className={`${btn} border border-brand-hairline text-brand-ink hover:border-brand-accent/50`}>
                      {t("adjust")}
                    </NextLink>
                    <button type="button" disabled={pending} onClick={() => remove(s)} className={`${btn} border border-red-400/40 text-red-300 hover:bg-red-500/10`}>
                      {busy === s.slot ? t("removing") : t("remove")}
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
        {locked && (
          <NextLink href={locked.href} className={`${card} group border-dashed border-amber-300/50 bg-amber-300/[0.05] transition hover:border-amber-300`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-200">🔒 {t("slot", { n: locked.slot })}</p>
              <span className="rounded-full bg-amber-300/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">{locked.plan}</span>
            </div>
            <p className="text-sm text-brand-ink-dim">{t("lockedText", { plan: locked.plan })}</p>
            <span className={`${btn} mt-auto self-start bg-amber-300 text-brand-bg group-hover:brightness-110`}>{t("lockedCta", { plan: locked.plan })} →</span>
          </NextLink>
        )}
        {news && (
          <div className={`${card} ${newsOn ? "border-amber-400/50 bg-amber-400/5" : "border-dashed border-brand-hairline bg-brand-bg/30"}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-200">📰 {t("newsTitle")}</p>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${newsOn ? "bg-amber-400/20 text-amber-200" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
                {news.on === null && news.viaChart ? t("newsViaChart") : newsOn ? t("on") : t("off")}
              </span>
            </div>
            <p className="text-sm text-brand-ink-dim">{news.on === null && news.viaChart ? t("newsTextChart") : newsOn && news.pairs.length ? t("newsTextOn", { pairs: news.pairs.map(symbolLabel).join(" · ") }) : t("newsTextOff")}</p>
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              {newsLock && !newsOn ? (
                <NextLink href={`/${locale}/account/plans?f=news`} className={`${btn} bg-amber-300 text-brand-bg hover:brightness-110`}>
                  🔒 {t("lockedCta", { plan: newsLock })}
                </NextLink>
              ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => toggleNews(!newsOn)}
                className={`${btn} ${newsOn ? "border border-red-400/40 text-red-300 hover:bg-red-500/10" : "bg-amber-400 text-brand-bg hover:brightness-110"}`}
              >
                {busy === "news" ? t("saving") : newsOn ? t("remove") : t("newsTurnOn")}
              </button>
              )}
              <NextLink href={news.href} className={`${btn} border border-brand-hairline text-brand-ink hover:border-amber-400/50`}>
                {t("adjust")}
              </NextLink>
            </div>
          </div>
        )}
        {pa && (() => {
          // 2026-12-10 (Alesson): ligado = ordem armada (pendente) ou posição aberta do Price Action - igual ao Dashboard
          const paOn = pa.ids.length > 0 || pa.open > 0;
          return (
          <div className={`${card} ${paOn ? "border-violet-400/50 bg-violet-400/5" : "border-dashed border-brand-hairline bg-brand-bg/30"}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-violet-300">🎯 Price Action</p>
              <span className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${paOn ? "bg-violet-400/20 text-violet-200" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
                {paOn ? <span className="live-dot !h-2 !w-2" /> : <span className="h-2 w-2 rounded-full bg-brand-ink-dim/50" />}
                {paOn ? t("on") : t("paOff")}
              </span>
            </div>
            <p className="text-sm text-brand-ink-dim">
              {paOn ? t("paTextOn2", { pending: pa.ids.length, open: pa.open, pairs: pa.symbols.map(symbolLabel).join(" · ") }) : t("paTextOff2")}
            </p>
            {pa.trades30 > 0 && (
              <p className="font-mono text-[11px] text-brand-ink-dim">
                {t("pa30", { n: pa.trades30 })}{" "}
                <b className={pa.net30 >= 0 ? "text-brand-accent" : "text-red-300"}>
                  {pa.net30 >= 0 ? "+" : ""}
                  {pa.net30.toFixed(2)} {pa.currency ?? ""}
                </b>
              </p>
            )}
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              {paOn ? (
                <>
                  <NextLink href={pa.href} className={`${btn} border border-brand-hairline text-brand-ink hover:border-violet-400/50`}>
                    {t("paManage")}
                  </NextLink>
                  {pa.ids.length > 0 && (
                    <button type="button" disabled={pending} onClick={cancelPa} className={`${btn} border border-red-400/40 text-red-300 hover:bg-red-500/10`}>
                      {busy === "pa" ? t("saving") : t("paDisable")}
                    </button>
                  )}
                </>
              ) : paLock ? (
                <NextLink href={`/${locale}/account/plans?f=pa`} className={`${btn} bg-amber-300 text-brand-bg hover:brightness-110`}>
                  🔒 {t("lockedCta", { plan: paLock })}
                </NextLink>
              ) : (
                <NextLink href={pa.href} className={`${btn} bg-violet-400 text-brand-bg hover:brightness-110`}>
                  {t("paActivate")}
                </NextLink>
              )}
            </div>
            {paOn && pa.ids.length === 0 && pa.open > 0 && <p className="text-[11px] text-brand-ink-dim">{t("paOpenOnly")}</p>}
          </div>
          );
        })()}
        <div className={`${card} ${signalsOn ? "border-sky-400/50 bg-sky-400/5" : "border-dashed border-brand-hairline bg-brand-bg/30"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-sky-300">📡 Ai X Signals</p>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${signalsOn ? "bg-sky-400/20 text-sky-300" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
              {signalsOn ? t("on") : t("off")}
            </span>
          </div>
          <p className="text-sm text-brand-ink-dim">{t(signalsOn ? "sigTextOn" : "sigTextOff")}</p>
          <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
            {/* 2026-12-07: ligar = passo a passo (conta → como seguir → instalar o Connector); desligar continua aqui */}
            {signalsOn ? (
              <button type="button" disabled={pending} onClick={() => toggle(false)} className={`${btn} border border-red-400/40 text-red-300 hover:bg-red-500/10`}>
                {busy === "sig" ? t("saving") : t("sigTurnOff")}
              </button>
            ) : (
              <NextLink href={`${signalsHref.replace(/#.*$/, "")}/start`} className={`${btn} bg-sky-400 text-brand-bg hover:brightness-110`}>
                {t("sigTurnOn")}
              </NextLink>
            )}
            <NextLink href={signalsHref} className={`${btn} border border-brand-hairline text-brand-ink hover:border-sky-400/50`}>
              {t("sigSetup")}
            </NextLink>
          </div>
        </div>
      </div>
      {msg && <p className="mt-3 text-xs font-semibold text-brand-accent">{msg}</p>}
      <p className="mt-3 text-[11px] leading-relaxed text-brand-ink-dim">{t("note")}</p>
    </section>
  );
}
