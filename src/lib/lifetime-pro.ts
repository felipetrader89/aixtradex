import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { SITE_URL } from "@/lib/notify";
import { getAdminEmails, logEvent } from "@/lib/config";
import { licenseState } from "@/lib/licensing";
import { lifetimeProPrice } from "@/lib/plans";
import { partnerBrokers } from "@/lib/site-config";
// 15/12: 20% a menos nas ferramentas Pro pra quem opera numa corretora parceira (licenses.broker)
const proPriceOf = (broker: string | null | undefined) => lifetimeProPrice(Boolean(broker && partnerBrokers.some((b) => b.slug === broker)));

// FERRAMENTAS PRO DA VITALÍCIA (2026-12-14, aprovado pelo Alesson): robô + 10 estratégias + 5 contas pra sempre; sala de sinais
// completa, Mesa Pro, Price Action e estratégia de notícias incluídas por 3 meses (quem já tinha: até 18/03/2027) e depois
// US$29/mês (adicional "pro" em lib/addons.ts). Sem pagar, a Vitalícia continua operando com o robô e recebe 1 sinal por dia.

/** a Vitalícia do cliente com o prazo das ferramentas Pro (a de prazo mais longo; null = não tem Vitalícia ativa) */
export async function lifetimeProOf(userId: string) {
  const rows = await db()
    .select()
    .from(schema.licenses)
    .where(and(eq(schema.licenses.userId, userId), eq(schema.licenses.plan, "lifetime")));
  const live = rows.filter((l) => licenseState(l) === "active");
  if (!live.length) return null;
  const best = live.sort((a, b) => (b.proUntil?.getTime() ?? Infinity) - (a.proUntil?.getTime() ?? Infinity))[0];
  const until = best.proUntil;
  return { licenseId: best.id, until, active: !until || until.getTime() > Date.now(), daysLeft: until ? Math.ceil((until.getTime() - Date.now()) / 86_400_000) : null, price: proPriceOf(best.broker) };
}

// LEMBRETES: "d7" = 7 dias antes de vencer, "d0" = venceu. MARCA ANTES DE ENVIAR (lição de 06/12). Pagar de novo zera pro_mail.
type Stage = "d7" | "d0";
type Row = { id: string; email: string; name: string | null; phone: string | null; country: string | null; until: string; sent: string[]; broker: string | null };

