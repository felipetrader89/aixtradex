import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { loadLicenses } from "@/lib/portal";
import { PRODUCT } from "@/lib/plans";
import { triggeredAlerts } from "@/lib/price-alerts";
import { getSetting } from "@/lib/config";
import { mergeSoundConfig } from "@/lib/sound-catalog";
import { noticeText, noticesFor, refreshNotices, type NoticeKind } from "@/lib/notices";

// Sininho do cliente: as últimas operações fechadas das contas dele (3 dias), com o título do comentário do trader sênior quando já houver.
// O painel consulta a cada 20 s; o que for mais novo que o último visto vira aviso (com som de lucro ou de perda).
// 2026-11-29: ?login= limita à conta escolhida no topo do painel (só se for do cliente).
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { accounts } = await loadLicenses(user.id);
  const mine = [...new Set(accounts.map((a) => a.login))];
  const want = new URL(req.url).searchParams.get("login");
  const logins = want ? mine.filter((l) => l === want) : mine;
  // 2026-11-30: alertas de preço que dispararam (Mesa Pro) vão junto, separados das operações
  const priceAlerts = await triggeredAlerts(user.id).catch(() => []);
  // 2026-12-05: sons escolhidos pelo admin + avisos novos (sinal novo, alvo, meta, robô parado, notícia, licença, atualização, comissão)
  const locale = new URL(req.url).searchParams.get("locale") ?? "en";
  await refreshNotices(user.id);
  const [sounds, noticeRows] = await Promise.all([getSetting("sounds").then(mergeSoundConfig), noticesFor(user.id, 30)]);
  const notices = noticeRows.map((n) => {
    const tx = noticeText(n.kind as NoticeKind, n.params, locale);
    return { id: n.createdAt.getTime() * 1000 + (n.id % 1000), kind: n.kind, title: tx.title, body: tx.body, href: n.href, at: new Date(Number(n.params.at ?? n.createdAt.getTime())).toISOString() };
  });
  const extra = { notices, sounds: { volume: sounds.volume, map: sounds.client } };
  if (!logins.length) return Response.json({ items: [], priceAlerts, ...extra }, { headers: { "Cache-Control": "no-store" } });
  const since = new Date(Date.now() - 3 * 86_400_000);
  const [trades, stats] = await Promise.all([
    db()
      .select({
        id: schema.robotTrades.id,
        login: schema.robotTrades.login,
        ticket: schema.robotTrades.ticket,
        symbol: schema.robotTrades.symbol,
        side: schema.robotTrades.side,
        net: schema.robotTrades.net,
        closeAt: schema.robotTrades.closeAt,
        createdAt: schema.robotTrades.createdAt,
      })
      .from(schema.robotTrades)
      .where(and(eq(schema.robotTrades.product, PRODUCT.slug), inArray(schema.robotTrades.login, logins), gte(schema.robotTrades.closeAt, since)))
      .orderBy(desc(schema.robotTrades.id))
      .limit(25),
    db()
      .select({ login: schema.accountStats.login, currency: schema.accountStats.currency })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, PRODUCT.slug), inArray(schema.accountStats.login, logins))),
  ]);
  // 2026-12-03: operações do Ai X Signals (Connector) também avisam (som, confete/vidro, aviso no aparelho).
  // id = hora em que chegou (ms) × 1000 + final do número: "mais novo" vale pras duas fontes juntas.
  const conn = await db()
    .select({ login: schema.connectorTrades.login, ticket: schema.connectorTrades.ticket, symbol: schema.connectorTrades.symbol, side: schema.connectorTrades.side, net: schema.connectorTrades.profit, currency: schema.connectorTrades.currency, closeAt: schema.connectorTrades.closeAt, createdAt: schema.connectorTrades.createdAt })
    .from(schema.connectorTrades)
    .where(and(inArray(schema.connectorTrades.login, logins), gte(schema.connectorTrades.closeAt, since)))
    .orderBy(desc(schema.connectorTrades.createdAt))
    .limit(25);
  const reviews = trades.length
    ? await db()
        .select({ ticket: schema.tradeReviews.ticket, login: schema.tradeReviews.login, grade: schema.tradeReviews.grade, analysis: schema.tradeReviews.analysis })
        .from(schema.tradeReviews)
        .where(
          and(
            eq(schema.tradeReviews.product, PRODUCT.slug),
            eq(schema.tradeReviews.event, "close"),
            inArray(
              schema.tradeReviews.ticket,
              trades.map((t) => t.ticket)
            )
          )
        )
    : [];
  const cur = new Map(stats.map((s) => [s.login, s.currency]));
  return Response.json(
    {
      priceAlerts,
      ...extra,
      items: [
        ...trades.map((t) => {
        const r = reviews.find((x) => x.ticket === t.ticket && x.login === t.login);
        return {
          id: t.createdAt.getTime() * 1000 + (t.id % 1000),
          login: t.login,
          symbol: t.symbol,
          side: t.side,
          net: Number(t.net),
          currency: cur.get(t.login) ?? null,
          closeAt: t.closeAt.toISOString(),
          grade: r?.grade ?? null,
          title: r ? ((r.analysis as { title?: Record<string, string> }).title ?? null) : null,
        };
        }),
        ...conn.map((c) => ({
          id: c.createdAt.getTime() * 1000 + (c.ticket % 1000),
          login: c.login,
          symbol: `📡 ${c.symbol}`,
          side: c.side,
          net: Number(c.net),
          currency: c.currency ?? cur.get(c.login) ?? null,
          closeAt: c.closeAt.toISOString(),
          grade: null,
          title: null,
        })),
      ]
        .sort((a, b) => b.id - a.id)
        .slice(0, 25),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
