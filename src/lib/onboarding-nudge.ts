import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { SITE_URL } from "@/lib/notify";
import { getAdminEmails, logEvent } from "@/lib/config";

// PRIMEIRO ACESSO - EMAILS AUTOMÁTICOS (2026-12-08, pedido do Alesson: "aqueles que não concluíram o passo a passo do primeiro acesso
// por plano mensal ou vitalício, envie um email pra continuar até a conclusão"). Retrato de 08/12: 7 licenças pagas sem nenhuma conta
// MT4 cadastrada e 9 com conta cadastrada mas o robô NUNCA conectou. O teste grátis tem os próprios emails (lib/trial-nurture.ts).
//   acc1/acc2/acc3 - licença paga sem conta MT4: 1, 3 e 7 dias depois da licença
//   bot1/bot2/bot3 - conta cadastrada, robô nunca conectou em nenhuma: 1, 3 e 7 dias
// Regras: 1 email por vez (o mais avançado que já venceu; os anteriores da mesma fila ficam marcados), no mínimo 48 h entre um email
// e outro pro mesmo cliente (licenses.onboard_mail_at - o email de boas-vindas também conta), MARCA ANTES DE ENVIAR (lição de 06/12).
type Fam = "acc" | "bot";
type Stage = `${Fam}${1 | 2 | 3}`;
const DUE: Record<1 | 2 | 3, number> = { 1: 24, 2: 72, 3: 168 }; // horas depois da licença
const GAP_H = 48;

type Row = {
  id: string;
  user_id: string;
  email: string;
  name: string | null;
  phone: string | null;
  country: string | null;
  plan: string;
  created_at: string;
  sent: string[];
  last_at: string | null;
  profile_ok: boolean;
  accounts: string[];
  connected: boolean;
};

type Tx = { subject: string; title: string; p: string[]; steps: string[]; button: string; note: string; facts: string; rows: [string, string][] };
const ok = "✅";
const todo = "⬜";

