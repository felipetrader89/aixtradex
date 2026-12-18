import "server-only";
import { and, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";
import { userByTgUsername } from "@/lib/tg-link";
import { customerLang } from "@/lib/tg-lang";

// 18/12 (Alesson: "4 mil membros e nem 10% de conversão - precisamos converter ao máximo"): FUNIL DO TELEGRAM.
// Cada pessoa que abre o bot ou entra no grupo vira um LEAD com a origem (post p<id>, entrada no grupo, link com nome, comando
// do grupo...). Quem abriu o bot e não se cadastrou recebe a SEQUÊNCIA no privado (2 h, 1, 3, 5 e 7 dias); quem fez o grátis
// recebe 2 lembretes (1 e 4 dias). O placar (Admin → Telegram) mostra de onde vem quem se cadastra e quem compra.
type Lang = "pt" | "en" | "es";
const SITE = "https://app.aixtradex.com";
type TgUser = { id: number; first_name?: string; username?: string; language_code?: string; is_bot?: boolean };
const langOf = (code?: string | null): Lang => (code?.startsWith("pt") ? "pt" : code?.startsWith("es") ? "es" : "en");

// abriu o bot (kind start) ou entrou no grupo (kind join)
export async function trackLead(u: TgUser, source: string, kind: "start" | "join") {
  if (u.is_bot) return;
  const now = new Date();
  const uid = await userByTgUsername(u.username); // 18/12: @ que o admin pôs na ficha do cliente
  await db()
    .insert(schema.tgLeads)
    .values({ tgUser: String(u.id), firstName: u.first_name ?? null, username: u.username ?? null, lang: langOf(u.language_code), source, lastSource: source, userId: uid, ...(kind === "start" ? { startedAt: now } : { joinedAt: now }) })
    .onConflictDoUpdate({
      target: schema.tgLeads.tgUser,
      set: {
        ...(uid ? { userId: sql`coalesce(${schema.tgLeads.userId}, ${uid}::uuid)` } : {}),
        lastSource: source,
        firstName: sql`coalesce(excluded.first_name, ${schema.tgLeads.firstName})`,
        username: sql`coalesce(excluded.username, ${schema.tgLeads.username})`,
        blockedAt: null,
        ...(kind === "start" ? { startedAt: sql`coalesce(${schema.tgLeads.startedAt}, now())` } : { joinedAt: sql`coalesce(${schema.tgLeads.joinedAt}, now())` }),
      },
    });
}

// /start <payload>: conta o toque no botão do post e registra a origem
export async function noteStart(u: TgUser, payload: string | undefined) {
  const p = (payload ?? "").slice(0, 40);
  const post = /^[pt](\d{1,9})(_[a-z]{2})?$/.exec(p);
  if (post) await db().update(schema.tgPosts).set({ starts: sql`${schema.tgPosts.starts} + 1` }).where(eq(schema.tgPosts.id, Number(post[1])));
  const source = post ? `p${post[1]}` : p === "gj" ? "join" : p === "gw" ? "welcome" : p === "gc" ? "group-cmd" : p === "pin" ? "pinned" : p === "gb" ? "business" : p ? `link:${p}` : "organic";
  await trackLead(u, source, "start");
}

// cadastro ligado ao Telegram (cadastro grátis no bot ou "Conectar Telegram" do Perfil)
export async function linkLead(tgUser: number, userId: string, signed: boolean) {
  await db()
    .insert(schema.tgLeads)
    .values({ tgUser: String(tgUser), userId, source: "organic", lastSource: "organic", startedAt: new Date(), ...(signed ? { signedAt: new Date() } : {}) })
    .onConflictDoUpdate({ target: schema.tgLeads.tgUser, set: { userId, ...(signed ? { signedAt: sql`coalesce(${schema.tgLeads.signedAt}, now())` } : {}) } });
}

// ---------------------------------------------------------------- sequência no privado
const H = 3600_000;
const LEAD_STEPS = [2 * H, 24 * H, 72 * H, 120 * H, 168 * H];
const FREE_STEPS = [24 * H, 96 * H];
type Msg = { text: string; buttons: ({ text: string; url: string } | { text: string; callback_data: string })[][] };
const DRIP: Record<Lang, { lead: ((n: string) => Msg)[]; free: ((n: string) => Msg)[] }> = {
  pt: {
    lead: [
      (n) => ({ text: `${n ? `${n}, ` : ""}olha o placar de hoje da sala de sinais 👇\n\nNúmero real, com as perdas também. Se quiser ver o robô operando na sua própria conta demo, o cadastro grátis leva 1 minuto aqui no bot.`, buttons: [[{ text: "📡 Ver o placar de hoje", url: `${SITE}/pt/signals?utm_source=telegram_drip` }], [{ text: "🎁 Criar conta grátis aqui", callback_data: "signup" }]] }),
      () => ({ text: "⏱️ Como funciona, em 60 segundos:\n\n1️⃣ Você cria a conta grátis (aqui no bot)\n2️⃣ Abre uma conta DEMO no MT4 (sem dinheiro de verdade)\n3️⃣ Coloca o robô no gráfico - ele opera sozinho, com stop em toda ordem\n4️⃣ Acompanha tudo no painel: resultado, estratégias, sinais\n\nSem prazo e sem cartão.", buttons: [[{ text: "🎁 Começar agora", callback_data: "signup" }], [{ text: "❓ Tirar uma dúvida", callback_data: "faq" }]] }),
      () => ({ text: "📊 Os resultados ficam abertos no site - contas reais e demo, dia a dia, com as perdas também. É o nosso jeito de trabalhar: mostrar antes de vender.", buttons: [[{ text: "📊 Ver os resultados", url: `${SITE}/pt/results?utm_source=telegram_drip` }], [{ text: "🎁 Testar grátis na demo", callback_data: "signup" }]] }),
      (n) => ({ text: `${n ? `${n}, ` : ""}uma dica: o melhor jeito de decidir é ver o robô na SUA conta. Numa conta demo não tem risco nenhum, e o plano grátis não tem prazo.`, buttons: [[{ text: "🎁 Criar conta grátis aqui", callback_data: "signup" }]] }),
      () => ({ text: "Última mensagem minha sobre isso, prometo 🙂\n\nSe ficou alguma dúvida, é só escrever aqui que eu (Alesson) respondo pessoalmente. E quando quiser começar, o botão está aí embaixo.", buttons: [[{ text: "🎁 Começar grátis", callback_data: "signup" }], [{ text: "✍️ Falar com o Alesson", callback_data: "human" }]] }),
    ],
    free: [
      (n) => ({ text: `${n ? `${n}, ` : ""}já ligou o robô na sua conta demo? Se travou em algum passo (WebRequest, AutoTrading, estratégia), o guia com fotos resolve - ou me chama aqui.`, buttons: [[{ text: "📘 Guia de instalação", url: `${SITE}/pt/account/guide` }], [{ text: "✍️ Pedir ajuda", callback_data: "human" }]] }),
      () => ({ text: "💳 Quando quiser mais contas, estratégias e a sala de sinais completa, os planos estão no painel. Na 1ª semana do grátis o 1º mês sai mais barato.", buttons: [[{ text: "💳 Ver os planos", url: `${SITE}/pt/account/plans?utm_source=telegram_drip` }]] }),
    ],
  },
  en: {
    lead: [
      (n) => ({ text: `${n ? `${n}, ` : ""}here's today's scoreboard in the signals room 👇\n\nReal numbers, losses included. If you want to see the robot trading on your own demo account, the free sign-up takes 1 minute here in the bot.`, buttons: [[{ text: "📡 See today's scoreboard", url: `${SITE}/en/signals?utm_source=telegram_drip` }], [{ text: "🎁 Create free account here", callback_data: "signup" }]] }),
      () => ({ text: "⏱️ How it works, in 60 seconds:\n\n1️⃣ Create the free account (here in the bot)\n2️⃣ Open an MT4 DEMO account (no real money)\n3️⃣ Put the robot on the chart - it trades by itself, with a stop on every order\n4️⃣ Follow everything in the dashboard: results, strategies, signals\n\nNo end date and no card.", buttons: [[{ text: "🎁 Start now", callback_data: "signup" }], [{ text: "❓ Ask a question", callback_data: "faq" }]] }),
      () => ({ text: "📊 The results are open on the website - live and demo accounts, day by day, losses included. That's how we work: show before we sell.", buttons: [[{ text: "📊 See the results", url: `${SITE}/en/results?utm_source=telegram_drip` }], [{ text: "🎁 Try free on demo", callback_data: "signup" }]] }),
      (n) => ({ text: `${n ? `${n}, ` : ""}a tip: the best way to decide is to see the robot on YOUR account. A demo account has zero risk, and the free plan has no end date.`, buttons: [[{ text: "🎁 Create free account here", callback_data: "signup" }]] }),
      () => ({ text: "My last message about this, I promise 🙂\n\nIf you have any question, just type it here and I (Alesson) reply personally. And when you want to start, the button is right below.", buttons: [[{ text: "🎁 Start free", callback_data: "signup" }], [{ text: "✍️ Talk to Alesson", callback_data: "human" }]] }),
    ],
    free: [
      (n) => ({ text: `${n ? `${n}, ` : ""}have you turned the robot on in your demo account? If you got stuck on a step (WebRequest, AutoTrading, strategy), the guide with pictures solves it - or message me here.`, buttons: [[{ text: "📘 Installation guide", url: `${SITE}/en/account/guide` }], [{ text: "✍️ Ask for help", callback_data: "human" }]] }),
      () => ({ text: "💳 When you want more accounts, strategies and the full signals room, the plans are in the dashboard. In your 1st free week the 1st month costs less.", buttons: [[{ text: "💳 See the plans", url: `${SITE}/en/account/plans?utm_source=telegram_drip` }]] }),
    ],
  },
  es: {
    lead: [
      (n) => ({ text: `${n ? `${n}, ` : ""}mira el marcador de hoy de la sala de señales 👇\n\nNúmeros reales, con las pérdidas también. Si quieres ver el robot operando en tu propia cuenta demo, el registro gratis toma 1 minuto aquí en el bot.`, buttons: [[{ text: "📡 Ver el marcador de hoy", url: `${SITE}/es/signals?utm_source=telegram_drip` }], [{ text: "🎁 Crear cuenta gratis aquí", callback_data: "signup" }]] }),
      () => ({ text: "⏱️ Cómo funciona, en 60 segundos:\n\n1️⃣ Creas la cuenta gratis (aquí en el bot)\n2️⃣ Abres una cuenta DEMO de MT4 (sin dinero real)\n3️⃣ Pones el robot en el gráfico - opera solo, con stop en cada orden\n4️⃣ Sigues todo en el panel: resultados, estrategias, señales\n\nSin plazo y sin tarjeta.", buttons: [[{ text: "🎁 Empezar ahora", callback_data: "signup" }], [{ text: "❓ Hacer una pregunta", callback_data: "faq" }]] }),
      () => ({ text: "📊 Los resultados están abiertos en el sitio - cuentas reales y demo, día a día, con las pérdidas también. Así trabajamos: mostrar antes de vender.", buttons: [[{ text: "📊 Ver los resultados", url: `${SITE}/es/results?utm_source=telegram_drip` }], [{ text: "🎁 Probar gratis en demo", callback_data: "signup" }]] }),
      (n) => ({ text: `${n ? `${n}, ` : ""}un consejo: la mejor forma de decidir es ver el robot en TU cuenta. En una cuenta demo no hay ningún riesgo, y el plan gratis no tiene plazo.`, buttons: [[{ text: "🎁 Crear cuenta gratis aquí", callback_data: "signup" }]] }),
      () => ({ text: "Mi último mensaje sobre esto, lo prometo 🙂\n\nSi te quedó alguna duda, escríbela aquí y yo (Alesson) respondo personalmente. Y cuando quieras empezar, el botón está abajo.", buttons: [[{ text: "🎁 Empezar gratis", callback_data: "signup" }], [{ text: "✍️ Hablar con Alesson", callback_data: "human" }]] }),
    ],
    free: [
      (n) => ({ text: `${n ? `${n}, ` : ""}¿ya encendiste el robot en tu cuenta demo? Si te trabaste en algún paso (WebRequest, AutoTrading, estrategia), la guía con fotos lo resuelve - o escríbeme aquí.`, buttons: [[{ text: "📘 Guía de instalación", url: `${SITE}/es/account/guide` }], [{ text: "✍️ Pedir ayuda", callback_data: "human" }]] }),
      () => ({ text: "💳 Cuando quieras más cuentas, estrategias y la sala de señales completa, los planes están en el panel. En tu 1ª semana gratis el 1er mes sale más barato.", buttons: [[{ text: "💳 Ver los planes", url: `${SITE}/es/account/plans?utm_source=telegram_drip` }]] }),
    ],
  },
};
export const DRIP_PREVIEW = DRIP;

// onlyTgUser: só esse lead (teste)
export async function runTgDrip(opts: { onlyTgUser?: string; now?: number } = {}) {
  const cfg = (await getSetting("tg_posting")) ?? {};
  if (!cfg.drip && !opts.onlyTgUser) return { sent: 0 };
  const { botToken, tg } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return { sent: 0 };
  const now = opts.now ?? Date.now();
  const langMap = (await getSetting("tg_lang")) ?? {};
  const rows = await db()
    .select()
    .from(schema.tgLeads)
    .where(and(isNotNull(schema.tgLeads.startedAt), isNull(schema.tgLeads.blockedAt), lt(schema.tgLeads.dripStep, 20), opts.onlyTgUser ? eq(schema.tgLeads.tgUser, opts.onlyTgUser) : undefined))
    .limit(400);
  let sent = 0;
  for (const l of rows) {
    if (sent >= 25) break;
    let lang = (langMap[l.tgUser] ?? langOf(l.lang)) as Lang;
    const name = (l.firstName ?? "").split(/\s+/)[0]?.slice(0, 30) ?? "";
    let msg: Msg | null = null;
    let next = l.dripStep;
    if (!l.userId) {
      // não se cadastrou: 5 mensagens
      const i = l.dripStep;
      if (i >= LEAD_STEPS.length || now - l.startedAt!.getTime() < LEAD_STEPS[i]) continue;
      // pulou um passo (ficou dias sem rodar)? manda só o mais recente
      let j = i;
      while (j + 1 < LEAD_STEPS.length && now - l.startedAt!.getTime() >= LEAD_STEPS[j + 1]) j++;
      msg = DRIP[lang].lead[j](name);
      next = j + 1;
    } else {
      // fez o grátis: 2 lembretes, só se ainda está no grátis
      const base = (l.signedAt ?? l.startedAt)!.getTime();
      const i = Math.max(0, l.dripStep - 10);
      if (i >= FREE_STEPS.length || now - base < FREE_STEPS[i]) continue;
      const { userTier } = await import("@/lib/entitlements");
      const tier = await userTier({ id: l.userId });
      if (tier && tier !== "free") {
        await db().update(schema.tgLeads).set({ dripStep: 20, paidAt: sql`coalesce(${schema.tgLeads.paidAt}, now())` }).where(eq(schema.tgLeads.tgUser, l.tgUser));
        continue;
      }
      // 18/12: cadastrado sem idioma escolhido no bot = idioma do cadastro (país do celular), não o do aplicativo Telegram
      if (!langMap[l.tgUser]) lang = (await customerLang({ userId: l.userId })) ?? lang;
      msg = DRIP[lang].free[i](name);
      next = 10 + i + 1;
    }
    // marca ANTES de enviar (nunca manda 2 vezes)
    const upd = await db().update(schema.tgLeads).set({ dripStep: next, dripAt: new Date() }).where(and(eq(schema.tgLeads.tgUser, l.tgUser), eq(schema.tgLeads.dripStep, l.dripStep))).returning({ t: schema.tgLeads.tgUser });
    if (!upd.length) continue;
    const r = await tg(token, "sendMessage", { chat_id: Number(l.tgUser), text: msg.text, reply_markup: { inline_keyboard: msg.buttons }, disable_web_page_preview: true });
    if (!r.ok && /blocked|deactivated|not found|chat not found/i.test(r.description ?? "")) await db().update(schema.tgLeads).set({ blockedAt: new Date() }).where(eq(schema.tgLeads.tgUser, l.tgUser));
    else if (r.ok) sent++;
  }
  return { sent };
}

// ---------------------------------------------------------------- placar do funil (Admin → Telegram)
export type FunnelRow = { source: string; leads: number; started: number; joined: number; signed: number; paid: number };
export async function funnelBoard(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db().execute<{ source: string; leads: number; started: number; joined: number; signed: number; paid: number }>(sql`
    select case when l.source ~ '^p[0-9]+$' then 'post:' || coalesce(p.kind, '?') else coalesce(l.source, 'organic') end as source,
      count(*)::int as leads,
      count(l.started_at)::int as started,
      count(l.joined_at)::int as joined,
      count(l.user_id)::int as signed,
      count(*) filter (where l.user_id is not null and exists (select 1 from orders o where o.user_id = l.user_id and o.status = 'paid'))::int as paid
    from tg_leads l
    left join tg_posts p on l.source ~ '^p[0-9]+$' and p.id = substring(l.source from 2)::int
    where l.created_at >= ${since.toISOString()}
    group by 1 order by 2 desc`);
  const posts = await db().execute<{ kind: string; posts: number; starts: number; failed: number }>(sql`
    select kind, count(*) filter (where status = 'sent')::int as posts, coalesce(sum(starts), 0)::int as starts, count(*) filter (where status = 'failed')::int as failed
    from tg_posts where created_at >= ${since.toISOString()} group by kind order by 2 desc`);
  const total = await db().execute<{ leads: number; started: number; signed: number; paid: number; drip: number }>(sql`
    select count(*)::int as leads, count(started_at)::int as started, count(user_id)::int as signed,
      count(*) filter (where user_id is not null and exists (select 1 from orders o where o.user_id = tg_leads.user_id and o.status = 'paid'))::int as paid,
      count(*) filter (where drip_step > 0)::int as drip
    from tg_leads where created_at >= ${since.toISOString()}`);
  return { rows: [...rows] as FunnelRow[], posts: [...posts], total: [...total][0] };
}
