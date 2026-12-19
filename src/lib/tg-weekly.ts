import "server-only";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, logEvent, setSetting } from "@/lib/config";
import { langOf } from "@/lib/email-layout";

// 18/12 (ideia 6 aprovada pelo Alesson): RESUMO DA SEMANA DA CONTA NO TELEGRAM - todo sábado (a partir das 12h UTC, depois do
// fechamento de sexta), pra quem ligou o Telegram com os avisos ligados: resultado da semana de cada conta MT4 (robô + sinais
// do Connector), operações, acerto, saldo e o melhor ativo. Conta sem operação = lembrete de conferir o robô. MARCA ANTES DE
// ENVIAR (contact_log key tgwk:<sábado>:<cliente>). Interruptor: settings tg_weekly.enabled (ligado se não existir).
type Lang = "pt" | "en" | "es";
const SITE = "https://app.aixtradex.com";
const PER_RUN = 15;

const T: Record<Lang, { head: (a: string, b: string) => string; acc: (l: string) => string; line: (net: string, pct: string, n: number, wr: number) => string; bal: (v: string) => string; best: (s: string, v: string) => string; none: string; risk: string; btn: string }> = {
  pt: {
    head: (a, b) => `📊 Sua semana na Ai X TradeX (${a} a ${b})`,
    acc: (l) => `Conta ${l}`,
    line: (net, pct, n, wr) => `${net} (${pct}) · ${n} operações · ${wr}% de acerto`,
    bal: (v) => `Saldo: ${v}`,
    best: (s, v) => `🏆 Melhor ativo: ${s} (${v})`,
    none: "nenhuma operação nesta semana. Vale conferir se o robô está ligado no MT4 (a Situação da conta no Dashboard mostra o que falta).",
    risk: "Resultado passado não garante resultado futuro.",
    btn: "📈 Abrir o Dashboard",
  },
  en: {
    head: (a, b) => `📊 Your week at Ai X TradeX (${a} to ${b})`,
    acc: (l) => `Account ${l}`,
    line: (net, pct, n, wr) => `${net} (${pct}) · ${n} trades · ${wr}% win rate`,
    bal: (v) => `Balance: ${v}`,
    best: (s, v) => `🏆 Best asset: ${s} (${v})`,
    none: "no trades this week. Worth checking that the robot is on in MT4 (Account status on the Dashboard shows what's missing).",
    risk: "Past results don't guarantee future results.",
    btn: "📈 Open the Dashboard",
  },
  es: {
    head: (a, b) => `📊 Tu semana en Ai X TradeX (${a} al ${b})`,
    acc: (l) => `Cuenta ${l}`,
    line: (net, pct, n, wr) => `${net} (${pct}) · ${n} operaciones · ${wr}% de acierto`,
    bal: (v) => `Saldo: ${v}`,
    best: (s, v) => `🏆 Mejor activo: ${s} (${v})`,
    none: "ninguna operación esta semana. Conviene revisar si el robot está encendido en MT4 (la Situación de la cuenta en el Dashboard muestra lo que falta).",
    risk: "Los resultados pasados no garantizan resultados futuros.",
    btn: "📈 Abrir el Dashboard",
  },
};

type Acc = { login: string; n: number; wins: number; net: number; bal: number | null; cur: string | null; best: string | null; bestNet: number | null };

const money = (v: number, cur: string | null, lang: Lang) => {
  const s = new Intl.NumberFormat(lang === "pt" ? "pt-BR" : lang === "es" ? "es-ES" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(v));
  return `${v < 0 ? "-" : "+"}${cur === "USD" || !cur ? "$" : `${cur} `}${s}`;
};
const plain = (v: number, cur: string | null, lang: Lang) => money(v, cur, lang).replace(/^\+/, "");

