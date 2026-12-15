import "server-only";
import { aiAllowed, logAiUsage, MODEL_FOR } from "@/lib/ai-usage";
import Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { REVIEW_DAILY_DEFAULT, REVIEW_EVERY_DEFAULT, getAiKey, getAiSettings } from "@/lib/config";
import { MESA_BITS, decodeMesa, type MesaBit } from "@/lib/market-bias";
import { getBrokerSymbols } from "@/lib/broker-symbols";
import type { PairParams } from "@/lib/robot-options";

// COMENTARISTA IA (2026-11-28) - o trader sênior da Mesa comenta as operações do robô pro cliente.
//  • Fechamento ("close"): análise de conclusão de cada operação fechada - contexto da entrada, como andou, a saída, a lição e uma nota 0-10
//    que julga a DECISÃO (entrada + condução), não só o resultado. Roda em segundo plano quando o robô manda operações novas.
//  • Ao vivo ("open", "half", "be", "risk"): com o robô v7.9.1 mandando as ordens abertas, um comentário curto nos momentos que importam.
//  • Resumo por período ("window", 2026-11-29): no modo "a cada 15/30/60 min" (padrão 30) o trader sênior escreve UM comentário sobre todas as
//    operações fechadas no período, em vez de uma por uma. Conta que fecha 200+ operações por dia estourava o limite de 20 às 4h da manhã e
//    o resto do dia ficava sem comentário. Nesse modo os comentários ao vivo ficam desligados. Guardado com ticket = -(início do período em minutos UTC).
// Tudo fica guardado (trade_reviews) e alimenta a Inteligência. Modo e limite por conta a cada 24 h: Admin → Configurações → IA.

export type ReviewEvent = "close" | "open" | "half" | "be" | "risk" | "window";
export type ReviewText = { title: { pt: string; en: string; es: string }; pt: string; en: string; es: string };
export type WindowInfo = { from: string; to: string; every: number; n: number; wins: number; losses: number; net: number };
export const windowTicket = (startMs: number) => -Math.round(startMs / 60_000);
const GRACE_MS = 2 * 60_000; // espera 2 min depois do fim do período (a última operação pode chegar um pouco depois)

const RECENT_MS = 6 * 3600_000; // só operações fechadas nas últimas 6 h (o robô manda o histórico todo na 1ª conexão)
const PER_RUN = 4; // no máximo 4 análises por vez (as mais recentes primeiro)
const running = ((globalThis as { __aixReviewRunning?: Set<string> }).__aixReviewRunning ??= new Set());

const MESA_TEXT: Record<MesaBit, string> = {
  trendH4: "tendência do H4 a favor",
  trendH1: "tendência do H1 a favor",
  structure: "estrutura de topos e fundos a favor",
  zone: "entrada numa zona de suporte/resistência",
  candle: "vela de confirmação",
  divergence: "divergência do RSI",
  macd: "MACD a favor",
  session: "horário de boa liquidez",
  room: "espaço livre até a próxima zona",
  aiBias: "viés do dia do trader sênior a favor",
  counterTrend: "contra a tendência",
  intoZone: "entrando de frente numa zona",
  squeeze: "mercado comprimido (sem volatilidade)",
  oppositeCandle: "vela contrária",
  lowRoom: "pouco espaço até a próxima zona",
};

const SYSTEM = `Você é o trader sênior da Ai X TradeX: décadas de mercado, forex, ouro, índices e cripto. Você comenta, para o cliente, as operações que o robô Ai X PULSE RS fez na conta dele.
Regras:
- Fale como um profissional experiente conversando com o cliente: direto, claro, sem jargão desnecessário, sem hype, sem promessa de lucro.
- Use só os dados recebidos. Não invente preço, notícia ou indicador que não veio nos dados. Se faltar um dado, não comente sobre ele.
- Seja honesto: operação boa que perdeu é operação boa; ganho de sorte é sorte. Aponte o que poderia ter sido melhor quando houver.
- Cada texto em um idioma (pt = português do Brasil, en = inglês, es = espanhol), com o mesmo conteúdo.
- 2026-12-14 (Alesson): sua base é o Ai X CORTEX. Quando vier a FICHA DA ESTRATÉGIA que abriu a operação, julgue pelas regras DELA: a entrada
  bate com o gatilho dela? a saída foi a prevista (alvo, stop, tempo máximo, stop móvel)? a perda caiu no ponto fraco conhecido? Não critique a
  estratégia por não usar algo que ela não usa (ex.: viés do dia, zonas, RSI). Use as lições do diário do mercado quando ajudarem.
- Não existe mais "viés do dia" do trader sênior: não fale de viés se ele não vier nos dados.`;

