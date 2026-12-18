import { NextResponse } from "next/server";
import { startSession } from "@/lib/auth";
import { consumeMagicLogin } from "@/lib/tg-login";

// 18/12: link de entrada mandado pelo bot no privado (10 min, uma vez só) -> painel já logado
export const dynamic = "force-dynamic";
const SITE = "https://app.aixtradex.com";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lang = ["pt", "en", "es"].includes(q.get("l") ?? "") ? q.get("l")! : "pt";
  const userId = await consumeMagicLogin(q).catch(() => null);
  if (!userId) return NextResponse.redirect(`${SITE}/${lang}/login?tg=expired`);
  await startSession(userId);
  return NextResponse.redirect(`${SITE}/${lang}/account`);
}
