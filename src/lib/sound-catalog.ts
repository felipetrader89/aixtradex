// SONS DOS AVISOS (2026-12-05, pedido do Alesson): biblioteca de sons + quais eventos tocam qual som, pro cliente e pro admin.
// O Alesson escolhe em Admin → Configurações → Sons e avisos (setting "sounds"). Arquivos em public/sounds/*.mp3:
//  - Freesound (licença CC0 = domínio público) e Mixkit (licença livre do Mixkit, uso comercial permitido, sem crédito obrigatório).
// "layers" = camadas tocadas juntas (ex.: caixa registradora + chuva de moedas). synth = som gerado no navegador (sem arquivo).
// max = corta o arquivo em X segundos (com o fim suavizado) - sons longos não ficam tocando.

export type SoundGroup = "money" | "loss" | "notify" | "synth";
export type SoundLayer = { file?: string; synth?: "kaching" | "down" | "chime" | "pop"; at?: number; gain?: number; max?: number };
export type SoundDef = { id: string; label: string; group: SoundGroup; layers: SoundLayer[]; source?: "freesound" | "mixkit" };

const f = (id: string, label: string, group: SoundGroup, source: "freesound" | "mixkit", max?: number): SoundDef => ({ id, label, group, source, layers: [{ file: id, max }] });

export const SOUNDS: SoundDef[] = [
  // ---- dinheiro / lucro
  { id: "combo-register-coins", label: "💥 Caixa registradora + chuva de moedas (forte)", group: "money", layers: [{ file: "cash-register", gain: 1.1 }, { file: "coin-shower", at: 0.32, gain: 0.85 }] },
  { id: "combo-kaching-jackpot", label: "💥 Ka-ching + jackpot (bem forte)", group: "money", layers: [{ file: "ka-ching", gain: 1.1 }, { file: "jackpot", at: 0.35, gain: 0.75 }] },
  { id: "combo-drawer-counter", label: "💥 Gaveta do caixa + contadora de notas", group: "money", layers: [{ file: "cash-drawer" }, { file: "banknote-counter", at: 0.45, gain: 0.8, max: 2 }] },
  { id: "combo-bag-coins", label: "💥 Saco de dinheiro + moedas caindo", group: "money", layers: [{ file: "money-bag", gain: 1.1 }, { file: "coins-drop", at: 0.15, gain: 0.8 }] },
  f("cash-register", "Caixa registradora (compra)", "money", "freesound"),
  f("ka-ching", "Ka-ching", "money", "freesound"),
  f("cha-ching", "Cha-ching de caixa", "money", "freesound", 2.5),
  f("cash-drawer", "Gaveta do caixa + recibo", "money", "freesound"),
  f("coins-drop", "Moedas caindo na mesa", "money", "freesound", 2.6),
  f("coin-shower", "Chuva de moedas", "money", "freesound"),
  f("clinking-coins", "Moedas tilintando", "money", "mixkit"),
  f("money-bag", "Saco de dinheiro caindo", "money", "mixkit"),
  f("money-counter", "Máquina contadora de dinheiro", "money", "freesound", 2.6),
  f("banknote-counter", "Contadora de notas (rápida)", "money", "freesound", 2.6),
  f("atm", "Caixa eletrônico soltando dinheiro", "money", "freesound", 3),
  f("atm-key", "Teclas do caixa eletrônico", "money", "mixkit"),
  f("jackpot", "Jackpot", "money", "freesound"),
  f("slot-payout", "Máquina de cassino pagando", "money", "freesound", 3),
  f("gold-coin", "Prêmio em moeda de ouro", "money", "mixkit"),
  f("coin-win", "Moeda ganha (aviso)", "money", "mixkit"),
  f("magic-coin", "Moeda mágica", "money", "mixkit"),
  f("gold-melody", "Melodia do ouro", "money", "mixkit"),
  f("payout-award", "Pagamento do prêmio", "money", "mixkit", 3),
  f("bonus-collect", "Bônus coletado", "money", "mixkit"),
  { id: "synth-kaching", label: "Ka-ching sintetizado (antigo)", group: "synth", layers: [{ synth: "kaching" }] },
  // ---- perda / vidro
  f("glass-hard", "Vidro quebrando (seco)", "loss", "freesound"),
  f("glass-panel", "Vidro estilhaçando", "loss", "freesound"),
  f("glass-hammer", "Vidro quebrando com martelada", "loss", "mixkit"),
  f("glass-fall", "Vidro quebrando e caindo", "loss", "freesound", 3),
  { id: "combo-glass-down", label: "💥 Vidro quebrando + tom grave", group: "loss", layers: [{ file: "glass-hard" }, { synth: "down", at: 0.25 }] },
  f("fail-soft", "Erro suave", "loss", "mixkit"),
  { id: "synth-down", label: "Dois tons graves (antigo)", group: "synth", layers: [{ synth: "down" }] },
  // ---- avisos
  f("service-bell", "Campainha de balcão", "notify", "mixkit"),
  f("bell", "Sino de aviso", "notify", "mixkit", 2.5),
  f("happy-bells", "Sinos alegres", "notify", "mixkit", 2.5),
  f("attention", "Ding de atenção", "notify", "mixkit"),
  f("positive", "Aviso positivo", "notify", "mixkit", 2),
  f("win-notify", "Aviso de vitória", "notify", "mixkit"),
  f("confirm", "Tom de confirmação", "notify", "mixkit"),
  f("double-beep", "Bipe duplo (alerta)", "notify", "mixkit"),
  f("pop", "Pop de mensagem", "notify", "mixkit"),
  f("bubble", "Bolha", "notify", "mixkit"),
  { id: "synth-chime", label: "Três toques de sino (antigo)", group: "synth", layers: [{ synth: "chime" }] },
  { id: "synth-pop", label: "Bipe curto", group: "synth", layers: [{ synth: "pop" }] },
  { id: "none", label: "Sem som", group: "synth", layers: [] },
];
export const SOUND_MAP: Record<string, SoundDef> = Object.fromEntries(SOUNDS.map((s) => [s.id, s]));
export const SOUND_GROUPS: { key: SoundGroup; label: string }[] = [
  { key: "money", label: "💰 Dinheiro" },
  { key: "loss", label: "🛡️ Perda / vidro" },
  { key: "notify", label: "🔔 Avisos" },
  { key: "synth", label: "🎹 Gerados no navegador" },
];