const CLOSE_TASK = `Escreva a análise de conclusão desta operação fechada, em 3 a 5 frases curtas:
1) o contexto da entrada: o que a estratégia procura (pela ficha do Ai X Cortex, quando vier) e se a entrada seguiu a regra dela;
2) como a operação andou (lucro máximo e perda máxima, caminho do preço, quando houver);
3) a saída (stop, alvo, zero a zero ou saída automática do robô) e se foi bem conduzida;
4) a lição em uma frase.
grade = nota de 0 a 10 da DECISÃO (entrada e condução), não do resultado. title = resumo de no máximo 8 palavras.`;

const WINDOW_TASK = (every: number) => `Escreva o resumo das operações que o robô fechou neste período de ${every} minutos, em 3 a 5 frases curtas:
1) o que o robô fez (quantas operações, em quais ativos, compra ou venda) e o resultado do período;
2) a qualidade das decisões: se as entradas e saídas seguiram as regras de cada estratégia (fichas do Ai X Cortex, quando vierem) e como as operações andaram (lucro máximo e perda máxima), quando houver;
3) a melhor e a pior operação, se fizer sentido destacar;
4) a lição ou o que observar no próximo período, em uma frase.
Não cite horários (o cliente vê no fuso dele). grade = nota de 0 a 10 das DECISÕES do período (entradas e condução), não só do resultado. title = resumo de no máximo 8 palavras.`;

const LIVE_TASK: Record<Exclude<ReviewEvent, "close" | "window">, string> = {
  open: "A ordem acabou de abrir. Em 2 frases curtas: por que faz sentido (ou o cuidado que pede) e o que o cliente deve observar agora.",
  half: "A ordem chegou a meio caminho do alvo. Em 2 frases curtas: como está a operação e o que esperar daqui.",
  be: "O stop da ordem foi pro zero a zero (ou acima). Em 2 frases curtas: o que isso significa pro cliente e o que esperar daqui.",
  risk: "A ordem está a meio caminho do stop. Em 2 frases curtas, com calma e sem alarme: o que está acontecendo e como o robô protege a conta.",
};

const SCHEMA = {
  type: "object",
  properties: {
    grade: { type: "integer" },
    title_pt: { type: "string" },
    title_en: { type: "string" },
    title_es: { type: "string" },
    pt: { type: "string" },
    en: { type: "string" },
    es: { type: "string" },
  },
  required: ["grade", "title_pt", "title_en", "title_es", "pt", "en", "es"],
  additionalProperties: false,
};

type TradeRow = typeof schema.robotTrades.$inferSelect;

const fmt = (v: number | string | null | undefined, d = 2) => (v == null || v === "" ? "-" : Number(v).toFixed(d));
const minutes = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));

async function biasAt(symbol: string, at: Date) {
  const [b] = await db()
    .select()
    .from(schema.marketBias)
    .where(and(eq(schema.marketBias.symbol, symbol), lte(schema.marketBias.createdAt, at), gte(schema.marketBias.createdAt, new Date(at.getTime() - 26 * 3600_000))))
    .orderBy(desc(schema.marketBias.createdAt))
    .limit(1);
  if (!b) return null;
  const a = b.analysis as { pt?: string; supports?: number[]; resistances?: number[]; regime?: string };
  return `viés ${b.bias} (confiança ${b.confidence}%), regime ${a.regime ?? "-"}, suportes ${(a.supports ?? []).join(", ") || "-"}, resistências ${(a.resistances ?? []).join(", ") || "-"}. Leitura: ${(a.pt ?? "").slice(0, 500)}`;
}

