import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAiKey } from "@/lib/config";
import { logAiUsage, MODEL_FOR } from "@/lib/ai-usage";
import { engineDef, engText } from "@/lib/engines";
import type { CortexLesson } from "@/lib/db/schema";

// 2026-12-11 DIÁRIO DO MERCADO do Ai X Cortex (ideia do Alesson: "analisar os movimentos, padrões, pontos fortes e fracos, por que
// algum resultado deu certo ou errado e o que poderia ter feito pra dar certo, e com isso aprender"). No lugar de prints, a IA recebe
// os NÚMEROS exatos do dia (velas D1/H4/H1 do motor de sinais, viés do trader sênior, operações do robô em todas as contas com lucro e
// perda máximos, sinais da sala) + as fichas do Cortex daquele ativo. Lição = hipótese pro laboratório (nunca vira regra sozinha).
// Roda uma vez por dia depois das 21:20 UTC (fim do pregão de NY), pela rotina de cada minuto. Marca ANTES de ler (linha pending).

const CORE = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "US30", "BTCUSD"];
const MAX_SYMBOLS = 8;
const CRYPTO = /^(BTC|ETH|SOL|LTC|XRP)/;
let RUNNING = false;

export const journalDay = (d = new Date()) => d.toISOString().slice(0, 10);

