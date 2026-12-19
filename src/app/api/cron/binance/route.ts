import { timingSafeEqual } from "node:crypto";
import { syncBinance } from "@/lib/payments";
import { syncChains } from "@/lib/chain-watch";
import { and, eq, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { logEvent } from "@/lib/config";
import { purgeOldRobotFiles } from "@/lib/robot-update";
import { refreshNoticesForPushUsers } from "@/lib/notices";
import { adminWatch } from "@/lib/admin-watch";

// 2026-12-01 (pedido do Alesson): pedido aguardando pagamento há mais de 24 h = abandonado → cancelado sozinho, pra não
// acumular avisos no admin. Roda depois da leitura dos pagamentos (um pagamento que chegou agora ainda casa com o pedido).
// Se o cliente pagar depois disso, o recebimento aparece "sem pedido" e o admin cria o pedido a partir dele em Recebimentos.
async function expireAbandonedOrders() {
  const gone = await db()
    .update(schema.orders)
    .set({ status: "cancelled" })
    .where(and(eq(schema.orders.status, "pending"), lt(schema.orders.createdAt, new Date(Date.now() - 24 * 3600_000))))
    .returning({ code: schema.orders.code });
  if (gone.length) await logEvent("sistema", "order.expire", `Cancelados por abandono (24 h sem pagamento): ${gone.map((o) => o.code).join(", ")}`);
  return gone.length;
}

// Chamado a cada minuto pelo pulse-binance.timer da VPS:
//   curl -H "x-cron-secret: $CRON_SECRET" http://127.0.0.1:3100/api/cron/binance
export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const expected = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("x-cron-secret") ?? "";
  if (expected.length < 16 || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response("forbidden", { status: 403 });
  try {
    const [state, chains] = await Promise.all([
      syncBinance().catch((error) => ({ ok: false, error: String(error) })),
      syncChains().catch((error) => ({ ok: false, error: String(error) })),
    ]);
    const expired = await expireAbandonedOrders().catch((error) => (console.error("expire orders", error), 0));
    // prazo do robô vencido → apaga os arquivos das versões antigas (fica só a atual)
    const purged = await purgeOldRobotFiles().catch((error) => (console.error("purge robot files", error), [] as string[]));
    if (purged.length) await logEvent("sistema", "robot.purge", `Versões antigas apagadas (${purged.join(", ")}). Ficam só as 2 últimas de cada produto pra baixar.`);
    // 2026-12-05: avisos do cliente pra quem tem aviso no aparelho (chega com o painel fechado) + vigia do admin
    await refreshNoticesForPushUsers().catch((error) => console.error("notices cron", error));
    await adminWatch();
    // 2026-12-05: contas virtuais do Ai X Signals (executa os sinais da sala no servidor, sem MT4)
    await import("@/lib/virtual-signals").then((m) => m.syncVirtualAccounts()).catch((error) => console.error("virtual sync", error));
    // 2026-12-17: Ai X Cloud - sinais executados nas contas da plataforma Exness (rede de segurança do minuto)
    await import("@/lib/cloud-signals").then((m) => m.kickCloudSignals()).catch((error) => console.error("cloud signals", error));
    // 17/12: motor de sinais NA NUVEM (fase sombra: anota e compara com o MT4, não publica) - sem segurar a rotina
    void import("@/lib/cloud-engine").then((m) => m.runCloudEngine()).catch((error) => console.error("cloud engine", error));
    // 2026-12-17: funil da Exness (fora do IB) e email semanal (segunda 12h UTC) - só com o interruptor ligado
    await import("@/lib/exness-ib-nudge").then((m) => m.runExnessNudge()).catch((error) => console.error("exness nudge", error));
    await import("@/lib/weekly-digest").then((m) => m.runWeeklyDigest()).catch((error) => console.error("weekly digest", error));
    // 17/12: bot do Telegram - recuperar pedido não pago (1 h) e o funil do quadro do Atendimento
    await import("@/lib/tg-bot").then((m) => m.runTgRecovery()).catch((error) => console.error("tg recovery", error));
    await import("@/lib/tg-bot").then((m) => m.runTgFunnel()).catch((error) => console.error("tg funnel", error));
    // 18/12: grupos do Telegram (limpeza, membros, grupo de clientes), posts com imagem nos horários e a sequência do privado
    await import("@/lib/tg-groups").then((m) => m.runTgGroups()).catch((error) => console.error("tg groups", error));
    await import("@/lib/tg-posts").then((m) => m.runTgPosts()).catch((error) => console.error("tg posts", error));
    await import("@/lib/tg-funnel").then((m) => m.runTgDrip()).catch((error) => console.error("tg drip", error));
    // 18/12: retomada da conversa dentro das 24 h (atendimento com IA)
    await import("@/lib/tg-business").then((m) => m.runChatFollowups()).catch((error) => console.error("chat followups", error));
    // 18/12: resumo da semana da conta no Telegram (sábado a partir das 12h UTC)
    await import("@/lib/tg-weekly").then((m) => m.runTgWeekly()).catch((error) => console.error("tg weekly", error));
    // 2026-12-06: emails automáticos do teste grátis (falta ligar o robô, começou, 12 h pro fim, terminou)
    await import("@/lib/trial-nurture").then((m) => m.runTrialNurture()).catch((error) => console.error("trial nurture", error));
    // 2026-12-08: emails do primeiro acesso (licença paga sem conta MT4 / robô nunca conectou) - 1, 3 e 7 dias, 48 h entre um e outro
    await import("@/lib/onboarding-nudge").then((m) => m.runOnboardingNudge()).catch((error) => console.error("onboarding nudge", error));
    // 2026-12-14: Vitalícia - lembrete 7 dias antes e no dia em que as ferramentas Pro (3 meses incluídos) vencem
    await import("@/lib/lifetime-pro").then((m) => m.runLifetimeProMail()).catch((error) => console.error("lifetime pro mail", error));
    // 2026-12-08: robô que conectou e parou (24 h de dia útil sem sinal) + email de versão nova do robô/Connector
    await import("@/lib/offline-nudge").then((m) => m.runOfflineNudge()).catch((error) => console.error("offline nudge", error));
    await import("@/lib/release-mail").then((m) => m.runReleaseMail()).catch((error) => console.error("release mail", error));
    // 16/12: confere aos poucos se os clientes estão no IB da Exness (Admin → Configurações)
    await import("@/lib/exness-partner").then((m) => m.syncExnessClients()).catch((error) => console.error("exness sync", error));
    // 16/12: cliente sumido há 3/7/14 dias recebe email de retorno (lib/reengage.ts)
    await import("@/lib/reengage").then((m) => m.runReengage()).catch((error) => console.error("reengage", error));
    // 2026-12-06: Central de notícias - plano da IA pra cada notícia forte das próximas 72 h (até 2 por rodada)
    await import("@/lib/news-center").then((m) => m.ensureNewsBriefs(2)).catch((error) => console.error("news briefs", error));
    // 2026-12-06: Ai X Calendar - guarda os eventos (a cada 30 min)
    await import("@/lib/calendar").then((m) => m.syncCalendar()).catch((error) => console.error("calendar sync", error));
    // 2026-12-11: limpeza - estratégia aprovada entra sozinha na Estratégia 1 quando o robô da conta chega na versão certa
    await import("@/lib/auto-bank").then((m) => m.applyAutoBank()).catch((error) => console.error("auto bank", error));
    // 2026-12-11: Ai X Cortex avalia o resultado ao vivo das estratégias (1x por hora) e move a situação (demo -> aprovada / em ajuste)
    if (new Date().getUTCMinutes() === 7) await import("@/lib/cortex").then((m) => m.cortexAutoAdvance()).catch((error) => console.error("cortex advance", error));
    // 2026-12-11: Diário do mercado do Ai X Cortex (uma vez por dia, depois das 21:20 UTC)
    await import("@/lib/cortex-journal").then((m) => m.maybeRunJournal()).catch((error) => console.error("cortex journal", error));
    return Response.json({ ...state, chains, expired, purged }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("cron binance", error);
    return Response.json({ ok: false, error: "server" }, { status: 500 });
  }
}

export const GET = POST;
