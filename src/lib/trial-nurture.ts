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
// 2026-12-14 PLANO GRÁTIS SEM PRAZO (aprovado pelo Alesson): o teste virou o plano grátis. Etapas novas:
//   nobot1/nobot24/nobot72 - robô ainda não conectou (sem prazo, nada se perde)
//   started - dia 1: o robô conectou na demo -> começou a 1ª SEMANA (preço especial dentro do painel)
//   w3 - dia 3: o resultado da demo até agora
//   w5 - dia 5: resultado + os preços da 1ª semana (faltam 2 dias)
//   w7 - dia 7 (último dia): o preço especial acaba hoje
type Stage = "nobot1" | "nobot24" | "nobot72" | "started" | "w3" | "w5" | "w7";

type T = { subject: string; title: string; p: readonly string[]; steps?: readonly string[]; button: string; href: string; note?: string };
const site = () => SITE_URL.replace(/\/$/, "");

function texts(stage: Stage, lang: EmailLang, first: string, res: string): T {
  const base = `${site()}/${lang}`;
  const plans = `${base}/account/plans`;
  const L = {
    pt: {
      nobot1: { subject: "Falta só 1 passo pro seu plano grátis começar", title: `${first}, falta só ligar o robô`, p: ["Seu plano grátis está ativo, mas o Ai X PULSE RS ainda não conectou na sua conta demo. Ele não tem prazo - nada se perde.", "Leva uns 5 minutos:"], steps: ["Baixe o robô em Downloads (painel).", "No MT4: Ferramentas → Opções → Expert Advisors → marque 'Permitir WebRequest' e adicione https://license.aixtradex.com", "Arraste o robô pro gráfico do XAUUSD (M5), marque 'Permitir negociação automática' e ligue o botão AutoTrading.", "Escolha 1 das 40 estratégias aprovadas em Ai X Estratégias."], button: "Abrir o guia de instalação", href: `${base}/account/guide`, note: "Dúvida: me chama no Telegram @AlessonFelipe89." },
      nobot24: { subject: "Seu robô ainda não conectou", title: `${first}, seu plano grátis está te esperando`, p: ["O robô ainda não conectou na sua conta demo. Quando conectar, começa a sua 1ª semana - nela os planos saem mais barato.", "Se travou em algum passo (WebRequest, AutoTrading, conta demo), me manda um print no Telegram que eu te ajudo na hora."], button: "Ver o passo a passo", href: `${base}/account/guide`, note: "Telegram: @AlessonFelipe89" },
      nobot72: { subject: "Posso te ajudar a ligar o robô?", title: `${first}, quer uma mão pra ligar o robô?`, p: ["O robô ainda não conectou na sua conta demo. O jeito mais simples:"], steps: ["Abra uma conta DEMO em qualquer corretora no MT4 (Exness, Vantage, FP Markets, Tickmill...) e cadastre o número dela no painel.", "Baixe o robô em Downloads, ative o WebRequest pra https://license.aixtradex.com (Ferramentas → Opções → Expert Advisors) e arraste o robô pro gráfico com o AutoTrading verde.", "Pronto: a Dashboard mostra a bolinha verde."], button: "Continuar o passo a passo", href: `${base}/account`, note: "Travou? Responda este email ou mande um print no Telegram @AlessonFelipe89 - eu te ajudo pessoalmente." },
      started: { subject: "Robô conectado ✅ Sua 1ª semana começou", title: `Robô conectado, ${first}!`, p: ["O Ai X PULSE RS conectou na sua conta demo. A partir de agora, por 7 dias, os planos saem mais barato no painel: 1º mês do Start $19, do Pro $29, do VIP $69, e a Vitalícia $399.", "Pra aproveitar:"], steps: ["Escolha 1 das 40 estratégias aprovadas (troca quando quiser).", "Ligue o Ai X Connector pra receber o sinal do dia.", "Acompanhe tudo ao vivo na Dashboard."], button: "Abrir meu painel", href: `${base}/account`, note: "Deixe o MT4 ligado (computador ou VPS) pra o robô operar." },
      w3: { subject: "Como está a sua demo", title: `${first}, 3 dias de robô na sua demo`, p: [res, "Quer rodar mais estratégias ao mesmo tempo, receber mais sinais ou ligar numa conta real? O preço da 1ª semana ainda vale por 4 dias."], button: "Ver os planos", href: plans },
      w5: { subject: "Faltam 2 dias do preço da 1ª semana", title: `${first}, faltam 2 dias`, p: [res, "Na 1ª semana: 1º mês do Start $19 (de $29), Pro $29 (de $49), VIP $69 (de $99) e a Vitalícia $399 (de $499). Depois volta o preço normal."], button: "Escolher meu plano", href: plans, note: "Pagamento em USDT/USDC, liberado em minutos. O que você configurou na demo continua igual." },
      w7: { subject: "Último dia do preço da 1ª semana", title: `${first}, hoje é o último dia`, p: [res, "O preço especial acaba hoje: Start $19, Pro $29 e VIP $69 no 1º mês, e a Vitalícia $399. Seu plano grátis continua, sem prazo."], button: "Garantir o preço da 1ª semana", href: plans, note: "Dúvida antes de assinar? Me chama no Telegram @AlessonFelipe89." },
    },
    en: {
      nobot1: { subject: "Just 1 step left to start your free plan", title: `${first}, just turn the robot on`, p: ["Your free plan is active, but Ai X PULSE RS hasn't connected to your demo account yet. It has no end date - nothing is lost.", "It takes about 5 minutes:"], steps: ["Download the robot in Downloads (dashboard).", "In MT4: Tools → Options → Expert Advisors → tick 'Allow WebRequest' and add https://license.aixtradex.com", "Drag the robot onto the XAUUSD chart (M5), tick 'Allow live trading' and switch AutoTrading on.", "Pick 1 of the 40 approved strategies in Ai X Strategies."], button: "Open the installation guide", href: `${base}/account/guide`, note: "Questions: Telegram @AlessonFelipe89." },
      nobot24: { subject: "Your robot hasn't connected yet", title: `${first}, your free plan is waiting`, p: ["The robot hasn't connected to your demo account yet. Once it does, your 1st week starts - plans cost less during it.", "Stuck on a step (WebRequest, AutoTrading, demo account)? Send me a screenshot on Telegram and I'll help right away."], button: "See the step by step", href: `${base}/account/guide`, note: "Telegram: @AlessonFelipe89" },
      nobot72: { subject: "Can I help you turn the robot on?", title: `${first}, want a hand turning the robot on?`, p: ["The robot hasn't connected to your demo account yet. The simplest way:"], steps: ["Open a DEMO account with any MT4 broker (Exness, Vantage, FP Markets, Tickmill...) and register its number in the dashboard.", "Download the robot in Downloads, allow WebRequest for https://license.aixtradex.com (Tools → Options → Expert Advisors) and drag the robot onto the chart with AutoTrading green.", "Done: the Dashboard shows the green dot."], button: "Continue the step by step", href: `${base}/account`, note: "Stuck? Reply to this email or send a screenshot on Telegram @AlessonFelipe89 - I'll help you personally." },
      started: { subject: "Robot connected ✅ Your 1st week has started", title: `Robot connected, ${first}!`, p: ["Ai X PULSE RS connected to your demo account. For the next 7 days, plans cost less in the dashboard: 1st month of Start $19, Pro $29, VIP $69, and Lifetime $399.", "To make the most of it:"], steps: ["Pick 1 of the 40 approved strategies (swap anytime).", "Turn on Ai X Connector to get the signal of the day.", "Follow everything live on the Dashboard."], button: "Open my dashboard", href: `${base}/account`, note: "Keep MT4 running (computer or VPS) so the robot can trade." },
      w3: { subject: "How your demo is doing", title: `${first}, 3 days of the robot on your demo`, p: [res, "Want more strategies at once, more signals, or a live account? The 1st-week price is still on for 4 days."], button: "See the plans", href: plans },
      w5: { subject: "2 days left of the 1st-week price", title: `${first}, 2 days left`, p: [res, "During the 1st week: 1st month of Start $19 (was $29), Pro $29 (was $49), VIP $69 (was $99) and Lifetime $399 (was $499). Then regular prices are back."], button: "Choose my plan", href: plans, note: "Pay in USDT/USDC, activated in minutes. What you set up on the demo stays the same." },
      w7: { subject: "Last day of the 1st-week price", title: `${first}, today is the last day`, p: [res, "The special price ends today: Start $19, Pro $29 and VIP $69 for the 1st month, and Lifetime $399. Your free plan stays, with no end date."], button: "Lock in the 1st-week price", href: plans, note: "Questions before subscribing? Message me on Telegram @AlessonFelipe89." },
    },
    es: {
      nobot1: { subject: "Falta solo 1 paso para que empiece tu plan gratis", title: `${first}, solo falta activar el robot`, p: ["Tu plan gratis está activo, pero el Ai X PULSE RS todavía no se conectó a tu cuenta demo. No tiene plazo - no pierdes nada.", "Toma unos 5 minutos:"], steps: ["Descarga el robot en Descargas (panel).", "En MT4: Herramientas → Opciones → Asesores Expertos → marca 'Permitir WebRequest' y agrega https://license.aixtradex.com", "Arrastra el robot al gráfico de XAUUSD (M5), marca 'Permitir trading en vivo' y activa el botón AutoTrading.", "Elige 1 de las 40 estrategias aprobadas en Ai X Estrategias."], button: "Abrir la guía de instalación", href: `${base}/account/guide`, note: "Dudas: Telegram @AlessonFelipe89." },
      nobot24: { subject: "Tu robot todavía no se conectó", title: `${first}, tu plan gratis te espera`, p: ["El robot todavía no se conectó a tu cuenta demo. Cuando se conecte, empieza tu 1ª semana - en ella los planes salen más baratos.", "¿Te trabaste en algún paso (WebRequest, AutoTrading, cuenta demo)? Mándame una captura por Telegram y te ayudo al instante."], button: "Ver el paso a paso", href: `${base}/account/guide`, note: "Telegram: @AlessonFelipe89" },
      nobot72: { subject: "¿Te ayudo a activar el robot?", title: `${first}, ¿te doy una mano para activar el robot?`, p: ["El robot todavía no se conectó a tu cuenta demo. La forma más simple:"], steps: ["Abre una cuenta DEMO en cualquier corredora de MT4 (Exness, Vantage, FP Markets, Tickmill...) y registra su número en el panel.", "Descarga el robot en Descargas, habilita WebRequest para https://license.aixtradex.com (Herramientas → Opciones → Asesores Expertos) y arrastra el robot al gráfico con AutoTrading en verde.", "Listo: el Dashboard muestra el punto verde."], button: "Continuar el paso a paso", href: `${base}/account`, note: "¿Te trabaste? Responde este email o manda una captura por Telegram @AlessonFelipe89 - te ayudo personalmente." },
      started: { subject: "Robot conectado ✅ Tu 1ª semana empezó", title: `¡Robot conectado, ${first}!`, p: ["El Ai X PULSE RS se conectó a tu cuenta demo. Durante 7 días los planes salen más baratos en el panel: 1er mes del Start $19, Pro $29, VIP $69, y la Vitalicia $399.", "Para aprovecharlo:"], steps: ["Elige 1 de las 40 estrategias aprobadas (la cambias cuando quieras).", "Activa el Ai X Connector para recibir la señal del día.", "Sigue todo en vivo en el Dashboard."], button: "Abrir mi panel", href: `${base}/account`, note: "Deja el MT4 encendido (computadora o VPS) para que el robot opere." },
      w3: { subject: "Cómo va tu demo", title: `${first}, 3 días de robot en tu demo`, p: [res, "¿Quieres más estrategias a la vez, más señales o una cuenta real? El precio de la 1ª semana sigue 4 días más."], button: "Ver los planes", href: plans },
      w5: { subject: "Faltan 2 días del precio de la 1ª semana", title: `${first}, faltan 2 días`, p: [res, "En la 1ª semana: 1er mes del Start $19 (de $29), Pro $29 (de $49), VIP $69 (de $99) y la Vitalicia $399 (de $499). Después vuelve el precio normal."], button: "Elegir mi plan", href: plans, note: "Pago en USDT/USDC, activado en minutos. Lo que configuraste en la demo sigue igual." },
      w7: { subject: "Último día del precio de la 1ª semana", title: `${first}, hoy es el último día`, p: [res, "El precio especial termina hoy: Start $19, Pro $29 y VIP $69 el 1er mes, y la Vitalicia $399. Tu plan gratis sigue, sin plazo."], button: "Asegurar el precio de la 1ª semana", href: plans, note: "¿Dudas antes de suscribirte? Escríbeme por Telegram @AlessonFelipe89." },
    },
  } as const;
  return L[lang][stage] as T;
}