function texts(stage: Stage, lang: EmailLang, first: string, until: Date, price: number) {
  const date = until.toLocaleDateString(lang === "pt" ? "pt-BR" : lang === "es" ? "es-ES" : "en-US", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
  const p = `$${price}`;
  if (lang === "pt")
    return stage === "d7"
      ? {
          subject: "Suas ferramentas Pro da Vitalícia vencem em 7 dias",
          title: `${first || "Olá"}, suas ferramentas Pro vencem em ${date}`,
          p: `Os 3 meses das ferramentas Pro que vieram com a sua Vitalícia terminam em ${date}. O robô e o que a Vitalícia inclui (10 estratégias e 5 contas, mais os adicionais que você comprou) seguem sem mensalidade - isso não muda.`,
          items: ["Sala de sinais completa (sem a mensalidade: 1 sinal por dia)", "Mesa Pro e ferramentas", "Price Action", "Estratégia de notícias"],
          button: `Continuar com as ferramentas Pro por ${p}/mês`,
          note: "Se não renovar, nada para de operar: o robô segue normal na sua conta. Só essas ferramentas ficam com cadeado até você renovar.",
        }
      : {
          subject: "As ferramentas Pro da sua Vitalícia venceram",
          title: `${first || "Olá"}, suas ferramentas Pro venceram`,
          p: `As ferramentas Pro da sua Vitalícia venceram em ${date}. O robô, as estratégias e as contas da sua Vitalícia seguem operando normalmente.`,
          items: ["Sala de sinais completa (agora: 1 sinal por dia)", "Mesa Pro e ferramentas", "Price Action", "Estratégia de notícias"],
          button: `Renovar por ${p}/mês`,
          note: "Renovando, tudo volta na hora, com as configurações que você já tinha.",
        };
  if (lang === "es")
    return stage === "d7"
      ? {
          subject: "Tus herramientas Pro de la Vitalicia vencen en 7 días",
          title: `${first || "Hola"}, tus herramientas Pro vencen el ${date}`,
          p: `Los 3 meses de herramientas Pro que vinieron con tu Vitalicia terminan el ${date}. El robot y lo que incluye tu Vitalicia (10 estrategias y 5 cuentas, más los adicionales que compraste) siguen sin mensualidad - eso no cambia.`,
          items: ["Sala de señales completa (sin la mensualidad: 1 señal por día)", "Mesa Pro y herramientas", "Price Action", "Estrategia de noticias"],
          button: `Seguir con las herramientas Pro por ${p}/mes`,
          note: "Si no renuevas, nada deja de operar: el robot sigue normal en tu cuenta. Solo esas herramientas quedan con candado hasta que renueves.",
        }
      : {
          subject: "Las herramientas Pro de tu Vitalicia vencieron",
          title: `${first || "Hola"}, tus herramientas Pro vencieron`,
          p: `Las herramientas Pro de tu Vitalicia vencieron el ${date}. El robot, las estrategias y las cuentas de tu Vitalicia siguen operando con normalidad.`,
          items: ["Sala de señales completa (ahora: 1 señal por día)", "Mesa Pro y herramientas", "Price Action", "Estrategia de noticias"],
          button: `Renovar por ${p}/mes`,
          note: "Al renovar, todo vuelve al instante, con la configuración que ya tenías.",
        };
  return stage === "d7"
    ? {
        subject: "Your Lifetime Pro tools expire in 7 days",
        title: `${first || "Hi"}, your Pro tools expire on ${date}`,
        p: `The 3 months of Pro tools included with your Lifetime license end on ${date}. The robot and what your Lifetime license includes (10 strategies and 5 accounts, plus any add-ons you bought) stay with no monthly fee - that doesn't change.`,
        items: ["Full signals room (without the subscription: 1 signal a day)", "Mesa Pro and tools", "Price Action", "News strategy"],
        button: `Keep the Pro tools for ${p}/month`,
        note: "If you don't renew, nothing stops trading: the robot keeps running on your account. Only these tools get locked until you renew.",
      }
    : {
        subject: "Your Lifetime Pro tools have expired",
        title: `${first || "Hi"}, your Pro tools have expired`,
        p: `The Pro tools of your Lifetime license expired on ${date}. The robot, strategies and accounts on your Lifetime license keep trading as usual.`,
        items: ["Full signals room (now: 1 signal a day)", "Mesa Pro and tools", "Price Action", "News strategy"],
        button: `Renew for ${p}/month`,
        note: "Once you renew, everything comes back instantly, with the settings you already had.",
      };
}

export async function runLifetimeProMail(now = Date.now(), opts: { dry?: boolean } = {}) {
  const rows = await db().execute<Row>(sql`
    select l.id::text, u.email, u.name, u.phone, u.country, l.pro_until::text until, l.pro_mail sent, l.broker
    from licenses l join users u on u.id = l.user_id
    where l.plan = 'lifetime' and l.status = 'active' and not l.free_trial and l.pro_until is not null
      and l.pro_until < now() + interval '7 days' and l.pro_until > now() - interval '3 days'
      and u.email not like '%@sem-email.invalid'`);
  const admins = new Set((await getAdminEmails()).all);
  const out: { email: string; stage: Stage }[] = [];
  for (const r of rows) {
    if (admins.has(r.email.toLowerCase())) continue;
    const until = new Date(r.until);
    const stage: Stage = until.getTime() <= now ? "d0" : "d7";
    const sent = new Set(r.sent ?? []);
    if (sent.has(stage)) continue;
    out.push({ email: r.email, stage });
    if (opts.dry) continue;
    try {
      const done = await db()
        .update(schema.licenses)
        .set({ proMail: [...new Set([...(r.sent ?? []), "d7", ...(stage === "d0" ? ["d0"] : [])])] })
        .where(and(eq(schema.licenses.id, r.id), sql`not (${stage} = any(${schema.licenses.proMail}))`))
        .returning({ id: schema.licenses.id });
      if (!done.length) continue;
    } catch (e) {
      console.error("lifetime pro mail mark", r.email, e);
      continue;
    }
    const lang = langOf(r.phone, r.country);
    const first = (r.name ?? "").trim().split(/\s+/)[0] ?? "";
    const tx = texts(stage, lang, first, until, proPriceOf(r.broker));
    const href = `${SITE_URL.replace(/\/$/, "")}/${lang}/account/addons#pro`;
    try {
      await sendEmail({
        to: r.email,
        subject: tx.subject,
        html: brandEmail({
          lang,
          preheader: tx.p,
          eyebrow: lang === "pt" ? "Vitalícia" : lang === "es" ? "Vitalicia" : "Lifetime",
          title: tx.title,
          blocks: [
            { kind: "p", html: esc(tx.p) },
            { kind: "steps", items: tx.items.map(esc) },
            { kind: "button", href, label: tx.button },
            { kind: "note", html: esc(tx.note) },
          ],
        }),
        text: `${tx.title}\n\n${tx.p}\n\n${tx.items.map((s) => `- ${s}`).join("\n")}\n\n${tx.button}: ${href}\n\n${tx.note}`,
      });
      await logEvent("sistema", "lifetimePro.mail", `${stage} → ${r.email}`);
    } catch (e) {
      console.error("lifetime pro mail send", r.email, e);
    }
  }
  return out;
}
