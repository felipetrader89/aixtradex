import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAiKey } from "@/lib/config";
import { logAiUsage, MODEL_FOR } from "@/lib/ai-usage";

// Ai X CORTEX (2026-12-11, pedido do Alesson: "o cérebro do negócio, onde eu vejo o que tem e acrescento de forma simples").
// FICHA de cada estratégia (fundamento, ativos, horários, confluências, entrada/saída, gerenciamento, ponto fraco, fontes, provas do
// laboratório e ao vivo, situação) + FONTES (link de vídeo/artigo, texto colado, PDF, pesquisa). Ao adicionar uma fonte, a IA lê,
// extrai as regras e cria a ficha ("em estudo") ou completa a ficha da mesma estratégia. Nada vira estratégia ativa sem teste:
// study (em estudo) -> lab (no laboratório) -> demo (nas demos) -> approved (aprovada); quem não passa vai pra tuning (em ajuste).
// 2026-12-11 (Alesson: "nenhuma poderia ser descartada, às vezes um ajuste faz total diferença"): NÃO existe mais "descartada" -
// a que não passa vai pra "em ajuste" e o laboratório testa variações (stop pela volatilidade, alvo 1:2 / 3:1, móvel em meio alvo,
// tendência, horário, outro ativo) até achar a versão que se paga.

export type CortexStatus = "study" | "lab" | "tuning" | "demo" | "approved";
export const CORTEX_STATUS: CortexStatus[] = ["study", "lab", "tuning", "demo", "approved"];
export const STATUS_LABEL: Record<CortexStatus, string> = {
  study: "Em estudo",
  lab: "No laboratório",
  tuning: "Em ajuste",
  demo: "Nas demos",
  approved: "Aprovada",
};
export const STATUS_ICON: Record<CortexStatus, string> = { study: "📚", lab: "🧪", tuning: "🔧", demo: "🖥️", approved: "✅" };
// regras de avanço (mostradas na página do Cortex e usadas na avaliação automática ao vivo)
export const ADVANCE_RULES: { st: CortexStatus; text: string }[] = [
  { st: "study", text: "Regras incompletas. Avança quando entrada, stop, alvo, ativo e horário ficam objetivos (pela IA, com fontes, ou à mão)." },
  { st: "lab", text: "Teste no histórico de 2024-26 em velas de 1 minuto, com custo, no ativo certo: AJUSTE em 2024-25 e PROVA em 2026 (dados que a estratégia nunca viu). Passa com resultado positivo no ajuste E na prova, 30+ operações na prova e fator 1,15+." },
  { st: "tuning", text: "Não passou do jeito que está: o laboratório testa variações - stop pela volatilidade do dia, alvo 1:2 ou 3:1, stop móvel em meio alvo, filtro de tendência, horário, outro ativo. Nada é descartado." },
  { st: "demo", text: "Passou no laboratório: vira motor no robô/sala, roda nas 3 demos e no testador do MT4 (todos os ticks). Avança sozinha com 30+ operações ao vivo e fator 1,2+." },
  { st: "approved", text: "Liberada pros clientes (Ai X Estratégias / sala de sinais). O Diário do mercado acompanha todo dia; se cair pra fator abaixo de 0,9 em 30+ operações, volta sozinha pra Em ajuste." },
];

