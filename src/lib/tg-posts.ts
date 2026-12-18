import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";
import { renderPoster, type Poster, type PosterRow } from "@/lib/tg-poster";
import { fmtScore, fromPips, type ScoreUnit } from "@/lib/score-unit";
import { isTestSignal } from "@/lib/signal-options";

// 18/12 (Alesson: "consistência de postagens pelo menos 3 vezes ao dia, de domingo a domingo"): POSTS AUTOMÁTICOS DO BOT NOS
// GRUPOS - imagem gerada no servidor com os números reais + legenda + botões. Horário de Brasília:
//                 seg-sex                        sáb                    dom
//   08h  análise do mercado do dia          cripto do fim de semana (os dois dias)
//   14h  sinais da sala ao vivo (aberto)     aula da Ai X Academy (os dois dias)        grupo de clientes: dica de uso (todo dia)
//   21h  resultado do dia                   ranking das estratégias   resumo da semana
//   11h  seg e qui: enquete (só no grupo aberto)
//   + "alvo batido" na hora (TP2 ou mais, no grupo aberto, até N por dia, nunca de madrugada)
// O botão principal abre o BOT com a origem do post (t.me/AiXTradeXBot?start=p<id>) - é isso que o placar do funil conta.
// MARCA ANTES DE ENVIAR: a linha em tg_posts (chave única) nasce antes do envio, então nada sai 2 vezes.
type Lang = "pt" | "en" | "es";
type Role = "open" | "clients";
export type PostKind = "morning" | "crypto" | "live" | "result" | "academy" | "ranking" | "week" | "tip" | "target" | "start" | "poll" | "challenge";
export const POST_KINDS: PostKind[] = ["morning", "crypto", "live", "result", "academy", "ranking", "week", "tip", "target", "start", "poll", "challenge"];
export const POST_LABEL: Record<PostKind, string> = {
  morning: "☀️ Mercado do dia",
  crypto: "₿ Cripto do fim de semana",
  live: "📡 Sala de sinais ao vivo",
  result: "📊 Resultado do dia",
  academy: "🎓 Aula da Ai X Academy",
  ranking: "🏆 Ranking das estratégias",
  week: "🗓️ Resumo da semana",
  tip: "💡 Dica de uso (clientes)",
  target: "🎯 Alvo batido",
  start: "📌 Comece aqui (fixado)",
  poll: "🗳️ Enquete",
  challenge: "🏁 Desafio da semana",
};
const SITE = "https://app.aixtradex.com";
const BOT = "AiXTradeXBot";
const LOC: Record<Lang, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };
const TZ: Record<Lang, string> = { pt: "America/Sao_Paulo", en: "UTC", es: "UTC" };

