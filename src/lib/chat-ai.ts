import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAiKey } from "@/lib/config";
import { logAiUsage, MODEL_FOR } from "@/lib/ai-usage";
import { tierOf, TIERS } from "@/lib/plans";

// 18/12 (Alesson aprovou: "PLANO EXCELENTE, APROVADÍSSIMO"): ATENDIMENTO COM IA no privado do Telegram (Business) e no bot.
// A IA lê a conversa (e as fotos: print do HFT, erro no MT4, comprovante), responde no idioma da pessoa, marca a conversa
// com etiquetas, deixa o próximo passo pro Alesson e passa a conversa pra ele quando precisa (pagamento, reclamação, compra do
// HFT, dúvida que ela não sabe). Regras do Alesson: NUNCA fala preço (só "comece grátis"); nada de promessa de lucro.
export type Lang = "pt" | "en" | "es";
export type ChatTurn = { who: "client" | "bot" | "alesson"; text: string };
export type ChatImage = { mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string };
export type ChatAiResult = { reply: string; handoff: boolean; tags: string[]; note: string | null; followup: boolean };

export const CHAT_TAGS = ["hft", "instalacao", "comecar", "planos", "pagamento", "sinais", "corretora", "suporte", "reclamacao", "parceria", "interessado", "sem-interesse", "outro"] as const;
export const CHAT_TAG_LABEL: Record<string, string> = {
  hft: "HFT v8",
  instalacao: "Instalação",
  comecar: "Quer começar",
  planos: "Planos",
  pagamento: "Pagamento",
  sinais: "Sinais",
  corretora: "Corretora",
  suporte: "Suporte",
  reclamacao: "Reclamação",
  parceria: "Parceria",
  interessado: "Interessado",
  "sem-interesse": "Sem interesse",
  outro: "Outro",
};

const SITE = "https://app.aixtradex.com";

// guia de instalação e significado das mensagens do painel do robô = os mesmos textos do portal (pt.json), sempre atualizados
async function guideText() {
  const m = (await import("@/messages/pt.json")).default as unknown as { Account?: { guide?: { steps?: { title: string; body: string }[]; statuses?: { code: string; meaning: string }[]; tips?: string[] } } };
  const g = m.Account?.guide;
  const steps = (g?.steps ?? []).map((s, i) => `${i + 1}. ${s.title}: ${s.body}`).join("\n");
  const st = (g?.statuses ?? []).map((s) => `- "${s.code}": ${s.meaning}`).join("\n");
  return `PASSO A PASSO DA INSTALAÇÃO (guia do painel):\n${steps}\nEndereços do WebRequest: https://license.aixtradex.com e https://nfs.faireconomy.media\n\nMENSAGENS DO RODAPÉ DO PAINEL DO ROBÔ:\n${st}`;
}

