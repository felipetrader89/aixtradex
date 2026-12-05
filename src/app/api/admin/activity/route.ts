import { getCurrentUser } from "@/lib/auth";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { activityFeed, markActivitySeen, onlineCustomers } from "@/lib/activity";
import { onlineVisitors } from "@/lib/visits";
import { getSetting } from "@/lib/config";
import { mergeSoundConfig } from "@/lib/sound-catalog";
import { adminWatch } from "@/lib/admin-watch";

// Sininho do admin: GET = últimos acontecimentos + quem está online; POST { upTo } = marca como visto.

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return new Response("Forbidden", { status: 403 });
  // 2026-11-30: + as últimas operações fechadas de todas as contas (vitórias e perdas no sininho do admin)
  await adminWatch(); // 2026-12-05: motor de sinais parado e robô de cliente (conta real) parado viram aviso
  const [sounds, feed, online, visitors, trades] = await Promise.all([
    getSetting("sounds").then(mergeSoundConfig),
    activityFeed(user.id),
    onlineCustomers(),
    onlineVisitors().catch(() => []),
    // 2026-12-03: + as operações do Ai X Signals (Connector) de todas as contas. id = hora em que chegou (ms) × 1000 + final do
    // ticket, igual pras duas fontes, pra "mais novo" valer pras duas juntas.
    db().execute<{ id: string; login: string; symbol: string; side: number; lots: string; net: string; currency: string | null; demo: boolean; close_at: string; src: string }>(sql`
      select * from (
        select (floor(extract(epoch from t.created_at) * 1000)::bigint * 1000 + t.id % 1000)::text id, t.login, t.symbol, t.side, t.lots::text, t.net::text,
               s.currency, coalesce(s.server, '') ~* '(demo|trial|contest)' demo, t.close_at::text, 'robot' src
        from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
        where t.product = ${PRODUCT.slug} and t.close_at > now() - interval '2 days'
        union all
        select (floor(extract(epoch from c.created_at) * 1000)::bigint * 1000 + c.ticket % 1000)::text, c.login, c.symbol, c.side, c.lots::text, c.profit::text,
               c.currency, coalesce(s.server, '') ~* '(demo|trial|contest)', c.close_at::text, 'sig'
        from connector_trades c left join account_stats s on s.product = ${PRODUCT.slug} and s.login = c.login
        where c.close_at > now() - interval '2 days'
      ) x order by id::bigint desc limit 40`),
  ]);
  return Response.json(
    {
      sounds: { volume: sounds.volume, map: sounds.admin },
      unread: feed.unread,
      seen: feed.seen,
      online: online.map((o) => ({ email: o.email, name: o.name, lastSeenAt: o.lastSeenAt })),
      items: feed.items.map((i) => ({ id: i.id, kind: i.kind, email: i.email, name: i.name, detail: i.detail, createdAt: i.createdAt })),
      visitors: visitors.map((v) => ({ id: v.id, country: v.country, path: v.current_path, firstSeen: new Date(v.first_seen).toISOString(), device: v.device })),
      trades: trades.map((t) => ({ id: Number(t.id), login: t.login, symbol: t.src === "sig" ? `📡 ${t.symbol}` : t.symbol, side: t.side, lots: Number(t.lots), net: Number(t.net), currency: t.currency, demo: Boolean(t.demo), closeAt: new Date(t.close_at).toISOString() })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return new Response("Forbidden", { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { upTo?: unknown };
  const upTo = Number(body.upTo);
  if (!Number.isInteger(upTo) || upTo < 0) return new Response("Bad request", { status: 400 });
  await markActivitySeen(user.id, upTo);
  return Response.json({ ok: true });
}
