import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cortexAddSource } from "@/lib/cortex";
import { logEvent } from "@/lib/config";

// Ai X CORTEX: "Adicionar ao Cortex" (link de vídeo/artigo, texto, PDF ou pesquisa no mundo). A IA lê, extrai as regras e cria ou
// completa a ficha. Formulário comum (multipart) - a leitura pode levar 1-3 minutos.
export const maxDuration = 300;
const MAX_PDF = 4 * 1024 * 1024; // mesmo limite dos uploads do admin

const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return new Response("Forbidden", { status: 403 });
  const form = await request.formData();
  const kindRaw = String(form.get("kind") ?? "");
  const url = String(form.get("url") ?? "").trim().slice(0, 1000);
  const text = String(form.get("text") ?? "").trim().slice(0, 80000);
  const title = String(form.get("title") ?? "").trim().slice(0, 200) || undefined;
  const file = form.get("file");
  let kind = kindRaw as "video" | "article" | "text" | "pdf" | "research";
  let pdfBase64: string | undefined;
  if (kind === "pdf") {
    if (!(file instanceof File) || file.size === 0) return back("/admin/cortex?err=" + encodeURIComponent("Escolha o arquivo PDF."));
    if (file.size > MAX_PDF) return back("/admin/cortex?err=" + encodeURIComponent("PDF maior que 4 MB. Mande só as páginas da estratégia."));
    pdfBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  } else if (kind === "video" || kind === "article") {
    if (!/^https?:\/\//i.test(url)) return back("/admin/cortex?err=" + encodeURIComponent("Cole o link completo (começando com https://)."));
    if (/youtu\.?be/i.test(url)) kind = "video";
  } else if (kind === "text" || kind === "research") {
    if (text.length < (kind === "research" ? 3 : 80)) return back("/admin/cortex?err=" + encodeURIComponent(kind === "research" ? "Escreva o nome da estratégia pra pesquisar." : "Cole o texto da estratégia (pelo menos algumas linhas)."));
  } else return back("/admin/cortex?err=" + encodeURIComponent("Escolha o tipo da fonte."));

  const job = cortexAddSource({ kind, url: url || undefined, text: text || undefined, pdfBase64, title, by: user.email });
  // 2026-12-11: pesquisa e vídeo vão fundo (até 20 buscas) e levam alguns minutos - rodam em segundo plano; a fonte aparece "lendo..."
  if (kind === "research" || kind === "video") {
    void job
      .then((r) => logEvent(user.email, "cortex.source", `${kind} ${url || text.slice(0, 60)} -> ${r.ok ? `ficha ${r.strategyId}${r.created ? " (nova)" : ""}` : r.error}`))
      .catch((error) => console.error("cortex source", error));
    return back("/admin/cortex?msg=" + encodeURIComponent("Pesquisando a fundo (pode levar alguns minutos). Acompanhe em Últimas fontes - atualize a página."));
  }
  const r = await job;
  await logEvent(user.email, "cortex.source", `${kind} ${url || title || text.slice(0, 60)} -> ${r.ok ? `ficha ${r.strategyId}${r.created ? " (nova)" : ""}` : r.error}`).catch(() => null);
  if (!r.ok) return back("/admin/cortex?err=" + encodeURIComponent(`Não deu pra ler: ${r.error}`));
  return back(`/admin/cortex/${r.strategyId}?msg=` + encodeURIComponent(r.created ? "Ficha nova criada pela IA - confira e ajuste." : "Fonte adicionada e a ficha foi completada."));
}
