import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { brandEmail, esc, langOf, type EmailLang } from "@/lib/email-layout";
import { SITE_URL } from "@/lib/notify";
import { logEvent } from "@/lib/config";

// TESTE GRÁTIS - EMAILS AUTOMÁTICOS (2026-12-06). Métrica do 1º dia: 3 de 13 visitantes ativaram o teste, entraram no painel
// por 1-3 min e saíram SEM ligar o robô (o relógio dos 3 dias nem começou). Esses emails levam a pessoa até o robô ligado e,
// no fim, até a assinatura. Cada etapa sai UMA vez por licença (licenses.trial_mail guarda as etapas enviadas).
//   nobot1  - 1 h depois de ativar, robô nunca conectou: "falta 1 passo"
//   nobot24 - 24 h depois, ainda sem robô: lembrete + o prazo final do teste
//   nobot72 - 72 h depois, ainda sem robô (2026-12-08): ajuda pessoal + o jeito mais simples + o prazo
//   started - o robô conectou numa demo: os 3 dias começaram
//   end12   - faltam 12 h pro fim
//   ended   - terminou (até 3 dias depois): convite pra assinar
type Stage = "nobot1" | "nobot24" | "nobot72" | "started" | "end12" | "ended";

type T = { subject: string; title: string; p: readonly string[]; steps?: readonly string[]; button: string; href: string; note?: string };
const site = () => SITE_URL.replace(/\/$/, "");