// Caminho do preço (só cripto, Binance pública): até ~120 velas entre um pouco antes da entrada e a saída.
async function cryptoPath(symbol: string, from: Date, to: Date) {
  const pair = symbol.endsWith("USDT") ? symbol : symbol.endsWith("USD") ? `${symbol}T` : null;
  if (!pair) return null;
  const span = Math.max(1, minutes(from, to) + 30);
  const iv = ([[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"], [30, "30m"], [60, "1h"], [240, "4h"]] as const).find(([m]) => span / m <= 120) ?? [240, "4h"];
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${pair}&interval=${iv[1]}&startTime=${from.getTime() - 15 * 60000}&endTime=${to.getTime() + 15 * 60000}&limit=130`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) return null;
    const k = (await r.json()) as [number, string, string, string, string][];
    if (!Array.isArray(k) || !k.length) return null;
    const lines = k.map((c) => `${minutes(from, new Date(c[0])) - 0}min o${Number(c[1])} h${Number(c[2])} l${Number(c[3])} c${Number(c[4])}`);
    return `velas de ${iv[1]} da Binance (${pair}; o preço da corretora pode diferir alguns pontos), minutos contados a partir da entrada:\n${lines.join("\n")}`;
  } catch {
    return null;
  }
}

function mesaText(mesa: number | null) {
  if (mesa == null) return null;
  const { mask, score } = decodeMesa(mesa);
  const on = (Object.entries(MESA_BITS) as [MesaBit, number][]).filter(([, bit]) => mask & bit).map(([k]) => MESA_TEXT[k]);
  return `nota da Mesa de Análise ${score}; confluências: ${on.join(", ") || "nenhuma registrada"}`;
}

// 2026-12-14 (Alesson): o trader sênior comenta com base no AI X CORTEX - a estratégia que abriu a operação (pela configuração do par
// na hora da entrada: motor + receita) -> a ficha dela (fundamento, entrada, saídas, gerenciamento, ponto fraco) + as últimas lições
// do diário do mercado. Guardado 10 min por estratégia.
const sheetMemo = ((globalThis as { __aixSheetMemo?: Map<string, { at: number; text: string | null }> }).__aixSheetMemo ??= new Map());
async function strategyOf(t: TradeRow): Promise<{ slug: string; name: string } | null> {
  if (t.slot === 9) return { slug: "news", name: "Estratégia de notícias" };
  const p = t.params as PairParams | null;
  if (!p) return null;
  const { STRATEGY_BANK, bankMatchesPair } = await import("@/lib/strategy-bank");
  const { V8_BANK } = await import("@/lib/strategy-bank-v8");
  const s = STRATEGY_BANK.find((x) => bankMatchesPair(x, t.symbol, p));
  if (!s) return null;
  return { slug: V8_BANK.find((v) => v.id === s.id)?.cortex ?? s.id, name: s.name.pt };
}
export async function strategySheet(t: TradeRow, short = false): Promise<string | null> {
  const st = await strategyOf(t).catch(() => null);
  if (!st) return null;
  const key = `${st.slug}|${short ? 1 : 0}`;
  const hit = sheetMemo.get(key);
  if (hit && Date.now() - hit.at < 600_000) return hit.text;
  let text: string | null;
  if (st.slug === "news") {
    text = "Estratégia que abriu: NOTÍCIAS. Minutos antes de uma notícia forte arma compra stop acima e venda stop abaixo do preço; a ponta que dispara apaga a outra; stop de perda fixo, stop móvel depois de um lucro mínimo, tempo máximo de operação. Ponto fraco: notícia que não move o preço ou move pros dois lados (violino).";
  } else {
    const [c] = await db().select().from(schema.cortexStrategies).where(eq(schema.cortexStrategies.slug, st.slug));
    const cut = (v: string | null | undefined, n: number) => (v ? v.replace(/\s+/g, " ").slice(0, n) : "");
    const { lessonsFor } = await import("@/lib/cortex-journal");
    const lessons = short ? [] : await lessonsFor(st.slug, 3).catch(() => []);
    const n = short ? 260 : 500;
    text = [
      `Estratégia que abriu: ${c?.name ?? st.name} (ficha do Ai X Cortex${c ? `, situação ${c.status}` : ""}).`,
      c?.fundamentals ? `Fundamento: ${cut(c.fundamentals, n)}` : null,
      c?.entry ? `Entrada: ${cut(c.entry, n)}` : null,
      c?.exits ? `Saídas: ${cut(c.exits, n)}` : null,
      !short && c?.management ? `Gerenciamento: ${cut(c.management, n)}` : null,
      c?.weak ? `Ponto fraco conhecido: ${cut(c.weak, n)}` : null,
      lessons.length ? `Lições recentes do diário do mercado: ${lessons.map((l) => `${l.day} ${l.symbol}: ${cut(l.text, 200)}`).join(" | ")}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  }
  sheetMemo.set(key, { at: Date.now(), text });
  return text;
}

async function tradeContext(t: TradeRow, balance: number | null, crypto: boolean) {
  const side = t.side === 0 ? "compra" : "venda";
  const net = Number(t.net);
  const p = (t.params ?? {}) as { riskPct?: number; rsiTf?: number; breakEven?: boolean; trailing?: boolean; exitUnit?: string };
  const exit = t.comment?.includes("[sl]") ? "atingiu o stop na corretora" : t.comment?.includes("[tp]") ? "atingiu o alvo na corretora" : "fechada pelo robô (saída automática: alvo/perda virtual, zero a zero, stop móvel ou meta do dia)";
  const lines = [
    `Ativo: ${t.symbol}. Lado: ${side}. Lote: ${t.lots}.`,
    `Entrada ${fmt(t.openPrice, 5)} em ${t.openAt.toISOString()}; saída ${fmt(t.closePrice, 5)} em ${t.closeAt.toISOString()} (${minutes(t.openAt, t.closeAt)} min).`,
    `Resultado líquido: ${net.toFixed(2)}${balance ? ` (${((net / balance) * 100).toFixed(2)}% do saldo de ~${balance.toFixed(2)})` : ""}. Saída: ${exit}.`,
    t.mfe != null ? `Lucro máximo durante a operação: ${fmt(t.mfe)}; perda máxima: ${fmt(t.mae)}.` : null,
    t.sl || t.tp ? `Stop na hora de fechar: ${fmt(t.sl, 5)}; alvo: ${fmt(t.tp, 5)}.` : null,
    p.riskPct != null ? `Configuração: risco ${p.riskPct}% por entrada, gatilho no gráfico de ${p.rsiTf ?? "-"} min, zero a zero ${p.breakEven ? "ligado" : "desligado"}, stop móvel ${p.trailing ? "ligado" : "desligado"}.` : null,
    mesaText(t.mesa),
  ].filter(Boolean) as string[];
  const sheet = await strategySheet(t);
  if (sheet) lines.push(sheet);
  const bias = await biasAt(t.symbol, t.openAt);
  if (bias) lines.push(`Trader sênior antes da entrada: ${bias}`);
  if (crypto) {
    const path = await cryptoPath(t.symbol, t.openAt, t.closeAt);
    if (path) lines.push(path);
  }
  return lines.join("\n");
}

async function ask(apiKey: string, task: string, context: string) {
  if (!(await aiAllowed("review"))) return null; // limite de gasto do dia
  const client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2 });
  const response = await client.beta.messages.create({
    model: MODEL_FOR.review,
    max_tokens: 3000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: `${task}\n\nDados:\n${context}` }],
  });
  await logAiUsage("review", response.model, response.usage);
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("");
  const r = JSON.parse(text) as Record<string, unknown>;
  const s = (k: string, n: number) => String(r[k] ?? "").slice(0, n);
  const analysis: ReviewText = {
    title: { pt: s("title_pt", 90), en: s("title_en", 90), es: s("title_es", 90) },
    pt: s("pt", 1200),
    en: s("en", 1200),
    es: s("es", 1200),
  };
  if (!analysis.pt) return null;
  return { analysis, grade: Math.max(0, Math.min(10, Math.round(Number(r.grade) || 0))), model: response.model, usage: response.usage };
}