async function symbolsOf(day: string, weekend: boolean) {
  const from = new Date(`${day}T00:00:00Z`), to = new Date(from.getTime() + 86400_000);
  const [tr, sg, snaps] = await Promise.all([
    db()
      .select({ symbol: schema.robotTrades.symbol, n: sql<number>`count(*)::int` })
      .from(schema.robotTrades)
      .where(and(gte(schema.robotTrades.closeAt, from), lt(schema.robotTrades.closeAt, to)))
      .groupBy(schema.robotTrades.symbol),
    db()
      .select({ symbol: schema.signals.symbol, n: sql<number>`count(*)::int` })
      .from(schema.signals)
      .where(or(and(gte(schema.signals.createdAt, from), lt(schema.signals.createdAt, to)), and(gte(schema.signals.closedAt, from), lt(schema.signals.closedAt, to))))
      .groupBy(schema.signals.symbol),
    db()
      .select({ symbol: schema.marketSnapshots.symbol })
      .from(schema.marketSnapshots)
      .where(gte(schema.marketSnapshots.updatedAt, new Date(Date.now() - 6 * 3600_000))),
  ]);
  const fresh = new Set(snaps.map((s) => s.symbol));
  const score = new Map<string, number>();
  for (const s of CORE) score.set(s, 1000);
  for (const r of [...tr, ...sg]) score.set(r.symbol, (score.get(r.symbol) ?? 0) + r.n);
  return [...score.entries()]
    .filter(([s]) => fresh.has(s) && (!weekend || CRYPTO.test(s)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SYMBOLS)
    .map(([s]) => s);
}

const hm = (d: Date | null) => (d ? d.toISOString().slice(11, 16) : "-");

async function dayData(symbol: string, day: string) {
  const from = new Date(`${day}T00:00:00Z`), to = new Date(from.getTime() + 86400_000);
  const [snap] = await db().select().from(schema.marketSnapshots).where(eq(schema.marketSnapshots.symbol, symbol));
  const bias = await db()
    .select()
    .from(schema.marketBias)
    .where(and(eq(schema.marketBias.symbol, symbol), gte(schema.marketBias.createdAt, from), lt(schema.marketBias.createdAt, to)))
    .orderBy(schema.marketBias.createdAt)
    .limit(12);
  const trades = await db()
    .select()
    .from(schema.robotTrades)
    .where(and(eq(schema.robotTrades.symbol, symbol), gte(schema.robotTrades.closeAt, from), lt(schema.robotTrades.closeAt, to)))
    .orderBy(schema.robotTrades.openAt)
    .limit(60);
  const sigs = await db()
    .select()
    .from(schema.signals)
    .where(
      and(
        eq(schema.signals.symbol, symbol),
        or(and(gte(schema.signals.createdAt, from), lt(schema.signals.createdAt, to)), and(gte(schema.signals.closedAt, from), lt(schema.signals.closedAt, to))),
      ),
    )
    .orderBy(schema.signals.createdAt)
    .limit(20);
  const fichas = await db()
    .select({ slug: schema.cortexStrategies.slug, name: schema.cortexStrategies.name, status: schema.cortexStrategies.status, confluences: schema.cortexStrategies.confluences, entry: schema.cortexStrategies.entry })
    .from(schema.cortexStrategies)
    .where(and(sql`${symbol} = any(${schema.cortexStrategies.assets})`, inArray(schema.cortexStrategies.status, ["lab", "demo", "approved"])))
    .limit(15);
  const prev = await db()
    .select()
    .from(schema.cortexJournal)
    .where(and(eq(schema.cortexJournal.symbol, symbol), eq(schema.cortexJournal.status, "done"), lt(schema.cortexJournal.day, day)))
    .orderBy(desc(schema.cortexJournal.day))
    .limit(3);
  // contas viram "conta A, B, C..." (sem número de conta nem dado pessoal pra IA)
  const accs = new Map<string, string>();
  const acc = (l: string) => {
    if (!accs.has(l)) accs.set(l, String.fromCharCode(65 + (accs.size % 26)) + (accs.size >= 26 ? Math.floor(accs.size / 26) : ""));
    return accs.get(l)!;
  };
  const tradeLines = trades.map((t) => {
    const eng = (t.params as { engine?: number } | null)?.engine;
    const strat = t.slot === 9 ? "notícias" : t.slot === 11 ? "price action" : `estratégia ${t.slot + 1}${eng != null ? ` (motor: ${engText(engineDef(eng).name, "pt")})` : ""}`;
    return `conta ${acc(t.login)} | ${strat} | ${t.side === 0 ? "COMPRA" : "VENDA"} ${hm(t.openAt)}→${hm(t.closeAt)} UTC | ${t.openPrice}→${t.closePrice} | resultado ${t.net} | máx a favor ${t.mfe ?? "?"} | máx contra ${t.mae ?? "?"}`;
  });
  const sigLines = sigs.map(
    (s) =>
      `#${s.id} ${s.method ?? "manual"} ${s.side === 0 ? "COMPRA" : "VENDA"} ${hm(s.createdAt)} UTC | entrada ${s.entry} stop ${s.sl} TP1 ${s.tp1} TP2 ${s.tp2} | situação ${s.status}${s.resultPips != null ? ` (${s.resultPips} pips)` : ""}${s.closedAt ? ` encerrado ${hm(s.closedAt)}` : ""}`,
  );
  const wins = trades.filter((t) => Number(t.net) > 0).length;
  const stats = {
    trades: trades.length,
    wins,
    net: Math.round(trades.reduce((a, t) => a + Number(t.net), 0) * 100) / 100,
    accounts: accs.size,
    signals: sigs.length,
    signalWins: sigs.filter((s) => Number(s.resultPips ?? 0) > 0).length,
    bias: bias.length ? bias[bias.length - 1].bias : "-",
  };
  const text = [
    `ATIVO: ${symbol} | DIA: ${day} (UTC)`,
    `RESUMO DO MERCADO (velas fechadas, abertura,máxima,mínima,fechamento; a última vela do H1 é a mais recente de hoje):\n${snap?.text.slice(0, 9000) ?? "(sem resumo)"}`,
    `VIÉS DO TRADER SÊNIOR HOJE:\n${bias.map((b) => `${hm(b.createdAt)} UTC: ${b.bias} (${b.confidence}%) - ${String((b.analysis as { pt?: string }).pt ?? "").slice(0, 260)}`).join("\n") || "(nenhuma leitura hoje)"}`,
    `OPERAÇÕES DO ROBÔ FECHADAS HOJE (todas as contas; resultado em dinheiro de cada conta - compare pelo preço, máx a favor/contra):\n${tradeLines.join("\n") || "(nenhuma)"}`,
    `SINAIS DA SALA DE HOJE:\n${sigLines.join("\n") || "(nenhum)"}`,
    `FICHAS DO Ai X CORTEX PRA ESTE ATIVO (slug: nome - confluências):\n${fichas.map((f) => `${f.slug}: ${f.name} [${f.status}] - ${(f.confluences ?? f.entry ?? "").slice(0, 220)}`).join("\n") || "(nenhuma)"}`,
    prev.length ? `LIÇÕES DOS ÚLTIMOS DIÁRIOS DESTE ATIVO (veja se o padrão se repetiu):\n${prev.map((p) => `${p.day}: ${(p.lessons ?? []).map((l) => l.text).join(" / ")}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { text, stats };
}

const SYSTEM = `Você é o chefe de pesquisa de uma mesa profissional (forex, ouro, índices, cripto) e escreve o DIÁRIO DO MERCADO do fim do dia,
em português do Brasil, objetivo e honesto, pra uma empresa de robôs de trading aprender com cada dia. Você recebe os números exatos do
dia de UM ativo: velas D1/H4/H1, médias, RSI, ADX, ATR, máxima/mínima de ontem e da semana, o viés do trader sênior, as operações do
robô (todas as contas) e os sinais da sala, e as fichas de estratégia do Ai X Cortex pra esse ativo.

Escreva:
- summary: o que o mercado fez hoje (direção, amplitude em relação ao ATR, sessões que moveram, níveis tocados: máx/mín de ontem e da
  semana, médias, rompimentos e falsos rompimentos). 3-5 frases.
- biasCheck: o viés do trader sênior acertou? onde errou e qual sinal no gráfico mostrava isso antes. 1-3 frases. Sem viés: diga.
- tradesReview: por que as operações e os sinais deram certo ou errado, OLHANDO O PREÇO (entrada contra nível, contra tendência,
  horário, stop curto demais pro ATR, alvo longe demais, chegou perto do alvo e voltou = máx a favor alto) e o que teria feito dar certo.
  Agrupe operações iguais. Sem operações: diga o que teria sido uma boa e uma má entrada hoje.
- patterns: padrões e comportamentos do dia que valem guardar (ex.: "varreu a mínima de ontem na abertura de Londres e voltou").
- lessons: 0 a 3 lições, cada uma objetiva e TESTÁVEL (regra que o laboratório consegue medir em histórico), com "strategy" = slug da
  ficha do Cortex a que se aplica (ou null) e "test" = como testar. Não repita lição dos dias anteriores a menos que o padrão tenha se
  repetido (aí diga "repetiu"). Lição nunca vira regra sozinha: vai pro laboratório.
Use só os números recebidos. Não invente notícia nem preço. Sem hype.`;

const SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    biasCheck: { type: "string" },
    tradesReview: { type: "string" },
    patterns: { type: "string" },
    lessons: {
      type: "array",
      items: {
        type: "object",
        properties: { text: { type: "string" }, strategy: { type: ["string", "null"] }, test: { type: ["string", "null"] } },
        required: ["text", "strategy", "test"],
        additionalProperties: false,
      },
    },
  },
  required: ["summary", "biasCheck", "tradesReview", "patterns", "lessons"],
  additionalProperties: false,
};