// texto do resumo de um cliente (também usado no teste do admin)
export function weeklyText(lang: Lang, accs: Acc[], from: Date, to: Date) {
  const t = T[lang];
  const d = (x: Date) => new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : lang === "es" ? "es-ES" : "en-US", { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(x);
  const parts = [t.head(d(from), d(to)), ""];
  for (const a of accs) {
    if (!a.n) {
      parts.push(`${t.acc(a.login)}: ${t.none}`, "");
      continue;
    }
    const start = a.bal != null ? a.bal - a.net : null;
    const pct = start && start > 0 ? `${a.net >= 0 ? "+" : ""}${((a.net / start) * 100).toFixed(1).replace(".", lang === "en" ? "." : ",")}%` : "-";
    parts.push(`${t.acc(a.login)}: ${t.line(money(a.net, a.cur, lang), pct, a.n, Math.round((a.wins / a.n) * 100))}`);
    if (a.bal != null) parts.push(t.bal(plain(a.bal, a.cur, lang)));
    if (a.best && a.bestNet != null && a.bestNet > 0) parts.push(t.best(a.best, money(a.bestNet, a.cur, lang)));
    parts.push("");
  }
  parts.push(t.risk);
  return parts.join("\n");
}

export async function accountsOf(userId: string, from: Date, to: Date): Promise<Acc[]> {
  const rows = await db().execute<{ login: string; n: number; wins: number; net: string; bal: string | null; cur: string | null; best: string | null; best_net: string | null }>(sql`
    with logins as (
      select distinct a.login from license_accounts a join licenses l on l.id = a.license_id
      where l.user_id = ${userId} and l.status = 'active' and (l.expires_at is null or l.expires_at > now())
    ), tr as (
      select login, symbol, net::numeric v from robot_trades where login in (select login from logins) and close_at >= ${from.toISOString()}::timestamptz and close_at < ${to.toISOString()}::timestamptz
      union all
      select login, symbol, profit::numeric v from connector_trades where login in (select login from logins) and close_at >= ${from.toISOString()}::timestamptz and close_at < ${to.toISOString()}::timestamptz
    )
    select g.login, coalesce(count(tr.v), 0)::int n, coalesce(count(*) filter (where tr.v > 0), 0)::int wins, coalesce(sum(tr.v), 0)::text net,
      (select s.balance::text from account_stats s where s.login = g.login order by s.reported_at desc limit 1) bal,
      (select s.currency from account_stats s where s.login = g.login order by s.reported_at desc limit 1) cur,
      (select symbol from tr t2 where t2.login = g.login group by symbol order by sum(v) desc limit 1) best,
      (select sum(v)::text from tr t2 where t2.login = g.login group by symbol order by sum(v) desc limit 1) best_net
    from logins g left join tr on tr.login = g.login group by g.login order by g.login`);
  return rows.map((r) => ({ login: r.login, n: r.n, wins: r.wins, net: Number(r.net), bal: r.bal != null ? Number(r.bal) : null, cur: r.cur, best: r.best, bestNet: r.best_net != null ? Number(r.best_net) : null }));
}

// semana que acabou: sábado 00:00 UTC de 7 dias atrás até este sábado 00:00 UTC
function lastWeek(now: Date) {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 1) % 7)));
  const from = new Date(to.getTime() - 7 * 86_400_000);
  return { from, to, key: to.toISOString().slice(0, 10) };
}

export async function runTgWeekly(now = new Date(), opts: { dry?: boolean; onlyUserId?: string } = {}) {
  const cfg = await getSetting("tg_weekly");
  if (!opts.dry && !opts.onlyUserId && cfg?.enabled === false) return [];
  if (!opts.dry && !opts.onlyUserId && (now.getUTCDay() !== 6 || now.getUTCHours() < 12)) return [];
  const w = lastWeek(now);
  const users = await db().execute<{ id: string; chat: string; phone: string | null; country: string | null }>(sql`
    select u.id::text, u.tg_chat chat, u.phone, u.country from users u
    where u.tg_chat is not null and u.tg_notify = true and u.email not ilike '%.invalid'
      ${opts.onlyUserId ? sql`and u.id = ${opts.onlyUserId}` : sql`and not exists (select 1 from contact_log c where c.key = ${"tgwk:" + w.key + ":"} || u.id::text)`}
      and exists (select 1 from licenses l join license_accounts a on a.license_id = l.id where l.user_id = u.id and l.status = 'active')
    limit ${PER_RUN}`);
  if (opts.dry) return users.map((u) => ({ id: u.id }));
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return [];
  const out: string[] = [];
  for (const u of users) {
    if (!opts.onlyUserId) {
      const marked = await db().insert(schema.contactLog).values({ userId: u.id, channel: "telegram", kind: "weekly", key: `tgwk:${w.key}:${u.id}`, by: "auto", note: `resumo da semana no Telegram ${w.key}` }).onConflictDoNothing().returning({ id: schema.contactLog.id });
      if (!marked.length) continue;
    }
    const accs = await accountsOf(u.id, w.from, w.to);
    if (!accs.length) continue;
    const lang = langOf(u.phone, u.country) as Lang;
    const text = weeklyText(lang, accs, w.from, new Date(w.to.getTime() - 86_400_000));
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: Number(u.chat), text, disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: T[lang].btn, url: `${SITE}/${lang}/account` }]] } }),
      signal: AbortSignal.timeout(15_000),
    })
      .then((x) => x.json())
      .catch(() => ({ ok: false }));
    if (r.ok) out.push(u.id);
    else if (/blocked|deactivated|not found/i.test(r.description ?? "")) await db().execute(sql`update users set tg_notify = false where id = ${u.id}`);
  }
  if (out.length) await logEvent("sistema", "tg.weekly", `resumo da semana no Telegram ${w.key}: ${out.length} enviados`);
  if (!opts.onlyUserId) await setSetting("tg_weekly", { ...(cfg ?? {}), lastRun: new Date().toISOString() });
  return out;
}