function texts(fam: Fam, n: 1 | 2 | 3, lang: EmailLang, r: Row): Tx {
  const first = (r.name ?? "").trim().split(/\s+/)[0] ?? "";
  const accs = r.accounts.join(", ");
  const plan = { pt: { monthly: "Mensal", lifetime: "Vitalícia", trial: "Passe" }, en: { monthly: "Monthly", lifetime: "Lifetime", trial: "Pass" }, es: { monthly: "Mensual", lifetime: "Vitalicia", trial: "Pase" } }[lang][r.plan as "monthly"] ?? r.plan;
  const b = (s: string) => `<b style="color:#fff">${s}</b>`;
  if (lang === "pt") {
    const rows: [string, string][] = [
      [`${ok} Licença`, `${plan} ativa`],
      [`${r.profile_ok ? ok : todo} Cadastro`, r.profile_ok ? "completo" : "falta nome, país e telefone"],
      [`${r.accounts.length ? ok : todo} Conta MT4`, r.accounts.length ? accs : "nenhuma cadastrada"],
      [`${todo} Robô conectado`, "ainda não"],
    ];
    const login = `Entre em ${b("app.aixtradex.com")} com este email (${esc(r.email)}). O código de acesso chega aqui, sem senha.`;
    if (fam === "acc")
      return {
        subject: n === 3 ? "Posso te ajudar a ligar o robô?" : n === 2 ? "Sua licença está ativa, mas o robô ainda não opera" : "Falta cadastrar sua conta MT4 pro robô começar",
        title: n === 3 ? `${first || "Olá"}, quer ajuda pra começar?` : `${first || "Olá"}, falta pouco pro robô operar`,
        p: [
          n === 3 ? "Vi que a sua licença continua parada: nenhuma conta MT4 foi cadastrada ainda, então o robô não pode operar. Se travou em alguma parte, me chama que eu te ajudo pessoalmente." : "Sua licença do Ai X PULSE RS está ativa, mas ainda não tem nenhuma conta MT4 cadastrada - sem ela o robô não liga.",
          "É rápido, uns 10 minutos:",
        ],
        steps: [login, `Complete o cadastro (nome, país e telefone) e informe o ${b("número (ID) da sua conta MT4")} - aparece no MT4 em Arquivo → Login, ou no email da corretora.`, `Baixe o robô em ${b("Downloads")} e siga o ${b("Guia")}: liberar o WebRequest pra https://license.aixtradex.com e arrastar o robô pro gráfico com o AutoTrading ligado.`, `Na ${b("Dashboard")}, o quadro ${b("Situação da conta")} mostra com bolinha verde o que já está funcionando e o próximo passo.`],
        button: "Continuar de onde parei",
        note: "Travou em algum passo? Responda este email ou me chame no Telegram @AlessonFelipe89 com um print da tela - eu te ajudo na hora.",
        facts: "Onde você parou",
        rows,
      };
    return {
      subject: n === 3 ? "Posso te ajudar a conectar o robô?" : n === 2 ? "Seu robô ainda não conectou" : "Falta só ligar o robô na sua conta MT4",
      title: n === 3 ? `${first || "Olá"}, quer ajuda pra conectar?` : `${first || "Olá"}, falta só ligar o robô`,
      p: [
        `Sua conta MT4 ${accs} já está cadastrada, mas o robô ainda não conectou nenhuma vez. Quando ele conectar, a Dashboard mostra a bolinha verde e ele começa a operar.`,
        n === 3 ? "Se travou em algum ponto, me chama - eu te ajudo pessoalmente a deixar tudo funcionando." : "Confira estes 4 pontos (são os que mais travam):",
      ],
      steps: [
        `Baixe a versão atual do robô em ${b("Downloads")} e copie o arquivo pra pasta ${b("MQL4/Experts")} do MT4 (Arquivo → Abrir pasta de dados).`,
        `No MT4: ${b("Ferramentas → Opções → Expert Advisors")} → marque "Permitir WebRequest" e adicione https://license.aixtradex.com`,
        `Arraste o robô pro gráfico, marque "Permitir negociação automática" e deixe o botão ${b("AutoTrading")} verde.`,
        `Entre no MT4 com a mesma conta cadastrada (${accs}) e deixe o MT4 ligado - no computador ou numa VPS.`,
      ],
      button: "Abrir o guia passo a passo",
      note: "Se aparecer alguma mensagem no gráfico ou na aba Experts, mande um print no Telegram @AlessonFelipe89 (ou responda este email) que eu te digo o que fazer.",
      facts: "Onde você parou",
      rows,
    };
  }
  if (lang === "es") {
    const rows: [string, string][] = [
      [`${ok} Licencia`, `${plan} activa`],
      [`${r.profile_ok ? ok : todo} Registro`, r.profile_ok ? "completo" : "falta nombre, país y teléfono"],
      [`${r.accounts.length ? ok : todo} Cuenta MT4`, r.accounts.length ? accs : "ninguna registrada"],
      [`${todo} Robot conectado`, "todavía no"],
    ];
    const login = `Entra en ${b("app.aixtradex.com")} con este email (${esc(r.email)}). El código de acceso llega aquí, sin contraseña.`;
    if (fam === "acc")
      return {
        subject: n === 3 ? "¿Te ayudo a activar el robot?" : n === 2 ? "Tu licencia está activa, pero el robot todavía no opera" : "Falta registrar tu cuenta MT4 para que el robot empiece",
        title: n === 3 ? `${first || "Hola"}, ¿te ayudo a empezar?` : `${first || "Hola"}, falta poco para que el robot opere`,
        p: [
          n === 3 ? "Vi que tu licencia sigue detenida: todavía no hay ninguna cuenta MT4 registrada, así que el robot no puede operar. Si te trabaste en algo, escríbeme y te ayudo personalmente." : "Tu licencia del Ai X PULSE RS está activa, pero todavía no tiene ninguna cuenta MT4 registrada - sin ella el robot no se activa.",
          "Es rápido, unos 10 minutos:",
        ],
        steps: [login, `Completa el registro (nombre, país y teléfono) e informa el ${b("número (ID) de tu cuenta MT4")} - aparece en MT4 en Archivo → Login, o en el email de la corredora.`, `Descarga el robot en ${b("Descargas")} y sigue la ${b("Guía")}: habilitar WebRequest para https://license.aixtradex.com y arrastrar el robot al gráfico con AutoTrading activado.`, `En el ${b("Dashboard")}, el cuadro ${b("Situación de la cuenta")} muestra con un punto verde lo que ya funciona y el próximo paso.`],
        button: "Continuar donde lo dejé",
        note: "¿Te trabaste en algún paso? Responde este email o escríbeme por Telegram @AlessonFelipe89 con una captura - te ayudo al instante.",
        facts: "Dónde te quedaste",
        rows,
      };
    return {
      subject: n === 3 ? "¿Te ayudo a conectar el robot?" : n === 2 ? "Tu robot todavía no se conectó" : "Solo falta activar el robot en tu cuenta MT4",
      title: n === 3 ? `${first || "Hola"}, ¿te ayudo a conectarlo?` : `${first || "Hola"}, solo falta activar el robot`,
      p: [
        `Tu cuenta MT4 ${accs} ya está registrada, pero el robot todavía no se conectó ni una vez. Cuando se conecte, el Dashboard muestra el punto verde y empieza a operar.`,
        n === 3 ? "Si te trabaste en algo, escríbeme - te ayudo personalmente a dejar todo funcionando." : "Revisa estos 4 puntos (son los que más traban):",
      ],
      steps: [
        `Descarga la versión actual del robot en ${b("Descargas")} y copia el archivo a la carpeta ${b("MQL4/Experts")} del MT4 (Archivo → Abrir carpeta de datos).`,
        `En MT4: ${b("Herramientas → Opciones → Asesores Expertos")} → marca "Permitir WebRequest" y agrega https://license.aixtradex.com`,
        `Arrastra el robot al gráfico, marca "Permitir trading en vivo" y deja el botón ${b("AutoTrading")} en verde.`,
        `Entra en MT4 con la misma cuenta registrada (${accs}) y deja el MT4 encendido - en la computadora o en un VPS.`,
      ],
      button: "Abrir la guía paso a paso",
      note: "Si aparece algún mensaje en el gráfico o en la pestaña Expertos, mándame una captura por Telegram @AlessonFelipe89 (o responde este email) y te digo qué hacer.",
      facts: "Dónde te quedaste",
      rows,
    };
  }
  const rows: [string, string][] = [
    [`${ok} License`, `${plan} active`],
    [`${r.profile_ok ? ok : todo} Profile`, r.profile_ok ? "complete" : "name, country and phone missing"],
    [`${r.accounts.length ? ok : todo} MT4 account`, r.accounts.length ? accs : "none registered"],
    [`${todo} Robot connected`, "not yet"],
  ];
  const login = `Go to ${b("app.aixtradex.com")} and log in with this email (${esc(r.email)}). The access code arrives here, no password needed.`;
  if (fam === "acc")
    return {
      subject: n === 3 ? "Can I help you turn the robot on?" : n === 2 ? "Your license is active, but the robot isn't trading yet" : "Register your MT4 account so the robot can start",
      title: n === 3 ? `${first || "Hi"}, want help getting started?` : `${first || "Hi"}, you're almost there`,
      p: [
        n === 3 ? "I noticed your license is still idle: no MT4 account has been registered yet, so the robot can't trade. If you got stuck somewhere, message me and I'll help you personally." : "Your Ai X PULSE RS license is active, but no MT4 account is registered yet - without it the robot can't switch on.",
        "It's quick, about 10 minutes:",
      ],
      steps: [login, `Complete your profile (name, country and phone) and enter your ${b("MT4 account number (ID)")} - you'll find it in MT4 under File → Login, or in your broker's email.`, `Download the robot under ${b("Downloads")} and follow the ${b("Guide")}: allow WebRequest for https://license.aixtradex.com and drag the robot onto the chart with AutoTrading on.`, `On the ${b("Dashboard")}, the ${b("Account status")} box shows a green dot on what's already working and your next step.`],
      button: "Continue where I left off",
      note: "Stuck on a step? Reply to this email or message me on Telegram @AlessonFelipe89 with a screenshot - I'll help right away.",
      facts: "Where you stopped",
      rows,
    };
  return {
    subject: n === 3 ? "Can I help you connect the robot?" : n === 2 ? "Your robot hasn't connected yet" : "Just turn the robot on in your MT4 account",
    title: n === 3 ? `${first || "Hi"}, want help connecting it?` : `${first || "Hi"}, just turn the robot on`,
    p: [
      `Your MT4 account ${accs} is registered, but the robot hasn't connected even once. As soon as it connects, the Dashboard shows the green dot and it starts trading.`,
      n === 3 ? "If you got stuck somewhere, message me - I'll help you personally get everything running." : "Check these 4 points (they're where most people get stuck):",
    ],
    steps: [
      `Download the current robot under ${b("Downloads")} and copy the file into MT4's ${b("MQL4/Experts")} folder (File → Open Data Folder).`,
      `In MT4: ${b("Tools → Options → Expert Advisors")} → tick "Allow WebRequest" and add https://license.aixtradex.com`,
      `Drag the robot onto the chart, tick "Allow live trading" and make sure the ${b("AutoTrading")} button is green.`,
      `Log into MT4 with the same registered account (${accs}) and keep MT4 running - on your computer or a VPS.`,
    ],
    button: "Open the step-by-step guide",
    note: "If a message shows on the chart or in the Experts tab, send me a screenshot on Telegram @AlessonFelipe89 (or reply to this email) and I'll tell you what to do.",
    facts: "Where you stopped",
    rows,
  };
}

