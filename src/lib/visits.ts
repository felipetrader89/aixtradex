import "server-only";
import { createRequire } from "node:module";
import { eq, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// VISITAS DO SITE (2026-11-30): cada página aberta e um "ainda estou aqui" a cada 30 s enquanto a aba está à vista.
// Online = sinal nos últimos 2 min. Visita nova = 30 min sem sinal. País pelo IP numa base local (geoip-country);
// o IP não é guardado. Robôs de busca e prévias de link (WhatsApp, Telegram...) ficam de fora. Admins não contam.

export const ONLINE_WINDOW_MS = 2 * 60_000;
const SESSION_GAP_MS = 30 * 60_000;
// 2026-12-03: "telegram" e "whatsapp" soltos barravam GENTE - o navegador de dentro do Telegram no Android se identifica como
// "Telegram-Android" (quem clicava no link do grupo não era contado). Agora só os robôs de prévia: TelegramBot, WhatsApp/ sem
// "Mozilla" (a prévia do WhatsApp não tem), Discordbot.
const BOT = /\bbot\b|bot\/|bot;|telegrambot|twitterbot|slackbot|discordbot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|curl|wget|python|axios|node-fetch|go-http|scrapy|semrush|ahrefs|bingpreview|vercel|uptime|monitor|playwright|puppeteer/i;
const PREVIEW_NO_BROWSER = /whatsapp|telegram|discord|preview/i;

type Geo = { lookup: (ip: string) => { country?: string } | null };
let geo: Geo | null = null;
export function countryOf(ip: string | null) {
  // 2026-12-06 (npm audit): o geoip-country usa o ip-address, que trava com texto longo/estranho - só passa IP de verdade
  if (!ip || ip.length > 45 || !/^[0-9a-fA-F:.]+$/.test(ip)) return null;
  try {
    geo ??= createRequire(import.meta.url)("geoip-country") as Geo;
    return geo.lookup(ip.replace(/^::ffff:/, ""))?.country ?? null;
  } catch {
    return null;
  }
}

export function isBot(ua: string) {
  // prévia de link sem navegador de verdade (sem "Mozilla") = robô; com "Mozilla" é o navegador do app (pessoa)
  return !ua || BOT.test(ua) || (PREVIEW_NO_BROWSER.test(ua) && !/mozilla/i.test(ua));
}

// aparelho, navegador e sistema pelo "user agent" (só o tipo, nada que identifique a pessoa)
export function deviceOf(ua: string) {
  const device = /ipad|tablet|(android(?!.*mobile))/i.test(ua) ? "tablet" : /mobi|iphone|android/i.test(ua) ? "mobile" : "desktop";
  const browser = /edg\//i.test(ua) ? "Edge" : /opr\/|opera/i.test(ua) ? "Opera" : /samsungbrowser/i.test(ua) ? "Samsung" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "Outro";
  const os = /windows/i.test(ua) ? "Windows" : /iphone|ipad|ios/i.test(ua) ? "iOS" : /android/i.test(ua) ? "Android" : /mac os/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "Outro";
  return { device, browser, os };
}

// "https://www.google.com/search?..." → "google.com"; o próprio site não conta como origem
export function refDomain(ref: string | null | undefined) {
  if (!ref) return null;
  try {
    const h = new URL(ref).hostname.replace(/^www\./, "");
    return /aixtradex\.com$|localhost/.test(h) ? null : h.slice(0, 80);
  } catch {
    return null;
  }
}

export async function recordVisit(input: {
  id: string;
  path: string;
  ref: string | null;
  lang: string | null;
  heartbeat: boolean;
  ua: string;
  ip: string | null;
  userId: string | null;
  refCode?: string | null;
  utmSource?: string | null;
  utmCampaign?: string | null;
}) {
  const now = new Date();
  const country = countryOf(input.ip);
  const { device, browser, os } = deviceOf(input.ua);
  const ref = refDomain(input.ref);
  const [cur] = await db().select().from(schema.siteVisitors).where(eq(schema.siteVisitors.id, input.id));
  if (!cur) {
    await db()
      .insert(schema.siteVisitors)
      .values({
        id: input.id,
        country,
        userId: input.userId,
        device,
        browser,
        os,
        lang: input.lang,
        referrer: ref,
        landing: input.path,
        currentPath: input.path,
        pages: input.heartbeat ? 0 : 1,
        sessionPages: input.heartbeat ? 0 : 1,
        refCode: input.refCode ?? null,
        utmSource: input.utmSource ?? null,
        utmCampaign: input.utmCampaign ?? null,
      })
      .onConflictDoNothing();
  } else {
    const newSession = now.getTime() - cur.lastSeen.getTime() > SESSION_GAP_MS;
    const page = input.heartbeat ? 0 : 1;
    await db()
      .update(schema.siteVisitors)
      .set({
        lastSeen: now,
        currentPath: input.path,
        country: country ?? cur.country,
        userId: input.userId ?? cur.userId,
        device,
        browser,
        os,
        pages: cur.pages + page,
        // o 1º link de indicação / campanha fica (igual ao cookie aix_ref)
        ...(input.refCode && !cur.refCode ? { refCode: input.refCode } : {}),
        ...(input.utmSource && !cur.utmSource ? { utmSource: input.utmSource, utmCampaign: input.utmCampaign ?? null } : {}),
        ...(newSession
          ? { visits: cur.visits + 1, sessionStart: now, sessionPages: page, ...(ref ? { referrer: ref } : {}) }
          : { sessionPages: cur.sessionPages + page }),
      })
      .where(eq(schema.siteVisitors.id, input.id));
  }
  if (!input.heartbeat) await db().insert(schema.sitePageviews).values({ visitorId: input.id, path: input.path, referrer: ref, country });
  // 2026-12-05: clique em link de indicação (só código que existe)
  if (!input.heartbeat && input.refCode) {
    const [aff] = await db().select({ code: schema.affiliates.code }).from(schema.affiliates).where(eq(schema.affiliates.code, input.refCode));
    if (aff)
      await db()
        .insert(schema.affiliateClicks)
        .values({ code: aff.code, visitorId: input.id, path: input.path, referrer: ref, country, device, utmSource: input.utmSource ?? null, utmCampaign: input.utmCampaign ?? null });
  }
  // 2026-12-05: visita nova (ou que voltou depois de 30 min) avisa no celular do admin, com a bandeira do país
  const fresh = !cur || now.getTime() - cur.lastSeen.getTime() > SESSION_GAP_MS;
  if (fresh && !input.heartbeat)
    void import("@/lib/admin-push")
      .then((m) => m.notifyAdminVisit({ id: input.id, country: country ?? cur?.country ?? null, path: input.path, device, os, ref: ref ?? cur?.referrer ?? null, returning: Boolean(cur), userId: input.userId ?? cur?.userId ?? null, visits: cur ? cur.visits + 1 : 1 }))
      .catch((error) => console.error("admin push visit", error));
  // limpeza de vez em quando: páginas vistas com mais de 180 dias
  if (Math.random() < 0.002) await db().delete(schema.sitePageviews).where(lt(schema.sitePageviews.createdAt, new Date(Date.now() - 180 * 86_400_000)));
}

// ---------------------------------------------------------------- painel do admin

export async function visitsDashboard() {
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db().execute<T>(s);
  const [live, [today], topPages, topCountries, topRefs, recent, days, hours] = await Promise.all([
    q<{ id: string; country: string | null; device: string | null; browser: string | null; os: string | null; current_path: string | null; session_start: string; session_pages: number; visits: number; referrer: string | null; landing: string | null; email: string | null; name: string | null; buyer: boolean; last_seen: string; ref_code: string | null; utm_source: string | null; pages: number; first_seen: string }>(sql`
      select v.id, v.country, v.device, v.browser, v.os, v.current_path, v.session_start::text, v.session_pages, v.visits, v.referrer, v.landing,
             v.ref_code, v.utm_source, v.pages, v.first_seen::text,
             u.email, u.name, exists (select 1 from licenses l where l.user_id = u.id) buyer, v.last_seen::text
      from site_visitors v left join users u on u.id = v.user_id
      where v.last_seen > now() - interval '2 minutes' order by v.session_start desc limit 100`),
    q<{ visitors: number; views: number; countries: number; new_visitors: number }>(sql`
      select count(distinct p.visitor_id)::int visitors, count(*)::int views, count(distinct p.country)::int countries,
             (select count(*)::int from site_visitors where first_seen >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') new_visitors
      from site_pageviews p where p.created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'`),
    q<{ path: string; n: number; v: number }>(sql`
      select path, count(*)::int n, count(distinct visitor_id)::int v from site_pageviews where created_at > now() - interval '24 hours' group by 1 order by 2 desc limit 12`),
    q<{ country: string | null; v: number; n: number }>(sql`
      select country, count(distinct visitor_id)::int v, count(*)::int n from site_pageviews where created_at > now() - interval '7 days' group by 1 order by 2 desc limit 15`),
    q<{ referrer: string | null; v: number }>(sql`
      select coalesce(referrer, '') referrer, count(*)::int v from site_visitors where last_seen > now() - interval '7 days' group by 1 order by 2 desc limit 10`),
    q<{ id: number; visitor_id: string; path: string; country: string | null; referrer: string | null; created_at: string; email: string | null }>(sql`
      select p.id, p.visitor_id, p.path, p.country, p.referrer, p.created_at::text, u.email
      from site_pageviews p left join site_visitors v on v.id = p.visitor_id left join users u on u.id = v.user_id
      order by p.id desc limit 60`),
    q<{ d: string; v: number; n: number }>(sql`
      select to_char(created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') d, count(distinct visitor_id)::int v, count(*)::int n
      from site_pageviews where created_at > now() - interval '15 days' group by 1 order by 1`),
    q<{ h: number; v: number }>(sql`
      select extract(hour from created_at at time zone 'America/Sao_Paulo')::int h, count(distinct visitor_id)::int v
      from site_pageviews where created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' group by 1 order by 1`),
  ]);
  return { live, today, topPages, topCountries, topRefs, recent, days, hours };
}

// sininho do admin: quem está no site agora (sem os clientes logados, que já aparecem como "online no portal")
export async function onlineVisitors() {
  return db().execute<{ id: string; country: string | null; current_path: string | null; first_seen: string; device: string | null }>(sql`
    select id, country, current_path, first_seen::text, device from site_visitors
    where last_seen > now() - interval '2 minutes' order by first_seen desc limit 30`);
}
