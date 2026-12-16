// ROADMAP PÚBLICO (2026-12-05, pedido do Alesson): o que já foi entregue, o que está em construção e o que vem.
// Motivo: quem paga mensalidade precisa ver que o projeto não para. REGRA: entregou algo novo = muda o status aqui
// (e a data em UPDATED). Sem datas prometidas: "próximo" e "em estudo" são ordem de prioridade, não prazo.

type L = { pt: string; en: string; es: string };
export type RoadmapStatus = "done" | "building" | "next" | "study";
export type RoadmapItem = { icon: string; title: L; body: L; status: RoadmapStatus; when?: L };

export const ROADMAP_UPDATED = "2026-12-15";

export const ROADMAP: RoadmapItem[] = [
  // ===== ENTREGUE =====
  {
    icon: "🌐",
    status: "done",
    when: { pt: "nov/2026", en: "Nov 2026", es: "nov/2026" },
    title: { pt: "Portal novo e licença online", en: "New portal and online license", es: "Portal nuevo y licencia online" },
    body: {
      pt: "Login por código no email, painel no celular, licença conferida online pelo robô e pagamento automático em USDT/USDC.",
      en: "Email code login, mobile dashboard, license checked online by the robot and automatic USDT/USDC payment.",
      es: "Login por código en el email, panel en el celular, licencia verificada online por el robot y pago automático en USDT/USDC.",
    },
  },
  {
    icon: "🤖",
    status: "done",
    when: { pt: "nov-dez/2026", en: "Nov-Dec 2026", es: "nov-dic/2026" },
    title: { pt: "Robô Ai X PULSE RS v7.9", en: "Ai X PULSE RS robot v7.9", es: "Robot Ai X PULSE RS v7.9" },
    body: {
      pt: "Até 10 estratégias na mesma conta conforme o plano (até 20 com adicionais), stop real na corretora, meta e limite de perda por par, por estratégia e da conta inteira, e painel novo no gráfico.",
      en: "Up to 10 strategies on one account depending on the plan (up to 20 with add-ons), real broker stop, goal and loss limit per pair, per strategy and for the whole account, and a new on-chart panel.",
      es: "Hasta 10 estrategias en la misma cuenta según el plan (hasta 20 con adicionales), stop real en el bróker, meta y límite de pérdida por par, por estrategia y de toda la cuenta, y panel nuevo en el gráfico.",
    },
  },
  {
    icon: "🧩",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Ai X Estratégias", en: "Ai X Strategies", es: "Ai X Estrategias" },
    body: {
      pt: "40 estratégias aprovadas no laboratório (2024 a 2026, com custo de corretora), em 18 ativos. Aplica com 1 toque, cada uma com a configuração aprovada de cada ativo, e vê o resultado ao vivo.",
      en: "40 lab-approved strategies (2024 to 2026, with broker costs) across 18 assets. Apply in 1 tap, each with the approved settings for every asset, and see live results.",
      es: "40 estrategias aprobadas en el laboratorio (2024 a 2026, con costo de bróker) en 18 activos. Se aplica con 1 toque, cada una con la configuración aprobada de cada activo, y se ve el resultado en vivo.",
    },
  },
  {
    icon: "📡",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Ai X Signals e Ai X Connector", en: "Ai X Signals and Ai X Connector", es: "Ai X Signals y Ai X Connector" },
    body: {
      pt: "Sala de sinais com placar aberto (ganhos e stops) e até 5 alvos. O Connector executa no seu MT4: uma ordem por sinal, parciais em cada alvo e stop em escada.",
      en: "Signal room with an open scoreboard (wins and stops) and up to 5 targets. The Connector executes in your MT4: one order per signal, partials at each target and a ladder stop.",
      es: "Sala de señales con marcador abierto (ganancias y stops) y hasta 5 objetivos. El Connector ejecuta en tu MT4: una orden por señal, parciales en cada objetivo y stop en escalera.",
    },
  },
  {
    icon: "📊",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Mesa Pro, Sala de Operações e Ranking", en: "Pro Desk, Trading Room and Ranking", es: "Mesa Pro, Sala de Operaciones y Ranking" },
    body: {
      pt: "Gráfico com os níveis da IA, calculadoras com o seu saldo, calendário, notícias, alertas de preço no celular, trader sênior (IA) comentando cada operação e o ranking das melhores configurações.",
      en: "Chart with AI levels, calculators with your balance, calendar, news, price alerts on your phone, a senior trader (AI) commenting each trade and the ranking of the best settings.",
      es: "Gráfico con los niveles de la IA, calculadoras con tu saldo, calendario, noticias, alertas de precio en el celular, trader sénior (IA) comentando cada operación y el ranking de las mejores configuraciones.",
    },
  },
  {
    icon: "🎯",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Situação da conta e meta do dia", en: "Account status and daily goal", es: "Situación de la cuenta y meta del día" },
    body: {
      pt: "No painel, uma bolinha verde em tudo que está funcionando (robô, estratégias, sinais, notícias) e a meta do dia da conta de 1% a 10%: bateu, robô e sinais fecham e a conta descansa até amanhã.",
      en: "In the dashboard, a green dot on everything that's working (robot, strategies, signals, news) and an account daily goal from 1% to 10%: hit it, robot and signals close and the account rests until tomorrow.",
      es: "En el panel, un punto verde en todo lo que funciona (robot, estrategias, señales, noticias) y la meta del día de la cuenta de 1% a 10%: al llegar, robot y señales cierran y la cuenta descansa hasta mañana.",
    },
  },
  // ===== EM CONSTRUÇÃO =====
  {
    icon: "📰",
    status: "building",
    title: { pt: "Estratégia de Notícias nova", en: "New News Strategy", es: "Nueva Estrategia de Noticias" },
    body: {
      pt: "Contra o exagero: depois de uma notícia forte dos EUA, espera o primeiro pico e entra contra o exagero, com stop e alvo curtos. Aprovada no laboratório com ticks reais e rodando nas contas demo antes de ir pra todos.",
      en: "Against the overreaction: after a high-impact US news release, it waits for the first spike and trades against the overreaction, with a short stop and target. Approved in the lab with real ticks and running on demo accounts before it goes to everyone.",
      es: "Contra la exageración: después de una noticia fuerte de EE. UU., espera el primer pico y entra contra la exageración, con stop y objetivo cortos. Aprobada en el laboratorio con ticks reales y operando en las cuentas demo antes de ir para todos.",
    },
  },
  {
    icon: "📘",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Ai X Book - resultados verificados", en: "Ai X Book - verified results", es: "Ai X Book - resultados verificados" },
    body: {
      pt: "Página pública de resultados no estilo Myfxbook, alimentada direto pelo robô: curva do saldo, rebaixamento, acerto, meses e cada operação.",
      en: "Public results page in the style of Myfxbook, fed directly by the robot: balance curve, drawdown, win rate, months and every trade.",
      es: "Página pública de resultados al estilo Myfxbook, alimentada directo por el robot: curva del saldo, drawdown, acierto, meses y cada operación.",
    },
  },
  {
    icon: "🧪",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Laboratório de estratégias", en: "Strategy lab", es: "Laboratorio de estrategias" },
    body: {
      pt: "Cada estratégia passa por 3 anos de dados (2024 a 2026) com custo, ativo por ativo, por uma prova em dados que ela não viu e pelo testador do MT4 antes de ir pras contas demo. Só entra a configuração que fechou os 3 anos no positivo.",
      en: "Each strategy goes through 3 years of data (2024 to 2026) with costs, asset by asset, an out-of-sample test and the MT4 strategy tester before it reaches demo accounts. Only settings that closed all 3 years positive make it in.",
      es: "Cada estrategia pasa por 3 años de datos (2024 a 2026) con costo, activo por activo, una prueba en datos que no vio y el probador de MT4 antes de ir a las cuentas demo. Solo entra la configuración que cerró los 3 años en positivo.",
    },
  },
  {
    icon: "🎯",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Price Action e histórico das operações", en: "Price Action and trade history", es: "Price Action e historial de operaciones" },
    body: {
      pt: "Arme a sua própria ordem pelo painel (entrada, stop e alvos) e o robô executa. E o histórico mostra de onde veio cada operação: estratégia, Notícias, Price Action ou sinal.",
      en: "Set up your own order from the dashboard (entry, stop and targets) and the robot executes it. And the history shows where each trade came from: strategy, News, Price Action or signal.",
      es: "Arma tu propia orden desde el panel (entrada, stop y objetivos) y el robot la ejecuta. Y el historial muestra de dónde vino cada operación: estrategia, Noticias, Price Action o señal.",
    },
  },
  {
    icon: "🌍",
    status: "building",
    title: { pt: "Mais mercados no Ai X Signals", en: "More markets in Ai X Signals", es: "Más mercados en Ai X Signals" },
    body: {
      pt: "A sala só publica métodos aprovados no teste: hoje, a Tartaruga nas moedas e o ouro na máxima/mínima de ontem. Ichimoku no Bitcoin, médias no petróleo e Bollinger no Nasdaq passaram no laboratório e no testador do MT4 e agora rodam nas nossas contas demo antes de entrar.",
      en: "The room only publishes methods that passed testing: today, the Turtle on currencies and gold at yesterday's high/low. Ichimoku on Bitcoin, moving averages on oil and Bollinger on the Nasdaq passed the lab and the MT4 tester and now run on our demo accounts before going in.",
      es: "La sala solo publica métodos aprobados en la prueba: hoy, la Tortuga en las divisas y el oro en el máximo/mínimo de ayer. Ichimoku en Bitcoin, medias en el petróleo y Bollinger en el Nasdaq pasaron el laboratorio y el probador de MT4 y ahora corren en nuestras cuentas demo antes de entrar.",
    },
  },
  // ===== PRÓXIMOS =====
  {
    icon: "🚀",
    status: "next",
    title: { pt: "Ai X PULSE RS v8 VIP", en: "Ai X PULSE RS v8 VIP", es: "Ai X PULSE RS v8 VIP" },
    body: {
      pt: "A versão principal, fechada quando as estratégias estiverem maduras - e já com a versão pro MetaTrader 5. Quem tem licença ativa recebe a atualização.",
      en: "The main release, closed once the strategies are mature - and already with the MetaTrader 5 version. Active license holders get the update.",
      es: "La versión principal, cerrada cuando las estrategias estén maduras - y ya con la versión para MetaTrader 5. Quien tiene licencia activa recibe la actualización.",
    },
  },
  {
    icon: "🤝",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Programa de indicação", en: "Referral program", es: "Programa de referidos" },
    body: {
      pt: "Link próprio no painel: comissão em cada licença paga (na Vitalícia uma vez e na Mensal todo mês), em até 3 níveis, saque em USDT.",
      en: "Your own link in the dashboard: commission on every paid license (once on Lifetime, every month on Monthly), up to 3 levels, paid out in USDT.",
      es: "Enlace propio en el panel: comisión en cada licencia pagada (una vez en la Vitalicia y cada mes en la Mensual), hasta 3 niveles, retiro en USDT.",
    },
  },
  {
    icon: "🛠️",
    status: "next",
    title: { pt: "Ai X Construtor", en: "Ai X Builder", es: "Ai X Constructor" },
    body: {
      pt: "Monte a sua estratégia (entrada, filtros e saída) ou envie o seu robô, e rode no sistema com as proteções e o painel da Ai X.",
      en: "Build your own strategy (entry, filters and exit) or send your robot, and run it with Ai X protections and dashboard.",
      es: "Arma tu estrategia (entrada, filtros y salida) o envía tu robot, y córrelo en el sistema con las protecciones y el panel de Ai X.",
    },
  },
  {
    icon: "🧠",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Central de Notícias com IA", en: "AI News Center", es: "Central de Noticias con IA" },
    body: {
      pt: "A IA lê o calendário, as notícias e o cenário, mostra os pares afetados e sugere a ordem - e o robô executa se você quiser.",
      en: "The AI reads the calendar, the news and the context, shows the affected pairs and suggests the trade - and the robot executes it if you want.",
      es: "La IA lee el calendario, las noticias y el escenario, muestra los pares afectados y sugiere la orden - y el robot la ejecuta si quieres.",
    },
  },
  {
    icon: "🎁",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Plano grátis e planos novos", en: "Free plan and new plans", es: "Plan gratis y planes nuevos" },
    body: {
      pt: "Comece grátis numa conta demo, sem cartão e sem prazo. Quando quiser, sobe pro Start, Pro, VIP ou Vitalícia pelo painel, com estratégias e contas extras como adicionais.",
      en: "Start free on a demo account, with no card and no end date. Whenever you want, move up to Start, Pro, VIP or Lifetime from the dashboard, with extra strategies and accounts as add-ons.",
      es: "Empieza gratis en una cuenta demo, sin tarjeta y sin plazo. Cuando quieras, sube a Start, Pro, VIP o Vitalicia desde el panel, con estrategias y cuentas extra como adicionales.",
    },
  },
  {
    icon: "🎓",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Ai X Academy, Ai X News e Ai X Markets", en: "Ai X Academy, Ai X News and Ai X Markets", es: "Ai X Academy, Ai X News y Ai X Markets" },
    body: {
      pt: "Uma aula por estratégia aprovada, as notícias que mexem com o mercado com o calendário econômico, e as cotações de Forex e cripto com o que é cada mercado - abertas pra qualquer pessoa.",
      en: "A lesson for each approved strategy, the news that moves the market with the economic calendar, and Forex and crypto quotes with what each market is - open to everyone.",
      es: "Una clase por cada estrategia aprobada, las noticias que mueven el mercado con el calendario económico, y las cotizaciones de Forex y cripto con qué es cada mercado - abiertas para cualquier persona.",
    },
  },
  // ===== EM ESTUDO =====
  {
    icon: "🖥️",
    status: "next",
    title: { pt: "Versão MT5", en: "MT5 version", es: "Versión MT5" },
    body: {
      pt: "Robô e Connector também no MetaTrader 5, lançados junto com a v8. O testador do MT5, com ticks reais, vira a prova final de cada estratégia.",
      en: "Robot and Connector on MetaTrader 5 too, launched together with v8. The MT5 tester, with real ticks, becomes the final proof of every strategy.",
      es: "Robot y Connector también en MetaTrader 5, lanzados junto con la v8. El probador de MT5, con ticks reales, pasa a ser la prueba final de cada estrategia.",
    },
  },
  {
    icon: "📈",
    status: "study",
    title: { pt: "Mesa que aprende", en: "Learning desk", es: "Mesa que aprende" },
    body: {
      pt: "As confluências de cada entrada ganham peso pelo resultado real das operações - só liga o que provar no histórico.",
      en: "Each entry's confluences get weighted by real trade results - only what proves itself in the history gets turned on.",
      es: "Las confluencias de cada entrada ganan peso por el resultado real de las operaciones - solo se enciende lo que se prueba en el historial.",
    },
  },
  {
    icon: "🏆",
    status: "study",
    title: { pt: "Modo mesa proprietária", en: "Prop firm mode", es: "Modo prop firm (mesa propietaria)" },
    body: {
      pt: "Limites prontos pras regras das mesas proprietárias (perda diária e queda total).",
      en: "Ready-made limits for prop firm rules (daily loss and max drawdown).",
      es: "Límites listos para las reglas de las prop firms (pérdida diaria y caída total).",
    },
  },
];