export async function runOnboardingNudge(now = Date.now(), opts: { dry?: boolean } = {}) {
  const rows = await db().execute<Row>(sql`
    select l.id::text, u.id::text user_id, u.email, u.name, u.phone, u.country, l.plan, l.created_at::text, l.onboard_mail sent, l.onboard_mail_at::text last_at,
           (u.phone is not null and u.country is not null and coalesce(u.name, '') like '% %') profile_ok,
           coalesce((select array_agg(a.login order by a.login) from license_accounts a join licenses x on x.id = a.license_id
                     where x.user_id = u.id and x.status = 'active'), '{}') accounts,
           exists (select 1 from license_accounts a join licenses x on x.id = a.license_id where x.user_id = u.id and a.last_check_at is not null) connected
    from licenses l join users u on u.id = l.user_id
    where l.status = 'active' and not l.free_trial and (l.expires_at is null or l.expires_at > now())
      and u.email not like '%@sem-email.invalid'`);
  const admins = new Set((await getAdminEmails()).all);
  const seen = new Set<string>();
  const out: { email: string; stage: Stage }[] = [];
  for (const r of rows) {
    if (r.connected || admins.has(r.email.toLowerCase()) || seen.has(r.user_id)) continue;
    seen.add(r.user_id); // várias licenças do mesmo cliente = um email só
    if (r.last_at && now - Date.parse(r.last_at) < GAP_H * 3_600_000) continue;
    const fam: Fam = r.accounts.length ? "bot" : "acc";
    const age = (now - Date.parse(r.created_at)) / 3_600_000;
    const sent = new Set(r.sent ?? []);
    const n = ([3, 2, 1] as const).find((k) => age >= DUE[k]);
    if (!n || sent.has(`${fam}${n}`)) continue;
    const stage = `${fam}${n}` as Stage;
    out.push({ email: r.email, stage });
    if (opts.dry) continue;
    const mark = [...new Set([...(r.sent ?? []), ...([1, 2, 3] as const).filter((k) => k <= n).map((k) => `${fam}${k}`)])];
    try {
      const done = await db()
        .update(schema.licenses)
        .set({ onboardMail: mark, onboardMailAt: new Date(now) })
        .where(and(eq(schema.licenses.id, r.id), sql`not (${stage} = any(${schema.licenses.onboardMail}))`))
        .returning({ id: schema.licenses.id });
      if (!done.length) continue;
    } catch (e) {
      console.error("onboarding nudge mark", r.email, e);
      continue;
    }
    const lang = langOf(r.phone, r.country);
    const tx = texts(fam, n, lang, r);
    const href = `${SITE_URL.replace(/\/$/, "")}/${lang}/${fam === "acc" ? "account" : "account/guide"}`;
    try {
      await sendEmail({
        to: r.email,
        subject: tx.subject,
        html: brandEmail({
          lang,
          preheader: tx.p[0].replace(/<[^>]+>/g, ""),
          eyebrow: lang === "pt" ? "Primeiro acesso" : lang === "es" ? "Primer acceso" : "Getting started",
          title: tx.title,
          blocks: [
            { kind: "p", html: esc(tx.p[0]) },
            { kind: "facts", title: tx.facts, rows: tx.rows },
            { kind: "p", html: esc(tx.p[1]) },
            { kind: "steps", items: tx.steps },
            { kind: "button", href, label: tx.button },
            { kind: "note", html: esc(tx.note) },
          ],
        }),
        text: `${tx.title}\n\n${tx.p[0]}\n\n${tx.rows.map(([a, v]) => `${a}: ${v}`).join("\n")}\n\n${tx.p[1]}\n${tx.steps.map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, "")}`).join("\n")}\n\n${tx.button}: ${href}\n\n${tx.note}`,
      });
      await logEvent("sistema", "onboard.mail", `${stage} → ${r.email}`);
    } catch (e) {
      console.error("onboarding nudge send", r.email, e);
    }
  }
  return out;
}