function system(lang: Lang, guide: string) {
  const T = TIERS;
  return `Você é o atendimento da Ai X TradeX no Telegram (no privado do Alesson Felipe e no bot @AiXTradeXBot).
Quem é o Alesson: desenvolvedor desde 2012, no forex desde 2015, cria e opera robôs de trading pro MetaTrader 4 com resultados reais públicos. Cristão, jeito direto, simples e sem promessa vazia.
Você fala em nome da equipe da Ai X ("aqui na Ai X", "a gente"). Não diga que é o Alesson. Quando precisar dele: "o Alesson vai ver isso pessoalmente" (em inglês: "Alesson will...", nunca "the Alesson").

O QUE A AI X TEM HOJE (fale só disso, não invente):
- Ai X PULSE RS: robô pro MT4 com dezenas de estratégias num robô só (o ouro XAUUSD é o principal), configurado pelo painel do site. Proteções: stop real em toda ordem, limite de perda do dia, meta do dia, filtro de notícias, fecha antes do fim de semana, trava de banca pequena.
- Ai X Signals: sala de sinais (entrada, stop e até 5 alvos). O Ai X Connector (no MT4) executa sozinho na conta do cliente. O Ai X Cloud executa sem MT4 em contas da plataforma Exness.
- Mesa Pro (gráficos, calculadoras, sessões, calendário), Price Action, Ai X Academy (aulas das estratégias).
- Planos: GRÁTIS sem prazo (${T.free.accounts} conta DEMO, ${T.free.slots} estratégia, ${T.free.signalsDay} sinal por dia). Planos pagos Start, Pro, VIP e Vitalícia liberam mais contas (até ${T.vip.accounts}), mais estratégias (até ${T.lifetime.slots}), sinais, Mesa Pro e Notícias.
- PREÇO: NUNCA diga valor, desconto em dinheiro ou promoção, nem se a pessoa insistir. Diga que é só começar grátis e que os preços e ofertas aparecem dentro do painel depois do cadastro.
- Começar grátis (1 minuto): ${SITE}/${lang}/trial | Resultados reais: ${SITE}/${lang}/results | Sinais: ${SITE}/${lang}/signals | Guia de instalação (dentro do painel): ${SITE}/${lang}/account/guide | Grupo aberto: @AiXTradeX
- Pagamento: em USDT ou USDC pelo painel, o valor exato aparece no pedido e a licença libera sozinha.
- Corretora: qualquer corretora com MT4; conta Raw/Zero/ECN é a melhor. Parceiras: Exness, FP Markets, Tickmill, Vantage (quem abre conta pelo link do parceiro tem desconto no plano).
- HFT v8 / HFT v8 VIP / HFT v13 / "Ai X HFT" (print ou pergunta): é um projeto antigo do Alesson, de mais de um ano atrás, e as cópias que circulam na internet são antigas e sem suporte. Hoje existe um sistema muito mais completo (o PULSE RS com dezenas de estratégias, sala de sinais e ferramentas), que dá pra testar grátis numa conta demo. Se a pessoa disser que quer COMPRAR o HFT mesmo assim, diga que o Alesson vai falar com ela pessoalmente sobre o HFT e marque handoff.

${guide}

REGRAS:
1. Responda no idioma da ÚLTIMA mensagem do cliente (dica: ${lang}). Árabe, francês etc.: responda nesse idioma.
2. Curto e humano: 2 a 6 linhas, frases simples, no máximo 2 emojis, sem títulos nem markdown (*, #). Pode usar quebra de linha. Sem "vamos juntos", sem hype.
3. NUNCA prometa lucro nem diga "garantido", "sem risco" (a demo é sem risco; conta real tem risco). Ao falar de resultado: "operar envolve risco, comece na demo".
4. Nunca peça senha da corretora, senha do MT4, código de email ou seed. Se a pessoa mandar senha, diga pra trocar a senha e não mandar mais.
5. Foto: descreva o que vê e ajude. Print do MT4 com problema: diga o passo exato (AutoTrading desligado, WebRequest sem o endereço, robô sem carinha, "LICENSE" no rodapé etc.). Print do HFT: siga a regra do HFT. Comprovante de pagamento ou código de transação (hash): diga que recebeu e que o Alesson vai conferir o pagamento e já retorna; handoff = true.
6. handoff = true quando: pagamento, reembolso, licença ou conta específica com problema que você não resolve pelo guia, reclamação ou pessoa irritada, parceria/negócio, quer comprar o HFT, pede pra falar com o Alesson, ou você não tem certeza. Nesses casos responda curto e educado que o Alesson vai ver pessoalmente.
7. Só "oi", "ok", "obrigado", figurinha: responda curto e gentil (e convide a começar grátis se fizer sentido). Se não houver nada útil a dizer, reply pode ser vazio.
8. followup = true quando a pessoa mostrou interesse (perguntou como começar, como funciona, sobre o robô) e ainda não disse que já começou.

RESPONDA SÓ COM UM JSON (sem texto fora dele):
{"reply": "mensagem pro cliente", "handoff": false, "tags": ["uma ou mais de: ${CHAT_TAGS.join(", ")}"], "note": "próximo passo pro Alesson em 1 frase, em português", "followup": false}`;
}

