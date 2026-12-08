// ROADMAP PÚBLICO (2026-12-05, pedido do Alesson): o que já foi entregue, o que está em construção e o que vem.
// Motivo: quem paga mensalidade precisa ver que o projeto não para. REGRA: entregou algo novo = muda o status aqui
// (e a data em UPDATED). Sem datas prometidas: "próximo" e "em estudo" são ordem de prioridade, não prazo.

type L = { pt: string; en: string; es: string };
export type RoadmapStatus = "done" | "building" | "next" | "study";
export type RoadmapItem = { icon: string; title: L; body: L; status: RoadmapStatus; when?: L };

export const ROADMAP_UPDATED = "2026-12-05";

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
      pt: "Até 3 estratégias na mesma conta, 9 motores de entrada, stop real na corretora, limite do dia, disjuntor por par e painel novo no gráfico.",
      en: "Up to 3 strategies on one account, 9 entry engines, real broker stop, daily limit, per-pair circuit breaker and a new on-chart panel.",
      es: "Hasta 3 estrategias en la misma cuenta, 9 motores de entrada, stop real en el bróker, límite del día, disyuntor por par y panel nuevo en el gráfico.",
    },
  },
  {
    icon: "🧩",
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Ai X Estratégias", en: "Ai X Strategies", es: "Ai X Estrategias" },
    body: {
      pt: "Banco de estratégias prontas: Fimathe, aberturas de Londres e Nova York, ciclos, Tartaruga, médias, Bollinger e mais. Aplica com 1 toque e vê o resultado ao vivo.",
      en: "Library of ready strategies: Fimathe, London and New York opens, cycles, Turtle, moving averages, Bollinger and more. Apply in 1 tap and see live results.",
      es: "Banco de estrategias listas: Fimathe, aperturas de Londres y Nueva York, ciclos, Tortuga, medias, Bollinger y más. Se aplica con 1 toque y se ve el resultado en vivo.",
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
    status: "done",
    when: { pt: "dez/2026", en: "Dec 2026", es: "dic/2026" },
    title: { pt: "Estratégia de Notícias pelo site", en: "News Strategy from the site", es: "Estrategia de Noticias desde el sitio" },
    body: {
      pt: "Opera as notícias fortes com duas ordens que se cancelam. Você liga, ajusta e remove pelo painel, e cada notícia fica num diário: armou, abriu ou cancelou.",
      en: "Trades strong news with two orders that cancel each other. You turn it on, adjust and remove it from the dashboard, and every event goes into a log: armed, opened or cancelled.",
      es: "Opera las noticias fuertes con dos órdenes que se cancelan. La enciendes, ajustas y quitas desde el panel, y cada noticia queda en un diario: armó, abrió o canceló.",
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
    icon: "🌍",
    status: "building",
    title: { pt: "Mais mercados no Ai X Signals", en: "More markets in Ai X Signals", es: "Más mercados en Ai X Signals" },
    body: {
      pt: "Moedas e o método de varredura de liquidez seguem em teste com placar aberto. Só entram no Connector quando provarem resultado.",
      en: "Currencies and the liquidity sweep method stay in testing with an open scoreboard. They only go into the Connector once they prove results.",
      es: "Divisas y el método de barrido de liquidez siguen en prueba con marcador abierto. Solo entran al Connector cuando demuestren resultado.",
    },
  },
  // ===== PRÓXIMOS =====
  {
    icon: "🚀",
    status: "next",
    title: { pt: "Ai X PULSE RS v8 VIP", en: "Ai X PULSE RS v8 VIP", es: "Ai X PULSE RS v8 VIP" },
    body: {
      pt: "A versão principal, fechada quando as estratégias estiverem maduras. Quem tem licença ativa recebe a atualização.",
      en: "The main release, closed once the strategies are mature. Active license holders get the update.",
      es: "La versión principal, cerrada cuando las estrategias estén maduras. Quien tiene licencia activa recibe la actualización.",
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
  // ===== EM ESTUDO =====
  {
    icon: "🖥️",
    status: "study",
    title: { pt: "Versão MT5", en: "MT5 version", es: "Versión MT5" },
    body: {
      pt: "Robô e Connector também no MetaTrader 5.",
      en: "Robot and Connector on MetaTrader 5 too.",
      es: "Robot y Connector también en MetaTrader 5.",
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