const T = {
  pt: {
    side: ["compra", "venda"],
    start: "🎁 Comece grátis no bot",
    startShort: "Comece grátis: @AiXTradeXBot",
    panel: "📊 Abrir o painel",
    room: "📡 Ver a sala de sinais",
    results: "📊 Resultados reais",
    lesson: "🎓 Ver a aula completa",
    risk: "Resultado passado não garante resultado futuro.",
    status: { open: "Em andamento", tp: (n: number) => `TP${n} batido`, sl: "Stop", be: "Alvo batido, resto na entrada", closed: "Encerrado" },
    morning: { eyebrow: (d: string) => `Bom dia · ${d}`, title: "Como o mercado abre hoje", news: "📰 Notícias fortes de hoje (horário de Brasília):", noNews: "📰 Sem notícia forte hoje - dia de mercado técnico.", cap: (d: string) => `☀️ Bom dia! O mercado de hoje (${d}), com o preço das nossas corretoras.` },
    crypto: { eyebrow: (d: string) => `Fim de semana · ${d}`, title: "Cripto não para no fim de semana", cap: "🪙 Sábado e domingo o forex fecha, mas a cripto segue aberta - e o robô e a sala operam cripto no fim de semana.", note: "Robô e sala de sinais operam cripto no sábado e no domingo." },
    live: { eyebrow: (d: string) => `Ao vivo · ${d}`, title: "Sala de sinais agora", hero: "sinais nas últimas 24 h", cap: (n: number) => `📡 Sala Ai X Signals ao vivo: ${n} sinal(is) nas últimas 24 h, com entrada, stop e até 5 alvos.\n\n🔒 Entrada e stop ficam só pra quem está na sala - no plano grátis você já recebe 1 sinal por dia.`, none: "Sem sinal nas últimas 24 h - a sala só publica quando o mercado dá a entrada." },
    result: { eyebrow: (d: string) => `Resultado · ${d}`, title: "Resultado do dia na sala", hero: "resultado dos sinais encerrados hoje", chips: (n: number, w: number) => [`${n} encerrado(s)`, `${w}% de acerto`], cap: (net: string, n: number, w: number, l: number) => `📊 Resultado de hoje na sala Ai X Signals: ${net}\n\n✔️ ${w} no alvo · 🛑 ${l} no stop · ${n} encerrado(s)\n\nNúmero real, com as perdas também. É assim que a gente trabalha.`, noneTitle: "Semana até agora", noneCap: (net: string) => `📊 Hoje nenhum sinal encerrou. Na semana até agora a sala está em ${net}.` },
    academy: { eyebrow: "Ai X Academy", cap: (n: string) => `🎓 Aula de fim de semana: ${n}\n\nComo a estratégia entra, o ponto fraco e como a gente trata ele. A aula completa é grátis no site.` },
    ranking: { eyebrow: (d: string) => `Ranking · ${d}`, title: "Estratégias que mais acertaram na semana", sub: (n: number) => `${n} operações`, cap: "🏆 Ranking da semana nas contas da casa (contando as ordens ainda abertas). No painel você liga qualquer uma delas na sua conta com um passo a passo.", none: "Semana fraca pras estratégias: nenhuma bateu o mínimo. Seguimos medindo." },
    week: { eyebrow: (d: string) => `Semana · ${d}`, title: "Resumo da semana na sala", hero: "resultado da sala na semana", chips: (s: number, c: number, w: number) => [`${s} sinais`, `${c} encerrados`, `${w}% de acerto`], cap: (net: string) => `🗓️ Fechamento da semana na sala Ai X Signals: ${net}\n\nOs melhores sinais estão na imagem. Segunda tem mais.` },
    target: { eyebrow: "Alvo batido", title: (s: string, side: string) => `${s} ${side}`, hero: "até agora neste sinal", cap: (s: string, side: string, tp: number, v: string) => `🎯 ${s} ${side}: TP${tp} batido (${v} até agora).\n\nQuem está na sala recebeu a entrada, o stop e os alvos na hora - e o Ai X Connector executou sozinho.` },
    pin: { eyebrow: "Comece aqui", title: "Robô, sala de sinais e resultado real", note: "Plano grátis sem prazo numa conta demo. O robô opera de verdade, sem risco, e você acompanha tudo no painel.", cap: "📌 COMECE AQUI\n\n🤖 PULSE RS - robô pro MetaTrader 4 com stop em toda ordem, meta e limite do dia\n📡 Ai X Signals - sala de sinais com entrada, stop e até 5 alvos\n☁️ Ai X Cloud - sinais direto na Exness, sem MT4\n📊 Resultados reais, com as perdas também\n\n🎁 Plano grátis sem prazo numa conta demo. Toque no botão: o bot faz o seu cadastro em 1 minuto." },
    tip: { eyebrow: "Dica do dia" },
    poll: { q: "🗳️ Ouro hoje: sobe ou desce?", o: ["📈 Sobe", "📉 Desce", "↔️ Fica de lado"] },
    challenge: { eyebrow: "Desafio da semana", title: "Ligue o robô na demo e ganhe 30 dias de Pro", note: "Quem ligar o robô numa conta demo até domingo concorre. Sorteio domingo às 21h (Brasília).", chips: ["Plano grátis", "Conta demo", "30 dias de Pro"], last: "Ganhador(a) da semana passada", prize: "30 dias de Pro", cap: "🏁 DESAFIO DA SEMANA\n\n1️⃣ Crie a conta grátis (aqui no bot, 1 minuto)\n2️⃣ Abra uma conta DEMO no MT4\n3️⃣ Ligue o robô até domingo\n\n🎁 Domingo às 21h (Brasília) o bot sorteia 30 dias do plano Pro entre todos que ligaram o robô nesta semana: mais estratégias, 5 sinais por dia, Mesa Pro e Price Action.", won: (w: string) => `\n\n🏆 Ganhador(a) da semana passada: ${w}`, weekWin: (w: string) => `\n\n🏆 Desafio da semana: ${w} ganhou 30 dias de Pro. Segunda tem desafio novo.` },
  },
  en: {
    side: ["buy", "sell"],
    start: "🎁 Start free in the bot",
    startShort: "Start free: @AiXTradeXBot",
    panel: "📊 Open the dashboard",
    room: "📡 See the signals room",
    results: "📊 Real results",
    lesson: "🎓 Read the full lesson",
    risk: "Past results do not guarantee future results.",
    status: { open: "Running", tp: (n: number) => `TP${n} hit`, sl: "Stop", be: "Target hit, rest at entry", closed: "Closed" },
    morning: { eyebrow: (d: string) => `Good morning · ${d}`, title: "How the market opens today", news: "📰 High-impact news today (UTC):", noNews: "📰 No high-impact news today - a technical market day.", cap: (d: string) => `☀️ Good morning! Today's market (${d}), with our brokers' prices.` },
    crypto: { eyebrow: (d: string) => `Weekend · ${d}`, title: "Crypto never stops on weekends", cap: "🪙 On Saturday and Sunday forex is closed, but crypto stays open - and the robot and the signals room trade crypto on weekends.", note: "The robot and the signals room trade crypto on Saturday and Sunday." },
    live: { eyebrow: (d: string) => `Live · ${d}`, title: "Signals room right now", hero: "signals in the last 24 h", cap: (n: number) => `📡 Ai X Signals room live: ${n} signal(s) in the last 24 h, with entry, stop and up to 5 targets.\n\n🔒 Entry and stop are only for room members - on the free plan you already get 1 signal a day.`, none: "No signal in the last 24 h - the room only posts when the market gives the entry." },
    result: { eyebrow: (d: string) => `Result · ${d}`, title: "Today's result in the room", hero: "result of the signals closed today", chips: (n: number, w: number) => [`${n} closed`, `${w}% win rate`], cap: (net: string, n: number, w: number, l: number) => `📊 Today's result in the Ai X Signals room: ${net}\n\n✔️ ${w} at target · 🛑 ${l} at stop · ${n} closed\n\nReal numbers, losses included. That's how we work.`, noneTitle: "Week so far", noneCap: (net: string) => `📊 No signal closed today. Week so far the room is at ${net}.` },
    academy: { eyebrow: "Ai X Academy", cap: (n: string) => `🎓 Weekend lesson: ${n}\n\nHow the strategy enters, its weak spot and how we handle it. The full lesson is free on the website.` },
    ranking: { eyebrow: (d: string) => `Ranking · ${d}`, title: "Strategies with the best win rate this week", sub: (n: number) => `${n} trades`, cap: "🏆 This week's ranking on the house accounts (open orders included). In the dashboard you turn any of them on in your account with a step by step.", none: "A weak week for the strategies: none reached the minimum. We keep measuring." },
    week: { eyebrow: (d: string) => `Week · ${d}`, title: "The week in the signals room", hero: "room result this week", chips: (s: number, c: number, w: number) => [`${s} signals`, `${c} closed`, `${w}% win rate`], cap: (net: string) => `🗓️ The week in the Ai X Signals room: ${net}\n\nThe best signals are in the picture. More on Monday.` },
    target: { eyebrow: "Target hit", title: (s: string, side: string) => `${s} ${side}`, hero: "so far on this signal", cap: (s: string, side: string, tp: number, v: string) => `🎯 ${s} ${side}: TP${tp} hit (${v} so far).\n\nRoom members got the entry, stop and targets right away - and Ai X Connector executed it by itself.` },
    pin: { eyebrow: "Start here", title: "Robot, signals room and real results", note: "Free plan with no end date on a demo account. The robot really trades, with no risk, and you follow everything in the dashboard.", cap: "📌 START HERE\n\n🤖 PULSE RS - MetaTrader 4 robot with a stop on every order, daily goal and loss limit\n📡 Ai X Signals - signals room with entry, stop and up to 5 targets\n☁️ Ai X Cloud - signals straight on Exness, no MT4\n📊 Real results, losses included\n\n🎁 Free plan with no end date on a demo account. Tap the button: the bot signs you up in 1 minute." },
    tip: { eyebrow: "Tip of the day" },
    poll: { q: "🗳️ Gold today: up or down?", o: ["📈 Up", "📉 Down", "↔️ Sideways"] },
    challenge: { eyebrow: "Weekly challenge", title: "Turn the robot on in demo and win 30 days of Pro", note: "Everyone who turns the robot on in a demo account by Sunday enters the draw. Draw on Sunday night (Monday 00:00 UTC).", chips: ["Free plan", "Demo account", "30 days of Pro"], last: "Last week's winner", prize: "30 days of Pro", cap: "🏁 WEEKLY CHALLENGE\n\n1️⃣ Create the free account (here in the bot, 1 minute)\n2️⃣ Open an MT4 DEMO account\n3️⃣ Turn the robot on by Sunday\n\n🎁 On Sunday night (Monday 00:00 UTC) the bot draws 30 days of the Pro plan among everyone who turned the robot on this week: more strategies, 5 signals a day, Mesa Pro and Price Action.", won: (w: string) => `\n\n🏆 Last week's winner: ${w}`, weekWin: (w: string) => `\n\n🏆 Weekly challenge: ${w} won 30 days of Pro. A new challenge starts on Monday.` },
  },
  es: {
    side: ["compra", "venta"],
    start: "🎁 Empieza gratis en el bot",
    startShort: "Empieza gratis: @AiXTradeXBot",
    panel: "📊 Abrir el panel",
    room: "📡 Ver la sala de señales",
    results: "📊 Resultados reales",
    lesson: "🎓 Ver la clase completa",
    risk: "Resultados pasados no garantizan resultados futuros.",
    status: { open: "En curso", tp: (n: number) => `TP${n} alcanzado`, sl: "Stop", be: "Objetivo alcanzado, resto en entrada", closed: "Cerrado" },
    morning: { eyebrow: (d: string) => `Buenos días · ${d}`, title: "Cómo abre el mercado hoy", news: "📰 Noticias fuertes de hoy (UTC):", noNews: "📰 Sin noticias fuertes hoy - día de mercado técnico.", cap: (d: string) => `☀️ ¡Buenos días! El mercado de hoy (${d}), con el precio de nuestros brókers.` },
    crypto: { eyebrow: (d: string) => `Fin de semana · ${d}`, title: "Las cripto no paran el fin de semana", cap: "🪙 Sábado y domingo el forex cierra, pero las cripto siguen abiertas - y el robot y la sala operan cripto el fin de semana.", note: "El robot y la sala de señales operan cripto el sábado y el domingo." },
    live: { eyebrow: (d: string) => `En vivo · ${d}`, title: "Sala de señales ahora", hero: "señales en las últimas 24 h", cap: (n: number) => `📡 Sala Ai X Signals en vivo: ${n} señal(es) en las últimas 24 h, con entrada, stop y hasta 5 objetivos.\n\n🔒 La entrada y el stop son solo para la sala - en el plan gratis ya recibes 1 señal al día.`, none: "Sin señales en las últimas 24 h - la sala solo publica cuando el mercado da la entrada." },
    result: { eyebrow: (d: string) => `Resultado · ${d}`, title: "Resultado del día en la sala", hero: "resultado de las señales cerradas hoy", chips: (n: number, w: number) => [`${n} cerrada(s)`, `${w}% de acierto`], cap: (net: string, n: number, w: number, l: number) => `📊 Resultado de hoy en la sala Ai X Signals: ${net}\n\n✔️ ${w} en objetivo · 🛑 ${l} en stop · ${n} cerrada(s)\n\nNúmeros reales, con las pérdidas también. Así trabajamos.`, noneTitle: "La semana hasta ahora", noneCap: (net: string) => `📊 Hoy ninguna señal cerró. En la semana la sala está en ${net}.` },
    academy: { eyebrow: "Ai X Academy", cap: (n: string) => `🎓 Clase de fin de semana: ${n}\n\nCómo entra la estrategia, su punto débil y cómo lo tratamos. La clase completa es gratis en el sitio.` },
    ranking: { eyebrow: (d: string) => `Ranking · ${d}`, title: "Estrategias con más acierto de la semana", sub: (n: number) => `${n} operaciones`, cap: "🏆 Ranking de la semana en las cuentas de la casa (contando las órdenes abiertas). En el panel activas cualquiera en tu cuenta con un paso a paso.", none: "Semana floja para las estrategias: ninguna alcanzó el mínimo. Seguimos midiendo." },
    week: { eyebrow: (d: string) => `Semana · ${d}`, title: "Resumen de la semana en la sala", hero: "resultado de la sala en la semana", chips: (s: number, c: number, w: number) => [`${s} señales`, `${c} cerradas`, `${w}% de acierto`], cap: (net: string) => `🗓️ Cierre de la semana en la sala Ai X Signals: ${net}\n\nLas mejores señales están en la imagen. El lunes hay más.` },
    target: { eyebrow: "Objetivo alcanzado", title: (s: string, side: string) => `${s} ${side}`, hero: "hasta ahora en esta señal", cap: (s: string, side: string, tp: number, v: string) => `🎯 ${s} ${side}: TP${tp} alcanzado (${v} hasta ahora).\n\nQuien está en la sala recibió la entrada, el stop y los objetivos al instante - y Ai X Connector lo ejecutó solo.` },
    pin: { eyebrow: "Empieza aquí", title: "Robot, sala de señales y resultados reales", note: "Plan gratis sin plazo en una cuenta demo. El robot opera de verdad, sin riesgo, y sigues todo en el panel.", cap: "📌 EMPIEZA AQUÍ\n\n🤖 PULSE RS - robot para MetaTrader 4 con stop en cada orden, meta y límite del día\n📡 Ai X Signals - sala de señales con entrada, stop y hasta 5 objetivos\n☁️ Ai X Cloud - señales directo en Exness, sin MT4\n📊 Resultados reales, con las pérdidas también\n\n🎁 Plan gratis sin plazo en una cuenta demo. Toca el botón: el bot te registra en 1 minuto." },
    tip: { eyebrow: "Consejo del día" },
    poll: { q: "🗳️ Oro hoy: ¿sube o baja?", o: ["📈 Sube", "📉 Baja", "↔️ Lateral"] },
    challenge: { eyebrow: "Desafío de la semana", title: "Enciende el robot en demo y gana 30 días de Pro", note: "Quien encienda el robot en una cuenta demo hasta el domingo participa. Sorteo el domingo en la noche (lunes 00:00 UTC).", chips: ["Plan gratis", "Cuenta demo", "30 días de Pro"], last: "Ganador(a) de la semana pasada", prize: "30 días de Pro", cap: "🏁 DESAFÍO DE LA SEMANA\n\n1️⃣ Crea la cuenta gratis (aquí en el bot, 1 minuto)\n2️⃣ Abre una cuenta DEMO de MT4\n3️⃣ Enciende el robot hasta el domingo\n\n🎁 El domingo en la noche (lunes 00:00 UTC) el bot sortea 30 días del plan Pro entre todos los que encendieron el robot esta semana: más estrategias, 5 señales al día, Mesa Pro y Price Action.", won: (w: string) => `\n\n🏆 Ganador(a) de la semana pasada: ${w}`, weekWin: (w: string) => `\n\n🏆 Desafío de la semana: ${w} ganó 30 días de Pro. El lunes empieza uno nuevo.` },
  },
} as const;