function texts(stage: Stage, lang: EmailLang, first: string, until: string): T {
  const base = `${site()}/${lang}`;
  const L = {
    pt: {
      nobot1: { subject: "Falta só 1 passo pro seu teste grátis começar", title: `${first}, falta só ligar o robô`, p: ["Seu teste grátis está ativo, mas o Ai X PULSE RS ainda não conectou na sua conta demo. Os 3 dias só começam quando ele conectar - nada foi perdido.", "Leva uns 5 minutos:"], steps: ["Baixe o robô em Downloads (painel).", "No MT4: Ferramentas → Opções → Expert Advisors → marque 'Permitir WebRequest' e adicione https://license.aixtradex.com", "Arraste o robô pro gráfico do XAUUSD (M5), marque 'Permitir negociação automática' e ligue o botão AutoTrading.", "Escolha até 3 estratégias prontas em Ai X Estratégias."], button: "Abrir o guia de instalação", href: `${base}/account/guide`, note: "Sem MT4 agora? Veja a sala de sinais operando na conta virtual (no painel, Ai X Signals → Conta virtual). Dúvida: me chama no Telegram @AlessonFelipe89." },
      nobot24: { subject: "Seu teste grátis ainda não começou", title: `${first}, seus 3 dias continuam guardados`, p: [`O robô ainda não conectou na sua conta demo, então o relógio do teste não começou. Você tem até ${until} pra ligar - depois disso o teste expira mesmo sem usar.`, "Se travou em algum passo (WebRequest, AutoTrading, conta demo), me manda um print no Telegram que eu te ajudo na hora."], button: "Ver o passo a passo", href: `${base}/account/guide`, note: "Telegram: @AlessonFelipe89" },
      nobot72: { subject: "Posso te ajudar a começar o seu teste?", title: `${first}, quer uma mão pra ligar o robô?`, p: [`Seu teste grátis continua guardado, mas o robô ainda não conectou na sua conta demo. Você tem até ${until} pra começar.`, "O jeito mais simples:"], steps: ["Abra uma conta DEMO em qualquer corretora no MT4 (Exness, Vantage, FP Markets, Tickmill...) e cadastre o número dela no painel.", "Baixe o robô em Downloads, ative o WebRequest pra https://license.aixtradex.com (Ferramentas → Opções → Expert Advisors) e arraste o robô pro gráfico com o AutoTrading verde.", "Pronto: a Dashboard mostra a bolinha verde e os 3 dias começam."], button: "Continuar o passo a passo", href: `${base}/account`, note: "Travou? Responda este email ou mande um print no Telegram @AlessonFelipe89 - eu te ajudo pessoalmente." },
      started: { subject: "Seu teste de 3 dias começou ✅", title: `Robô conectado, ${first}!`, p: ["O Ai X PULSE RS conectou na sua conta demo e os seus 3 dias começaram agora.", "Pra aproveitar ao máximo:"], steps: ["Ligue até 3 estratégias prontas (Ai X Estratégias).", "Ligue os sinais da sala no Ai X Connector.", "Acompanhe tudo ao vivo na Dashboard e na Sala de Operações."], button: "Abrir meu painel", href: `${base}/account`, note: "Deixe o MT4 ligado (computador ou VPS) pra o robô operar." },
      end12: { subject: "Faltam 12 horas no seu teste grátis", title: `${first}, seu teste termina em 12 horas`, p: ["Gostou do que viu? Assine e leve o robô pra sua conta real - as estratégias e ajustes que você configurou continuam iguais.", "A oferta de lançamento (Vitalícia $349 e Mensal $69 no 1º mês) vale até sexta 11/12."], button: "Ver os planos", href: `${base}/products` },
      ended: { subject: "Seu teste grátis terminou - continue de onde parou", title: `Obrigado por testar, ${first}!`, p: ["Seu teste de 3 dias terminou. Suas estratégias e ajustes ficaram salvos: assinando, o robô volta a operar na hora, agora também em conta real.", "Fazendo a Mensal em até 48 horas, você paga US$20 a menos no 1º mês. Ou a Vitalícia (pagamento único) - pagamento em USDT/USDC, liberado em minutos."], button: "Assinar e continuar", href: `${base}/products`, note: "Alguma dúvida antes de assinar? Me chama no Telegram @AlessonFelipe89." },
    },
    en: {
      nobot1: { subject: "Just 1 step left to start your free trial", title: `${first}, just turn the robot on`, p: ["Your free trial is active, but Ai X PULSE RS hasn't connected to your demo account yet. The 3 days only start when it connects - nothing is lost.", "It takes about 5 minutes:"], steps: ["Download the robot in Downloads (dashboard).", "In MT4: Tools → Options → Expert Advisors → tick 'Allow WebRequest' and add https://license.aixtradex.com", "Drag the robot onto the XAUUSD chart (M5), tick 'Allow live trading' and switch AutoTrading on.", "Pick up to 3 ready-made strategies in Ai X Strategies."], button: "Open the installation guide", href: `${base}/account/guide`, note: "No MT4 right now? Watch the signals room trading on the virtual account (dashboard, Ai X Signals → Virtual account). Questions: Telegram @AlessonFelipe89." },
      nobot24: { subject: "Your free trial hasn't started yet", title: `${first}, your 3 days are still saved`, p: [`The robot hasn't connected to your demo account yet, so the trial clock hasn't started. You have until ${until} to turn it on - after that the trial expires even if unused.`, "Stuck on a step (WebRequest, AutoTrading, demo account)? Send me a screenshot on Telegram and I'll help right away."], button: "See the step by step", href: `${base}/account/guide`, note: "Telegram: @AlessonFelipe89" },
      nobot72: { subject: "Can I help you start your trial?", title: `${first}, want a hand turning the robot on?`, p: [`Your free trial is still saved, but the robot hasn't connected to your demo account yet. You have until ${until} to start.`, "The simplest way:"], steps: ["Open a DEMO account with any MT4 broker (Exness, Vantage, FP Markets, Tickmill...) and register its number in the dashboard.", "Download the robot in Downloads, allow WebRequest for https://license.aixtradex.com (Tools → Options → Expert Advisors) and drag the robot onto the chart with AutoTrading green.", "Done: the Dashboard shows the green dot and your 3 days start."], button: "Continue the step by step", href: `${base}/account`, note: "Stuck? Reply to this email or send a screenshot on Telegram @AlessonFelipe89 - I'll help you personally." },
      started: { subject: "Your 3-day trial has started ✅", title: `Robot connected, ${first}!`, p: ["Ai X PULSE RS connected to your demo account and your 3 days started now.", "To get the most out of it:"], steps: ["Turn on up to 3 ready-made strategies (Ai X Strategies).", "Turn on the room's signals in Ai X Connector.", "Follow everything live on the Dashboard and the Trading Room."], button: "Open my dashboard", href: `${base}/account`, note: "Keep MT4 running (computer or VPS) so the robot can trade." },
      end12: { subject: "12 hours left on your free trial", title: `${first}, your trial ends in 12 hours`, p: ["Liked what you saw? Subscribe and take the robot to your live account - the strategies and settings you set up stay the same.", "The launch offer (Lifetime $349 and Monthly $69 for the 1st month) is valid until Friday, Dec 11."], button: "See the plans", href: `${base}/products` },
      ended: { subject: "Your free trial has ended - pick up where you left off", title: `Thanks for trying, ${first}!`, p: ["Your 3-day trial has ended. Your strategies and settings are saved: subscribe and the robot trades again right away, now on live accounts too.", "Take the Monthly within 48 hours and pay US$20 less for the 1st month. Or the Lifetime (one-time payment) - pay in USDT/USDC, activated in minutes."], button: "Subscribe and continue", href: `${base}/products`, note: "Any questions before subscribing? Message me on Telegram @AlessonFelipe89." },
    },
    es: {
      nobot1: { subject: "Falta solo 1 paso para que empiece tu prueba gratis", title: `${first}, solo falta activar el robot`, p: ["Tu prueba gratis está activa, pero el Ai X PULSE RS todavía no se conectó a tu cuenta demo. Los 3 días solo empiezan cuando se conecta - no perdiste nada.", "Toma unos 5 minutos:"], steps: ["Descarga el robot en Descargas (panel).", "En MT4: Herramientas → Opciones → Asesores Expertos → marca 'Permitir WebRequest' y agrega https://license.aixtradex.com", "Arrastra el robot al gráfico de XAUUSD (M5), marca 'Permitir trading en vivo' y activa el botón AutoTrading.", "Elige hasta 3 estrategias listas en Ai X Estrategias."], button: "Abrir la guía de instalación", href: `${base}/account/guide`, note: "¿Sin MT4 ahora? Mira la sala de señales operando en la cuenta virtual (panel, Ai X Signals → Cuenta virtual). Dudas: Telegram @AlessonFelipe89." },
      nobot24: { subject: "Tu prueba gratis todavía no empezó", title: `${first}, tus 3 días siguen guardados`, p: [`El robot todavía no se conectó a tu cuenta demo, así que el reloj de la prueba no empezó. Tienes hasta ${until} para activarlo - después la prueba vence aunque no la uses.`, "¿Te trabaste en algún paso (WebRequest, AutoTrading, cuenta demo)? Mándame una captura por Telegram y te ayudo al instante."], button: "Ver el paso a paso", href: `${base}/account/guide`, note: "Telegram: @AlessonFelipe89" },
      nobot72: { subject: "¿Te ayudo a empezar tu prueba?", title: `${first}, ¿te doy una mano para activar el robot?`, p: [`Tu prueba gratis sigue guardada, pero el robot todavía no se conectó a tu cuenta demo. Tienes hasta ${until} para empezar.`, "La forma más simple:"], steps: ["Abre una cuenta DEMO en cualquier corredora de MT4 (Exness, Vantage, FP Markets, Tickmill...) y registra su número en el panel.", "Descarga el robot en Descargas, habilita WebRequest para https://license.aixtradex.com (Herramientas → Opciones → Asesores Expertos) y arrastra el robot al gráfico con AutoTrading en verde.", "Listo: el Dashboard muestra el punto verde y tus 3 días empiezan."], button: "Continuar el paso a paso", href: `${base}/account`, note: "¿Te trabaste? Responde este email o manda una captura por Telegram @AlessonFelipe89 - te ayudo personalmente." },
      started: { subject: "Tu prueba de 3 días empezó ✅", title: `¡Robot conectado, ${first}!`, p: ["El Ai X PULSE RS se conectó a tu cuenta demo y tus 3 días empezaron ahora.", "Para aprovecharla al máximo:"], steps: ["Activa hasta 3 estrategias listas (Ai X Estrategias).", "Activa las señales de la sala en el Ai X Connector.", "Sigue todo en vivo en el Dashboard y la Sala de Operaciones."], button: "Abrir mi panel", href: `${base}/account`, note: "Deja el MT4 encendido (computadora o VPS) para que el robot opere." },
      end12: { subject: "Faltan 12 horas de tu prueba gratis", title: `${first}, tu prueba termina en 12 horas`, p: ["¿Te gustó? Suscríbete y lleva el robot a tu cuenta real - las estrategias y ajustes que configuraste siguen iguales.", "La oferta de lanzamiento (Vitalicia $349 y Mensual $69 el 1er mes) vale hasta el viernes 11/12."], button: "Ver los planes", href: `${base}/products` },
      ended: { subject: "Tu prueba gratis terminó - sigue donde la dejaste", title: `¡Gracias por probar, ${first}!`, p: ["Tu prueba de 3 días terminó. Tus estrategias y ajustes quedaron guardados: al suscribirte, el robot vuelve a operar al instante, ahora también en cuenta real.", "Con la Mensual en hasta 48 horas, pagas US$20 menos el 1er mes. O la Vitalicia (pago único) - pago en USDT/USDC, activado en minutos."], button: "Suscribirme y continuar", href: `${base}/products`, note: "¿Alguna duda antes de suscribirte? Escríbeme por Telegram @AlessonFelipe89." },
    },
  } as const;
  return L[lang][stage] as T;
}

