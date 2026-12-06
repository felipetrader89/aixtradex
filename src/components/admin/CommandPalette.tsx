"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ToBody } from "@/components/ui/ToBody";
import { PanelIconSvg, type PanelNavItem } from "@/components/panel/PanelShell";
import type { SearchHit } from "@/app/api/admin/search/route";

// BUSCA RÁPIDA DO ADMIN (2026-12-06, ideia aprovada pelo Alesson): Ctrl+K (ou ⌘K, ou a lupa no topo) abre uma janela;
// digita "javier", "pedidos", "AXP-78V4" ou "74033338" e Enter vai direto pra página ou pro cliente.
const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const KIND: Record<SearchHit["kind"], { icon: string; label: string }> = {
  customer: { icon: "👤", label: "Cliente" },
  license: { icon: "🔑", label: "Licença" },
  account: { icon: "💹", label: "Conta MT4" },
  order: { icon: "🧾", label: "Pedido" },
};

type Row = {
  key: string;
  icon: React.ReactNode;
  title: string;
  sub: string;
  href: string;
  tag: string;
};

export function CommandPalette({ pages }: { pages: PanelNavItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const id = requestAnimationFrame(() => input.current?.focus());
    return () => {
      document.body.style.overflow = prev;
      cancelAnimationFrame(id);
    };
  }, [open]);

  // clientes, licenças, contas e pedidos vêm do servidor (espera 200 ms depois da última tecla)
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctl = new AbortController();
    const id = setTimeout(() => {
      setLoading(true);
      fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, {
        signal: ctl.signal,
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : { hits: [] }))
        .then((d: { hits: SearchHit[] }) => setHits(d.hits ?? []))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 200);
    return () => {
      clearTimeout(id);
      ctl.abort();
    };
  }, [q]);

  const rows: Row[] = useMemo(() => {
    const term = norm(q.trim());
    const pageRows = pages
      .filter(
        (p) => !term || norm(`${p.label} ${p.group ?? ""}`).includes(term),
      )
      .slice(0, term ? 8 : 12)
      .map((p) => ({
        key: `p${p.href}`,
        icon: <PanelIconSvg name={p.icon} className="h-4 w-4" />,
        title: p.label,
        sub: p.group ?? "",
        href: p.href,
        tag: "Página",
      }));
    const dataRows =
      term.length >= 2
        ? hits.map((h, i) => ({
            key: `h${i}`,
            icon: KIND[h.kind].icon,
            title: h.title,
            sub: h.sub,
            href: h.href,
            tag: KIND[h.kind].label,
          }))
        : [];
    return [...pageRows, ...dataRows];
  }, [q, pages, hits]);

  const go = (r: Row | undefined) => {
    if (!r) return;
    setOpen(false);
    setQ("");
    router.push(r.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Busca rápida (Ctrl+K)"
        aria-label="Busca rápida"
        className="flex h-9 items-center gap-1.5 rounded-xl border border-brand-hairline bg-brand-surface/80 px-2.5 text-xs text-brand-ink-dim transition hover:border-brand-accent hover:text-brand-accent"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <kbd className="hidden rounded border border-brand-hairline px-1 font-mono text-[10px] xl:inline">
          Ctrl K
        </kbd>
      </button>
      {open && (
        <ToBody>
          <div
            className="fixed inset-0 z-[120] flex items-start justify-center bg-black/60 px-3 pt-[12vh]"
            onMouseDown={() => setOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Busca rápida"
          >
            <div
              className="panel-drawer w-full max-w-xl overflow-hidden rounded-2xl border border-brand-accent/40 bg-brand-bg shadow-[0_20px_80px_rgba(0,0,0,0.6)]"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2 border-b border-brand-hairline px-4">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 text-brand-accent"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  ref={input}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setSel(0);
                    if (e.target.value.trim().length < 2) setHits([]);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSel((s) => Math.min(s + 1, rows.length - 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSel((s) => Math.max(s - 1, 0));
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      go(rows[sel]);
                    }
                  }}
                  placeholder="Página, cliente, email, licença, conta MT4 ou pedido..."
                  className="h-14 w-full bg-transparent text-base text-brand-ink outline-none placeholder:text-brand-ink-dim"
                />
                {loading && (
                  <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
                )}
                <kbd className="shrink-0 rounded border border-brand-hairline px-1.5 py-0.5 font-mono text-[10px] text-brand-ink-dim">
                  Esc
                </kbd>
              </div>
              <ul className="max-h-[55vh] overflow-y-auto p-2">
                {rows.length === 0 && (
                  <li className="px-3 py-6 text-center text-sm text-brand-ink-dim">
                    {loading ? "Procurando..." : "Nada encontrado."}
                  </li>
                )}
                {rows.map((r, i) => (
                  <li key={r.key}>
                    <button
                      type="button"
                      onMouseEnter={() => setSel(i)}
                      onClick={() => go(r)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${i === sel ? "bg-brand-accent/15 text-brand-ink" : "text-brand-ink-dim"}`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${i === sel ? "bg-brand-accent/20 text-brand-accent" : "bg-brand-surface-2"}`}
                      >
                        {r.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-brand-ink">
                          {r.title}
                        </span>
                        {r.sub && (
                          <span className="block truncate text-xs text-brand-ink-dim">
                            {r.sub}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 rounded-full border border-brand-hairline px-2 py-0.5 text-[10px] uppercase tracking-wide">
                        {r.tag}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="border-t border-brand-hairline px-4 py-2 text-[11px] text-brand-ink-dim">
                ↑ ↓ escolher · Enter abrir · Ctrl+K abre de qualquer página
              </p>
            </div>
          </div>
        </ToBody>
      )}
    </>
  );
}