// dicas pro grupo de clientes (uma por dia, em rodízio)
const TIPS: { title: Record<Lang, string>; text: Record<Lang, string>; url: string }[] = [
  { title: { pt: "Meta e limite do dia", en: "Daily goal and loss limit", es: "Meta y límite del día" }, text: { pt: "No Dashboard você define a meta do dia e o limite de perda da conta. Bateu um dos dois, o robô fecha as ordens dele e para até amanhã.", en: "On the Dashboard you set the account's daily goal and loss limit. When one is hit, the robot closes its orders and stops until tomorrow.", es: "En el Dashboard defines la meta del día y el límite de pérdida de la cuenta. Al alcanzar uno, el robot cierra sus órdenes y para hasta mañana." }, url: "/account" },
  { title: { pt: "Avisos no Telegram", en: "Alerts on Telegram", es: "Avisos en Telegram" }, text: { pt: "Em Perfil → Conectar Telegram, os avisos do sininho (sinal novo, alvo, meta do dia, robô parado) chegam aqui no Telegram.", en: "In Profile → Connect Telegram, the bell alerts (new signal, target, daily goal, robot stopped) arrive here on Telegram.", es: "En Perfil → Conectar Telegram, los avisos de la campana (señal nueva, objetivo, meta del día, robot detenido) llegan aquí en Telegram." }, url: "/account/profile" },
  { title: { pt: "Ai X Cloud sem MT4", en: "Ai X Cloud without MT4", es: "Ai X Cloud sin MT4" }, text: { pt: "Tem conta na Exness? Com o Ai X Cloud os sinais rodam direto na sua conta, sem MT4, sem VPS e sem computador ligado. Grátis no nosso código de parceiro.", en: "Have an Exness account? With Ai X Cloud the signals run straight on your account, no MT4, no VPS and no computer on. Free under our partner code.", es: "¿Tienes cuenta en Exness? Con Ai X Cloud las señales corren directo en tu cuenta, sin MT4, sin VPS y sin computadora encendida. Gratis con nuestro código de socio." }, url: "/account/cloud" },
  { title: { pt: "Robô sempre atualizado", en: "Keep the robot updated", es: "Robot siempre actualizado" }, text: { pt: "Quando sai versão nova, o aviso aparece no topo do painel. Baixe em Downloads e troque no MT4 - as configurações ficam no site, não se perdem.", en: "When a new version comes out, the notice shows at the top of the dashboard. Download it and swap it in MT4 - your settings live on the website, nothing is lost.", es: "Cuando sale una versión nueva, el aviso aparece arriba del panel. Descárgala y cámbiala en el MT4 - la configuración queda en el sitio, no se pierde." }, url: "/account/downloads" },
  { title: { pt: "Estratégias aprovadas", en: "Approved strategies", es: "Estrategias aprobadas" }, text: { pt: "Em Ai X Estratégias, cada estratégia mostra o resultado ao vivo e o ponto fraco. O passo a passo liga na sua conta sem mexer nas outras.", en: "In Ai X Strategies, each strategy shows its live result and weak spot. The step by step turns it on in your account without touching the others.", es: "En Ai X Estrategias, cada estrategia muestra su resultado en vivo y su punto débil. El paso a paso la activa en tu cuenta sin tocar las demás." }, url: "/account/strategies" },
  { title: { pt: "Filtro de notícias", en: "News filter", es: "Filtro de noticias" }, text: { pt: "A sala e o Connector evitam entrar perto de notícia forte. Dá pra ajustar os minutos antes e depois em Ai X Signals → Proteções.", en: "The room and Connector avoid entries near high-impact news. You can adjust the minutes before and after in Ai X Signals → Protections.", es: "La sala y el Connector evitan entrar cerca de noticias fuertes. Puedes ajustar los minutos antes y después en Ai X Signals → Protecciones." }, url: "/account/signals" },
  { title: { pt: "Indique e ganhe", en: "Refer and earn", es: "Recomienda y gana" }, text: { pt: "Cada amigo que entra pelo seu link e assina vira comissão pra você. O link e o saldo ficam em Indique e ganhe, no painel.", en: "Every friend who joins through your link and subscribes becomes a commission for you. The link and balance are in Refer and earn, in the dashboard.", es: "Cada amigo que entra por tu enlace y se suscribe es comisión para ti. El enlace y el saldo están en Recomienda y gana, en el panel." }, url: "/account/affiliate" },
  { title: { pt: "Conta real com desconto", en: "Live account with a discount", es: "Cuenta real con descuento" }, text: { pt: "Na corretora parceira (Exness, FP Markets, Tickmill ou Vantage) você paga 20% menos no plano todo mês. O passo a passo está em Ir pra conta real.", en: "At a partner broker (Exness, FP Markets, Tickmill or Vantage) you pay 20% less on your plan every month. The step by step is in Go live.", es: "En un bróker asociado (Exness, FP Markets, Tickmill o Vantage) pagas 20% menos en el plan cada mes. El paso a paso está en Pasar a cuenta real." }, url: "/account/go-live" },
];