// 2026-12-11: avaliação AO VIVO automática (rotina de cada minuto, 1x por hora): ficha ligada a uma estratégia do Ai X Estratégias
// (bankId) usa o resultado real de todas as contas nos últimos 30 dias.
export async function cortexAutoAdvance(): Promise<string[]> {
  const { bankLiveStats } = await import("@/lib/strategy-bank-stats");
  const live = await bankLiveStats(30);
  const rows = await db().select().from(schema.cortexStrategies);
  const moved: string[] = [];
  for (const r of rows) {
    if (!r.bankId || (r.status !== "demo" && r.status !== "approved")) continue;
    const l = live[r.bankId];
    if (!l || l.n < 30 || l.pf == null) continue;
    const to: CortexStatus | null = r.status === "demo" && l.pf >= 1.2 ? "approved" : l.pf < 0.9 ? "tuning" : null;
    if (!to) continue;
    const entry = {
      at: new Date().toISOString(),
      title: `Ao vivo, 30 dias (${l.accounts} conta(s)) - avaliação automática`,
      where: "contas reais e demo",
      trades: l.n,
      winRate: Math.round(l.winRate * 10) / 10,
      result: `fator ${l.pf.toFixed(2)}`,
      verdict: to === "approved" ? ("pass" as const) : ("fail" as const),
      note: to === "approved" ? "passou de Nas demos para Aprovada" : "voltou para Em ajuste",
    };
    await db()
      .update(schema.cortexStrategies)
      .set({ status: to, lab: [entry, ...(r.lab ?? [])], updatedAt: new Date() })
      .where(eq(schema.cortexStrategies.id, r.id));
    moved.push(`${r.name} -> ${STATUS_LABEL[to]}`);
  }
  return moved;
}
export type CortexFields = {
  name: string;
  method: string | null;
  assets: string[];
  timeframe: string | null;
  sessions: string | null;
  fundamentals: string | null;
  confluences: string | null;
  entry: string | null;
  exits: string | null;
  management: string | null;
  weak: string | null;
};
export const FIELD_LABEL: Record<Exclude<keyof CortexFields, "name" | "assets">, string> = {
  method: "Método",
  timeframe: "Tempo gráfico",
  sessions: "Horários / sessões",
  fundamentals: "Fundamento (por que funciona)",
  confluences: "Confluências obrigatórias antes de abrir",
  entry: "Entrada",
  exits: "Stop, alvo e saídas",
  management: "Gerenciamento (risco, parciais, stop móvel)",
  weak: "Ponto fraco e como tratar",
};

export const slugOf = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || `estrategia-${Date.now()}`;

export async function cortexList() {
  const rows = await db().select().from(schema.cortexStrategies).orderBy(desc(schema.cortexStrategies.updatedAt));
  const counts = await db()
    .select({ id: schema.cortexSources.strategyId, n: sql<number>`count(*)::int` })
    .from(schema.cortexSources)
    .groupBy(schema.cortexSources.strategyId);
  return rows.map((r) => ({ ...r, sources: counts.find((c) => c.id === r.id)?.n ?? 0 }));
}

export async function cortexGet(id: number) {
  const [row] = await db().select().from(schema.cortexStrategies).where(eq(schema.cortexStrategies.id, id));
  if (!row) return null;
  const sources = await db().select().from(schema.cortexSources).where(eq(schema.cortexSources.strategyId, id)).orderBy(desc(schema.cortexSources.createdAt));
  return { ...row, sourcesList: sources };
}

export async function cortexRecentSources(limit = 20) {
  return db().select().from(schema.cortexSources).orderBy(desc(schema.cortexSources.createdAt)).limit(limit);
}

// ---------------------------------------------------------------- leitura pela IA
const SYSTEM = `Você é o pesquisador-chefe de uma mesa de traders profissionais (forex, ouro, índices, cripto). Sua tarefa é ler uma
fonte (vídeo, artigo, PDF ou texto) sobre uma estratégia de trading e extrair as REGRAS de forma objetiva e testável, em português
do Brasil, sem hype e sem inventar. Se a fonte não disser algo, escreva "não informado pela fonte" naquele campo.
Cada estratégia tem o seu fundamento e o seu ativo: registre exatamente em quais ativos e horários o autor usa.
Responda SOMENTE com um JSON:
{"name": "nome curto da estratégia", "match": "slug de uma ficha existente se for A MESMA estratégia, senão null",
 "method": "tendência | retração | rompimento | reversão | faixa/range | notícias | smart money | scalp | outro",
 "assets": ["XAUUSD", "EURUSD", ...] (SÓ os códigos dos ativos, ex. XAUUSD, EURUSD, US30, NAS100, BTCUSD - nada de frases aqui; observações sobre ativos vão no "notes"),
 "timeframe": "...", "sessions": "...", "notes": "observações (ex.: ativos que a fonte não cita, adaptações nossas)",
 "fundamentals": "por que funciona (2-4 frases)", "confluences": "o que precisa estar presente antes de abrir (lista curta)",
 "entry": "gatilho exato de entrada", "exits": "stop, alvo(s), saída por tempo", "management": "risco por operação, parciais, stop móvel, regra 1:2 / 3:1",
 "weak": "quando falha e como o autor trata", "summary": "resumo da fonte em 3-5 frases", "title": "título da fonte",
 "testable": "o que o laboratório precisa testar (regras objetivas)",
 "confidence": "o que está CONFIRMADO por 2+ fontes independentes, o que só 1 fonte diz e o que NÃO foi confirmado (com os números)",
 "sources": [{"url": "...", "kind": "autor | aluno | código | livro | artigo | fórum | vídeo", "note": "o que essa fonte confirmou"}]}`;