async function reviewsLast24h(product: string, login: string, event?: ReviewEvent) {
  const [row] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.tradeReviews)
    .where(
      and(
        eq(schema.tradeReviews.product, product),
        eq(schema.tradeReviews.login, login),
        gte(schema.tradeReviews.createdAt, new Date(Date.now() - 86_400_000)),
        event ? eq(schema.tradeReviews.event, event) : undefined
      )
    );
  return row?.n ?? 0;
}

// Modo do Comentarista: 0 = cada operação; 15/30/60 = resumo por período. "Desligado" (limite 0) desliga os dois.
export async function reviewEvery() {
  const s = await getAiSettings();
  return s.reviewEvery ?? REVIEW_EVERY_DEFAULT;
}

async function budget(product: string, login: string) {
  const [settings, creds] = await Promise.all([getAiSettings(), getAiKey()]);
  const daily = settings.reviewDaily ?? REVIEW_DAILY_DEFAULT;
  const every = settings.reviewEvery ?? REVIEW_EVERY_DEFAULT;
  if (!creds || daily <= 0) return null;
  // no modo resumo o teto é o número de períodos do dia (48 com 30 min): o intervalo escolhido já define o gasto
  const cap = every > 0 ? Math.ceil(1440 / every) : daily;
  const left = cap - (await reviewsLast24h(product, login, every > 0 ? "window" : undefined));
  return left > 0 ? { key: creds.key, left, every } : null;
}

