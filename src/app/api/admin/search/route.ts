import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// BUSCA RÁPIDA DO ADMIN (Ctrl+K, 2026-12-06): clientes (nome, email, telefone, país), licenças (chave), contas MT4 e pedidos.
export type SearchHit = {
  kind: "customer" | "license" | "account" | "order";
  title: string;
  sub: string;
  href: string;
};

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return NextResponse.json({ hits: [] }, { status: 403 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ hits: [] });
  const like = `%${q}%`;
  const [customers, licenses, accounts, orders] = await Promise.all([
    db().execute<{
      id: string;
      name: string | null;
      email: string;
      country: string | null;
    }>(sql`
      select id::text, name, email, country from users
      where name ilike ${like} or email ilike ${like} or phone ilike ${like} or country ilike ${like}
      order by created_at desc limit 6`),
    db().execute<{
      key: string;
      plan: string;
      email: string;
      name: string | null;
    }>(sql`
      select l.key, l.plan, u.email, u.name from licenses l join users u on u.id = l.user_id
      where l.key ilike ${like} order by l.created_at desc limit 4`),
    db().execute<{ login: string; email: string; name: string | null }>(sql`
      select a.login, u.email, u.name from license_accounts a join licenses l on l.id = a.license_id join users u on u.id = l.user_id
      where a.login ilike ${like} limit 4`),
    db().execute<{
      code: string;
      plan: string;
      status: string;
      email: string;
    }>(sql`
      select o.code, o.plan, o.status, u.email from orders o join users u on u.id = o.user_id
      where o.code ilike ${like} order by o.created_at desc limit 4`),
  ]);
  const plan = (p: string) =>
    p === "lifetime"
      ? "Vitalícia"
      : p === "monthly"
        ? "Mensal"
        : p === "trial"
          ? "Teste"
          : p;
  const hits: SearchHit[] = [
    ...customers.map((c) => ({
      kind: "customer" as const,
      title: c.name || c.email,
      sub: `${c.email}${c.country ? ` · ${c.country}` : ""}`,
      href: `/admin/customers/${c.id}`,
    })),
    ...licenses.map((l) => ({
      kind: "license" as const,
      title: l.key,
      sub: `${plan(l.plan)} · ${l.name || l.email}`,
      href: `/admin/licenses?q=${encodeURIComponent(l.key)}`,
    })),
    ...accounts.map((a) => ({
      kind: "account" as const,
      title: `MT4 ${a.login}`,
      sub: a.name || a.email,
      href: `/admin/accounts?q=${encodeURIComponent(a.login)}`,
    })),
    ...orders.map((o) => ({
      kind: "order" as const,
      title: o.code,
      sub: `${plan(o.plan)} · ${o.status} · ${o.email}`,
      href: `/admin/orders?q=${encodeURIComponent(o.code)}`,
    })),
  ];
  return NextResponse.json({ hits });
}