const NAMES: Record<string, Record<Lang, string>> = {
  XAUUSD: { pt: "Ouro", en: "Gold", es: "Oro" },
  XAGUSD: { pt: "Prata", en: "Silver", es: "Plata" },
  BTCUSD: { pt: "Bitcoin", en: "Bitcoin", es: "Bitcoin" },
  ETHUSD: { pt: "Ethereum", en: "Ethereum", es: "Ethereum" },
  SOLUSD: { pt: "Solana", en: "Solana", es: "Solana" },
  LTCUSD: { pt: "Litecoin", en: "Litecoin", es: "Litecoin" },
  US30: { pt: "Dow Jones", en: "Dow Jones", es: "Dow Jones" },
  USTEC: { pt: "Nasdaq 100", en: "Nasdaq 100", es: "Nasdaq 100" },
  GER40: { pt: "DAX alemão", en: "German DAX", es: "DAX alemán" },
};
const nf = (lang: Lang, v: number, d: number) => v.toLocaleString(LOC[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (lang: Lang, v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${nf(lang, Math.abs(v), 2)}%`;
const dayLabel = (lang: Lang, d = new Date()) => d.toLocaleDateString(LOC[lang], { day: "2-digit", month: "short", timeZone: TZ[lang] }).replace(".", "");
const timeLabel = (lang: Lang, iso: string) => new Date(iso).toLocaleTimeString(LOC[lang], { hour: "2-digit", minute: "2-digit", timeZone: TZ[lang] });
// "o dia" do post = dia de Brasília (o post das 21h fala do dia que está acabando)
const brtDay = (now = new Date()) => {
  const b = new Date(now.getTime() - 3 * 3600_000);
  const from = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) + 3 * 3600_000);
  return { from, to: new Date(from.getTime() + 86_400_000) };
};

export type Btn = { text: string; url: string } | { text: string; callback_data: string };
// 18/12 (Alesson: público maior é de fora): o grupo posta em INGLÊS e cada post ganha os botões dos outros idiomas -> o bot manda
// o MESMO post (imagem + texto) no privado no idioma escolhido (t.me/AiXTradeXBot?start=t<id>_<idioma>) e a pessoa entra no funil.
const LANG_BTN: Record<Lang, string> = { pt: "🇧🇷 Ver em português", en: "🇺🇸 See in English", es: "🇪🇸 Ver en español" };
function withLangs(b: Built, lang: Lang, postId: number): Built {
  if (b.poll) return b;
  const others = (["en", "pt", "es"] as Lang[]).filter((l) => l !== lang);
  return { ...b, buttons: [...b.buttons, others.map((l) => ({ text: LANG_BTN[l], url: `https://t.me/${BOT}?start=t${postId}_${l}` }))] };
}
export type Built = { poster: Poster | null; caption: string; buttons: Btn[][]; poll?: { question: string; options: string[] } };
type Ctx = { lang: Lang; role: Role; postId: number; now: Date };
const botLink = (ctx: Ctx, tag?: string) => `https://t.me/${BOT}?start=${ctx.postId ? `p${ctx.postId}` : tag ?? "post"}`;
const siteLink = (ctx: Ctx, path: string) => `${SITE}/${ctx.lang}${path}${path.includes("?") ? "&" : "?"}utm_source=telegram&utm_campaign=${ctx.postId ? `p${ctx.postId}` : "post"}`;
const mainBtn = (ctx: Ctx): Btn => (ctx.role === "clients" ? { text: T[ctx.lang].panel, url: siteLink(ctx, "/account") } : { text: T[ctx.lang].start, url: botLink(ctx) });

function statusOf(lang: Lang, status: string): { text: string; tone: PosterRow["tone"] } {
  const s = T[lang].status;
  if (status === "open") return { text: s.open, tone: "flat" };
  const tp = /^tp(\d)$/.exec(status);
  if (tp) return { text: s.tp(Number(tp[1])), tone: "up" };
  if (status === "sl") return { text: s.sl, tone: "down" };
  if (status === "be") return { text: s.be, tone: "gold" };
  return { text: s.closed, tone: "flat" };
}
const tpReached = (s: { tp1At: Date | null; tp2At: Date | null; tp3At: Date | null; tp4At: Date | null; tp5At: Date | null }) => (s.tp5At ? 5 : s.tp4At ? 4 : s.tp3At ? 3 : s.tp2At ? 2 : s.tp1At ? 1 : 0);

async function marketRows(lang: Lang, symbols: string[]) {
  const { publicMarket } = await import("@/lib/market-public");
  const all = await publicMarket();
  return symbols.flatMap((sym): PosterRow[] => {
    const a = all.find((x) => x.symbol === sym);
    if (!a || a.change == null) return [];
    const range = a.hi24 && a.lo24 ? `${nf(lang, a.lo24, a.digits > 3 ? 4 : 2)} - ${nf(lang, a.hi24, a.digits > 3 ? 4 : 2)}` : "";
    return [{ label: NAMES[sym]?.[lang] ? `${NAMES[sym][lang]} · ${a.pair}` : a.pair, sub: range ? `24 h: ${range}` : undefined, value: pct(lang, a.change), tone: a.change > 0.05 ? "up" : a.change < -0.05 ? "down" : "flat" }];
  });
}

// ganhador do desafio no texto (só o primeiro nome e o país)
const winnerText = (w: { first: string; country: string }) => [w.first, w.country ? `(${w.country})` : ""].filter(Boolean).join(" ");
async function challengeLine(ctx: Ctx, where: "week" | "challenge") {
  const cfg = (await getSetting("tg_posting")) ?? {};
  if (!cfg.challenge || ctx.role !== "open") return "";
  const { challengeState, challengeWeek, previousWeekKey } = await import("@/lib/tg-challenge");
  const st = await challengeState();
  const w = (where === "week" ? st[challengeWeek(ctx.now).key] : st[previousWeekKey(ctx.now)])?.winner;
  if (!w) return "";
  return where === "week" ? T[ctx.lang].challenge.weekWin(winnerText(w)) : T[ctx.lang].challenge.won(winnerText(w));
}

async function build(kind: PostKind, ctx: Ctx): Promise<Built | null> {
  const { lang } = ctx;
  const L = T[lang];
  const d = dayLabel(lang, ctx.now);
  const { getScoreUnit } = await import("@/lib/signals");
  const unit: ScoreUnit = await getScoreUnit();
  switch (kind) {
    case "morning": {
      const rows = await marketRows(lang, ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "US30", "BTCUSD"]);
      if (rows.length < 3) return null;
      const { listCalendar } = await import("@/lib/calendar");
      const { from, to } = brtDay(ctx.now);
      const news = (await listCalendar(from, to).catch(() => [])).filter((n) => /high/i.test(n.impact)).slice(0, 5);
      const newsTxt = news.length ? `${L.morning.news}\n${news.map((n) => `• ${timeLabel(lang, n.at)} ${n.country} - ${n.title}`).join("\n")}` : L.morning.noNews;
      return {
        poster: { eyebrow: L.morning.eyebrow(d), title: L.morning.title, rows, cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort },
        caption: `${L.morning.cap(d)}\n\n${newsTxt}`,
        buttons: [[mainBtn(ctx)], [{ text: L.room, url: siteLink(ctx, "/signals") }]],
      };
    }
    case "crypto": {
      const rows = await marketRows(lang, ["BTCUSD", "ETHUSD", "SOLUSD", "LTCUSD"]);
      if (rows.length < 2) return null;
      return { poster: { eyebrow: L.crypto.eyebrow(d), title: L.crypto.title, rows, note: L.crypto.note, cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort }, caption: L.crypto.cap, buttons: [[mainBtn(ctx)], [{ text: L.room, url: siteLink(ctx, "/signals") }]] };
    }
    case "live": {
      const since = new Date(ctx.now.getTime() - 24 * 3600_000);
      const sigs = (await db().select().from(schema.signals).where(and(sql`${schema.signals.status} <> 'cancelled'`, or(gte(schema.signals.createdAt, since), gte(schema.signals.closedAt, since)))).orderBy(desc(schema.signals.createdAt)).limit(40)).filter((s) => !isTestSignal(s));
      if (!sigs.length) return { poster: { eyebrow: L.live.eyebrow(d), title: L.live.title, note: L.live.none, cta: L.startShort }, caption: L.live.none, buttons: [[mainBtn(ctx)], [{ text: L.room, url: siteLink(ctx, "/signals") }]] };
      const rows = sigs.slice(0, 5).map((s): PosterRow => {
        const st = statusOf(lang, s.status);
        const res = s.resultPips != null && s.status !== "open" ? fromPips(Number(s.resultPips), s, unit) : null;
        return { label: `${s.symbol} ${L.side[s.side] ?? ""}`, sub: st.text, value: res != null && /^(sl|be|closed|tp\d)$/.test(s.status) && s.closedAt ? fmtScore(res, unit, LOC[lang]) : st.text, tone: res != null && s.closedAt ? (res > 0 ? "up" : res < 0 ? "down" : "flat") : st.tone };
      });
      return { poster: { eyebrow: L.live.eyebrow(d), title: L.live.title, hero: { value: String(sigs.length), label: L.live.hero, tone: "up" }, rows, cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort, risk: L.risk }, caption: L.live.cap(sigs.length), buttons: [[mainBtn(ctx)], [{ text: L.room, url: siteLink(ctx, "/signals") }]] };
    }
    case "result": {
      const { from, to } = brtDay(new Date(ctx.now.getTime() - 60_000));
      const closed = (await db().select().from(schema.signals).where(and(isNotNull(schema.signals.closedAt), gte(schema.signals.closedAt, from), lt(schema.signals.closedAt, to), sql`${schema.signals.status} <> 'cancelled'`))).filter((s) => !isTestSignal(s));
      if (!closed.length) {
        const { signalReport } = await import("@/lib/signals");
        const mon = new Date(from.getTime() - ((new Date(from.getTime() - 3 * 3600_000).getUTCDay() + 6) % 7) * 86_400_000);
        const r = await signalReport(mon);
        const net = fmtScore(r.net, unit, LOC[lang]);
        return { poster: { eyebrow: L.result.eyebrow(d), title: L.result.noneTitle, hero: { value: net, label: L.week.hero, tone: r.net >= 0 ? "up" : "down" }, chips: L.week.chips(r.signals, r.closed, r.closed ? Math.round((r.wins / r.closed) * 100) : 0), cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort, risk: L.risk }, caption: L.result.noneCap(net), buttons: [[mainBtn(ctx)], [{ text: L.results, url: siteLink(ctx, "/signals") }]] };
      }
      const res = closed.map((s) => ({ s, v: fromPips(Number(s.resultPips ?? 0), s, unit) })).sort((a, b) => b.v - a.v);
      const net = res.reduce((t, x) => t + x.v, 0);
      const won = res.filter((x) => x.v > 0).length;
      const lost = res.filter((x) => x.v < 0).length;
      const wr = Math.round((won / res.length) * 100);
      const shown = res.length > 4 ? [...res.slice(0, 3), ...res.slice(-1)] : res; // os 3 melhores e o pior (a perda aparece)
      return {
        poster: { eyebrow: L.result.eyebrow(d), title: L.result.title, hero: { value: fmtScore(net, unit, LOC[lang]), label: L.result.hero, tone: net >= 0 ? "up" : "down" }, rows: shown.map(({ s, v }) => ({ label: `${s.symbol} ${L.side[s.side] ?? ""}`, sub: statusOf(lang, s.status).text, value: fmtScore(v, unit, LOC[lang]), tone: v > 0 ? "up" : v < 0 ? "down" : "flat" })), chips: L.result.chips(res.length, wr), cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort, risk: L.risk },
        caption: L.result.cap(fmtScore(net, unit, LOC[lang]), res.length, won, lost),
        buttons: [[mainBtn(ctx)], [{ text: L.results, url: siteLink(ctx, "/signals") }]],
      };
    }
    case "academy": {
      const { lessons } = await import("@/lib/academy");
      const all = lessons();
      if (!all.length) return null;
      const l = all[Math.floor(ctx.now.getTime() / 86_400_000) % all.length];
      const how = l.how[lang].length > 200 ? `${l.how[lang].slice(0, 197).replace(/\s+\S*$/, "")}...` : l.how[lang];
      return { poster: { eyebrow: L.academy.eyebrow, title: l.name[lang], note: how, chips: l.assets.slice(0, 5), cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort }, caption: `${L.academy.cap(l.name[lang])}\n\n⚠️ ${l.weak[lang]}`, buttons: [[{ text: L.lesson, url: siteLink(ctx, `/academy/${l.slug}`) }], [mainBtn(ctx)]] };
    }
    case "ranking": {
      const { strategyScoreboard } = await import("@/lib/strategy-scoreboard");
      const seen = new Set<string>();
      const top = (await strategyScoreboard({ days: 7 }).catch(() => []))
        .filter((s) => s.closed >= 3 && s.realNet > 0)
        .sort((a, b) => b.wrReal - a.wrReal || b.realNet - a.realNet)
        .filter((s) => (seen.has(s.name) ? false : (seen.add(s.name), true)))
        .slice(0, 5);
      return { poster: { eyebrow: L.ranking.eyebrow(d), title: L.ranking.title, rows: top.map((s, i) => ({ label: `${i + 1}. ${s.name}`, sub: L.ranking.sub(s.closed + s.openLosing), value: `${Math.round(s.wrReal)}%`, tone: "up" })), note: top.length ? undefined : L.ranking.none, cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort, risk: L.risk }, caption: L.ranking.cap, buttons: [[mainBtn(ctx)], [{ text: L.results, url: siteLink(ctx, "/results") }]] };
    }
    case "week": {
      const { digestData } = await import("@/lib/weekly-digest");
      const w = await digestData(new Date(ctx.now.getTime() + 3600_000));
      const net = fmtScore(w.room.net, unit, LOC[lang]);
      return {
        poster: { eyebrow: L.week.eyebrow(d), title: L.week.title, hero: { value: net, label: L.week.hero, tone: w.room.net >= 0 ? "up" : "down" }, rows: w.best.map((b) => ({ label: `${b.symbol} ${L.side[b.side] ?? ""}`, sub: statusOf(lang, b.status).text, value: fmtScore(b.result, unit, LOC[lang]), tone: "up" })), chips: L.week.chips(w.room.signals, w.room.closed, w.room.wr), cta: ctx.role === "clients" ? "app.aixtradex.com" : L.startShort, risk: L.risk },
        caption: L.week.cap(net) + (await challengeLine(ctx, "week")),
        buttons: [[mainBtn(ctx)], [{ text: L.results, url: siteLink(ctx, "/signals") }]],
      };
    }
    case "challenge": {
      const C = L.challenge;
      const { challengeState, previousWeekKey } = await import("@/lib/tg-challenge");
      const last = (await challengeState())[previousWeekKey(ctx.now)]?.winner;
      return {
        poster: { eyebrow: C.eyebrow, title: C.title, note: C.note, chips: [...C.chips], rows: last ? [{ label: C.last, sub: winnerText(last), value: C.prize, tone: "gold" }] : undefined, cta: L.startShort },
        caption: C.cap + (await challengeLine(ctx, "challenge")),
        buttons: [[mainBtn(ctx)]],
      };
    }
    case "tip": {
      const t = TIPS[Math.floor(ctx.now.getTime() / 86_400_000) % TIPS.length];
      return { poster: { eyebrow: L.tip.eyebrow, title: t.title[lang], note: t.text[lang], cta: "app.aixtradex.com" }, caption: `💡 ${t.title[lang]}\n\n${t.text[lang]}`, buttons: [[{ text: L.panel, url: siteLink(ctx, t.url) }]] };
    }
    case "start":
      return { poster: { eyebrow: L.pin.eyebrow, title: L.pin.title, note: L.pin.note, chips: ["PULSE RS", "Ai X Signals", "Ai X Cloud", "Ai X Academy"], cta: L.startShort }, caption: L.pin.cap, buttons: [[{ text: L.start, url: botLink(ctx, "pin") }], [{ text: L.results, url: siteLink(ctx, "/results") }, { text: L.room, url: siteLink(ctx, "/signals") }]] };
    case "poll":
      return { poster: null, caption: "", buttons: [], poll: { question: L.poll.q, options: [...L.poll.o] } };
    case "target":
      return null; // montado em runTargets (precisa do sinal)
  }
}

// ---------------------------------------------------------------- envio
async function tgForm(token: string, method: string, fd: FormData) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", body: fd, signal: AbortSignal.timeout(30_000), cache: "no-store" });
    return (await r.json()) as { ok: boolean; description?: string; result?: { message_id?: number } };
  } catch (e) {
    return { ok: false, description: e instanceof Error ? e.message : String(e) };
  }
}
export async function sendBuilt(token: string, chatId: string, b: Built, thread?: number | null) {
  const { tg } = await import("@/lib/inbox");
  if (b.poll) return tg<{ message_id: number }>(token, "sendPoll", { chat_id: chatId, question: b.poll.question, options: b.poll.options.map((text) => ({ text })), is_anonymous: true, ...(thread ? { message_thread_id: thread } : {}) });
  const markup = JSON.stringify({ inline_keyboard: b.buttons });
  if (!b.poster) return tg<{ message_id: number }>(token, "sendMessage", { chat_id: chatId, text: b.caption, reply_markup: { inline_keyboard: b.buttons }, disable_web_page_preview: true, ...(thread ? { message_thread_id: thread } : {}) });
  const png = await renderPoster(b.poster);
  const fd = new FormData();
  fd.append("chat_id", chatId);
  fd.append("caption", b.caption.slice(0, 1024));
  fd.append("reply_markup", markup);
  if (thread) fd.append("message_thread_id", String(thread));
  fd.append("photo", new Blob([new Uint8Array(png)], { type: "image/png" }), "aixtradex.png");
  return tgForm(token, "sendPhoto", fd);
}

