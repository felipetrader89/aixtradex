import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { botSettings, ingestTelegram } from "@/lib/inbox";

// 16/12: webhook do bot do Telegram (Central de Atendimento). O Telegram manda o segredo combinado no setWebhook no cabeçalho;
// sem ele (ou errado) = 403. Responde 200 sempre que o segredo bate, pro Telegram não reenviar.
export async function POST(req: Request) {
  const { secret } = await botSettings();
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  try {
    await ingestTelegram(await req.json());
  } catch (e) {
    console.error("telegram webhook", e);
  }
  return NextResponse.json({ ok: true });
}
