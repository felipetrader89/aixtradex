"use client";

import { useState } from "react";
import { adminBtn, adminInput } from "@/components/admin/ui";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

// Ai X CORTEX - "Adicionar ao Cortex": link (vídeo/artigo), texto, PDF ou pesquisa no mundo. A IA lê e cria/completa a ficha.
const KINDS = [
  { k: "article", icon: "🔗", label: "Link", sub: "vídeo do YouTube ou matéria" },
  { k: "text", icon: "📝", label: "Texto", sub: "cole a explicação" },
  { k: "pdf", icon: "📄", label: "PDF", sub: "até 4 MB" },
  { k: "research", icon: "🌍", label: "Pesquisar", sub: "a IA busca no mundo" },
] as const;

export function CortexAdd() {
  const [kind, setKind] = useState<(typeof KINDS)[number]["k"]>("article");
  const [busy, setBusy] = useState(false);
  return (
    <form action="/api/admin/cortex" method="post" encType="multipart/form-data" onSubmit={() => setBusy(true)} className="flex flex-col gap-3">
      <div className={tileGrid(4, 2)}>
        {KINDS.map((x) => (
          <button key={x.k} type="button" onClick={() => setKind(x.k)} className={tileClass(kind === x.k, "accent", true)}>
            <TileBody icon={x.icon} label={x.label} sub={x.sub} />
          </button>
        ))}
      </div>
      <input type="hidden" name="kind" value={kind} />
      {kind === "article" && (
        <>
          <input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=...  ou  https://site.com/materia" className={adminInput} />
          <textarea name="text" rows={2} placeholder="Anotações (opcional): o que te chamou atenção, em qual ativo o trader usa..." className={adminInput} />
        </>
      )}
      {kind === "text" && <textarea name="text" rows={7} required placeholder="Cole aqui a explicação da estratégia (transcrição do vídeo, post, anotação de curso...)" className={adminInput} />}
      {kind === "pdf" && (
        <>
          <input name="file" type="file" accept="application/pdf" required className={adminInput} />
          <textarea name="text" rows={2} placeholder="Anotações (opcional): em quais páginas está a estratégia, qual ativo..." className={adminInput} />
        </>
      )}
      {kind === "research" && (
        <input name="text" required placeholder="Nome da estratégia ou do método (ex.: Fimathe, Smart Money order block, Wyckoff, London breakout)" className={adminInput} />
      )}
      {kind !== "research" && <input name="title" placeholder="Título (opcional)" className={adminInput} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={adminBtn}>
          {busy ? "🧠 Lendo com a IA..." : "🧠 Adicionar ao Cortex"}
        </button>
        <p className="text-xs text-brand-ink-dim">
          {busy ? "Pode levar de 1 a 3 minutos - não feche a página." : "A IA extrai fundamento, ativos, horários, confluências, entrada, stop, alvo e gerenciamento. Se já existir a ficha da mesma estratégia, ela completa."}
        </p>
      </div>
    </form>
  );
}