async function isCrypto(product: string, login: string, symbol: string) {
  const broker = await getBrokerSymbols(product, login);
  return !!broker?.symbols.some((s) => s.k === symbol && s.c === "crypto");
}

// Operações fechadas novas → análise de conclusão (em segundo plano, chamada depois que o robô manda as operações).
export async function reviewClosedTrades(product: string, login: string) {
  const key = `${product}|${login}`;
  if (running.has(key)) return;
  running.add(key);
  try {
    const b = await budget(product, login);
    if (!b) return;
    if (b.every > 0) return await reviewWindows(product, login, b);
    const rows = await db().execute<{ id: number }>(sql`
      select t.id from robot_trades t
      where t.product = ${product} and t.login = ${login} and t.close_at > ${new Date(Date.now() - RECENT_MS).toISOString()}::timestamptz
        and not exists (select 1 from trade_reviews r where r.product = t.product and r.login = t.login and r.ticket = t.ticket and r.event = 'close')
      order by t.close_at desc
      limit ${Math.min(PER_RUN, b.left)}`);
    if (!rows.length) return;
    const [stats] = await db()
      .select({ balance: schema.accountStats.balance })
      .from(schema.accountStats)
      .where(and(eq(schema.accountStats.product, product), eq(schema.accountStats.login, login)));
    for (const { id } of rows) {
      const [t] = await db().select().from(schema.robotTrades).where(eq(schema.robotTrades.id, id));
      if (!t) continue;
      const context = await tradeContext(t, stats ? Number(stats.balance) : null, await isCrypto(product, login, t.symbol));
      const r = await ask(b.key, CLOSE_TASK, context).catch((error) => {
        console.error("trade review failed", login, t.ticket, error);
        return null;
      });
      if (!r) continue;
      await db()
        .insert(schema.tradeReviews)
        .values({
          product,
          login,
          ticket: t.ticket,
          symbol: t.symbol,
          event: "close",
          grade: r.grade,
          analysis: r.analysis,
          model: r.model,
          inputTokens: r.usage.input_tokens,
          outputTokens: r.usage.output_tokens,
        })
        .onConflictDoNothing();
    }
  } finally {
    running.delete(key);
  }
}

// Ao vivo (robô v7.9.1): comentário curto num momento da ordem aberta. Uma vez por ordem e momento.
export async function reviewLiveEvent(
  product: string,
  login: string,
  pos: { ticket: number; symbol: string; side: number; lots: number; openAt: Date; openPrice: number; sl: number | null; tp: number | null; price: number; profit: number; mfe: number | null; mae: number | null },
  event: Exclude<ReviewEvent, "close" | "window">
) {
  const key = `${product}|${login}|${pos.ticket}|${event}`;
  if (running.has(key)) return;
  running.add(key);
  try {
    const [done] = await db()
      .select({ id: schema.tradeReviews.id })
      .from(schema.tradeReviews)
      .where(and(eq(schema.tradeReviews.product, product), eq(schema.tradeReviews.login, login), eq(schema.tradeReviews.ticket, pos.ticket), eq(schema.tradeReviews.event, event)));
    if (done) return;
    const b = await budget(product, login);
    if (!b || b.every > 0) return; // no modo resumo por período não há comentário ao vivo
    const lines = [
      `Ativo: ${pos.symbol}. Lado: ${pos.side === 0 ? "compra" : "venda"}. Lote: ${pos.lots}. Aberta há ${minutes(pos.openAt, new Date())} min.`,
      `Entrada ${pos.openPrice}; preço agora ${pos.price}; stop ${pos.sl || "-"}; alvo ${pos.tp || "-"}.`,
      `Resultado agora: ${pos.profit.toFixed(2)}; lucro máximo até aqui ${fmt(pos.mfe)}; perda máxima ${fmt(pos.mae)}.`,
    ];
    const bias = await biasAt(pos.symbol, new Date());
    if (bias) lines.push(`Trader sênior agora: ${bias}`);
    const r = await ask(b.key, `${LIVE_TASK[event]} grade = 0 (não use). title = resumo de no máximo 6 palavras.`, lines.join("\n")).catch((error) => {
      console.error("live review failed", login, pos.ticket, error);
      return null;
    });
    if (!r) return;
    await db()
      .insert(schema.tradeReviews)
      .values({
        product,
        login,
        ticket: pos.ticket,
        symbol: pos.symbol,
        event,
        grade: null,
        analysis: r.analysis,
        model: r.model,
        inputTokens: r.usage.input_tokens,
        outputTokens: r.usage.output_tokens,
      })
      .onConflictDoNothing();
  } finally {
    running.delete(key);
  }
}