const RESEARCH_HOW = `Como pesquisar (faça como um pesquisador profissional, não desista na primeira busca):
1. Fontes do PRÓPRIO AUTOR primeiro: vídeos dele no YouTube (leia título, descrição, capítulos e procure a TRANSCRIÇÃO - ex.: buscar
   "transcrição"/"transcript" + título, sites de transcrição, legendas), lives, entrevistas e podcasts, posts e comentários dele em redes
   sociais e fóruns, livro, site e aulas gratuitas. Curso pago não é o fim: o autor costuma explicar as regras em conteúdo aberto.
2. Depois alunos e implementações: resumos detalhados, apostilas públicas, e CÓDIGO aberto (indicadores do TradingView em Pine Script,
   robôs MQL4/MQL5 no GitHub/MQL5 Market com manual) - código mostra os números exatos.
3. Busque no idioma do autor E em inglês/espanhol, com o nome do método + termos técnicos (ex.: "canal de referência", "zona neutra",
   "projeção 50%", "região de congestão").
4. Leia as páginas (web_fetch), não só os trechos da busca. Confirme cada número em 2+ fontes independentes; se divergirem, diga as versões.
5. No campo "confidence" diga com honestidade o que ficou confirmado e o que não.`;

type Extracted = CortexFields & {
  match: string | null;
  summary: string;
  title: string;
  testable: string;
  notes: string;
  confidence: string;
  sources: { url: string; kind: string; note: string }[];
};

// 2026-12-11: o campo ativos aceita SÓ códigos conhecidos (par de moedas, metal, cripto, índice, petróleo) - a IA às vezes punha
// frases ali e viravam "códigos" gigantes. Exportado pra limpar fichas antigas.
const CCY = "EUR|USD|GBP|JPY|AUD|NZD|CAD|CHF|SEK|NOK|SGD|HKD|MXN|ZAR|TRY|PLN|CNH";
const ASSET_RE = new RegExp(
  `^((${CCY}|XAU|XAG|XPT|XPD)(${CCY})|(BTC|ETH|SOL|LTC|XRP|ADA|DOGE|BNB)(USD|USDT)?|US30|US100|NAS100|USTEC|US500|SPX500|GER40|DE40|GER30|UK100|FRA40|EU50|STOXX50|JP225|HK50|AUS200|XTIUSD|XBRUSD|USOIL|UKOIL|WTI|BRENT|NGAS|DXY)$`,
);
export function cleanAssets(list: unknown[]): string[] {
  const out = new Set<string>();
  for (const a of list)
    for (const t of String(a).toUpperCase().split(/[^A-Z0-9]+/)) {
      if (ASSET_RE.test(t)) out.add(t);
      // colado sem espaço (ex.: "NAS100NQ", "US500ES"): pega o código conhecido do começo
      else for (const k of ["NAS100", "US500", "US100", "US30", "SPX500", "GER40", "UK100", "JP225"]) if (t.startsWith(k)) out.add(k);
    }
  return [...out].slice(0, 20);
}