type Group = typeof schema.tgGroups.$inferSelect;
// publica um post num grupo: marca (chave única) -> monta -> envia -> guarda o resultado
export async function publishPost(g: Group, kind: PostKind, key: string, opts: { pin?: boolean; now?: Date } = {}) {
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return { ok: false as const, error: "bot desligado" };
  const lang = (["pt", "en", "es"].includes(g.lang) ? g.lang : "pt") as Lang;
  const [row] = await db().insert(schema.tgPosts).values({ key, chatId: g.chatId, kind, lang }).onConflictDoNothing().returning();
  if (!row) return { ok: false as const, error: "já publicado" };
  try {
    const built = await build(kind, { lang, role: (g.role as Role) ?? "open", postId: row.id, now: opts.now ?? new Date() });
    const b = built ? withLangs(built, lang, row.id) : null;
    if (!b) {
      await db().update(schema.tgPosts).set({ status: "skipped", error: "sem dados" }).where(eq(schema.tgPosts.id, row.id));
      return { ok: false as const, error: "sem dados pra esse post agora" };
    }
    const r = await sendBuilt(token, g.chatId, b, g.settings?.thread ?? null);
    const mid = (r.result as { message_id?: number } | undefined)?.message_id ?? null;
    await db().update(schema.tgPosts).set({ status: r.ok ? "sent" : "failed", error: r.ok ? null : (r.description ?? "erro").slice(0, 300), messageId: mid, caption: (b.poll?.question ?? b.caption).slice(0, 1000) }).where(eq(schema.tgPosts.id, row.id));
    if (r.ok && opts.pin && mid) {
      const { tg } = await import("@/lib/inbox");
      await tg(token, "pinChatMessage", { chat_id: g.chatId, message_id: mid, disable_notification: true });
    }
    return r.ok ? { ok: true as const, id: row.id } : { ok: false as const, error: r.description ?? "erro" };
  } catch (e) {
    await db().update(schema.tgPosts).set({ status: "failed", error: String(e).slice(0, 300) }).where(eq(schema.tgPosts.id, row.id));
    return { ok: false as const, error: String(e) };
  }
}