export async function runTrialNurture(now = Date.now()) {
  const rows = await db().execute<{
    id: string;
    created_at: string;
    started: string | null;
    expires_at: string | null;
    sent: string[];
    email: string;
    name: string | null;
    phone: string | null;
    country: string | null;
    user_id: string;
    connected: boolean;
    paid: boolean;
  }>(sql`
    select l.id::text, l.created_at::text, l.trial_started_at::text started, l.expires_at::text, l.trial_mail sent,
           u.email, u.name, u.phone, u.country, u.id::text user_id,
           exists (select 1 from license_accounts a where a.license_id = l.id and a.last_check_at is not null) connected,
           exists (select 1 from licenses p where p.user_id = u.id and not p.free_trial and p.status = 'active' and (p.expires_at is null or p.expires_at > now())) paid
    from licenses l join users u on u.id = l.user_id
    where l.free_trial and l.created_at > now() - interval '14 days' and u.email not like '%@sem-email.invalid'`);
  for (const r of rows) {
    if (r.paid) continue;
    const created = Date.parse(r.created_at);
    const exp = r.expires_at ? Date.parse(r.expires_at) : NaN;
    const sent = new Set(r.sent ?? []);
    let stage: Stage | null = null;
    if (Number.isFinite(exp) && exp <= now) stage = now - exp < 3 * 86_400_000 ? "ended" : null;
    else if (r.started) stage = exp - now <= 12 * 3_600_000 ? "end12" : "started";
    else if (!r.connected && now - created >= 72 * 3_600_000) stage = "nobot72";
    else if (!r.connected && now - created >= 24 * 3_600_000) stage = "nobot24";
    else if (!r.connected && now - created >= 3_600_000) stage = "nobot1";
    if (!stage || sent.has(stage)) continue;
    // não manda "começou" atrasado se já está quase no fim (vai direto o de 12 h)
    const lang = langOf(r.phone, r.country);
    const first = (r.name ?? "").trim().split(/\s+/)[0] || (lang === "pt" ? "Olá" : lang === "es" ? "Hola" : "Hi");
    const until = Number.isFinite(exp) ? new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : lang === "es" ? "es-ES" : "en-US", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(exp) + " UTC" : "";
    const tx = texts(stage, lang, first, until);
    const blocks = [
      ...tx.p.map((p) => ({ kind: "p" as const, html: esc(p) })),
      ...(tx.steps ? [{ kind: "steps" as const, items: tx.steps.map(esc) }] : []),
      { kind: "button" as const, href: tx.href, label: tx.button },
      ...(tx.note ? [{ kind: "note" as const, html: esc(tx.note) }] : []),
    ];
    // 2026-12-06 (lição do 1º dia): MARCA ANTES de enviar. Antes enviava e depois marcava; a marcação falhou e o mesmo email
    // saiu a cada minuto (~6 cópias pra cada um). Agora: se a marcação falhar, não envia; se o envio falhar, fica sem esse email.
    const mark = stage === "ended" ? ["nobot1", "nobot24", "nobot72", "started", "end12", "ended"] : stage === "end12" ? ["nobot1", "nobot24", "nobot72", "started", "end12"] : stage === "started" ? ["nobot1", "nobot24", "nobot72", "started"] : stage === "nobot72" ? ["nobot1", "nobot24", "nobot72"] : stage === "nobot24" ? ["nobot1", "nobot24"] : ["nobot1"];
    const next = [...new Set([...(r.sent ?? []), ...mark])];
    try {
      const done = await db()
        .update(schema.licenses)
        .set({ trialMail: next })
        .where(and(eq(schema.licenses.id, r.id), sql`not (${stage} = any(${schema.licenses.trialMail}))`))
        .returning({ id: schema.licenses.id });
      if (!done.length) continue; // outra rodada já marcou essa etapa
    } catch (e) {
      console.error("trial nurture mark", r.email, e);
      continue;
    }
    try {
      await sendEmail({
        to: r.email,
        subject: tx.subject,
        html: brandEmail({ lang, preheader: tx.p[0], eyebrow: lang === "pt" ? "Teste grátis · 3 dias" : lang === "es" ? "Prueba gratis · 3 días" : "Free trial · 3 days", title: tx.title, blocks }),
        text: `${tx.title}\n\n${tx.p.join("\n\n")}${tx.steps ? `\n\n${tx.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : ""}\n\n${tx.button}: ${tx.href}${tx.note ? `\n\n${tx.note}` : ""}`,
      });
      await logEvent("sistema", "trial.mail", `${stage} → ${r.email}`);
    } catch (e) {
      console.error("trial nurture send", r.email, e);
    }
  }
}