export async function cortexExtract(input: { kind: "video" | "article" | "text" | "pdf" | "research"; url?: string; text?: string; pdfBase64?: string; existing: { slug: string; name: string }[] }): Promise<Extracted> {
  const key = await getAiKey();
  if (!key) throw new Error("Sem chave de IA configurada (Admin → Configurações).");
  const client = new Anthropic({ apiKey: key.key, timeout: 240_000, maxRetries: 1 });
  const list = input.existing.map((e) => `${e.slug}: ${e.name}`).join("\n") || "(nenhuma ainda)";
  const ask =
    input.kind === "video"
      ? `Fonte: VÍDEO em ${input.url}. Leia a página (título, descrição, capítulos) e busque a TRANSCRIÇÃO ou as legendas do vídeo e outros vídeos/posts do mesmo autor que expliquem as mesmas regras.${input.text ? `\nAnotações do admin: ${input.text}` : ""}\n\n${RESEARCH_HOW}`
      : input.kind === "article"
        ? `Fonte: ARTIGO em ${input.url}. Leia a página inteira.${input.text ? `\nAnotações do admin: ${input.text}` : ""}`
        : input.kind === "research"
          ? `Pesquisa: ${input.text}. Busque as regras ORIGINAIS da estratégia (autor/fonte de referência) com os números exatos, e como traders profissionais aplicam.\n\n${RESEARCH_HOW}`
          : input.kind === "pdf"
            ? `Fonte: PDF anexado.${input.text ? `\nAnotações do admin: ${input.text}` : ""}`
            : `Fonte: TEXTO colado pelo admin:\n${(input.text ?? "").slice(0, 60000)}`;
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.pdfBase64) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64 } });
  content.push({ type: "text", text: `${ask}\n\nFichas que já existem no Cortex (slug: nome):\n${list}` });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content }];
  const web = input.kind === "video" || input.kind === "article" || input.kind === "research";
  for (let round = 0; round < 10; round++) {
    const r = await client.beta.messages.create({
      model: MODEL_FOR.cortex,
      max_tokens: 12000,
      system: SYSTEM,
      ...(web
        ? {
            tools: [
              // 2026-12-11: pesquisa funda (o Fimathe ficou incompleto com 5 buscas)
              { type: "web_search_20260209", name: "web_search", max_uses: input.kind === "article" ? 4 : input.kind === "video" ? 12 : 20 },
              { type: "web_fetch_20260209", name: "web_fetch", max_uses: input.kind === "article" ? 6 : 12 },
            ],
          }
        : {}),
      messages,
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    await logAiUsage("cortex", r.model, r.usage);
    if (r.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: r.content as Anthropic.Beta.BetaContentBlockParam[] });
      continue;
    }
    if (r.stop_reason === "refusal") throw new Error("A IA recusou ler esta fonte.");
    const text = r.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join("")
      .trim();
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("A IA não devolveu as regras (fonte sem conteúdo legível?).");
    const j = JSON.parse(m[0]) as Partial<Extracted>;
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 4000) : null);
    return {
      name: str(j.name) ?? "Estratégia sem nome",
      match: str(j.match),
      method: str(j.method),
      // 2026-12-11: só códigos de ativo (3 a 10 letras/números); a IA às vezes punha frases aqui e virava um código gigante
      assets: Array.isArray(j.assets) ? cleanAssets(j.assets) : [],
      timeframe: str(j.timeframe),
      sessions: str(j.sessions),
      fundamentals: str(j.fundamentals),
      confluences: str(j.confluences),
      entry: str(j.entry),
      exits: str(j.exits),
      management: str(j.management),
      weak: str(j.weak),
      summary: str(j.summary) ?? "",
      title: str(j.title) ?? "",
      testable: str(j.testable) ?? "",
      notes: str((j as { notes?: unknown }).notes) ?? "",
      confidence: str((j as { confidence?: unknown }).confidence) ?? "",
      sources: Array.isArray((j as { sources?: unknown }).sources)
        ? ((j as { sources: unknown[] }).sources as { url?: unknown; kind?: unknown; note?: unknown }[])
            .filter((x) => x && typeof x.url === "string")
            .slice(0, 20)
            .map((x) => ({ url: String(x.url).slice(0, 500), kind: String(x.kind ?? "").slice(0, 30), note: String(x.note ?? "").slice(0, 300) }))
        : [],
    };
  }
  throw new Error("A leitura demorou demais. Tente de novo.");
}

