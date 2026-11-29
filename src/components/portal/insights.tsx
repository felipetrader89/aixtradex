import { useLocale, useTranslations } from "next-intl";
import type { CurvePoint, DayGoal } from "@/lib/dashboard";
import { symbolLabel } from "@/lib/robot-options";
import { PanelIconSvg } from "@/components/panel/PanelShell";
import { serverNow } from "@/lib/market-hours";
import { CloseOrderButton } from "@/components/portal/RobotControls";

// Peças do Dashboard e da Sala de Operações (server components): meta do dia, curva do saldo, comentário do trader sênior, ordem ao vivo.

const nfFor = (locale: string, d = 2) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const toneOf = (v: number) => (v > 0 ? "text-brand-accent" : v < 0 ? "text-red-400" : "text-brand-ink");

// Barra da meta do dia: o zero no meio, o limite de perda à esquerda (vermelho) e a meta à direita (verde).
export function GoalBar({ goal }: { goal: DayGoal }) {
  const t = useTranslations("Portal.insights");
  const locale = useLocale();
  const nf = nfFor(locale);
  const left = goal.loss > 0 ? goal.loss : Math.max(goal.goal, 1);
  const span = left + Math.max(goal.goal, 0.5);
  const zero = (left / span) * 100;
  const pos = Math.max(0, Math.min(100, ((goal.pct + left) / span) * 100));
  const hit = goal.goal > 0 && goal.pct >= goal.goal;
  const stopped = goal.loss > 0 && goal.pct <= -goal.loss;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px] text-brand-ink-dim">
        <span>{goal.loss > 0 ? t("goalBar.loss", { v: nf.format(goal.loss) }) : t("goalBar.noLoss")}</span>
        <span className={`font-mono text-sm font-bold ${toneOf(goal.pct)}`}>
          {goal.pct > 0 ? "+" : ""}
          {nf.format(goal.pct)}%
        </span>
        <span>{t("goalBar.goal", { v: nf.format(goal.goal) })}</span>
      </div>
      <div className="relative mt-1.5 h-3 overflow-hidden rounded-full bg-brand-hairline">
        <div className="absolute inset-y-0 left-0 bg-red-500/15" style={{ width: `${zero}%` }} />
        <div className="absolute inset-y-0 right-0 bg-brand-accent/10" style={{ width: `${100 - zero}%` }} />
        {goal.pct >= 0 ? (
          <div className="absolute inset-y-0 bg-brand-accent shadow-[0_0_12px_rgba(51,214,160,0.6)]" style={{ left: `${zero}%`, width: `${pos - zero}%` }} />
        ) : (
          <div className="absolute inset-y-0 bg-red-400" style={{ left: `${pos}%`, width: `${zero - pos}%` }} />
        )}
        <div className="absolute inset-y-0 w-0.5 bg-brand-ink/60" style={{ left: `${zero}%` }} />
      </div>
      <p className={`mt-1.5 text-xs font-semibold ${hit ? "text-brand-accent" : stopped ? "text-red-300" : "text-brand-ink-dim"}`}>
        {hit ? t("goalBar.hit") : stopped ? t("goalBar.stopped") : goal.goal > 0 ? t("goalBar.left", { v: nf.format(Math.max(0, goal.goal - goal.pct)) }) : t("goalBar.noGoal")}
      </p>
    </div>
  );
}

