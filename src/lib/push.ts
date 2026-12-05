import "server-only";
import webpush from "web-push";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, isAdmin, setSetting } from "@/lib/config";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { mergeSoundConfig } from "@/lib/sound-catalog";
import { PRODUCT } from "@/lib/plans";

// AVISO NO APARELHO COM O APP FECHADO (Web Push, 2026-11-29).
// O cliente liga no sininho ("Avisar no aparelho"); o navegador cria uma inscrição (endpoint) e o portal guarda em push_subscriptions.
// Quando o robô manda operações fechadas novas, o portal avisa todos os aparelhos dos donos da conta - mesmo com o app e o navegador fechados
// (Android, computador; iPhone só com o app instalado na tela inicial, iOS 16.4+).
// Chaves VAPID: criadas sozinhas no primeiro uso e guardadas no banco (a privada criptografada com SETTINGS_KEY) - nenhuma chave passa por fora.
// 2026-12-05: APP DO ADMIN - inscrições com scope 'admin' (app instalado a partir de /admin, service worker próprio com escopo /admin)
// recebem TUDO: operações de todas as contas, visitas com a bandeira do país, cadastros, pagamentos, clientes entrando... (pushAdmin).
// As de scope 'client' recebem só o que é do cliente (todas as contas dele, com o número da conta no aviso).

type Keys = { publicKey: string; privateKey: string };
let keysPromise: Promise<Keys | null> | null = null;

async function loadKeys(): Promise<Keys | null> {
  let saved = await getSetting("push");
  if (!saved?.publicKey) {
    const k = webpush.generateVAPIDKeys();
    saved = { publicKey: k.publicKey, privateBox: encryptSecret(k.privateKey), createdAt: new Date().toISOString() };
    await setSetting("push", saved);
  }
  const privateKey = decryptSecret(saved.privateBox);
  return privateKey ? { publicKey: saved.publicKey, privateKey } : null;
}

function keys() {
  keysPromise ??= loadKeys().catch((error) => {
    keysPromise = null;
    throw error;
  });
  return keysPromise;
}

export async function pushPublicKey() {
  return (await keys())?.publicKey ?? null;
}

export type PushPayload = { title: string; body: string; tag: string; url: string };
type Sub = typeof schema.pushSubscriptions.$inferSelect;

async function sendAll(subs: Sub[], build: (sub: Sub) => PushPayload | null, area: "client" | "admin") {
  if (!subs.length) return;
  const k = await keys();
  if (!k) return;
  await Promise.all(
    subs.map(async (sub) => {
      const payload = build(sub);
      if (!payload) return;
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify({ ...payload, area }), {
          vapidDetails: { subject: "mailto:support@aixtradex.com", publicKey: k.publicKey, privateKey: k.privateKey },
          TTL: 3600,
          urgency: "high",
          timeout: 10_000,
        });
        await db().update(schema.pushSubscriptions).set({ lastOkAt: new Date() }).where(eq(schema.pushSubscriptions.id, sub.id));
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        // aparelho cancelou ou a inscrição venceu: apaga (liga de novo no sininho / no app admin quando quiser)
        if (code === 404 || code === 410) await db().delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, sub.id));
        else console.error("push failed", sub.id, code ?? error);
      }
    })
  );
}

const clientSubs = (userIds: string[]) =>
  db()
    .select()
    .from(schema.pushSubscriptions)
    .where(and(inArray(schema.pushSubscriptions.userId, userIds), eq(schema.pushSubscriptions.scope, "client")));

const TEXT: Record<string, { win: (s: string) => string; loss: (s: string) => string; many: (n: number) => string; wins: (n: number) => string; account: (l: string) => string }> = {
  pt: { win: (s) => `Lucro no ${s}!`, loss: (s) => `Perda no ${s}`, many: (n) => `${n} operações fechadas`, wins: (n) => `${n} no lucro`, account: (l) => `conta ${l}` },
  en: { win: (s) => `Profit on ${s}!`, loss: (s) => `Loss on ${s}`, many: (n) => `${n} trades closed`, wins: (n) => `${n} in profit`, account: (l) => `account ${l}` },
  es: { win: (s) => `¡Ganancia en ${s}!`, loss: (s) => `Pérdida en ${s}`, many: (n) => `${n} operaciones cerradas`, wins: (n) => `${n} en ganancia`, account: (l) => `cuenta ${l}` },
};

type Closed = { symbol: string; net: number };

async function ownersOf(product: string, login: string) {
  return db()
    .selectDistinct({ userId: schema.licenses.userId, name: schema.users.name, email: schema.users.email })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.licenseAccounts.product, product), eq(schema.licenseAccounts.login, login)));
}