// ---- eventos de cada lado
export type SoundEvent = { key: string; label: string; hint: string; def: string };
export const CLIENT_EVENTS: SoundEvent[] = [
  { key: "win", label: "Operação no lucro", hint: "robô e Ai X Signals (Connector)", def: "combo-register-coins" },
  { key: "loss", label: "Operação na perda", hint: "toca junto com o vidro trincando na tela", def: "glass-hard" },
  { key: "alert", label: "Alerta de preço", hint: "Mesa Pro", def: "service-bell" },
  { key: "signalNew", label: "Sinal novo na Sala de Sinais", hint: "Ai X Signals publicou", def: "attention" },
  { key: "signalTarget", label: "Sinal bateu alvo", hint: "TP1 a TP5", def: "coin-win" },
  { key: "signalClosed", label: "Sinal encerrado", hint: "stop, zero a zero ou fechado", def: "confirm" },
  { key: "goal", label: "Meta do dia batida", hint: "conta chegou na meta do dia", def: "jackpot" },
  { key: "dayLoss", label: "Limite de perda do dia", hint: "conta chegou no limite e parou", def: "double-beep" },
  { key: "offline", label: "Robô parou de responder", hint: "conta sem notícia há 15 min com o mercado aberto", def: "double-beep" },
  { key: "news", label: "Notícia forte chegando", hint: "30 min antes, nas moedas da conta", def: "bell" },
  { key: "analysis", label: "Análise nova do trader sênior", hint: "ativos que o robô opera na conta", def: "pop" },
  { key: "commission", label: "Comissão de indicação", hint: "Indique e ganhe", def: "cha-ching" },
  { key: "license", label: "Licença perto de vencer", hint: "3 dias antes", def: "pop" },
  { key: "update", label: "Versão nova do robô ou do Connector", hint: "aviso de atualização", def: "positive" },
];
export const ADMIN_EVENTS: SoundEvent[] = [
  { key: "paid", label: "Pagamento confirmado", hint: "venda paga", def: "combo-kaching-jackpot" },
  { key: "order", label: "Pedido novo", hint: "aguardando pagamento", def: "cash-drawer" },
  { key: "signup", label: "Cadastro novo", hint: "cliente completou o cadastro", def: "happy-bells" },
  { key: "trial", label: "Teste grátis ativado", hint: "cliente começou o teste de 3 dias (demo)", def: "positive" },
  { key: "claim", label: "Pedido de acesso", hint: "cliente antigo pediu acesso", def: "bell" },
  { key: "online", label: "Cliente entrou no portal", hint: "voltou depois de 30 min", def: "bubble" },
  { key: "tradeWin", label: "Operação no lucro (todas as contas)", hint: "robô e Connector", def: "coin-win" },
  { key: "tradeLoss", label: "Operação na perda (todas as contas)", hint: "", def: "glass-hard" },
  { key: "signal", label: "Sinal encerrado", hint: "resultado da Sala de Sinais", def: "confirm" },
  { key: "signalNew", label: "Sinal novo publicado", hint: "motor de sinais", def: "pop" },
  { key: "payout", label: "Pedido de saque (indicação)", hint: "afiliado pediu saque", def: "atm" },
  { key: "commission", label: "Comissão gerada", hint: "venda com indicação", def: "money-bag" },
  { key: "referral", label: "Cadastro por indicação", hint: "chegou pelo link de alguém", def: "positive" },
  { key: "download", label: "Cliente baixou o robô", hint: "versão atual", def: "confirm" },
  { key: "engine", label: "Motor de sinais parado", hint: "sem sinal de vida há 15 min", def: "double-beep" },
  { key: "offline", label: "Robô de cliente parou", hint: "conta real sem notícia há 30 min com mercado aberto", def: "double-beep" },
  { key: "ai", label: "Gasto da IA", hint: "chegando no limite", def: "double-beep" },
  { key: "visitor", label: "Visitante no site (com a bandeira do país)", hint: "visita nova ou que voltou depois de 30 min", def: "bubble" },
];
// avisos novos do cliente que o admin pode desligar pra todos (o resto já existia e liga/desliga no sininho)
export const CLIENT_TOGGLES = ["signalNew", "signalTarget", "signalClosed", "goal", "dayLoss", "offline", "news", "analysis", "commission", "license", "update"] as const;
export type ClientToggle = (typeof CLIENT_TOGGLES)[number];