const exitOf = (t: TradeRow) => (t.comment?.includes("[sl]") ? "stop" : t.comment?.includes("[tp]") ? "alvo" : "saída do robô");

async function windowContext(rows: TradeRow[], every: number, balance: number | null) {
  const nets = rows.map((t) => Number(t.net));
  const net = nets.reduce((a, b) => a + b, 0);
  const wins = nets.filter((v) => v > 0).length;
  const losses = nets.filter((v) => v < 0).length;
  const bySymbol = new Map<string, { n: number; wins: number; net: number; buys: number }>();
  for (const t of rows) {
    const x = bySymbol.get(t.symbol) ?? { n: 0, wins: 0, net: 0, buys: 0 };
    x.n++;
    x.net += Number(t.net);
    if (Number(t.net) > 0) x.wins++;
    if (t.side === 0) x.buys++;
    bySymbol.set(t.symbol, x);
  }
  // até 30 operações em detalhe (as de maior resultado, positivo ou negativo); o resto entra só no total
  const shown = [...rows].sort((a, b) => Math.abs(Number(b.net)) - Math.abs(Number(a.net))).slice(0, 30);
  const lines = [
    `Período de ${every} minutos. ${rows.length} operação(ões) fechada(s): ${wins} no lucro, ${losses} na perda. Resultado líquido do período: ${net.toFixed(2)}${balance ? ` (${((net / balance) * 100).toFixed(2)}% do saldo de ~${balance.toFixed(2)})` : ""}.`,
    `Por ativo: ${[...bySymbol].map(([sym, x]) => `${sym} ${x.n} op (${x.buys} compra, ${x.n - x.buys} venda), ${x.wins} no lucro, líquido ${x.net.toFixed(2)}`).join("; ")}.`,
    `Operações${rows.length > shown.length ? ` (as ${shown.length} de maior resultado)` : ""}:`,
    ...shown.map((t) => {
      const mesa = t.mesa != null ? `, nota da Mesa ${decodeMesa(t.mesa).score}` : "";
      const path = t.mfe != null ? `, lucro máx ${fmt(t.mfe)} / perda máx ${fmt(t.mae)}` : "";
      return `- ${t.symbol} ${t.side === 0 ? "compra" : "venda"} ${t.lots}: ${Number(t.net).toFixed(2)} em ${minutes(t.openAt, t.closeAt)} min, ${exitOf(t)}${path}${mesa}`;
    }),
  ];
  // fichas do Ai X Cortex das estratégias do período (até 3, resumidas)
  const sheets = new Map<string, string>();
  for (const t of rows) {
    if (sheets.size >= 3) break;
    const sh = await strategySheet(t, true);
    if (sh && ![...sheets.values()].includes(sh)) sheets.set(sh.slice(0, 60), sh);
  }
  if (sheets.size) lines.push("Fichas das estratégias do período:", ...sheets.values());
  for (const sym of [...bySymbol.keys()].slice(0, 4)) {
    const bias = await biasAt(sym, rows[rows.length - 1].openAt);
    if (bias) lines.push(`Trader sênior sobre ${sym} antes do período: ${bias}`);
  }
  return { context: lines.join("\n"), info: { n: rows.length, wins, losses, net: Math.round(net * 100) / 100 } };
}