// Operações fechadas novas de uma conta (robô ou Ai X Signals/Connector) → um aviso por aparelho do dono e um no app do admin.
// O aviso de cada conta substitui o anterior (tag por conta), pra conta com muitas operações não lotar a tela do celular.
async function pushTrades(product: string, login: string, trades: Closed[], src: "robot" | "sig") {
  if (!trades.length) return;
  const [owners, [stats]] = await Promise.all([
    ownersOf(product, login),
    db()
      .select({ currency: schema.accountStats.currency, server: schema.accountStats.server })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, product), eq(schema.accountStats.login, login))),
  ]);
  const cur = stats?.currency ? ` ${stats.currency}` : "";
  const net = trades.reduce((s, x) => s + x.net, 0);
  const wins = trades.filter((x) => x.net > 0).length;
  const one = trades.length === 1;
  const label = (s: string) => (src === "sig" ? `📡 ${s}` : s);
  const moneyOf = (L: string) => {
    const nf = new Intl.NumberFormat(L, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${net > 0 ? "+" : net < 0 ? "-" : ""}${nf.format(Math.abs(net))}${cur}`;
  };

  if (owners.length) {
    const subs = await clientSubs(owners.map((o) => o.userId));
    await sendAll(
      subs,
      (sub) => {
        const L = TEXT[sub.locale] ? sub.locale : "pt";
        const tx = TEXT[L];
        const money = moneyOf(L);
        return {
          title: `${net >= 0 ? "💰" : "🔻"} ${one ? (net >= 0 ? tx.win(label(trades[0].symbol)) : tx.loss(label(trades[0].symbol))) : tx.many(trades.length)}`,
          body: one ? `${money} · ${tx.account(login)}` : `${money} · ${tx.wins(wins)} · ${tx.account(login)}`,
          tag: `trades-${src}-${login}`,
          url: `/${L}/account${src === "sig" ? "/signals" : "/room"}`,
        };
      },
      "client"
    );
  }

  // app do admin: todas as contas, com o dono e se é real ou demo
  const demo = /demo|trial|contest/i.test(stats?.server ?? "");
  const who = owners[0]?.name || owners[0]?.email || "sem dono";
  await pushAdmin(net >= 0 ? "tradeWin" : "tradeLoss", {
    title: `${net >= 0 ? "💰" : "🔻"} ${one ? `${net >= 0 ? "Lucro" : "Perda"} ${label(trades[0].symbol)}` : `${trades.length} operações ${label("")}`.trim()} ${moneyOf("pt")}`,
    body: `conta ${login} · ${who} · ${demo ? "demo" : "REAL"}${one ? "" : ` · ${wins} no lucro`}`,
    tag: `adm-trades-${src}-${login}`,
    url: "/admin/trades",
  });
}

export async function pushClosedTrades(product: string, login: string, added: number) {
  if (added <= 0) return;
  const rows = await db()
    .select({ symbol: schema.robotTrades.symbol, net: schema.robotTrades.net })
    .from(schema.robotTrades)
    .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gt(schema.robotTrades.closeAt, new Date(Date.now() - 15 * 60_000))))
    .orderBy(desc(schema.robotTrades.id))
    .limit(Math.min(added, 100));
  // 1ª conexão do robô manda o histórico todo: só avisa o que fechou agora
  await pushTrades(product, login, rows.map((r) => ({ symbol: r.symbol, net: Number(r.net) })), "robot");
}

// 2026-12-05: operações do Ai X Signals (Connector) também avisam no aparelho
// (as contas do Connector ficam na licença do robô: o dono é procurado pelo produto do robô)
export async function pushConnectorTrades(_product: string, login: string, added: number) {
  if (added <= 0) return;
  const rows = await db()
    .select({ symbol: schema.connectorTrades.symbol, net: schema.connectorTrades.profit })
    .from(schema.connectorTrades)
    .where(and(eq(schema.connectorTrades.login, login), gt(schema.connectorTrades.closeAt, new Date(Date.now() - 15 * 60_000))))
    .orderBy(desc(schema.connectorTrades.createdAt))
    .limit(Math.min(added, 100));
  await pushTrades(PRODUCT.slug, login, rows.map((r) => ({ symbol: r.symbol, net: Number(r.net) })), "sig");
}

// Aviso avulso pra todos os aparelhos de alguns clientes (alertas de preço, avisos do sininho). build recebe o idioma de cada aparelho.
export async function pushToUsers(userIds: string[], build: (locale: string) => PushPayload) {
  if (!userIds.length) return;
  await sendAll(await clientSubs(userIds), (sub) => build(sub.locale), "client");
}

// ---------------------------------------------------------------- app do admin
// event = chave de ADMIN_EVENTS (sound-catalog); Admin → Configurações → Sons e avisos liga/desliga cada um no celular.
export async function pushAdmin(event: string, payload: PushPayload) {
  try {
    const cfg = mergeSoundConfig(await getSetting("sounds"));
    if (cfg.adminPush[event] === false) return;
    const subs = await db()
      .select({ sub: schema.pushSubscriptions, email: schema.users.email })
      .from(schema.pushSubscriptions)
      .innerJoin(schema.users, eq(schema.users.id, schema.pushSubscriptions.userId))
      .where(eq(schema.pushSubscriptions.scope, "admin"));
    const ok: Sub[] = [];
    for (const s of subs) if (await isAdmin(s.email)) ok.push(s.sub);
    await sendAll(ok, () => payload, "admin");
  } catch (error) {
    console.error("pushAdmin", event, error);
  }
}

// Bandeira a partir do código do país (BR → 🇧🇷) e do nome salvo no cadastro ("Brasil", "Brazil"...).
export function flagOf(code: string | null | undefined) {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return "🌐";
  return String.fromCodePoint(...code.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
const nameToCode = new Map<string, string>();
export function codeOfCountryName(name: string | null | undefined) {
  if (!name) return null;
  if (/^[A-Za-z]{2}$/.test(name)) return name.toUpperCase();
  if (!nameToCode.size) {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const loc of ["pt", "en", "es"]) {
      const dn = new Intl.DisplayNames([loc], { type: "region" });
      for (const a of A) for (const b of A) {
        const code = a + b;
        try {
          const n = dn.of(code);
          if (n && n !== code) nameToCode.set(n.toLowerCase(), code);
        } catch {}
      }
    }
  }
  return nameToCode.get(name.trim().toLowerCase()) ?? null;
}
export function countryNamePt(code: string | null | undefined) {
  if (!code) return "país desconhecido";
  try {
    return new Intl.DisplayNames(["pt"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
