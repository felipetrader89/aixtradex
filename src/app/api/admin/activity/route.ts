import { getCurrentUser } from "@/lib/auth";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { activityFeed, markActivitySeen, onlineCustomers } from "@/lib/activity";
import { onlineVisitors } from "@/lib/visits";

// Sininho do admin: GET = últimos acontecimentos + quem está online; POST { upTo } = marca como visto.

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return new Response("Forbidden", { status: 403 });
  // 2026-11-30: + as últimas operações fechadas de todas as contas (vitórias e perdas no sininho do admin)
  const [feed, online, visitors, trades] = await Promise.all([
    activityFeed(user.id),
    onlineCustomers(),
    onlineVisitors().catch(() => []),
    db().execute<{ id: number; login: string; symbol: string; side: number; lots: string; net: string; currency: string | null; demo: boolean; close_at: string }>(sql`
      select t.id, t.login, t.symbol, t.side, t.lots::text, t.net::text, s.currency, coalesce(s.server, '') ~* '(demo|trial|contest)' demo, t.close_at::text
      from robot_trades t left join account_stats s on s.product = t.product and s.login = t.login
      where t.product = ${PRODUCT.slug} and t.close_at > now() - interval '2 days'
      order by t.id desc limit 40`),
  ]);
  return Response.json(
    {
      unread: feed.unread,
      seen: feed.seen,
      online: online.map((o) => ({ email: o.email, name: o.name, lastSeenAt: o.lastSeenAt })),
      items: feed.items.map((i) => ({ id: i.id, kind: i.kind, email: i.email, name: i.name, detail: i.detail, createdAt: i.createdAt })),
      visitors: visitors.map((v) => ({ id: v.id, country: v.country, path: v.current_path, firstSeen: new Date(v.first_seen).toISOString(), device: v.device })),
      trades: trades.map((t) => ({ id: t.id, login: t.login, symbol: t.symbol, side: t.side, lots: Number(t.lots), net: Number(t.net), currency: t.currency, demo: Boolean(t.demo), closeAt: new Date(t.close_at).toISOString() })),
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
