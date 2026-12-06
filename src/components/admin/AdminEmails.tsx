"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { brandEmail, esc, type EmailBlock } from "@/lib/email-layout";
import { countRecipientsAction, sendCustomEmailAction, sendWelcomeAction, type CustomEmail, type EmailGroup } from "@/app/actions/emails";
import { TileBody, tileClass, tileGrid } from "@/components/ui/Tiles";

// ADMIN → EMAILS (2026-12-05): 3 abas em quadrados - Boas-vindas, Email livre, Histórico.
export type EmailClient = { id: string; name: string | null; email: string; country: string | null; plan: string | null; active: boolean; welcomed: boolean; since: string };

const PLAN: Record<string, string> = { lifetime: "Vitalícia", monthly: "Mensal", trial: "Passe" };
const GROUPS: { v: EmailGroup; icon: string; label: string }[] = [
  { v: "active", icon: "✅", label: "Licença ativa" },
  { v: "lifetime", icon: "♾️", label: "Vitalícias" },
  { v: "monthly", icon: "📅", label: "Mensais" },
  { v: "trial", icon: "🎫", label: "Passes" },
  { v: "expired", icon: "⌛", label: "Vencidas" },
  { v: "all", icon: "🌐", label: "Todos" },
];
const input = "w-full rounded-xl border border-brand-hairline bg-brand-bg/60 px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-accent/60";
const lbl = "mb-1 mt-3 block text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim";
const btn = "rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:opacity-50";

