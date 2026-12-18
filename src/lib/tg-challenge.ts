import "server-only";
import { and, eq, gte, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting, logEvent, setSetting } from "@/lib/config";

// 18/12 (Alesson: "desafio da semana, pode fazer assim que você achar melhor"): DESAFIO DA SEMANA no grupo aberto.
//  - segunda 14h (Brasília): post do desafio no lugar da "sala ao vivo": "ligue o robô numa conta demo até domingo e concorra a
//    30 dias de Pro" + o ganhador da semana anterior;
//  - participa quem tem o plano grátis e ligou o robô pela 1ª vez na semana (licenses.trial_started_at, segunda 00h a domingo 21h);
//  - domingo 21h: sorteio. MARCA ANTES (settings tg_challenge[semana]) -> prêmio = licenses.pro_until +30 dias na própria
//    licença grátis (tierOf: grátis com pro_until no futuro = Pro; depois volta sozinho ao grátis, sem perder nada) -> aviso pro
//    ganhador (Telegram ligado + email da marca), pro celular do admin, e o resumo da semana de domingo cita o ganhador.
// No grupo aparece só o primeiro nome e o país (nunca sobrenome, email ou telefone).
type Lang = "pt" | "en" | "es";
export const PRIZE_DAYS = 30;
export type ChallengeWeek = { drawnAt?: string; n?: number; winner?: { userId: string; first: string; country: string } | null };

// semana do desafio em Brasília: segunda 00h até o domingo 21h (sorteio)
export function challengeWeek(now = new Date()) {
  const b = new Date(now.getTime() - 3 * 3600_000);
  const dayStart = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  const mon = dayStart - ((b.getUTCDay() + 6) % 7) * 86_400_000;
  const from = new Date(mon + 3 * 3600_000);
  const drawAt = new Date(mon + 6 * 86_400_000 + 21 * 3600_000 + 3 * 3600_000);
  return { key: new Date(mon).toISOString().slice(0, 10), from, drawAt };
}
export const previousWeekKey = (now = new Date()) => challengeWeek(new Date(challengeWeek(now).from.getTime() - 3600_000)).key;

export async function challengeParticipants(now = new Date()) {
  const w = challengeWeek(now);
  const until = new Date(Math.min(now.getTime(), w.drawAt.getTime()));
  const rows = await db()
    .select({ licenseId: schema.licenses.id, userId: schema.users.id, name: schema.users.name, country: schema.users.country, email: schema.users.email })
    .from(schema.licenses)
    .innerJoin(schema.users, eq(schema.users.id, schema.licenses.userId))
    .where(and(eq(schema.licenses.freeTrial, true), gte(schema.licenses.trialStartedAt, w.from), lt(schema.licenses.trialStartedAt, until)));
  const { getAdminEmails } = await import("@/lib/config");
  const admins = new Set((await getAdminEmails()).all.map((e) => e.toLowerCase()));
  const seen = new Set<string>();
  return rows.filter((r) => !admins.has(r.email.toLowerCase()) && !r.email.endsWith(".invalid") && (seen.has(r.userId) ? false : (seen.add(r.userId), true)));
}

export async function challengeState() {
  return ((await getSetting("tg_challenge")) ?? {}) as Record<string, ChallengeWeek>;
}

const firstName = (n: string | null) => (n ?? "").trim().split(/\s+/)[0]?.slice(0, 24) ?? "";
const langOfCountry = (c: string | null): Lang => (/bra[sz]il|portugal|angola|mo[cç]ambique|mozambique|cabo verde/i.test(c ?? "") ? "pt" : /espa[ñn]a|spain|m[eé]xico|argentina|colombia|chile|per[uú]|venezuela|ecuador|bolivia|uruguay|paraguay|guatemala|honduras|cuba|dominican|panam|costa rica|el salvador|nicaragua/i.test(c ?? "") ? "es" : "en");