// Curva do saldo dos últimos 30 dias (uma série só, área suave).
export function EquityCurve({ points, currency }: { points: CurvePoint[]; currency: string | null }) {
  const t = useTranslations("Portal.insights");
  const locale = useLocale();
  const nf = nfFor(locale);
  if (points.length < 2) return <p className="text-xs text-brand-ink-dim">{t("curve.empty")}</p>;
  const vals = points.map((p) => p.balance);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const pad = (max - min) * 0.12 || Math.max(1, max * 0.01);
  const lo = min - pad;
  const hi = max + pad;
  const W = 300;
  const H = 110;
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join("");
  const first = points[0].balance;
  const last = points[points.length - 1].balance;
  const up = last >= first;
  const color = up ? "var(--color-brand-accent)" : "#f87171";
  const change = last - first;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-28 w-full" role="img" aria-label={t("curve.aria")}>
        <defs>
          <linearGradient id="eq-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.3" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={y(first)} y2={y(first)} stroke="rgba(143,160,172,0.25)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#eq-fill)" />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[11px] text-brand-ink-dim">
        <span>{t("curve.start", { v: nf.format(first) })}</span>
        <span className={`font-mono font-bold ${toneOf(change)}`}>{t("curve.now", { v: `${nf.format(last)}${currency ? ` ${currency}` : ""}` })}</span>
      </div>
    </div>
  );
}

export type ReviewItem = {
  symbol: string;
  event: string;
  grade: number | null;
  analysis: unknown;
  createdAt: Date;
};

type Texts = { title?: Record<string, string> } & Record<string, unknown>;
export const reviewText = (a: unknown, locale: string) => {
  const r = (a ?? {}) as Texts;
  const pick = (o: Record<string, unknown> | undefined) => String(o?.[locale] ?? o?.pt ?? "");
  return { title: pick(r.title), text: pick(r) };
};

export function GradeBadge({ grade }: { grade: number }) {
  const t = useTranslations("Portal.insights");
  const cls = grade >= 8 ? "bg-brand-accent/15 text-brand-accent border-brand-accent/40" : grade >= 5 ? "bg-amber-400/10 text-amber-200 border-amber-400/40" : "bg-red-500/10 text-red-300 border-red-400/40";
  return (
    <span className={`inline-flex shrink-0 flex-col items-center rounded-xl border px-2.5 py-1 leading-none ${cls}`} title={t("gradeHint")}>
      <span className="font-display text-lg font-extrabold">{grade}</span>
      <span className="text-[9px] font-semibold uppercase tracking-wide opacity-80">{t("grade")}</span>
    </span>
  );
}

// Comentário do trader sênior (análise de conclusão ou momento ao vivo).
export function ReviewCard({ review, result, currency, compact = false }: { review: ReviewItem; result?: number | null; currency?: string | null; compact?: boolean }) {
  const t = useTranslations("Portal.insights");
  const locale = useLocale();
  const nf = nfFor(locale);
  const when = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  const { title, text } = reviewText(review.analysis, locale);
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand-accent/40 bg-brand-accent/10 text-brand-accent" aria-hidden>
        <PanelIconSvg name="intel" className="h-4.5 w-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] text-brand-ink-dim">
              <span className="font-mono font-semibold text-brand-ink">{review.symbol.split(" · ").map(symbolLabel).join(" · ")}</span> ·{" "}
              {review.event === "window" ? t("event.window", { n: (review.analysis as { window?: { every?: number } }).window?.every ?? 30 }) : t(`event.${review.event}`)} · {when.format(review.createdAt)}
              {result != null && (
                <span className={`ml-1.5 font-mono font-bold ${toneOf(result)}`}>
                  {result > 0 ? "+" : result < 0 ? "-" : ""}
                  {nf.format(Math.abs(result))}
                  {currency ? ` ${currency}` : ""}
                </span>
              )}
            </p>
            {title && <p className="mt-0.5 font-semibold text-brand-ink">{title}</p>}
          </div>
          {review.grade != null && (review.event === "close" || review.event === "window") && <GradeBadge grade={review.grade} />}
        </div>
        <p className={`mt-1 text-sm leading-relaxed text-brand-ink-dim ${compact ? "line-clamp-3" : ""}`}>{text}</p>
      </div>
    </div>
  );
}

export type LivePosition = {
  ticket: number;
  symbol: string;
  side: number;
  lots: string;
  openAt: Date;
  openPrice: string;
  sl: string | null;
  tp: string | null;
  price: string;
  profit: string;
  mfe: string | null;
  mae: string | null;
};