// pré-visualização (admin): monta sem gravar nada; o PNG sai pra tela ou pro Telegram do próprio admin
export async function previewPost(kind: PostKind, lang: Lang, role: Role) {
  if (kind === "target") {
    const [s] = await db().select().from(schema.signals).where(isNotNull(schema.signals.tp2At)).orderBy(desc(schema.signals.tp2At)).limit(1);
    return s ? withLangs(await targetBuilt(s, { lang, role, postId: 0, now: new Date() }), lang, 0) : null;
  }
  const b = await build(kind, { lang, role, postId: 0, now: new Date() });
  return b ? withLangs(b, lang, 0) : null;
}

// o post do grupo no idioma de quem tocou no botão, no privado (os números são os do momento do post)
export async function sendPostTranslated(token: string, chat: number, postId: number, lang: Lang) {
  const [row] = await db().select().from(schema.tgPosts).where(eq(schema.tgPosts.id, postId));
  if (!row || row.kind === "poll") return false;
  const [g] = await db().select().from(schema.tgGroups).where(eq(schema.tgGroups.chatId, row.chatId));
  const ctx: Ctx = { lang, role: (g?.role as Role) ?? "open", postId: row.id, now: row.createdAt };
  let b: Built | null = null;
  if (row.kind === "target") {
    const sid = Number(row.key.split(":").pop());
    const [s] = sid ? await db().select().from(schema.signals).where(eq(schema.signals.id, sid)) : [];
    b = s ? await targetBuilt(s, ctx) : null;
  } else b = await build(row.kind as PostKind, ctx);
  if (!b) return false;
  // no privado o botão que abriria o bot vira "criar conta grátis aqui" (cadastro dentro do bot)
  const { TG_SIGNUP_TEXT } = await import("@/lib/tg-bot");
  const buttons = b.buttons.map((r) => r.map((x): Btn => ("url" in x && x.url.startsWith(`https://t.me/${BOT}`) ? { text: TG_SIGNUP_TEXT[lang].start, callback_data: "signup" } : x)));
  const r = await sendBuilt(token, String(chat), { ...b, buttons });
  return r.ok;
}