// adminPush (2026-12-05): quais acontecimentos chegam no celular do admin (app do admin)
export type SoundConfig = { volume: number; client: Record<string, string>; admin: Record<string, string>; clientOn: Record<string, boolean>; adminPush: Record<string, boolean> };
export const SOUND_DEFAULT: SoundConfig = {
  volume: 1.4,
  client: Object.fromEntries(CLIENT_EVENTS.map((e) => [e.key, e.def])),
  admin: Object.fromEntries(ADMIN_EVENTS.map((e) => [e.key, e.def])),
  clientOn: Object.fromEntries(CLIENT_TOGGLES.map((k) => [k, true])),
  adminPush: Object.fromEntries(ADMIN_EVENTS.map((e) => [e.key, true])),
};
export function mergeSoundConfig(raw: Partial<SoundConfig> | null | undefined): SoundConfig {
  const pick = (m: Record<string, string> | undefined, base: Record<string, string>) =>
    Object.fromEntries(Object.entries(base).map(([k, v]) => [k, m?.[k] && SOUND_MAP[m[k]] ? m[k] : v]));
  const vol = Number(raw?.volume);
  return {
    volume: Number.isFinite(vol) ? Math.min(2.5, Math.max(0.2, vol)) : SOUND_DEFAULT.volume,
    client: pick(raw?.client, SOUND_DEFAULT.client),
    admin: pick(raw?.admin, SOUND_DEFAULT.admin),
    clientOn: Object.fromEntries(CLIENT_TOGGLES.map((k) => [k, raw?.clientOn?.[k] !== false])),
    adminPush: Object.fromEntries(ADMIN_EVENTS.map((e) => [e.key, raw?.adminPush?.[e.key] !== false])),
  };
}

