import "server-only";
import webpush from "web-push";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/config";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

// AVISO NO APARELHO COM O APP FECHADO (Web Push, 2026-11-29).
// O cliente liga no sininho ("Avisar no aparelho"); o navegador cria uma inscrição (endpoint) e o portal guarda em push_subscriptions.
// Quando o robô manda operações fechadas novas, o portal avisa todos os aparelhos dos donos da conta - mesmo com o app e o navegador fechados
// (Android, computador; iPhone só com o app instalado na tela inicial, iOS 16.4+).
// Chaves VAPID: criadas sozinhas no primeiro uso e guardadas no banco (a privada criptografada com SETTINGS_KEY) - nenhuma chave passa por fora.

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

const TEXT: Record<string, { win: (s: string) => string; loss: (s: string) => string; many: (n: number) => string; wins: (n: number) => string; account: (l: string) => string }> = {
  pt: { win: (s) => `Lucro no ${s}!`, loss: (s) => `Perda no ${s}`, many: (n) => `${n} operações fechadas`, wins: (n) => `${n} no lucro`, account: (l) => `conta ${l}` },
  en: { win: (s) => `Profit on ${s}!`, loss: (s) => `Loss on ${s}`, many: (n) => `${n} trades closed`, wins: (n) => `${n} in profit`, account: (l) => `account ${l}` },
  es: { win: (s) => `¡Ganancia en ${s}!`, loss: (s) => `Pérdida en ${s}`, many: (n) => `${n} operaciones cerradas`, wins: (n) => `${n} en ganancia`, account: (l) => `cuenta ${l}` },
};

// Operações fechadas novas de uma conta → um aviso por aparelho (as várias de uma vez viram um aviso só).
// O aviso de cada conta substitui o anterior (tag por conta), pra conta com muitas operações não lotar a tela do celular.
export async function pushClosedTrades(product: string, login: string, added: number) {
  if (added <= 0) return;
  const trades = await db()
    .select({ symbol: schema.robotTrades.symbol, net: schema.robotTrades.net })
    .from(schema.robotTrades)
    .where(and(eq(schema.robotTrades.product, product), eq(schema.robotTrades.login, login), gt(schema.robotTrades.closeAt, new Date(Date.now() - 15 * 60_000))))
    .orderBy(desc(schema.robotTrades.id))
    .limit(Math.min(added, 100));
  if (!trades.length) return; // 1ª conexão do robô manda o histórico todo: só avisa o que fechou agora
  const owners = await db()
    .selectDistinct({ userId: schema.licenses.userId })
    .from(schema.licenseAccounts)
    .innerJoin(schema.licenses, eq(schema.licenses.id, schema.licenseAccounts.licenseId))
    .where(and(eq(schema.licenseAccounts.product, product), eq(schema.licenseAccounts.login, login)));
  if (!owners.length) return;
  const subs = await db()
    .select()
    .from(schema.pushSubscriptions)
    .where(inArray(schema.pushSubscriptions.userId, owners.map((o) => o.userId)));
  if (!subs.length) return;
  const k = await keys();
  if (!k) return;
  const [stats] = await db()
    .select({ currency: schema.accountStats.currency })
    .from(schema.accountStats)
    .where(and(eq(schema.accountStats.product, product), eq(schema.accountStats.login, login)));
  const cur = stats?.currency ? ` ${stats.currency}` : "";
  const net = trades.reduce((s, x) => s + Number(x.net), 0);
  const wins = trades.filter((x) => Number(x.net) > 0).length;

  await Promise.all(
    subs.map(async (sub) => {
      const L = TEXT[sub.locale] ? sub.locale : "pt";
      const tx = TEXT[L];
      const nf = new Intl.NumberFormat(L, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const money = `${net > 0 ? "+" : net < 0 ? "-" : ""}${nf.format(Math.abs(net))}${cur}`;
      const one = trades.length === 1;
      const payload = {
        title: one ? (net >= 0 ? tx.win(trades[0].symbol) : tx.loss(trades[0].symbol)) : tx.many(trades.length),
        body: one ? `${money} · ${tx.account(login)}` : `${money} · ${tx.wins(wins)} · ${tx.account(login)}`,
        tag: `trades-${login}`,
        url: `/${L}/account/room`,
      };
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), {
          vapidDetails: { subject: "mailto:support@aixtradex.com", publicKey: k.publicKey, privateKey: k.privateKey },
          TTL: 3600,
          urgency: "high",
          timeout: 10_000,
        });
        await db().update(schema.pushSubscriptions).set({ lastOkAt: new Date() }).where(eq(schema.pushSubscriptions.id, sub.id));
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        // aparelho cancelou ou a inscrição venceu: apaga (o cliente liga de novo no sininho quando quiser)
        if (code === 404 || code === 410) await db().delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, sub.id));
        else console.error("push failed", login, sub.id, code ?? error);
      }
    })
  );
}

// Aviso avulso pra todos os aparelhos de alguns clientes (alertas de preço, 2026-11-30). build recebe o idioma de cada aparelho.
export async function pushToUsers(userIds: string[], build: (locale: string) => { title: string; body: string; tag: string; url: string }) {
  if (!userIds.length) return;
  const subs = await db().select().from(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.userId, userIds));
  if (!subs.length) return;
  const k = await keys();
  if (!k) return;
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(build(sub.locale)), {
          vapidDetails: { subject: "mailto:support@aixtradex.com", publicKey: k.publicKey, privateKey: k.privateKey },
          TTL: 3600,
          urgency: "high",
          timeout: 10_000,
        });
        await db().update(schema.pushSubscriptions).set({ lastOkAt: new Date() }).where(eq(schema.pushSubscriptions.id, sub.id));
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db().delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, sub.id));
        else console.error("push failed", sub.id, code ?? error);
      }
    })
  );
}