const researchNote = (x: Extracted) => {
  if (!x.confidence && !x.sources.length) return "";
  const d = new Date().toISOString().slice(0, 10).split("-").reverse().join("/");
  return [`[${d}] CONFIANÇA: ${x.confidence || "-"}`, x.sources.length ? `Fontes: ${x.sources.map((f) => `${f.kind ? `(${f.kind}) ` : ""}${f.url}${f.note ? ` - ${f.note}` : ""}`).join(" | ")}` : ""]
    .filter(Boolean)
    .join("\n");
};

// Grava a fonte e cria/completa a ficha. Campos da ficha existente só são preenchidos onde estão vazios (o admin manda no texto).
export async function cortexAddSource(input: { kind: "video" | "article" | "text" | "pdf" | "research"; url?: string; text?: string; pdfBase64?: string; title?: string; by: string }) {
  const existing = await db().select({ id: schema.cortexStrategies.id, slug: schema.cortexStrategies.slug, name: schema.cortexStrategies.name }).from(schema.cortexStrategies);
  const [src] = await db()
    .insert(schema.cortexSources)
    .values({ kind: input.kind, url: input.url ?? null, title: input.title ?? null, createdBy: input.by, status: "pending" })
    .returning({ id: schema.cortexSources.id });
  try {
    const x = await cortexExtract({ ...input, existing });
    const target = existing.find((e) => e.slug === x.match) ?? existing.find((e) => e.slug === slugOf(x.name));
    let strategyId: number;
    const fields = {
      method: x.method,
      timeframe: x.timeframe,
      sessions: x.sessions,
      fundamentals: x.fundamentals,
      confluences: x.confluences,
      entry: x.entry,
      exits: x.exits,
      management: x.management,
      weak: x.weak,
    };
    if (target) {
      strategyId = target.id;
      const [cur] = await db().select().from(schema.cortexStrategies).where(eq(schema.cortexStrategies.id, target.id));
      const fill: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) if (v && !(cur as Record<string, unknown>)[k]) fill[k] = v;
      const assets = [...new Set([...(cur?.assets ?? []), ...x.assets])];
      const add = researchNote(x);
      if (add) fill.notes = [cur?.notes, add].filter(Boolean).join("\n\n").slice(-12000);
      await db()
        .update(schema.cortexStrategies)
        .set({ ...fill, assets, updatedAt: new Date() })
        .where(eq(schema.cortexStrategies.id, target.id));
    } else {
      let slug = slugOf(x.name);
      if (existing.some((e) => e.slug === slug)) slug = `${slug}-${Date.now() % 10000}`;
      const [row] = await db()
        .insert(schema.cortexStrategies)
        .values({ slug, name: x.name.slice(0, 120), status: "study", assets: x.assets, ...fields, notes: [x.testable && `O que testar: ${x.testable}`, x.notes, researchNote(x)].filter(Boolean).join("\n\n") || null })
        .returning({ id: schema.cortexStrategies.id });
      strategyId = row.id;
    }
    await db()
      .update(schema.cortexSources)
      .set({ strategyId, status: "done", summary: x.summary, title: input.title || x.title || null, extracted: x as unknown as Record<string, unknown> })
      .where(eq(schema.cortexSources.id, src.id));
    return { ok: true as const, strategyId, created: !target };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    await db().update(schema.cortexSources).set({ status: "error", error: msg.slice(0, 500) }).where(eq(schema.cortexSources.id, src.id));
    return { ok: false as const, error: msg };
  }
}