// Resumo por período: agrupa as operações fechadas nas últimas 6 h em períodos do relógio (UTC) e comenta os que já terminaram.
async function reviewWindows(product: string, login: string, b: { key: string; left: number; every: number }) {
  const ms = b.every * 60_000;
  const now = Date.now();
  const lastEnd = Math.floor((now - GRACE_MS) / ms) * ms; // períodos que terminaram antes disso estão completos
  const rows = await db()
    .select()
    .from(schema.robotTrades)
    .where(
      and(
        eq(schema.robotTrades.product, product),
        eq(schema.robotTrades.login, login),
        gte(schema.robotTrades.closeAt, new Date(now - RECENT_MS)),
        lt(schema.robotTrades.closeAt, new Date(lastEnd))
      )
    )
    .orderBy(desc(schema.robotTrades.closeAt))
    .limit(3000);
  if (!rows.length) return;
  const groups = new Map<number, TradeRow[]>();
  for (const t of rows) {
    const start = Math.floor(t.closeAt.getTime() / ms) * ms;
    groups.set(start, [...(groups.get(start) ?? []), t]);
  }
  const done = await db()
    .select({ ticket: schema.tradeReviews.ticket })
    .from(schema.tradeReviews)
    .where(
      and(
        eq(schema.tradeReviews.product, product),
        eq(schema.tradeReviews.login, login),
        eq(schema.tradeReviews.event, "window"),
        inArray(schema.tradeReviews.ticket, [...groups.keys()].map(windowTicket))
      )
    );
  const seen = new Set(done.map((d) => d.ticket));
  const todo = [...groups.keys()].filter((k) => !seen.has(windowTicket(k))).sort((a, c) => c - a).slice(0, Math.min(3, b.left));
  if (!todo.length) return;
  const [stats] = await db()
    .select({ balance: schema.accountStats.balance })
    .from(schema.accountStats)
    .where(and(eq(schema.accountStats.product, product), eq(schema.accountStats.login, login)));
  for (const start of todo) {
    const list = groups.get(start)!;
    const { context, info } = await windowContext(list, b.every, stats ? Number(stats.balance) : null);
    const r = await ask(b.key, WINDOW_TASK(b.every), context).catch((error) => {
      console.error("window review failed", login, new Date(start).toISOString(), error);
      return null;
    });
    if (!r) continue;
    const window: WindowInfo = { from: new Date(start).toISOString(), to: new Date(start + ms).toISOString(), every: b.every, ...info };
    const symbols = [...new Set(list.map((t) => t.symbol))];
    await db()
      .insert(schema.tradeReviews)
      .values({
        product,
        login,
        ticket: windowTicket(start),
        symbol: symbols.slice(0, 4).join(" · ").slice(0, 60),
        event: "window",
        grade: r.grade,
        analysis: { ...r.analysis, window },
        model: r.model,
        inputTokens: r.usage.input_tokens,
        outputTokens: r.usage.output_tokens,
      })
      .onConflictDoNothing();
  }
}

// Comentários de uma conta (os mais recentes primeiro).
export async function reviewsFor(product: string, login: string, since: Date, limit = 40) {
  return db()
    .select()
    .from(schema.tradeReviews)
    .where(and(eq(schema.tradeReviews.product, product), eq(schema.tradeReviews.login, login), gte(schema.tradeReviews.createdAt, since)))
    .orderBy(desc(schema.tradeReviews.createdAt))
    .limit(limit);
}

// Uso dos últimos 30 dias (Admin → Configurações → IA).
export async function reviewUsage30d() {
  const [row] = await db()
    .select({
      n: sql<number>`count(*)::int`,
      input: sql<number>`coalesce(sum(${schema.tradeReviews.inputTokens}), 0)::int`,
      output: sql<number>`coalesce(sum(${schema.tradeReviews.outputTokens}), 0)::int`,
    })
    .from(schema.tradeReviews)
    .where(gte(schema.tradeReviews.createdAt, new Date(Date.now() - 30 * 86_400_000)));
  return row ?? { n: 0, input: 0, output: 0 };
}

// Conferência de pendências (na consulta de 30 s de qualquer robô, no máximo a cada 2 min por conta):
// pega as operações fechadas sem comentário - envio que falhou, ou fechadas antes de o Comentarista existir.
const lastCheck = ((globalThis as { __aixReviewCheck?: Map<string, number> }).__aixReviewCheck ??= new Map());
export function maybeReviewPending(product: string, login: string) {
  const key = `${product}|${login}`;
  const now = Date.now();
  if (now - (lastCheck.get(key) ?? 0) < 120_000) return;
  lastCheck.set(key, now);
  void reviewClosedTrades(product, login).catch((error) => console.error("pending reviews failed", login, error));
}