/** frase do resultado da demo desde que o robô ligou (operações fechadas) */
function resultLine(lang: EmailLang, n: number, net: number, cur: string) {
  const v = `${net >= 0 ? "+" : "-"}${Math.abs(net).toFixed(2)} ${cur}`;
  if (!n)
    return lang === "pt"
      ? "O robô ainda não fechou operação na sua demo - normal nos primeiros dias, depende da estratégia e do mercado."
      : lang === "es"
        ? "El robot todavía no cerró operaciones en tu demo - normal en los primeros días, depende de la estrategia y del mercado."
        : "The robot hasn't closed a trade on your demo yet - normal in the first days, it depends on the strategy and the market.";
  return lang === "pt"
    ? `Sua demo até agora: ${n} operações fechadas, resultado ${v}. Resultado de demo não garante o da conta real.`
    : lang === "es"
      ? `Tu demo hasta ahora: ${n} operaciones cerradas, resultado ${v}. El resultado en demo no garantiza el de la cuenta real.`
      : `Your demo so far: ${n} closed trades, result ${v}. Demo results don't guarantee live results.`;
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
    where l.free_trial and (l.expires_at is null or l.expires_at > now())
      and (l.created_at > now() - interval '14 days' or l.trial_started_at > now() - interval '8 days') and u.email not like '%@sem-email.invalid'`);
  for (const r of rows) {
    if (r.paid) continue;
    const created = Date.parse(r.created_at);
    const started = r.started ? Date.parse(r.started) : NaN;
    const sent = new Set(r.sent ?? []);
    let stage: Stage | null = null;
    if (Number.isFinite(started)) {
      const days = (now - started) / 86_400_000;
      if (days >= 7) stage = null;
      else if (days >= 6) stage = "w7";
      else if (days >= 4) stage = "w5";
      else if (days >= 2) stage = "w3";
      else stage = "started";
    } else if (!r.connected && now - created >= 72 * 3_600_000 && now - created < 14 * 86_400_000) stage = "nobot72";
    else if (!r.connected && now - created >= 24 * 3_600_000 && now - created < 14 * 86_400_000) stage = "nobot24";
    else if (!r.connected && now - created >= 3_600_000 && now - created < 14 * 86_400_000) stage = "nobot1";
    if (!stage || sent.has(stage)) continue;
    const lang = langOf(r.phone, r.country);
    const first = (r.name ?? "").trim().split(/\s+/)[0] || (lang === "pt" ? "Olá" : lang === "es" ? "Hola" : "Hi");
    let res = "";
    if (stage === "w3" || stage === "w5" || stage === "w7") {
      const [x] = await db().execute<{ n: number; net: string | null; cur: string | null }>(sql`
        select count(*)::int n, sum(t.profit + t.swap + t.commission)::text net,
          (select s.currency from account_stats s where s.login = min(t.login) limit 1) cur
        from robot_trades t join license_accounts a on a.login = t.login and a.license_id = ${r.id}::uuid
        where t.close_at >= ${r.started}::timestamptz`);
      res = resultLine(lang, Number(x?.n ?? 0), Number(x?.net ?? 0), x?.cur ?? "USD");
    }
    const tx = texts(stage, lang, first, res);
    const blocks = [
      ...tx.p.map((p) => ({ kind: "p" as const, html: esc(p) })),
      ...(tx.steps ? [{ kind: "steps" as const, items: tx.steps.map(esc) }] : []),
      { kind: "button" as const, href: tx.href, label: tx.button },
      ...(tx.note ? [{ kind: "note" as const, html: esc(tx.note) }] : []),
    ];
    // 2026-12-06 (lição do 1º dia): MARCA ANTES de enviar. Antes enviava e depois marcava; a marcação falhou e o mesmo email
    // saiu a cada minuto (~6 cópias pra cada um). Agora: se a marcação falhar, não envia; se o envio falhar, fica sem esse email.
    const order: Stage[] = ["nobot1", "nobot24", "nobot72", "started", "w3", "w5", "w7"];
    const mark = order.slice(0, order.indexOf(stage) + 1);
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
        html: brandEmail({ lang, preheader: tx.p[0], eyebrow: lang === "pt" ? "Plano grátis" : lang === "es" ? "Plan gratis" : "Free plan", title: tx.title, blocks }),
        text: `${tx.title}\n\n${tx.p.join("\n\n")}${tx.steps ? `\n\n${tx.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : ""}\n\n${tx.button}: ${tx.href}${tx.note ? `\n\n${tx.note}` : ""}`,
      });
      await logEvent("sistema", "trial.mail", `${stage} → ${r.email}`);
    } catch (e) {
      console.error("trial nurture send", r.email, e);
    }
  }
}