// nomes dos sons em inglês/espanhol (o cliente escolhe o próprio som no sininho, no idioma dele)
const I18N: Record<string, [string, string]> = {
  "combo-register-coins": ["💥 Cash register + coin shower (strong)", "💥 Caja registradora + lluvia de monedas (fuerte)"],
  "combo-kaching-jackpot": ["💥 Ka-ching + jackpot (very strong)", "💥 Ka-ching + jackpot (muy fuerte)"],
  "combo-drawer-counter": ["💥 Cash drawer + note counter", "💥 Cajón + contadora de billetes"],
  "combo-bag-coins": ["💥 Money bag + falling coins", "💥 Bolsa de dinero + monedas cayendo"],
  "cash-register": ["Cash register (purchase)", "Caja registradora (compra)"],
  "ka-ching": ["Ka-ching", "Ka-ching"],
  "cha-ching": ["Cha-ching register", "Cha-ching de caja"],
  "cash-drawer": ["Cash drawer + receipt", "Cajón + recibo"],
  "coins-drop": ["Coins dropping on a table", "Monedas cayendo en la mesa"],
  "coin-shower": ["Coin shower", "Lluvia de monedas"],
  "clinking-coins": ["Clinking coins", "Monedas tintineando"],
  "money-bag": ["Money bag drop", "Bolsa de dinero cayendo"],
  "money-counter": ["Money counting machine", "Máquina contadora de dinero"],
  "banknote-counter": ["Banknote counter (fast)", "Contadora de billetes (rápida)"],
  atm: ["ATM dispensing cash", "Cajero automático entregando dinero"],
  "atm-key": ["ATM keys", "Teclas del cajero"],
  jackpot: ["Jackpot", "Jackpot"],
  "slot-payout": ["Slot machine payout", "Tragamonedas pagando"],
  "gold-coin": ["Gold coin prize", "Premio en moneda de oro"],
  "coin-win": ["Coin win", "Moneda ganada"],
  "magic-coin": ["Magic coin", "Moneda mágica"],
  "gold-melody": ["Gold melody", "Melodía del oro"],
  "payout-award": ["Payout award", "Pago del premio"],
  "bonus-collect": ["Bonus collected", "Bono cobrado"],
  "synth-kaching": ["Synth ka-ching (old)", "Ka-ching sintetizado (antiguo)"],
  "glass-hard": ["Glass breaking (dry)", "Vidrio rompiéndose (seco)"],
  "glass-panel": ["Glass shattering", "Vidrio estallando"],
  "glass-hammer": ["Glass break with hammer", "Vidrio roto con martillazo"],
  "glass-fall": ["Glass breaking and falling", "Vidrio rompiéndose y cayendo"],
  "combo-glass-down": ["💥 Glass break + low tone", "💥 Vidrio roto + tono grave"],
  "fail-soft": ["Soft error", "Error suave"],
  "synth-down": ["Two low tones (old)", "Dos tonos graves (antiguo)"],
  "service-bell": ["Service bell", "Timbre de mostrador"],
  bell: ["Notification bell", "Campana de aviso"],
  "happy-bells": ["Happy bells", "Campanas alegres"],
  attention: ["Attention ding", "Ding de atención"],
  positive: ["Positive alert", "Aviso positivo"],
  "win-notify": ["Win alert", "Aviso de victoria"],
  confirm: ["Confirmation tone", "Tono de confirmación"],
  "double-beep": ["Double beep (alert)", "Doble pitido (alerta)"],
  pop: ["Message pop", "Pop de mensaje"],
  bubble: ["Bubble", "Burbuja"],
  "synth-chime": ["Three bell chimes (old)", "Tres toques de campana (antiguo)"],
  "synth-pop": ["Short beep", "Pitido corto"],
  none: ["No sound", "Sin sonido"],
};
export function soundLabel(id: string, locale: string) {
  const d = SOUND_MAP[id];
  if (!d) return id;
  if (locale === "pt") return d.label;
  return I18N[id]?.[locale === "es" ? 1 : 0] ?? d.label;
}
export const GROUP_I18N: Record<SoundGroup, [string, string, string]> = {
  money: ["💰 Dinheiro", "💰 Money", "💰 Dinero"],
  loss: ["🛡️ Perda / vidro", "🛡️ Loss / glass", "🛡️ Pérdida / vidrio"],
  notify: ["🔔 Avisos", "🔔 Alerts", "🔔 Avisos"],
  synth: ["🎹 Gerados no navegador", "🎹 Browser-made", "🎹 Generados en el navegador"],
};