// Ordem aberta agora: entrada, preço, lucro e onde o preço está entre o stop e o alvo.
export function LivePositionCard({
  pos,
  currency,
  base,
  comment,
  login,
  closing = false,
}: {
  pos: LivePosition;
  currency: string | null;
  base: number;
  comment?: ReviewItem | null;
  login?: string; // com o robô v7.9.3: botão "Fechar esta ordem"
  closing?: boolean;
}) {
  const t = useTranslations("Portal.insights");
  const locale = useLocale();
  const nf = nfFor(locale);
  const px = new Intl.NumberFormat(locale, { maximumFractionDigits: 5 });
  const open = Number(pos.openPrice);
  const price = Number(pos.price);
  const sl = Number(pos.sl) || 0;
  let tp = Number(pos.tp) || 0;
  const profit = Number(pos.profit);
  const buy = pos.side === 0;
  // sem alvo na corretora (saída virtual do robô): a barra vai do stop até 1R a favor
  const virtualTp = !tp && sl ? open + (open - sl) : 0;
  if (!tp && virtualTp) tp = virtualTp;
  const bar = sl && tp && tp !== sl;
  const at = (v: number) => Math.max(0, Math.min(100, ((v - sl) / (tp - sl)) * 100));
  const minutesOpen = Math.max(0, Math.round((serverNow() - new Date(pos.openAt).getTime()) / 60000));
  const pct = base > 0 ? (profit / base) * 100 : null;
  return (
    <div className="panel-card rounded-2xl border border-brand-accent/30 bg-brand-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-accent opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-accent" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-accent">{t("live.title")}</span>
          </p>
          <p className="mt-1 font-mono text-lg font-extrabold text-chrome">
            {symbolLabel(pos.symbol)}{" "}
            <span className={`rounded px-1.5 py-0.5 text-xs ${buy ? "bg-brand-accent/15 text-brand-accent" : "bg-red-500/15 text-red-300"}`}>{t(buy ? "live.buy" : "live.sell")}</span>
          </p>
          <p className="text-xs text-brand-ink-dim">{t("live.meta", { lots: pos.lots, open: px.format(open), min: minutesOpen })}</p>
        </div>
        <div className="text-right">
          <p className={`font-mono text-2xl font-extrabold ${toneOf(profit)}`}>
            {profit > 0 ? "+" : profit < 0 ? "-" : ""}
            {nf.format(Math.abs(profit))}
            {currency ? ` ${currency}` : ""}
          </p>
          {pct != null && <p className={`font-mono text-xs ${toneOf(profit)}`}>{`${pct > 0 ? "+" : ""}${nf.format(pct)}%`}</p>}
          {pos.mfe != null && <p className="text-[11px] text-brand-ink-dim">{t("live.extremes", { mfe: nf.format(Number(pos.mfe)), mae: nf.format(Number(pos.mae ?? 0)) })}</p>}
          {login && (
            <div className="mt-1.5 flex justify-end">
              <CloseOrderButton login={login} ticket={pos.ticket} sent={closing} />
            </div>
          )}
        </div>
      </div>
      {bar && (
        <div className="mt-4">
          <div className="relative h-2.5 rounded-full bg-gradient-to-r from-red-500/40 via-brand-hairline to-brand-accent/50">
            <div className="absolute -top-1 h-4.5 w-0.5 bg-brand-ink/70" style={{ left: `${at(open)}%` }} title={t("live.entry")} />
            <div
              className="absolute -top-1.5 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-brand-bg bg-brand-ink shadow-[0_0_12px_rgba(215,224,230,0.6)] transition-all"
              style={{ left: `${at(price)}%` }}
              title={px.format(price)}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-brand-ink-dim">
            <span>
              {t("live.stop")} {px.format(sl)}
            </span>
            <span className="font-mono text-brand-ink">{px.format(price)}</span>
            <span>
              {virtualTp ? t("live.oneR") : t("live.target")} {px.format(tp)}
            </span>
          </div>
        </div>
      )}
      {comment && (
        <div className="mt-4 border-t border-brand-hairline pt-3">
          <ReviewCard review={comment} compact />
        </div>
      )}
    </div>
  );
}