// ---------------------------------------------------------------- alvo batido (na hora)
type Sig = typeof schema.signals.$inferSelect;
async function targetBuilt(s: Sig, ctx: Ctx): Promise<Built> {
  const L = T[ctx.lang];
  const { getScoreUnit } = await import("@/lib/signals");
  const unit = await getScoreUnit();
  const n = tpReached(s);
  const tpPrice = Number((s as Record<string, unknown>)[`tp${n}`] ?? 0);
  const pips = s.pip ? Math.abs(tpPrice - Number(s.entry)) / Number(s.pip) : 0;
  const v = fmtScore(fromPips(pips, s, unit), unit, LOC[ctx.lang]);
  const side = L.side[s.side] ?? "";
  return {
    poster: { eyebrow: L.target.eyebrow, title: L.target.title(s.symbol, side), hero: { value: v, label: L.target.hero, tone: "up" }, chips: [1, 2, 3, 4, 5].filter((i) => i <= n).map((i) => `TP${i}`), cta: L.startShort, risk: L.risk },
    caption: L.target.cap(s.symbol, side, n, v),
    buttons: [[mainBtn(ctx)], [{ text: L.room, url: siteLink(ctx, "/signals") }]],
  };
}

async function runTargets(groups: Group[], max: number, now: Date) {
  const brt = new Date(now.getTime() - 3 * 3600_000);
  const h = brt.getUTCHours();
  if (h < 7 || h >= 23) return; // nunca de madrugada
  const since = new Date(now.getTime() - 20 * 60_000);
  const hits = (await db().select().from(schema.signals).where(or(gte(schema.signals.tp2At, since), gte(schema.signals.tp3At, since), gte(schema.signals.tp4At, since), gte(schema.signals.tp5At, since)))).filter((s) => !isTestSignal(s) && tpReached(s) >= 2);
  if (!hits.length) return;
  const { from } = brtDay(now);
  const { botToken } = await import("@/lib/inbox");
  const token = await botToken();
  if (!token) return;
  for (const g of groups.filter((x) => x.role === "open")) {
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.tgPosts).where(and(eq(schema.tgPosts.chatId, g.chatId), eq(schema.tgPosts.kind, "target"), gte(schema.tgPosts.createdAt, from), eq(schema.tgPosts.status, "sent")));
    let left = max - n;
    for (const s of hits) {
      if (left <= 0) break;
      const lang = (["pt", "en", "es"].includes(g.lang) ? g.lang : "pt") as Lang;
      const [row] = await db().insert(schema.tgPosts).values({ key: `tp:${g.chatId}:${s.id}`, chatId: g.chatId, kind: "target", lang }).onConflictDoNothing().returning();
      if (!row) continue;
      const b = withLangs(await targetBuilt(s, { lang, role: "open", postId: row.id, now }), lang, row.id);
      const r = await sendBuilt(token, g.chatId, b, g.settings?.thread ?? null);
      await db().update(schema.tgPosts).set({ status: r.ok ? "sent" : "failed", error: r.ok ? null : (r.description ?? "erro").slice(0, 300), messageId: (r.result as { message_id?: number } | undefined)?.message_id ?? null, caption: b.caption.slice(0, 1000) }).where(eq(schema.tgPosts.id, row.id));
      if (r.ok) left--;
    }
  }
}