export function AdminEmails({ clients, history }: { clients: EmailClient[]; history: { at: string; action: string; detail: string }[] }) {
  const [tab, setTab] = useState<"welcome" | "free" | "history">("welcome");
  return (
    <div className="flex flex-col gap-4">
      <div className={tileGrid(3, 3)}>
        {(
          [
            ["welcome", "👋", "Boas-vindas"],
            ["free", "✉️", "Email livre"],
            ["history", "🗂️", "Histórico"],
          ] as const
        ).map(([k, i, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={tileClass(tab === k)}>
            <TileBody icon={i} label={l} />
          </button>
        ))}
      </div>
      {tab === "welcome" && <Welcome clients={clients} />}
      {tab === "free" && <FreeEmail clients={clients} />}
      {tab === "history" && (
        <ul className="flex flex-col gap-2">
          {history.map((h, i) => (
            <li key={i} className="rounded-xl border border-brand-hairline bg-brand-surface/80 p-3 text-sm">
              <p className="text-[11px] text-brand-ink-dim">
                {new Date(h.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {h.action === "email.welcome" ? "👋 Boas-vindas" : "✉️ Email livre"}
              </p>
              <p className="mt-1 break-words text-brand-ink">{h.detail}</p>
            </li>
          ))}
          {!history.length && <p className="text-sm text-brand-ink-dim">Nenhum email mandado por aqui ainda.</p>}
        </ul>
      )}
    </div>
  );
}

function Welcome({ clients }: { clients: EmailClient[] }) {
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const list = clients.filter((c) => c.active && (!onlyMissing || !c.welcomed) && (!q || `${c.name} ${c.email} ${c.country}`.toLowerCase().includes(q.toLowerCase())));
  const run = (test: boolean) =>
    start(async () => {
      setMsg(null);
      const r = await sendWelcomeAction(sel, test);
      const ok = r.filter((x) => x.ok).length;
      setMsg(test ? `Teste enviado pro seu email (${ok} prévia(s)).` : `Enviado: ${ok}${r.some((x) => !x.ok) ? ` · falhou: ${r.filter((x) => !x.ok).map((x) => `${x.email} (${x.error})`).join(", ")}` : ""}`);
      if (!test) setSel([]);
    });
  return (
    <section className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-4 sm:p-5">
      <p className="text-sm text-brand-ink-dim">O email de boas-vindas sai com os dados reais de cada cliente (nome, plano, validade, contas MT4) no idioma dele (pelo telefone/país).</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Nome, email ou país" className={`${input} max-w-xs`} />
        <label className="flex items-center gap-2 text-xs text-brand-ink-dim">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="accent-[#33d6a0]" /> só quem ainda não recebeu
        </label>
        <button type="button" onClick={() => setSel(sel.length === list.length ? [] : list.map((c) => c.email))} className="text-xs font-semibold text-brand-accent">
          {sel.length === list.length && list.length ? "desmarcar todos" : "marcar todos"}
        </button>
      </div>
      <div className="mt-3 grid max-h-[26rem] gap-2 overflow-auto sm:grid-cols-2">
        {list.map((c) => {
          const on = sel.includes(c.email);
          return (
            <button key={c.id} type="button" onClick={() => setSel(on ? sel.filter((x) => x !== c.email) : [...sel, c.email])} className={`rounded-xl border p-3 text-left transition ${on ? "border-brand-accent bg-brand-accent/10" : "border-brand-hairline bg-brand-bg/40 hover:border-brand-accent/40"}`}>
              <p className="flex items-center justify-between gap-2 text-sm font-semibold text-brand-ink">
                <span className="truncate">{c.name || c.email}</span>
                <span className={`shrink-0 rounded px-1.5 text-[10px] font-bold ${c.welcomed ? "bg-brand-surface-2 text-brand-ink-dim" : "bg-amber-400/15 text-amber-200"}`}>{c.welcomed ? "já recebeu" : "não recebeu"}</span>
              </p>
              <p className="truncate text-[11px] text-brand-ink-dim">
                {c.email} · {PLAN[c.plan ?? ""] ?? "-"} · {c.country ?? "-"}
              </p>
            </button>
          );
        })}
        {!list.length && <p className="text-sm text-brand-ink-dim">Ninguém nesta lista.</p>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!sel.length || pending} onClick={() => run(true)} className={`${btn} border border-sky-400/40 bg-sky-400/10 text-sky-100`}>
          🧪 Testar no meu email
        </button>
        <button type="button" disabled={!sel.length || pending} onClick={() => confirm(`Mandar boas-vindas pra ${sel.length} cliente(s)?`) && run(false)} className={`${btn} bg-brand-accent text-brand-bg`}>
          👋 Enviar boas-vindas ({sel.length})
        </button>
        {msg && <p className="text-sm text-brand-accent">{msg}</p>}
      </div>
    </section>
  );
}

function FreeEmail({ clients }: { clients: EmailClient[] }) {
  const [mode, setMode] = useState<"users" | "group">("users");
  const [group, setGroup] = useState<EmailGroup>("active");
  const [ids, setIds] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("");
  const [eyebrow, setEyebrow] = useState("Ai X TradeX");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("Olá, {nome}!\n\n");
  const [note, setNote] = useState("");
  const [bLabel, setBLabel] = useState("Abrir o painel");
  const [bHref, setBHref] = useState("https://app.aixtradex.com/pt/account");
  const [count, setCount] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const to: CustomEmail["to"] = mode === "users" ? { kind: "users", ids } : { kind: "group", group };
  const toKey = JSON.stringify(to);
  useEffect(() => {
    let off = false;
    countRecipientsAction(JSON.parse(toKey)).then((n) => !off && setCount(n));
    return () => {
      off = true;
    };
  }, [toKey]);
  const first = (mode === "users" ? clients.find((c) => c.id === ids[0])?.name : "Cliente")?.split(" ")[0] ?? "";
  const preview = useMemo(() => {
    const fill = (t: string) => t.replace(/\{nome\}/gi, first);
    const blocks: EmailBlock[] = fill(body)
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => ({ kind: "p" as const, html: esc(p).replace(/\n/g, "<br>") }));
    if (note.trim()) blocks.push({ kind: "note", html: esc(fill(note)).replace(/\n/g, "<br>") });
    if (bLabel.trim() && /^https?:\/\//.test(bHref)) blocks.push({ kind: "button", label: bLabel, href: bHref });
    return brandEmail({ lang: "pt", preheader: title, eyebrow: eyebrow || undefined, title: fill(title) || "Título do email", blocks });
  }, [body, note, bLabel, bHref, title, eyebrow, first]);
  const found = q ? clients.filter((c) => `${c.name} ${c.email} ${c.country}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  const run = (test: boolean) =>
    start(async () => {
      setMsg(null);
      const r = await sendCustomEmailAction({ to, subject, eyebrow, title, body, note, button: bLabel && bHref ? { label: bLabel, href: bHref } : null }, test);
      setMsg(r.error ?? (test ? "Teste enviado pro seu email." : `Enviado pra ${r.sent} cliente(s)${r.failed.length ? ` · falhou: ${r.failed.join(", ")}` : ""}.`));
    });

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-4 sm:p-5">
        <span className={lbl}>Pra quem</span>
        <div className={tileGrid(3, 2)}>
          <button type="button" onClick={() => setMode("users")} className={tileClass(mode === "users", "accent", true)}>
            <TileBody icon="👤" label="Clientes escolhidos" />
          </button>
          <button type="button" onClick={() => setMode("group")} className={tileClass(mode === "group", "accent", true)}>
            <TileBody icon="👥" label="Um grupo" />
          </button>
        </div>
        {mode === "users" ? (
          <div className="mt-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Digite nome, email ou país" className={input} />
            {found.length > 0 && (
              <div className="mt-1 flex flex-col gap-1 rounded-xl border border-brand-hairline bg-brand-bg/80 p-1">
                {found.map((c) => (
                  <button key={c.id} type="button" onClick={() => (setIds(ids.includes(c.id) ? ids : [...ids, c.id]), setQ(""))} className="rounded-lg px-2 py-1.5 text-left text-sm text-brand-ink hover:bg-brand-surface-2">
                    {c.name || c.email} <span className="text-[11px] text-brand-ink-dim">· {c.email}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ids.map((id) => {
                const c = clients.find((x) => x.id === id);
                return (
                  <button key={id} type="button" onClick={() => setIds(ids.filter((x) => x !== id))} className="rounded-full bg-brand-accent/15 px-3 py-1 text-xs font-semibold text-brand-accent">
                    {c?.name || c?.email} ✕
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className={`mt-2 ${tileGrid(6, 3)}`}>
            {GROUPS.map((g) => (
              <button key={g.v} type="button" onClick={() => setGroup(g.v)} className={tileClass(group === g.v, "sky", true)}>
                <TileBody icon={g.icon} label={g.label} />
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-brand-ink-dim">{count == null ? "…" : `${count} destinatário(s)`} · os importados sem email ficam de fora</p>

        <span className={lbl}>Assunto</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex.: Novidade no seu painel" className={input} />
        <span className={lbl}>Faixa em cima do título (opcional)</span>
        <input value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} className={input} />
        <span className={lbl}>Título</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: {nome}, sua conta virtual está pronta" className={input} />
        <span className={lbl}>Mensagem (linha em branco = parágrafo novo · {"{nome}"} = primeiro nome)</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} className={input} />
        <span className={lbl}>Aviso em destaque (opcional)</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={input} />
        <span className={lbl}>Botão (opcional)</span>
        <div className="grid gap-2 sm:grid-cols-2">
          <input value={bLabel} onChange={(e) => setBLabel(e.target.value)} placeholder="Texto do botão" className={input} />
          <input value={bHref} onChange={(e) => setBHref(e.target.value)} placeholder="https://..." className={input} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" disabled={pending || !count} onClick={() => run(true)} className={`${btn} border border-sky-400/40 bg-sky-400/10 text-sky-100`}>
            🧪 Testar no meu email
          </button>
          <button type="button" disabled={pending || !count} onClick={() => confirm(`Mandar "${subject}" pra ${count} cliente(s)?`) && run(false)} className={`${btn} bg-brand-accent text-brand-bg`}>
            ✉️ Enviar ({count ?? 0})
          </button>
        </div>
        {msg && <p className="mt-2 text-sm text-brand-accent">{msg}</p>}
      </section>
      <section className="rounded-3xl border border-brand-hairline bg-brand-surface/80 p-2">
        <p className="px-2 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink-dim">Prévia (como chega no email)</p>
        <iframe title="prévia" srcDoc={preview} className="h-[46rem] w-full rounded-2xl bg-[#07111c]" sandbox="" />
      </section>
    </div>
  );
}
