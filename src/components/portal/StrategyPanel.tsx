"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { applyStrategyAction, deleteStrategyAction, renameStrategyAction, saveStrategyAction, type StrategyItem } from "@/app/actions/strategies";
import type { ConfigInput } from "@/lib/robot-settings";

// "Minhas estratégias" no topo da configuração do robô: salva a configuração que está na tela com nome (Estratégia 1, 2...),
// renomeia, apaga e aplica qualquer uma nesta conta (salva na hora; o robô pega em até 30 s).
export function StrategyPanel({
  login,
  values,
  initial,
  onApplied,
}: {
  login: string;
  values: ConfigInput;
  initial: StrategyItem[];
  onApplied: (values: ConfigInput, version: string) => void;
}) {
  const t = useTranslations("Portal.strategies");
  const tr = useTranslations("Portal.robot");
  const locale = useLocale();
  const [items, setItems] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const date = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" });

  const save = () =>
    start(async () => {
      const r = await saveStrategyAction(login, values, locale);
      if (r.ok) {
        setItems(r.items);
        setMsg({ ok: true, text: t("savedAs", { name: r.items[0]?.name ?? "" }) });
      } else setMsg({ ok: false, text: r.error === "limit" ? t("limit") : r.error === "denied" ? t("denied") : tr(`errors.${r.error}`) });
    });

  const apply = (s: StrategyItem) =>
    start(async () => {
      const r = await applyStrategyAction(login, s.id);
      setConfirm(null);
      if (r.ok) {
        onApplied(r.values, r.version);
        setMsg({ ok: true, text: r.skipped.length ? t("appliedSkipped", { name: s.name, pairs: r.skipped.join(", ") }) : t("applied", { name: s.name }) });
      } else setMsg({ ok: false, text: r.error === "notFound" || r.error === "denied" ? t("denied") : tr(`errors.${r.error}`) });
    });

  const rename = () =>
    editing &&
    start(async () => {
      const r = await renameStrategyAction(editing.id, editing.name);
      if (r.ok) setItems(r.items);
      setEditing(null);
    });

  const remove = (id: number) =>
    start(async () => {
      const r = await deleteStrategyAction(id);
      if (r.ok) setItems(r.items);
      setConfirm(null);
    });

  return (
    <section className="rounded-2xl border border-brand-hairline bg-brand-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-chrome">{t("title")}</h2>
          <p className="mt-0.5 text-xs text-brand-ink-dim">{t("intro")}</p>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="rounded-full bg-brand-accent px-4 py-2 text-xs font-bold text-brand-bg transition hover:brightness-110 disabled:opacity-50"
        >
          💾 {t("save")}
        </button>
      </div>

      {msg && <p className={`mt-3 text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}

      {items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-brand-hairline px-4 py-3 text-xs text-brand-ink-dim">{t("empty")}</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {items.map((s) => (
            <li key={s.id} className="flex min-w-0 flex-col gap-2 rounded-xl bg-brand-surface-2 px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                {editing?.id === s.id ? (
                  <form
                    className="flex flex-1 gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      rename();
                    }}
                  >
                    <input
                      autoFocus
                      value={editing.name}
                      maxLength={60}
                      onChange={(e) => setEditing({ id: s.id, name: e.target.value })}
                      className="min-w-0 flex-1 rounded-lg border border-brand-accent/50 bg-brand-bg px-2 py-1 text-sm text-brand-ink outline-none"
                    />
                    <button type="submit" className="rounded-lg bg-brand-accent/15 px-2 text-xs font-bold text-brand-accent">
                      OK
                    </button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setEditing({ id: s.id, name: s.name })} className="w-full min-w-0 text-left" title={t("rename")}>
                    <span className="block truncate text-sm font-semibold text-brand-ink">{s.name} ✎</span>
                    <span className="block truncate text-[11px] text-brand-ink-dim">
                      {s.symbols.join(" · ")} · {t("from", { login: s.sourceLogin ?? "-", date: date.format(new Date(s.createdAt)) })}
                    </span>
                  </button>
                )}
              </div>
              {confirm === s.id ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-brand-ink-dim">{t("confirm", { login })}</span>
                  <button type="button" disabled={pending} onClick={() => apply(s)} className="rounded-full bg-brand-accent px-3 py-1 font-bold text-brand-bg">
                    {t("yesApply")}
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className="rounded-full border border-brand-hairline px-3 py-1 text-brand-ink-dim">
                    {t("cancel")}
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 text-xs">
                  <button type="button" disabled={pending} onClick={() => setConfirm(s.id)} className="rounded-full bg-brand-accent/15 px-3 py-1 font-bold text-brand-accent hover:bg-brand-accent/25">
                    {t("apply")}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => (window.confirm(t("deleteConfirm", { name: s.name })) ? remove(s.id) : null)}
                    className="rounded-full px-3 py-1 text-brand-ink-dim hover:text-red-300"
                  >
                    {t("delete")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