// o que sai em cada horário (dia da semana de Brasília: 0 = domingo)
export function kindFor(role: Role, slot: "s08" | "s14" | "s21", dow: number, challenge = false): PostKind {
  const weekend = dow === 0 || dow === 6;
  if (slot === "s08") return weekend ? "crypto" : "morning";
  // segunda 14h no grupo aberto: desafio da semana (quando ligado)
  if (slot === "s14") return role === "clients" ? "tip" : weekend ? "academy" : dow === 1 && challenge ? "challenge" : "live";
  return dow === 6 ? "ranking" : dow === 0 ? "week" : "result";
}
const SLOT_HOUR = { s08: 8, s14: 14, s21: 21 } as const;

// rotina de cada minuto
export async function runTgPosts(now = new Date()) {
  const cfg = (await getSetting("tg_posting")) ?? {};
  if (!cfg.enabled) return;
  // domingo 21h: sorteio do desafio ANTES do resumo da semana (o resumo cita o ganhador)
  if (cfg.challenge) {
    const { runChallengeDraw } = await import("@/lib/tg-challenge");
    await runChallengeDraw(now).catch((e) => console.error("tg challenge", e));
  }
  const groups = (await db().select().from(schema.tgGroups).where(and(inArray(schema.tgGroups.role, ["open", "clients"]), eq(schema.tgGroups.botStatus, "administrator")))).filter((g) => g.settings?.posts !== false);
  if (!groups.length) return;
  const brt = new Date(now.getTime() - 3 * 3600_000);
  const h = brt.getUTCHours();
  const m = brt.getUTCMinutes();
  const dow = brt.getUTCDay();
  const date = brt.toISOString().slice(0, 10);
  if (m < 40) {
    for (const g of groups) {
      for (const slot of ["s08", "s14", "s21"] as const) {
        if (SLOT_HOUR[slot] !== h || cfg.slots?.[slot] === false) continue;
        await publishPost(g, kindFor(g.role as Role, slot, dow, cfg.challenge === true), `${slot}:${date}:${g.chatId}`, { now });
      }
      if (cfg.slots?.poll !== false && h === 11 && (dow === 1 || dow === 4) && g.role === "open" && g.settings?.polls !== false) await publishPost(g, "poll", `poll:${date}:${g.chatId}`, { now });
    }
  }
  if (cfg.targets !== false) await runTargets(groups, cfg.targetsMax ?? 2, now);
}