async function writeOne(apiKey: string, id: number, symbol: string, day: string) {
  const { text, stats } = await dayData(symbol, day);
  try {
    const client = new Anthropic({ apiKey, timeout: 180_000, maxRetries: 2 });
    const r = await client.beta.messages.create({
      model: MODEL_FOR.cortex,
      max_tokens: 6000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: text }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    await logAiUsage("cortex", r.model, r.usage);
    if (r.stop_reason === "refusal" || r.stop_reason === "max_tokens") throw new Error(`IA parou: ${r.stop_reason}`);
    const out = JSON.parse(
      r.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join(""),
    ) as { summary: string; biasCheck: string; tradesReview: string; patterns: string; lessons: CortexLesson[] };
    await db()
      .update(schema.cortexJournal)
      .set({
        status: "done",
        summary: out.summary,
        biasCheck: out.biasCheck,
        tradesReview: out.tradesReview,
        patterns: out.patterns,
        lessons: (out.lessons ?? []).slice(0, 3),
        stats,
        error: null,
      })
      .where(eq(schema.cortexJournal.id, id));
  } catch (e) {
    await db()
      .update(schema.cortexJournal)
      .set({ status: "error", stats, error: String((e as Error).message ?? e).slice(0, 400) })
      .where(eq(schema.cortexJournal.id, id));
  }
}

// day = dia UTC; force = admin pediu agora (antes das 21:20 ou de novo). Só um por vez. Devolve os ativos que entraram na fila.
export async function runCortexJournal(opts: { day?: string; force?: boolean; symbols?: string[] } = {}) {
  if (RUNNING) return [];
  const key = await getAiKey();
  if (!key) return [];
  const day = opts.day ?? journalDay();
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  const list = opts.symbols ?? (await symbolsOf(day, dow === 0 || dow === 6));
  if (opts.force) await db().delete(schema.cortexJournal).where(and(eq(schema.cortexJournal.day, day), inArray(schema.cortexJournal.symbol, list.length ? list : ["-"])));
  // marca ANTES de ler (regra da casa: a rotina de cada minuto não pode repetir)
  const rows = list.length
    ? await db()
        .insert(schema.cortexJournal)
        .values(list.map((symbol) => ({ day, symbol })))
        .onConflictDoNothing()
        .returning({ id: schema.cortexJournal.id, symbol: schema.cortexJournal.symbol })
    : [];
  if (!rows.length) return [];
  RUNNING = true;
  void (async () => {
    try {
      for (const r of rows) await writeOne(key.key, r.id, r.symbol, day);
    } finally {
      RUNNING = false;
    }
  })();
  return rows.map((r) => r.symbol);
}

// rotina de cada minuto: depois das 21:20 UTC, uma vez por dia
export async function maybeRunJournal() {
  const now = new Date();
  if (now.getUTCHours() * 60 + now.getUTCMinutes() < 21 * 60 + 20) return;
  const day = journalDay(now);
  const cut = new Date(`${day}T21:20:00Z`);
  const [has] = await db()
    .select({ id: schema.cortexJournal.id })
    .from(schema.cortexJournal)
    .where(and(eq(schema.cortexJournal.day, day), gte(schema.cortexJournal.createdAt, cut)))
    .limit(1);
  if (has) return;
  // diário pedido à mão mais cedo (dia incompleto) é refeito com o dia inteiro
  await runCortexJournal({ day, force: true });
}

export async function journalList(opts: { symbol?: string; days?: number } = {}) {
  const since = journalDay(new Date(Date.now() - (opts.days ?? 14) * 86400_000));
  return db()
    .select()
    .from(schema.cortexJournal)
    .where(and(gte(schema.cortexJournal.day, since), opts.symbol ? eq(schema.cortexJournal.symbol, opts.symbol) : undefined))
    .orderBy(desc(schema.cortexJournal.day), schema.cortexJournal.symbol);
}

// lições do diário ligadas a uma ficha (pelo slug)
export async function lessonsFor(slug: string, limit = 20) {
  const rows = await db()
    .select({ day: schema.cortexJournal.day, symbol: schema.cortexJournal.symbol, lessons: schema.cortexJournal.lessons })
    .from(schema.cortexJournal)
    .where(and(eq(schema.cortexJournal.status, "done"), sql`${schema.cortexJournal.lessons} @> ${JSON.stringify([{ strategy: slug }])}::jsonb`))
    .orderBy(desc(schema.cortexJournal.day))
    .limit(limit);
  return rows.flatMap((r) => r.lessons.filter((l) => l.strategy === slug).map((l) => ({ ...l, day: r.day, symbol: r.symbol })));
}

// pro trader sênior: o que os últimos diários deste ativo ensinaram (curto)
export async function journalContext(symbol: string) {
  const rows = await db()
    .select()
    .from(schema.cortexJournal)
    .where(and(eq(schema.cortexJournal.symbol, symbol), eq(schema.cortexJournal.status, "done")))
    .orderBy(desc(schema.cortexJournal.day))
    .limit(3);
  if (!rows.length) return "";
  return rows
    .map((r) => `${r.day}: ${(r.patterns ?? "").slice(0, 220)}${r.lessons.length ? ` | Lições: ${r.lessons.map((l) => l.text).join(" / ").slice(0, 300)}` : ""}`)
    .join("\n");
}
