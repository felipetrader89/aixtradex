import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { codeOfCountryName, countryNamePt, flagOf, pushAdmin } from "@/lib/push";

// APP DO ADMIN (2026-12-05, pedido do Alesson): cada acontecimento do sininho do admin também chega no celular,
// com o nome do cliente e a bandeira do país. Chamado por recordActivity (lib/activity.ts) e pelo rastreador de visitas.

const ACT: Record<string, { icon: string; title: string; url: (userId: string | null) => string }> = {
  signup: { icon: "🆕", title: "Cadastro novo", url: (u) => (u ? `/admin/customers/${u}` : "/admin/customers") },
  trial: { icon: "🎁", title: "Teste grátis ativado", url: (u) => (u ? `/admin/customers/${u}` : "/admin/customers") },
  online: { icon: "🟢", title: "Cliente entrou no painel", url: (u) => (u ? `/admin/customers/${u}` : "/admin/customers") },
  order: { icon: "🛒", title: "Pedido novo", url: () => "/admin/orders" },
  paid: { icon: "💰", title: "Pagamento confirmado", url: () => "/admin/orders" },
  claim: { icon: "🙋", title: "Pedido de acesso", url: () => "/admin/claims" },
  ai: { icon: "🤖", title: "Gasto da IA", url: () => "/admin/settings/ai" },
  signal: { icon: "📡", title: "Sinal encerrado", url: () => "/admin/signals" },
  signalNew: { icon: "📡", title: "Sinal novo publicado", url: () => "/admin/signals" },
  payout: { icon: "🏧", title: "Pedido de saque", url: () => "/admin/affiliates" },
  commission: { icon: "🎁", title: "Comissão gerada", url: () => "/admin/affiliates" },
  referral: { icon: "🤝", title: "Cadastro por indicação", url: (u) => (u ? `/admin/customers/${u}` : "/admin/affiliates") },
  download: { icon: "⬇️", title: "Cliente baixou", url: (u) => (u ? `/admin/customers/${u}` : "/admin/robot-updates") },
  engine: { icon: "⚠️", title: "Motor de sinais parado", url: () => "/admin/signals" },
  offline: { icon: "⚠️", title: "Robô de cliente parou", url: () => "/admin/accounts" },
};

export async function notifyAdminActivity(kind: string, user: { id?: string | null; email?: string | null } | null, detail?: string) {
  const a = ACT[kind];
  if (!a) return;
  let who = user?.email ?? "";
  let flag = "";
  if (user?.id) {
    const [u] = await db().select({ name: schema.users.name, email: schema.users.email, country: schema.users.country }).from(schema.users).where(eq(schema.users.id, user.id));
    if (u) {
      who = u.name || u.email;
      const code = codeOfCountryName(u.country);
      flag = u.country ? `${flagOf(code)} ` : "";
    }
  }
  // o cadastro já traz nome · país · telefone no detalhe: no aviso fica só o nome com a bandeira
  const body = [who ? `${flag}${who}` : "", kind === "signup" || kind === "online" ? "" : (detail ?? "")].filter(Boolean).join(" · ");
  await pushAdmin(kind, {
    title: `${a.icon} ${a.title}`,
    body: body.slice(0, 220) || a.title,
    tag: kind === "online" && user?.id ? `adm-online-${user.id}` : `adm-${kind}-${Date.now()}`,
    url: a.url(user?.id ?? null),
  });
}

const DEVICE: Record<string, string> = { mobile: "📱 celular", tablet: "📱 tablet", desktop: "💻 computador" };

// Visita nova no site (ou visitante que voltou depois de 30 min): bandeira, país, página, aparelho e de onde veio.
export async function notifyAdminVisit(v: { id: string; country: string | null; path: string; device: string; os: string; ref: string | null; returning: boolean; userId: string | null; visits?: number }) {
  let who = "";
  if (v.userId) {
    const [u] = await db().select({ name: schema.users.name, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, v.userId));
    who = u ? ` · cliente: ${u.name || u.email}` : "";
  }
  await pushAdmin("visitor", {
    title: `${v.returning ? "🔁 Visitante voltou" : "👀 Visita nova"} · ${flagOf(v.country)} ${countryNamePt(v.country)}`,
    body: `${v.path} · ${DEVICE[v.device] ?? v.device} ${v.os}${v.ref ? ` · veio de ${v.ref}` : ""}${v.returning && v.visits ? ` · ${v.visits}ª visita` : ""}${who}`.slice(0, 220),
    tag: `adm-visit-${v.id}`,
    url: "/admin/visitors",
  });
}
