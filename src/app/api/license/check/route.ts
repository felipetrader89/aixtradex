import { accountGoal } from "@/lib/signal-audit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NEWS_MIN_ROBOT, cleanNewsStrategy, limitSlots } from "@/lib/robot-options";
import { allowedSlotsForLogin } from "@/lib/addons";
import { checkLicense } from "@/lib/licensing";
import { parseReport, saveReport, validReportSignature } from "@/lib/account-stats";
import { MT4_LOGIN, PRODUCT, TIERS } from "@/lib/plans";
import { configPayload, fitToRobot, getRobotConfig } from "@/lib/robot-settings";
import { robotAtLeast } from "@/lib/robot-version";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// versão do robô que está rodando na conta: a que veio na chamada (&v=) ou a última que ele mandou no relatório
async function runningVersion(product: string, login: string, v: string | null) {
  if (v && /v\d+\.\d+/.test(v)) return v;
  const [st] = await db()
    .select({ v: schema.accountStats.eaVersion })
    .from(schema.accountStats)
    .where(and(eq(schema.accountStats.product, product), eq(schema.accountStats.login, login)));
  return st?.v ?? null;
}
// configuração que vai pro robô: só as vagas do plano, o que a versão dele entende e - 2026-12-14 planos novos - a estratégia de
// notícias DESLIGADA (ns=0) pra quem o plano não inclui (sem a chave o robô usaria a do gráfico)
async function robotConfigFor(product: string, account: string, v: string | null) {
  const { loginTier } = await import("@/lib/signals");
  let c = limitSlots(await getRobotConfig(product, account), await allowedSlotsForLogin(account));
  const ver = await runningVersion(product, account, v);
  if (!TIERS[await loginTier(account)].news) c = { ...c, newsStrategy: { ...cleanNewsStrategy(c.newsStrategy ?? {}), on: false } };
  // 2026-12-15: o modo antigo da estratégia de notícias (ordens antes da notícia) perdeu no laboratório - robô sem o modo novo
  // (v7.9.23) recebe a estratégia DESLIGADA sempre (até quem ligou pelo gráfico), nunca mais o modo antigo
  if (!robotAtLeast(ver ?? "", NEWS_MIN_ROBOT)) c = { ...c, newsStrategy: { ...cleanNewsStrategy(c.newsStrategy ?? {}), on: false } };
  return fitToRobot(c, ver, robotAtLeast);
}
import { noteRobotLevel, pendingScan, saveTrades, scanReport } from "@/lib/intelligence";
import { saveBrokerSymbols, symbolsRefreshPending } from "@/lib/broker-symbols";
import { maybeAutoRun, planScanFinished } from "@/lib/plan";
import { biasForConfig, handleSnapshot } from "@/lib/market-bias";
import { maybeReviewPending, reviewClosedTrades } from "@/lib/trade-review";
import { pushClosedTrades, pushConnectorTrades } from "@/lib/push";
import { savePositions } from "@/lib/live";
import { nextCommand, noteRemote } from "@/lib/remote";
import { accountActive, connectorFeed, engineCommand, saveConnectorLive, saveConnectorTrades } from "@/lib/signals";
import { blockedBySunset, connectorBlocked } from "@/lib/robot-update";

// Consulta feita pelo robô (MQL4 WebRequest):
//   GET /api/license/check?account=12345678&product=pulse-rs&nonce=abc123&v=1.00&server=Broker-Live
// Resposta em texto simples, fácil de ler no MQL4:
//   STATUS|plano|vencimento_unix|hora_servidor_unix|assinatura
// STATUS: ACTIVE, EXPIRED, SUSPENDED, NOT_FOUND ou ERROR. Vencimento 0 = vitalícia.
// Assinatura = HMAC-SHA256(LICENSE_SECRET, "conta|STATUS|plano|vencimento|hora|nonce") em hex,
// pra ninguém conseguir fingir ser o servidor (o nonce muda a cada consulta).
// Opcional (robô a partir de 2026-11-24): &d=<dados da conta>&ds=<assinatura> - ver src/lib/account-stats.ts.
// Os dados vão pro painel do cliente; se vierem errados/sem assinatura, são ignorados e a licença responde normal.
// Opcional (robô v6.7+): &cfg=1 acrescenta uma 2ª linha com a configuração escolhida no portal:
//   CFG|sym=XAUUSD,EURUSD;risk=2;...|assinatura   (assinatura = HMAC(LICENSE_SECRET, "conta|nonce|configuração"))
// Robôs antigos não mandam cfg=1 e recebem exatamente a resposta de sempre.
// Consulta leve (robô v6.8+, a cada 30 s): &cfgonly=1&cv=<versão que o robô tem>&cs=HMAC(LICENSE_SECRET, "conta|nonce|cfg")
//   → "SAME" se nada mudou, ou só a linha "CFG|..." (mesmo formato acima). Não confere licença nem grava dados da conta.