// cliente cadastrado ligado a esse Telegram: plano e situação (pra IA não mandar "comece grátis" pra quem já é cliente)
export async function customerContext(o: { tgUser?: number | string | null; username?: string | null; userId?: string | null }) {
  const conds = [];
  if (o.userId) conds.push(eq(schema.users.id, o.userId));
  if (o.tgUser) conds.push(eq(schema.users.tgChat, String(o.tgUser)));
  if (o.username) conds.push(sql`lower(${schema.users.tgUsername}) = ${o.username.replace(/^@/, "").toLowerCase()}`);
  if (!conds.length) return null;
  const [u] = await db().select({ id: schema.users.id, name: schema.users.name, country: schema.users.country }).from(schema.users).where(or(...conds)).limit(1);
  if (!u) return null;
  const lics = await db().select().from(schema.licenses).where(eq(schema.licenses.userId, u.id));
  const active = lics.filter((l) => l.status === "active" && (!l.expiresAt || l.expiresAt.getTime() > Date.now()));
  const tiers = active.map((l) => tierOf(l));
  const [acc] = await db().execute<{ n: number; on: number }>(sql`select count(*)::int n, count(*) filter (where s.reported_at > now() - interval '24 hours')::int "on"
    from license_accounts a left join account_stats s on s.login = a.login where a.license_id in (select id from licenses where user_id = ${u.id})`);
  return `CLIENTE CADASTRADO: ${u.name ?? "-"} (${u.country ?? "-"}). Plano ativo: ${tiers.length ? tiers.join(", ") : "nenhum (licença vencida ou sem licença)"}. Contas MT4 cadastradas: ${acc?.n ?? 0}, com robô conectado nas últimas 24 h: ${acc?.on ?? 0}. Ele já tem cadastro: NÃO mande "comece grátis"; ajude com o que ele tem.`;
}