const WIN: Record<Lang, { subject: string; title: (n: string) => string; body: string; button: string; tg: string }> = {
  pt: { subject: "Você ganhou 30 dias de Pro 🏆", title: (n) => `Parabéns${n ? `, ${n}` : ""}! Você ganhou o desafio da semana`, body: "Você foi sorteado entre todos que ligaram o robô na conta demo esta semana. O plano Pro já está ativo na sua conta por 30 dias: mais estratégias, 5 sinais por dia, Mesa Pro e Price Action. Depois ela volta sozinha ao plano grátis - você não perde nada.", button: "Abrir o painel", tg: "🏆 Parabéns! Você ganhou o desafio da semana: 30 dias de Pro já ativos na sua conta (mais estratégias, 5 sinais por dia, Mesa Pro e Price Action)." },
  en: { subject: "You won 30 days of Pro 🏆", title: (n) => `Congratulations${n ? `, ${n}` : ""}! You won the weekly challenge`, body: "You were drawn among everyone who turned the robot on in a demo account this week. The Pro plan is already active on your account for 30 days: more strategies, 5 signals a day, Mesa Pro and Price Action. After that it goes back to the free plan by itself - you lose nothing.", button: "Open the dashboard", tg: "🏆 Congratulations! You won the weekly challenge: 30 days of Pro already active on your account (more strategies, 5 signals a day, Mesa Pro and Price Action)." },
  es: { subject: "Ganaste 30 días de Pro 🏆", title: (n) => `¡Felicidades${n ? `, ${n}` : ""}! Ganaste el desafío de la semana`, body: "Fuiste sorteado entre todos los que encendieron el robot en una cuenta demo esta semana. El plan Pro ya está activo en tu cuenta por 30 días: más estrategias, 5 señales al día, Mesa Pro y Price Action. Después vuelve solo al plan gratis - no pierdes nada.", button: "Abrir el panel", tg: "🏆 ¡Felicidades! Ganaste el desafío de la semana: 30 días de Pro ya activos en tu cuenta (más estrategias, 5 señales al día, Mesa Pro y Price Action)." },
};

// rotina de cada minuto: domingo a partir das 21h de Brasília, uma vez por semana
export async function runChallengeDraw(now = new Date(), opts: { force?: boolean } = {}) {
  const cfg = (await getSetting("tg_posting")) ?? {};
  if (!cfg.challenge && !opts.force) return null;
  const w = challengeWeek(now);
  if (now.getTime() < w.drawAt.getTime() && !opts.force) return null;
  const state = await challengeState();
  if (state[w.key]?.drawnAt) return state[w.key];
  const people = await challengeParticipants(now);
  // MARCA ANTES do sorteio e do prêmio (nunca sorteia 2 vezes a mesma semana)
  const mark: ChallengeWeek = { drawnAt: new Date().toISOString(), n: people.length, winner: null };
  const old = Object.fromEntries(Object.entries(state).sort(([a], [b]) => b.localeCompare(a)).slice(0, 25));
  await setSetting("tg_challenge", { ...old, [w.key]: mark });
  if (!people.length) {
    await logEvent("sistema", "tg.challenge", `semana ${w.key}: ninguém participou`);
    return mark;
  }
  const win = people[Math.floor(Math.random() * people.length)];
  const [lic] = await db().select().from(schema.licenses).where(eq(schema.licenses.id, win.licenseId));
  const base = Math.max(Date.now(), lic?.proUntil?.getTime() ?? 0);
  await db().update(schema.licenses).set({ proUntil: new Date(base + PRIZE_DAYS * 86_400_000), notes: `${lic?.notes ? `${lic.notes} · ` : ""}${w.key}: ganhou o desafio da semana (30 dias de Pro)`.slice(0, 1000) }).where(eq(schema.licenses.id, win.licenseId));
  mark.winner = { userId: win.userId, first: firstName(win.name), country: win.country ?? "" };
  await setSetting("tg_challenge", { ...old, [w.key]: mark });
  await logEvent("sistema", "tg.challenge", `semana ${w.key}: ${win.email} ganhou 30 dias de Pro (${people.length} participantes)`);
  // avisos
  const lang = (((await getSetting("tg_lang")) ?? {}) as Record<string, Lang>)[(await db().select({ c: schema.users.tgChat }).from(schema.users).where(eq(schema.users.id, win.userId)))[0]?.c ?? ""] ?? langOfCountry(win.country);
  const t = WIN[lang];
  try {
    const { tgNotifyUser } = await import("@/lib/tg-bot");
    await tgNotifyUser(win.userId, [{ title: t.tg, body: "", url: `/${lang}/account` }]);
    const { sendEmail } = await import("@/lib/email");
    const { brandEmail, esc } = await import("@/lib/email-layout");
    const { SITE_URL } = await import("@/lib/notify");
    const first = firstName(win.name);
    await sendEmail({
      to: win.email,
      subject: t.subject,
      html: brandEmail({ lang, preheader: t.body.slice(0, 110), eyebrow: "Ai X TradeX", title: t.title(first), blocks: [{ kind: "p", html: esc(t.body) }, { kind: "button", href: `${SITE_URL}/${lang}/account`, label: t.button }] }),
      text: `${t.title(first)}\n\n${t.body}\n\n${SITE_URL}/${lang}/account`,
    });
    const { pushAdmin } = await import("@/lib/push");
    await pushAdmin("trial", { title: "🏆 Desafio da semana", body: `${first || win.email} (${win.country ?? "?"}) ganhou 30 dias de Pro · ${people.length} participante(s)`, url: "/admin/telegram", tag: "challenge" });
  } catch (e) {
    console.error("tg challenge aviso", e);
  }
  return mark;
}
