import Link from "next/link";
import { cookies } from "next/headers";
import { adminAlerts, type AdminAlert } from "@/lib/admin-alerts";
import { SCOPE_COOKIE, parseScope } from "@/lib/admin-kpis";
import { CookieChoice } from "@/components/admin/CookieChoice";
import { PanelIconSvg, type PanelIcon } from "@/components/panel/PanelShell";

// Topo padrão de TODAS as páginas do admin (2026-12-03, pedido do Alesson): ícone + título + subtítulo, o filtro
// Contas reais / demo / tudo (uma escolha só, salva, vale em todas as páginas que usam) e o selo de status
// ("Tudo funcionando" ou "N pontos pedindo atenção", que abre a lista - os pedidos aguardando confirmação aparecem aqui).

const plan = (p: string) => (p === "lifetime" ? "Vitalícia" : p === "monthly" ? "Mensal" : p === "trial" ? "Passe" : p);
const money = (v: number) => `$${v.toLocaleString("pt-BR", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const ago = (d: Date) => {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
};

export async function AdminTop({
  icon,
  title,
  description,
  eyebrow = "Painel administrativo",
  scope = false,
  expandAlerts = false,
  children,
}: {
  icon: PanelIcon;
  title: string;
  description?: string;
  eyebrow?: string;
  scope?: boolean;
  /** Centro de Comando: além do selo, mostra a lista de pendências aberta embaixo do título */
  expandAlerts?: boolean;
  children?: React.ReactNode;
}) {
  const [alerts, jar] = await Promise.all([adminAlerts(), cookies()]);
  const current = parseScope(jar.get(SCOPE_COOKIE)?.value);
  return (
    <div className="mb-6 flex flex-col gap-4">
      {/* 2026-12-05 (Alesson: "admin mais impactante"): faixa com brilho e grade, ícone grande com aura */}
      <div className="hero-glow relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-3xl border border-brand-hairline bg-gradient-to-br from-brand-surface-2 via-brand-surface to-brand-bg p-5 sm:p-6">
        <div className="hero-glow-layer pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex min-w-0 items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-accent/30 to-brand-accent/5 text-brand-accent shadow-[0_0_30px_-6px_rgba(51,214,160,0.55)] ring-1 ring-brand-accent/40" aria-hidden>
            <PanelIconSvg name={icon} className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-accent">{eyebrow}</p>
            <h1 className="mt-1 break-words font-display text-2xl font-extrabold text-chrome sm:text-[2rem]">{title}</h1>
            {description && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-brand-ink-dim">{description}</p>}
          </div>
        </div>
        <div className="relative flex flex-wrap items-center gap-2">
          {children}
          {scope && (
            <CookieChoice
              name={SCOPE_COOKIE}
              value={current}
              size="md"
              nowrap
              options={[
                { v: "real", label: "Conta real" },
                { v: "demo", label: "Conta demo" },
                { v: "all", label: "Todas" },
              ]}
            />
          )}
          <StatusPill alerts={alerts} />
        </div>
      </div>
      {expandAlerts && alerts.length > 0 && <AlertList alerts={alerts} grid />}
    </div>
  );
}

function StatusPill({ alerts }: { alerts: AdminAlert[] }) {
  if (alerts.length === 0) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-brand-accent/15 px-4 py-2 text-sm font-bold text-brand-accent">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-accent" />
        Tudo funcionando
      </span>
    );
  }
  const bad = alerts.some((a) => a.tone === "bad");
  return (
    <details className="group relative">
      <summary
        className={`inline-flex cursor-pointer list-none items-center gap-2 rounded-full px-4 py-2 text-sm font-bold [&::-webkit-details-marker]:hidden ${
          bad ? "bg-red-500/15 text-red-200" : "bg-amber-400/15 text-amber-200"
        }`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${bad ? "bg-red-400" : "bg-amber-300"}`} />
        {alerts.length} ponto(s) pedindo atenção
        <span className="text-xs transition-transform group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-[min(92vw,28rem)] rounded-2xl border border-brand-hairline bg-brand-surface p-3 shadow-2xl">
        <AlertList alerts={alerts} />
      </div>
    </details>
  );
}

function AlertList({ alerts, grid = false }: { alerts: AdminAlert[]; grid?: boolean }) {
  return (
    // 2026-12-05 (Alesson): um aviso em cada lado, do mesmo tamanho (antes o de pedidos ocupava a linha toda e o outro ficava sozinho)
    <div className={grid ? `grid gap-2 ${alerts.length > 1 ? "md:grid-cols-2" : ""} ${alerts.length > 2 ? "xl:grid-cols-3" : ""}` : "flex flex-col gap-2"}>
      {alerts.map((a) => (
        <div
          key={a.key}
          className={`rounded-xl border px-4 py-3 text-sm ${
            a.tone === "bad" ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-amber-400/30 bg-amber-500/10 text-amber-100"
          }`}
        >
          <Link href={a.href} className="flex items-center justify-between gap-3 hover:underline">
            <span>⚠️ {a.text}</span>
            <span className={`shrink-0 text-xs ${a.tone === "bad" ? "text-red-300" : "text-amber-300"}`}>Resolver →</span>
          </Link>
          {a.orders && (
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {a.orders.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/admin/orders?status=pending&q=${encodeURIComponent(o.code)}`}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-lg bg-brand-bg/40 px-3 py-2 text-xs text-brand-ink transition-colors hover:bg-brand-bg/70"
                  >
                    <span className="font-mono font-bold">{o.code}</span>
                    <span className="text-brand-ink-dim">
                      {plan(o.plan)} · {money(o.payAmount ?? o.amount)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-brand-ink-dim">{o.name ? `${o.name} · ${o.email}` : o.email}</span>
                    <span className="text-brand-ink-dim">{ago(o.createdAt)}</span>
                    <span className="font-semibold text-brand-accent">Ver e aprovar →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