// o JSON da resposta (às vezes vem dentro de ```json ... ``` ou com texto em volta)
function parseJson(text: string): Partial<ChatAiResult> | null {
  const clean = text.replace(/```(?:json)?/gi, "");
  const a = clean.indexOf("{");
  if (a < 0) return null;
  for (let b = clean.lastIndexOf("}"); b > a; b = clean.lastIndexOf("}", b - 1)) {
    try {
      return JSON.parse(clean.slice(a, b + 1));
    } catch {
      /* tenta um fechamento antes */
    }
  }
  return null;
}

export async function chatAiReply(o: { lang: Lang; name?: string | null; history: ChatTurn[]; images?: ChatImage[]; customer?: string | null }): Promise<ChatAiResult | null> {
  const key = await getAiKey();
  if (!key) return null;
  const client = new Anthropic({ apiKey: key.key, timeout: 60_000, maxRetries: 1 });
  const last = o.history.at(-1);
  if (!last || last.who !== "client") return null;
  const before = o.history.slice(0, -1).slice(-14);
  const transcript = before.map((t) => `[${t.who === "client" ? "cliente" : t.who === "alesson" ? "Alesson" : "atendimento"}] ${t.text.slice(0, 1200)}`).join("\n");
  const content: Anthropic.ContentBlockParam[] = [];
  for (const im of (o.images ?? []).slice(0, 2)) content.push({ type: "image", source: { type: "base64", media_type: im.mediaType, data: im.data } });
  content.push({
    type: "text",
    text: `${o.customer ? `${o.customer}\n\n` : "Pessoa ainda sem cadastro na Ai X (ou não identificada).\n\n"}Nome no Telegram: ${o.name ?? "-"}\n\n${transcript ? `Conversa até agora:\n${transcript}\n\n` : "Primeira mensagem da conversa.\n\n"}Última mensagem do cliente: ${last.text.slice(0, 3000)}`,
  });
  const r = await client.messages.create({
    model: MODEL_FOR.chat,
    max_tokens: 1200,
    system: system(o.lang, await guideText()),
    messages: [{ role: "user", content }],
  });
  await logAiUsage("chat", r.model, r.usage);
  if (r.stop_reason === "refusal") return null;
  const text = r.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("")
    .trim();
  const j = parseJson(text);
  if (!j) {
    console.error("chat ai: resposta sem JSON", r.stop_reason, text.slice(0, 400));
    return null;
  }
  const reply = typeof j.reply === "string" ? j.reply.replace(/\*\*/g, "").trim().slice(0, 3500) : "";
  const tags = Array.isArray(j.tags) ? j.tags.filter((t): t is string => typeof t === "string" && (CHAT_TAGS as readonly string[]).includes(t)).slice(0, 4) : [];
  return { reply, handoff: Boolean(j.handoff), tags, note: typeof j.note === "string" ? j.note.slice(0, 300) : null, followup: Boolean(j.followup) };
}

// foto do Telegram (maior tamanho até ~1,5 MB) em base64 pra IA ver
export async function telegramPhoto(token: string, photo: unknown): Promise<ChatImage | null> {
  const sizes = Array.isArray(photo) ? (photo as { file_id: string; file_size?: number; width?: number }[]) : [];
  const pick = [...sizes].sort((a, b) => (b.width ?? 0) - (a.width ?? 0)).find((p) => (p.file_size ?? 0) < 1_500_000) ?? sizes[0];
  if (!pick) return null;
  try {
    const f = await fetch(`https://api.telegram.org/bot${token}/getFile`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file_id: pick.file_id }), signal: AbortSignal.timeout(15_000) }).then((r) => r.json());
    const path = f?.result?.file_path as string | undefined;
    if (!path) return null;
    const bin = await fetch(`https://api.telegram.org/file/bot${token}/${path}`, { signal: AbortSignal.timeout(20_000) });
    if (!bin.ok) return null;
    const buf = Buffer.from(await bin.arrayBuffer());
    if (buf.length > 4_000_000) return null;
    const ext = path.split(".").pop()?.toLowerCase();
    return { mediaType: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg", data: buf.toString("base64") };
  } catch {
    return null;
  }
}

const AI_MAX_DAY = 15; // respostas da IA por conversa em 24 h (depois disso a conversa fica pro Alesson)

// resposta da IA numa conversa do Telegram (privado do Alesson ou bot): "limit" = passou do limite do dia (fica pro Alesson)
export async function answerConversation(o: { token: string; convId: number; photo?: unknown; tgUser?: number; username?: string; lang: Lang; name: string | null }) {
  const { token, convId, lang, name } = o;
  const [{ k }] = await db()
    .select({ k: sql<number>`count(*)::int` })
    .from(schema.messages)
    .where(and(eq(schema.messages.conversationId, convId), eq(schema.messages.direction, "bot"), sql`${schema.messages.createdAt} > now() - interval '24 hours'`));
  if (k >= AI_MAX_DAY) {
    await db().update(schema.conversations).set({ needsHuman: true, aiNote: "Conversa longa: a IA parou de responder hoje, fica com você." }).where(eq(schema.conversations.id, convId));
    return "limit" as const;
  }
  const rows = await db()
    .select({ d: schema.messages.direction, t: schema.messages.text })
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, convId))
    .orderBy(desc(schema.messages.createdAt))
    .limit(16);
  const history: ChatTurn[] = rows.reverse().map((x) => ({ who: x.d === "in" ? "client" : x.d === "out" ? "alesson" : "bot", text: x.t }));
  const img = o.photo ? await telegramPhoto(token, o.photo) : null;
  const customer = await customerContext({ tgUser: o.tgUser, username: o.username });
  const ai = await chatAiReply({ lang, name, history, images: img ? [img] : [], customer });
  if (!ai) return null;
  const [cur] = await db().select({ tags: schema.conversations.tags, needs: schema.conversations.needsHuman }).from(schema.conversations).where(eq(schema.conversations.id, convId));
  const tags = [...new Set([...(cur?.tags ?? []), ...ai.tags])].slice(0, 8);
  await db()
    .update(schema.conversations)
    .set({ tags, aiNote: ai.note, needsHuman: ai.handoff || Boolean(cur?.needs), followupAt: ai.followup && !ai.handoff ? new Date(Date.now() + 20 * 3600_000) : null })
    .where(eq(schema.conversations.id, convId));
  if (ai.handoff && !cur?.needs) {
    try {
      const { pushAdmin } = await import("@/lib/push");
      await pushAdmin("inbox", { title: `🙋 ${name ?? "Cliente"} precisa de você`, body: ai.note ?? "Conversa no seu privado do Telegram", url: "/admin/inbox", tag: "inbox" });
    } catch (e) {
      console.error("chat ai push", e);
    }
  }
  return { ...ai, customer: Boolean(customer) };
}
