import "server-only";
import { symbolTrading } from "@/lib/market-hours";
import { and, desc, eq, gte, inArray, isNotNull, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";
import { loadAccountsWithStats } from "@/lib/portal";
import { PRODUCT } from "@/lib/plans";
import { dayGoal } from "@/lib/dashboard";
import { getRobotConfig } from "@/lib/robot-settings";
import { newsSoon } from "@/lib/market-news";
import { connectorUpdateFor, robotUpdateFor } from "@/lib/robot-update";
import { pushToUsers } from "@/lib/push";
import { mergeSoundConfig } from "@/lib/sound-catalog";
import { brokerToday } from "@/lib/consistency";

// AVISOS DO CLIENTE (2026-12-05, pedido do Alesson: "pente fino nas notificações, adicionar novas"). Cada consulta do sininho
// (e a rotina de cada minuto, pra quem tem aviso no aparelho) confere o que aconteceu e grava em user_notices - um aviso só por
// acontecimento (key única). O texto é montado no idioma do cliente na hora de mostrar (noticeText). O admin liga/desliga cada
// tipo pra todos em Admin → Configurações → Sons e avisos.

export type NoticeKind = "signalNew" | "signalTarget" | "signalClosed" | "goal" | "dayLoss" | "offline" | "news" | "analysis" | "commission" | "license" | "update";
type P = Record<string, string | number>;
type Lang = "pt" | "en" | "es";

const RUN_EVERY_MS = 55_000;
const g = globalThis as { __aixNoticeRun?: Map<string, number> };
const lastRun = (g.__aixNoticeRun ??= new Map());

const fmt = (v: number, d = 2) => v.toFixed(d);
const marketOpen = (t: number) => {
  const d = new Date(t);
  const wd = d.getUTCDay();
  const h = d.getUTCHours();
  return (wd >= 1 && wd <= 4) || (wd === 5 && h < 20) || (wd === 0 && h >= 22);
};

export async function refreshNotices(userId: string, force = false) {
  const now = Date.now();
  if (!force && now - (lastRun.get(userId) ?? 0) < RUN_EVERY_MS) return;
  lastRun.set(userId, now);
  try {
    const cfg = mergeSoundConfig(await getSetting("sounds"));
    const on = cfg.clientOn;
    const { licenses, rows } = await loadAccountsWithStats(userId);
    const activeLic = rows.some((r) => r.licenseState === "active") || licenses.some((l) => l.status === "active" && (!l.expiresAt || l.expiresAt > new Date()));
    const logins = [...new Set(rows.map((r) => r.account.login))];
    const out: { key: string; kind: NoticeKind; params: P; href: string }[] = [];
    const add = (key: string, kind: NoticeKind, params: P, href: string) => on[kind] !== false && out.push({ key, kind, params, href });

    // ---- licença vencendo (3 dias antes)
    for (const l of licenses) {
      if (l.status !== "active" || !l.expiresAt) continue;
      const left = l.expiresAt.getTime() - now;
      if (left > 0 && left < 3 * 86_400_000) add(`license:${l.id}:${l.expiresAt.toISOString().slice(0, 10)}`, "license", { days: Math.max(1, Math.ceil(left / 86_400_000)) }, "/account/licenses");
    }

    if (activeLic) {
      // ---- sinais da sala (últimas 6 h), só dos mercados ligados nas contas do cliente (sem Connector = todos)
      const sets = logins.length
        ? await db().select({ markets: schema.signalSettings.markets, active: schema.signalSettings.active }).from(schema.signalSettings).where(inArray(schema.signalSettings.login, logins))
        : [];
      const mk = new Set(sets.filter((s) => s.active).flatMap((s) => s.markets ?? []));
      const since = new Date(now - 6 * 3600_000);
      const sigs = await db()
        .select()
        .from(schema.signals)
        .where(or(gte(schema.signals.createdAt, since), gte(schema.signals.closedAt, since), gte(schema.signals.tp1At, since), gte(schema.signals.tp2At, since), gte(schema.signals.tp3At, since)));
      for (const s of sigs) {
        if (s.status === "cancelled" || (mk.size && !mk.has(s.market))) continue;
        const side = s.side === 0 ? "buy" : "sell";
        if (s.createdAt >= since)
          add(`sig:new:${s.id}`, "signalNew", { id: s.id, symbol: s.symbol, side, entry: Number(s.entry), sl: Number(s.sl), at: s.createdAt.getTime() }, "/account/signals");
        const tps = [s.tp1At, s.tp2At, s.tp3At, s.tp4At, s.tp5At];
        tps.forEach((at, i) => {
          if (at && at >= since) add(`sig:tp${i + 1}:${s.id}`, "signalTarget", { id: s.id, symbol: s.symbol, n: i + 1, at: at.getTime() }, "/account/signals");
        });
        if (s.closedAt && s.closedAt >= since && s.resultPips != null && !/^tp/.test(s.status))
          add(`sig:close:${s.id}`, "signalClosed", { id: s.id, symbol: s.symbol, pips: Number(s.resultPips), status: s.status, at: s.closedAt.getTime() }, "/account/signals");
      }

      // ---- por conta: meta do dia, limite de perda, robô parado
      const symbols = new Set<string>();
      for (const r of rows) {
        const st = r.stats;
        if (!st || r.licenseState !== "active") continue;
        const rep = st.reportedAt.getTime();
        if (now - rep < 15 * 60_000) {
          const gl = await dayGoal(PRODUCT.slug, r.account.login, st).catch(() => null);
          const day = brokerToday(st.brokerGmt);
          if (gl && gl.goal > 0 && gl.pct >= gl.goal) add(`goal:${r.account.login}:${day}`, "goal", { login: r.account.login, pct: fmt(gl.pct) }, "/account");
          if (gl && gl.loss > 0 && gl.pct <= -gl.loss) add(`dayLoss:${r.account.login}:${day}`, "dayLoss", { login: r.account.login, pct: fmt(gl.pct) }, "/account");
        } else if (now - rep < 3 * 86_400_000 && marketOpen(now) && marketOpen(rep)) {
          add(`offline:${r.account.login}:${rep}`, "offline", { login: r.account.login, at: rep }, "/account/accounts");
        }
        const rc = await getRobotConfig(PRODUCT.slug, r.account.login).catch(() => null);
        for (const x of [...(rc?.symbols ?? []), ...(rc?.slots?.["2"]?.symbols ?? []), ...(rc?.slots?.["3"]?.symbols ?? [])]) symbols.add(x);
      }

      // ---- análise nova do trader sênior (2026-12-05) nos ativos que o robô opera nas contas do cliente (últimas 6 h)
      if (on.analysis !== false && symbols.size) {
        const an = await db()
          .select({ id: schema.marketBias.id, symbol: schema.marketBias.symbol, bias: schema.marketBias.bias, conf: schema.marketBias.confidence, at: schema.marketBias.createdAt })
          .from(schema.marketBias)
          .where(and(inArray(schema.marketBias.symbol, [...symbols]), gte(schema.marketBias.createdAt, new Date(now - 6 * 3600_000))));
        for (const a of an) if (symbolTrading(a.symbol)) add(`analysis:${a.id}`, "analysis", { symbol: a.symbol, bias: a.bias, conf: a.conf, at: a.at.getTime() }, `/account/tools#${a.symbol}`);
      }

      // ---- notícia forte chegando (30 min antes) nas moedas da conta (+ dólar sempre)
      if (on.news !== false) for (const e of await newsSoon([...symbols], 30)) add(`news:${e.t}:${e.country}:${e.title}`.slice(0, 200), "news", { title: e.title, country: e.country, at: e.t }, "/account/tools/news");

      // ---- versão nova do robô / Connector
      const up = await robotUpdateFor(userId, "pt", rows).catch(() => null);
      if (up && up.kind !== "first") add(`update:robot:${up.version}`, "update", { what: "robot", version: up.version }, "/account/downloads");
      const cu = await connectorUpdateFor(userId, "pt", logins).catch(() => null);
      if (cu && cu.kind !== "first") add(`update:conn:${cu.version}`, "update", { what: "connector", version: cu.version }, "/account/downloads");
    }

    // ---- comissão de indicação (últimos 14 dias)
    const com = await db()
      .select({ id: schema.commissions.id, amount: schema.commissions.amountUsd, level: schema.commissions.level, at: schema.commissions.createdAt })
      .from(schema.commissions)
      .where(and(eq(schema.commissions.beneficiaryId, userId), gte(schema.commissions.createdAt, new Date(now - 14 * 86_400_000))));
    for (const c of com) add(`commission:${c.id}`, "commission", { amount: Number(c.amount).toFixed(2), level: c.level, at: c.at.getTime() }, "/account/affiliate");

    // 2026-12-06 Ai X CALENDAR: alertas que o cliente criou nos eventos (chegam como "notícia chegando")
    try {
      const { dueCalendarAlerts } = await import("@/lib/calendar");
      for (const a of await dueCalendarAlerts(userId)) add(`cal:${a.id}`, "news", { title: a.title, country: a.country, at: Date.parse(a.at) }, "/account/tools/calendar");
    } catch {}

    if (!out.length) return;
    const added = await db()
      .insert(schema.userNotices)
      .values(out.map((x) => ({ userId, key: x.key, kind: x.kind, params: x.params, href: x.href })))
      .onConflictDoNothing()
      .returning();
    // aviso no aparelho (app fechado): só o que aconteceu agora (não os antigos de quem ficou dias sem abrir)
    const fresh = added.filter((n) => now - Number(n.params.at ?? now) < 15 * 60_000).slice(0, 3);
    // 17/12: os mesmos avisos pelo Telegram (quem ligou o Telegram no Perfil), no idioma do cliente
    try {
      const [u] = await db().select({ phone: schema.users.phone, country: schema.users.country, chat: schema.users.tgChat }).from(schema.users).where(eq(schema.users.id, userId));
      if (u?.chat && fresh.length) {
        const { langOf } = await import("@/lib/email-layout");
        const { tgNotifyUser } = await import("@/lib/tg-bot");
        const lg = langOf(u.phone, u.country);
        await tgNotifyUser(userId, fresh.map((n) => ({ ...noticeText(n.kind as NoticeKind, n.params, lg), url: `/${lg}${n.href ?? "/account"}` })));
      }
    } catch (e) {
      console.error("tg notices", e);
    }
    for (const n of fresh)
      await pushToUsers([userId], (loc) => {
        const tx = noticeText(n.kind as NoticeKind, n.params, loc);
        return { title: tx.title, body: tx.body, tag: `notice-${n.id}`, url: `/${["pt", "en", "es"].includes(loc) ? loc : "en"}${n.href ?? "/account"}` };
      }).catch(() => {});
  } catch (error) {
    console.error("refreshNotices", userId, error);
  }
}

// Rotina de cada minuto: quem tem aviso no aparelho recebe mesmo com o painel fechado.
export async function refreshNoticesForPushUsers() {
  const subs = await db().selectDistinct({ userId: schema.pushSubscriptions.userId }).from(schema.pushSubscriptions);
  // 17/12: + quem ligou o Telegram (recebe os avisos pelo bot mesmo sem o app)
  const tgs = await db().select({ userId: schema.users.id }).from(schema.users).where(and(isNotNull(schema.users.tgChat), eq(schema.users.tgNotify, true)));
  const ids = new Set([...subs.map((x) => x.userId), ...tgs.map((x) => x.userId)].filter(Boolean) as string[]);
  for (const id of ids) await refreshNotices(id);
}

export async function noticesFor(userId: string, limit = 30) {
  return db().select().from(schema.userNotices).where(eq(schema.userNotices.userId, userId)).orderBy(desc(schema.userNotices.createdAt)).limit(limit);
}

// ---------------------------------------------------------------- textos (pt/en/es)
const BIAS: Record<Lang, Record<string, string>> = {
  pt: { buy: "viés de compra", sell: "viés de venda", both: "lateral (os dois lados)", none: "não operar" },
  en: { buy: "buy bias", sell: "sell bias", both: "range (both sides)", none: "stay out" },
  es: { buy: "sesgo de compra", sell: "sesgo de venta", both: "lateral (ambos lados)", none: "no operar" },
};
const SIDE: Record<Lang, Record<string, string>> = { pt: { buy: "compra", sell: "venda" }, en: { buy: "buy", sell: "sell" }, es: { buy: "compra", sell: "venta" } };
const T: Record<Lang, Record<NoticeKind, (p: P) => { title: string; body: string }>> = {
  pt: {
    signalNew: (p) => ({ title: `📡 Sinal novo: ${p.symbol} ${SIDE.pt[p.side]}`, body: `Entrada ${p.entry} · stop ${p.sl} · sinal #${p.id}` }),
    signalTarget: (p) => ({ title: `🎯 ${p.symbol} bateu o TP${p.n}`, body: `Sinal #${p.id} na Sala de Sinais` }),
    signalClosed: (p) => ({ title: `${Number(p.pips) >= 0 ? "✅" : "🛡️"} Sinal #${p.id} ${p.symbol} encerrado`, body: `${Number(p.pips) > 0 ? "+" : ""}${Math.round(Number(p.pips))} pips` }),
    goal: (p) => ({ title: `🏆 Meta do dia batida na conta ${p.login}`, body: `+${p.pct}% hoje` }),
    dayLoss: (p) => ({ title: `⛔ Limite de perda do dia na conta ${p.login}`, body: `${p.pct}% hoje. O robô não abre novas operações até amanhã.` }),
    offline: (p) => ({ title: `⚠️ O robô da conta ${p.login} parou de responder`, body: "Confira se o MT4 está aberto, conectado e com o AutoTrading ligado." }),
    news: (p) => ({ title: `📰 Notícia forte em até 30 min`, body: `${p.country} · ${p.title}` }),
    analysis: (p) => ({ title: `🧠 Análise nova: ${p.symbol} · ${BIAS.pt[p.bias] ?? p.bias}`, body: `Trader sênior · confiança ${p.conf}%. Toque pra ver os níveis e a leitura completa.` }),
    commission: (p) => ({ title: `🎁 Comissão de $${p.amount} (nível ${p.level})`, body: "Alguém da sua rede comprou. Veja em Indique e ganhe." }),
    license: (p) => ({ title: `⏳ Sua licença vence em ${p.days} dia(s)`, body: "Renove pra o robô não parar." }),
    update: (p) => ({ title: `⬆️ Versão nova do ${p.what === "robot" ? "robô" : "Ai X Connector"}: v${p.version}`, body: "Baixe em Downloads e troque no MT4." }),
  },
  en: {
    signalNew: (p) => ({ title: `📡 New signal: ${p.symbol} ${SIDE.en[p.side]}`, body: `Entry ${p.entry} · stop ${p.sl} · signal #${p.id}` }),
    signalTarget: (p) => ({ title: `🎯 ${p.symbol} hit TP${p.n}`, body: `Signal #${p.id} in the Signal Room` }),
    signalClosed: (p) => ({ title: `${Number(p.pips) >= 0 ? "✅" : "🛡️"} Signal #${p.id} ${p.symbol} closed`, body: `${Number(p.pips) > 0 ? "+" : ""}${Math.round(Number(p.pips))} pips` }),
    goal: (p) => ({ title: `🏆 Daily goal reached on account ${p.login}`, body: `+${p.pct}% today` }),
    dayLoss: (p) => ({ title: `⛔ Daily loss limit on account ${p.login}`, body: `${p.pct}% today. The robot opens no new trades until tomorrow.` }),
    offline: (p) => ({ title: `⚠️ The robot on account ${p.login} stopped responding`, body: "Check that MT4 is open, connected and AutoTrading is on." }),
    news: (p) => ({ title: `📰 High-impact news within 30 min`, body: `${p.country} · ${p.title}` }),
    analysis: (p) => ({ title: `🧠 New analysis: ${p.symbol} · ${BIAS.en[p.bias] ?? p.bias}`, body: `Senior trader · ${p.conf}% confidence. Tap to see the levels and the full reading.` }),
    commission: (p) => ({ title: `🎁 $${p.amount} commission (level ${p.level})`, body: "Someone in your network bought. See Refer & earn." }),
    license: (p) => ({ title: `⏳ Your license expires in ${p.days} day(s)`, body: "Renew so the robot doesn't stop." }),
    update: (p) => ({ title: `⬆️ New ${p.what === "robot" ? "robot" : "Ai X Connector"} version: v${p.version}`, body: "Download it in Downloads and replace it in MT4." }),
  },
  es: {
    signalNew: (p) => ({ title: `📡 Señal nueva: ${p.symbol} ${SIDE.es[p.side]}`, body: `Entrada ${p.entry} · stop ${p.sl} · señal #${p.id}` }),
    signalTarget: (p) => ({ title: `🎯 ${p.symbol} tocó el TP${p.n}`, body: `Señal #${p.id} en la Sala de Señales` }),
    signalClosed: (p) => ({ title: `${Number(p.pips) >= 0 ? "✅" : "🛡️"} Señal #${p.id} ${p.symbol} cerrada`, body: `${Number(p.pips) > 0 ? "+" : ""}${Math.round(Number(p.pips))} pips` }),
    goal: (p) => ({ title: `🏆 Meta del día alcanzada en la cuenta ${p.login}`, body: `+${p.pct}% hoy` }),
    dayLoss: (p) => ({ title: `⛔ Límite de pérdida del día en la cuenta ${p.login}`, body: `${p.pct}% hoy. El robot no abre nuevas operaciones hasta mañana.` }),
    offline: (p) => ({ title: `⚠️ El robot de la cuenta ${p.login} dejó de responder`, body: "Revisa que el MT4 esté abierto, conectado y con AutoTrading activo." }),
    news: (p) => ({ title: `📰 Noticia fuerte en menos de 30 min`, body: `${p.country} · ${p.title}` }),
    analysis: (p) => ({ title: `🧠 Análisis nuevo: ${p.symbol} · ${BIAS.es[p.bias] ?? p.bias}`, body: `Trader sénior · confianza ${p.conf}%. Toca para ver los niveles y la lectura completa.` }),
    commission: (p) => ({ title: `🎁 Comisión de $${p.amount} (nivel ${p.level})`, body: "Alguien de tu red compró. Mira en Recomienda y gana." }),
    license: (p) => ({ title: `⏳ Tu licencia vence en ${p.days} día(s)`, body: "Renueva para que el robot no se detenga." }),
    update: (p) => ({ title: `⬆️ Nueva versión del ${p.what === "robot" ? "robot" : "Ai X Connector"}: v${p.version}`, body: "Descárgala en Descargas y reemplázala en el MT4." }),
  },
};
export function noticeText(kind: NoticeKind, params: P, locale: string) {
  const lang: Lang = locale === "pt" || locale === "es" ? locale : "en";
  const fn = T[lang][kind];
  return fn ? fn(params) : { title: kind, body: "" };
}