export const roadmapText = (l: L, locale: string) => (locale === "pt" || locale === "es" || locale === "en" ? l[locale] : l.en);

// A HISTÓRIA ATÉ AQUI (2026-12-05, pedido do Alesson: o Roadmap começa na história dele e vai até os planos futuros).
// Datas dadas pelo Alesson em 05/12.
export type StoryItem = { year: string; icon: string; title: L; body: L };
export const ROADMAP_STORY: StoryItem[] = [
  {
    year: "2012",
    icon: "💻",
    title: { pt: "Desenvolvedor web", en: "Web developer", es: "Desarrollador web" },
    body: {
      pt: "Aprendi programação sozinho e passei a criar sites, lojas virtuais e sistemas de afiliados.",
      en: "Taught myself to code and started building websites, online stores and affiliate systems.",
      es: "Aprendí a programar solo y empecé a crear sitios, tiendas virtuales y sistemas de afiliados.",
    },
  },
  {
    year: "2015",
    icon: "📉",
    title: { pt: "Mercado de opções binárias", en: "Binary options market", es: "Mercado de opciones binarias" },
    body: {
      pt: "Perdi no começo e fui estudar a fundo: probabilidade, topo e fundo, tendência e pullback.",
      en: "Lost money at first, then studied it deeply: probability, tops and bottoms, trend and pullback.",
      es: "Perdí al principio y fui a estudiar a fondo: probabilidad, techos y suelos, tendencia y pullback.",
    },
  },
  {
    year: "2016",
    icon: "🌐",
    title: { pt: "Mercado forex", en: "Forex market", es: "Mercado forex" },
    body: {
      pt: "Cheguei ao forex e voltei a estudar do zero: padrão de mercado e gestão de risco.",
      en: "Moved to forex and started over: market structure and risk management.",
      es: "Llegué al forex y volví a estudiar desde cero: patrones de mercado y gestión de riesgo.",
    },
  },
  {
    year: "2019",
    icon: "🏆",
    title: { pt: "Top 1 do Brasil e Top 5 do mundo", en: "Top 1 in Brazil and Top 5 worldwide", es: "Top 1 de Brasil y Top 5 del mundo" },
    body: {
      pt: "No ranking de traders de opções binárias da IQ Option.",
      en: "In IQ Option's binary options trader ranking.",
      es: "En el ranking de traders de opciones binarias de IQ Option.",
    },
  },
  {
    year: "2022",
    icon: "⚙️",
    title: { pt: "Estratégias automáticas em MQL4", en: "Automated strategies in MQL4", es: "Estrategias automáticas en MQL4" },
    body: {
      pt: "Depois de cair em promessa de robô milagroso, comecei a programar os meus próprios robôs no MetaTrader 4.",
      en: "After falling for miracle-robot promises, I started coding my own robots in MetaTrader 4.",
      es: "Después de caer en promesas de robots milagrosos, empecé a programar mis propios robots en MetaTrader 4.",
    },
  },
  {
    year: "2023",
    icon: "🚀",
    title: { pt: "Nasce o projeto Ai X TradeX", en: "The Ai X TradeX project is born", es: "Nace el proyecto Ai X TradeX" },
    body: {
      pt: "Primeiros robôs Ai X, o grupo no Telegram e clientes em vários países, com resultado mostrado como ele é.",
      en: "The first Ai X robots, the Telegram group and clients in many countries, with results shown as they are.",
      es: "Los primeros robots Ai X, el grupo de Telegram y clientes en varios países, con el resultado mostrado tal como es.",
    },
  },
];