const NONCE = /^[A-Za-z0-9]{8,64}$/;

function reply(body: string, status = 200) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// v7: o robô manda dados maiores por POST no mesmo endereço (é o único aberto em license.aixtradex.com).
//   ?trades=1  → operações fechadas deste robô (src/lib/intelligence.ts parseTrades) → "OK|<novas>"
//   ?scan=<id> → "start" ou o resultado do estudo de velas → "OK"
//   ?symbols=1 → (v7.1) ativos negociáveis da corretora (src/lib/broker-symbols.ts) → "OK|<quantos>"
//   ?pos=1     → (v7.9.1) ordens abertas agora + lucro/perda máxima (src/lib/live.ts) → "OK|<quantas>"
//   ?snap=1    → (v7.5) resumo do mercado dos pares que o robô opera, pro trader sênior (src/lib/market-bias.ts) → "OK|<pares>"
// Assinatura: &ts=HMAC(LICENSE_SECRET, "conta|nonce|corpo").
export async function POST(request: Request) {
  const params = new URL(request.url).searchParams;
  const account = params.get("account")?.trim() ?? "";
  const product = params.get("product")?.trim() || PRODUCT.slug;
  const nonce = params.get("nonce")?.trim() ?? "";
  const secret = process.env.LICENSE_SECRET;
  if (!MT4_LOGIN.test(account) || !NONCE.test(nonce)) return reply("ERROR|bad_request", 400);
  if (!secret) return reply("ERROR|not_configured", 500);
  const body = await request.text();
  // 18/12: o resumo do mercado (?snap=1) passou de 300 KB desde a v7.9.22 (mais pares) e voltava 413 nas 3 demos e em cliente com muitos pares
  if (body.length > (params.get("snap") === "1" ? 3_000_000 : 300_000)) return reply("ERROR|too_large", 413);
  const ts = Buffer.from(params.get("ts") ?? "");
  const expected = Buffer.from(createHmac("sha256", secret).update(`${account}|${nonce}|${body}`).digest("hex"));
  if (ts.length !== expected.length || !timingSafeEqual(ts, expected)) return reply("ERROR|bad_signature", 403);
  try {
    if (params.get("trades") === "1") {
      const added = await saveTrades(product, account, body);
      // Comentarista IA: análise de conclusão das operações novas, em segundo plano (não segura a resposta do robô)
      if (added > 0) void reviewClosedTrades(product, account).catch((error) => console.error("trade reviews failed", account, error));
      // aviso no aparelho dos donos da conta, mesmo com o app fechado (Web Push)
      if (added > 0) void pushClosedTrades(product, account, added).catch((error) => console.error("push trades failed", account, error));
      return reply(`OK|${added}`);
    }
    if (params.get("pos") === "1") return reply(`OK|${await savePositions(product, account, body)}`);
    // 2026-12-01 Ai X Signal Engine (MT4 da Ai X): publica e atualiza sinais (src/lib/signals.ts engineCommand)
    if (params.get("sigeng") === "1") return reply(await engineCommand(account, body));
    // 2026-12-02 Ai X Connector 3.1: operações que ele fechou nesta conta (resultado real do cliente)
    if (params.get("connres") === "1") {
      const n = Number(await saveConnectorTrades(account, body)) || 0;
      // 2026-12-05: operação do Ai X Signals fechada → aviso no aparelho do cliente e no app do admin
      if (n > 0) void pushConnectorTrades(product, account, n).catch((error) => console.error("push conn failed", account, error));
      return reply(`OK|${n}`);
    }
    // 2026-12-03 Connector 3.4: ordens de sinal abertas agora nesta conta (Sala de Operações / Dashboard)
    if (params.get("connlive") === "1") return reply(`OK|${await saveConnectorLive(account, body)}`);
    // 2026-12-08 Connector 3.8: o que ele fez com cada sinal nesta conta (entrou ou o motivo de não entrar)
    if (params.get("connev") === "1") return reply(`OK|${await (await import("@/lib/signal-audit")).saveConnectorEvents(account, body)}`);
    // 2026-12-08 robô v7.9.14: o que a estratégia de notícias fez (armou, apagou, abriu, não armou)
    if (params.get("nev") === "1") return reply(`OK|${await (await import("@/lib/news-events")).saveNewsEvents(account, body)}`);
    if (params.get("symbols") === "1") return reply(`OK|${await saveBrokerSymbols(product, account, body)}`);
    if (params.get("snap") === "1") return reply(`OK|${await handleSnapshot(account, body)}`);
    const scanId = Number(params.get("scan"));
    if (Number.isInteger(scanId) && scanId > 0) {
      await scanReport(product, account, scanId, body);
      // Assistente: era a última leitura do plano? → resultado pronto / reaplica o automático
      if (body.trim() !== "start") await planScanFinished(product, account).catch((error) => console.error("plan finish failed", account, error));
      return reply("OK");
    }
    return reply("ERROR|bad_request", 400);
  } catch (error) {
    console.error("robot post failed", account, error);
    return reply("ERROR|server", 500);
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const account = params.get("account")?.trim() ?? "";
  const product = params.get("product")?.trim() || PRODUCT.slug;
  const nonce = params.get("nonce")?.trim() ?? "";
  const secret = process.env.LICENSE_SECRET;

  if (!MT4_LOGIN.test(account) || !NONCE.test(nonce)) return reply("ERROR|bad_request", 400);
  if (!secret) return reply("ERROR|not_configured", 500);
  const sign = (text: string) => createHmac("sha256", secret).update(text).digest("hex");

  // 2026-12-01 Ai X CONNECTOR (sinais): &feed=1&fs=HMAC(LICENSE_SECRET, "conta|nonce|feed") →
  //   "FEED|hora_unix" + linhas "P|..." (src/lib/signals.ts connectorFeed) + "SIG|HMAC(conta|nonce|tudo antes desta linha)".
  //   Conta sem licença ativa → "ERR|LICENSE" (também assinado).
  if (params.get("feed") === "1") {
    const fs = Buffer.from(params.get("fs") ?? "");
    const expected = Buffer.from(sign(`${account}|${nonce}|feed`));
    if (fs.length !== expected.length || !timingSafeEqual(fs, expected)) return reply("ERROR|bad_signature", 403);
    try {
      const ok = await accountActive(account, params.get("server"));
      // 2026-12-03: Connector abaixo da versão do prazo (prazo vencido + trava) = ERR|UPDATE (não abre nada novo)
      const lines = !ok ? ["ERR|LICENSE"] : (await connectorBlocked(params.get("v"))) ? ["ERR|UPDATE"] : [`FEED|${Math.floor(Date.now() / 1000)}`, ...(await connectorFeed(account, params.get("v")))];
      const text = lines.join(String.fromCharCode(10));
      return reply(`${text}${String.fromCharCode(10)}SIG|${sign(`${account}|${nonce}|${text}`)}`);
    } catch (error) {
      console.error("connector feed failed", account, error);
      return reply("ERROR|server", 500);
    }
  }

  if (params.get("cfgonly") === "1") {
    const cs = Buffer.from(params.get("cs") ?? "");
    const expected = Buffer.from(sign(`${account}|${nonce}|cfg`));
    if (cs.length !== expected.length || !timingSafeEqual(cs, expected)) return reply("ERROR|bad_signature", 403);
    try {
      const lim = await accountGoal(account);
      const cfg = configPayload(await robotConfigFor(product, account, params.get("v")), await biasForConfig(), lim.pct, lim.lossPct, lim.maxRisk);
      let body = params.get("cv") === cfg.slice(cfg.lastIndexOf(";ver=") + 5) ? "SAME" : `CFG|${cfg}|${sign(`${account}|${nonce}|${cfg}`)}`;
      // v7 (&sc=1): estudo de velas pendente pra esta conta → linha a mais "SCAN|id|pedido|assinatura".
      if (params.get("sc") === "1") {
        // v7.1: o portal pediu a lista de ativos da corretora → linha "SYMS" (robô antigo ignora).
        if (await symbolsRefreshPending(product, account)) body += "\nSYMS";
        // fs: 2 = v7.3 (leitura completa), 3 = v7.4+ (+ resultado dia a dia pro Assistente)
        const level = Math.min(9, Math.max(0, Number.parseInt(params.get("fs") ?? "0", 10) || 0));
        noteRobotLevel(product, account, level);
        // Assistente no modo automático: pede a leitura do dia
        if (level >= 3) await maybeAutoRun(product, account).catch((error) => console.error("plan auto run failed", account, error));
        // Comentarista IA: operações fechadas que ficaram sem comentário
        if (level >= 3) maybeReviewPending(product, account);
        const scan = await pendingScan(product, account, level);
        if (scan) body += `
SCAN|${scan.id}|${scan.spec}|${sign(`${account}|${nonce}|${scan.id}|${scan.spec}`)}`;
      }
      // v7.9.3 (&cmd=1&cd=<último feito>): comando do painel pendente → "CMD|id|ação|ticket|assinatura"
      if (params.get("cmd") === "1") {
        noteRemote(product, account);
        const cmd = await nextCommand(product, account, Math.max(0, Number.parseInt(params.get("cd") ?? "0", 10) || 0));
        if (cmd) body += `
CMD|${cmd.id}|${cmd.action}|${cmd.ticket}|${sign(`${account}|${nonce}|${cmd.id}|${cmd.action}|${cmd.ticket}`)}`;
      }
      // 2026-12-06 PRICE ACTION: ordens pendentes criadas no gráfico da Mesa Pro (robô v7.9.13 executa; os antigos ignoram a linha)
      if (params.get("cmd") === "1") {
        const { priceOrderLines } = await import("@/lib/price-orders");
        // 2026-12-14: Price Action só nos planos que incluem (Pro, VIP, Vitalícia)
        const { loginTier } = await import("@/lib/signals");
        const po = TIERS[await loginTier(account)].pa ? await priceOrderLines(account, (text) => sign(`${account}|${nonce}|${text}`)).catch(() => [] as string[]) : [];
        if (po.length) body += String.fromCharCode(10) + po.join(String.fromCharCode(10));
      }
      return reply(body);
    } catch (error) {
      console.error("config check failed", error);
      return reply("ERROR|server", 500);
    }
  }

  try {
    const result = await checkLicense({
      product,
      login: account,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
      eaVersion: params.get("v"),
      server: params.get("server"),
    });
    // 2026-12-02: prazo das versões antigas vencido (Admin → Atualização do robô) → robô velho recebe SUSPENDED e para
    if (result.status === "ACTIVE" && (await blockedBySunset(product, params.get("v")))) result.status = "SUSPENDED";
    const d = params.get("d");
    const ds = params.get("ds");
    if (d && ds && d.length <= 600 && validReportSignature(secret, account, nonce, d, ds)) {
      const report = parseReport(d);
      if (report) {
        await saveReport({
          product,
          login: account,
          report,
          server: params.get("server"),
          eaVersion: params.get("v"),
          licenseStatus: result.status,
        }).catch((error) => console.error("account report failed", account, error));
      }
    }
    const expires = result.expiresAt ? Math.floor(result.expiresAt.getTime() / 1000) : 0;
    const now = Math.floor(Date.now() / 1000);
    const payload = `${account}|${result.status}|${result.plan}|${expires}|${now}|${nonce}`;
    const sig = createHmac("sha256", secret).update(payload).digest("hex");
    let body = `${result.status}|${result.plan}|${expires}|${now}|${sig}`;
    if (params.get("cfg") === "1" && result.status !== "NOT_FOUND") {
      const lim = await accountGoal(account);
      const cfg = configPayload(await robotConfigFor(product, account, params.get("v")), await biasForConfig(), lim.pct, lim.lossPct, lim.maxRisk);
      body += `
CFG|${cfg}|${sign(`${account}|${nonce}|${cfg}`)}`;
    }
    return reply(body);
  } catch (error) {
    console.error("license check failed", error);
    return reply("ERROR|server", 500);
  }
}
