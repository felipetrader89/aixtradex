"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { contactFormAction } from "@/app/actions/inbox";

// 16/12: formulário da página Contato - cai na Central de Atendimento do admin (resposta por email).
// Regra dos formulários: o botão nunca fica morto sem explicação; campo faltando fica vermelho com o motivo.
// 17/12: no painel do cliente vem preenchido com o nome, email e telefone do cadastro
export function ContactForm({ initial }: { initial?: { name?: string; email?: string; phone?: string } } = {}) {
  const t = useTranslations("Contact.form");
  const locale = useLocale();
  const [v, setV] = useState({ name: initial?.name ?? "", email: initial?.email ?? "", phone: initial?.phone ?? "", text: "", website: "" });
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [state, setState] = useState<"idle" | "ok" | "fields" | "limit" | "server">("idle");
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    setBad((b) => ({ ...b, [k]: false }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const miss = { name: v.name.trim().length < 2, email: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim()), text: v.text.trim().length < 5 };
    if (Object.values(miss).some(Boolean)) {
      setBad(miss);
      setState("fields");
      return;
    }
    start(async () => {
      const r = await contactFormAction({ ...v, lang: locale }).catch(() => ({ ok: false, error: "server" as const }));
      setState(r.ok ? "ok" : (r.error ?? "server"));
    });
  };
  const input = (k: string) =>
    `w-full rounded-xl border bg-brand-bg px-3.5 py-2.5 text-sm text-brand-ink placeholder:text-brand-ink-dim/60 focus:outline-none ${bad[k] ? "border-red-400 focus:border-red-400" : "border-brand-hairline focus:border-brand-accent"}`;

  if (state === "ok")
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-2xl border border-brand-accent/40 bg-brand-accent/10 p-6 text-center">
        <span className="text-3xl" aria-hidden>
          ✅
        </span>
        <p className="font-display text-lg font-bold text-brand-ink">{t("okTitle")}</p>
        <p className="text-sm text-brand-ink-dim">{t("okBody")}</p>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate translate="no" className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-semibold text-brand-ink-dim">
        {t("name")}
        <input value={v.name} onChange={set("name")} maxLength={80} autoComplete="name" className={`mt-1 ${input("name")}`} />
      </label>
      <label className="text-xs font-semibold text-brand-ink-dim">
        {t("email")}
        <input type="email" value={v.email} onChange={set("email")} maxLength={120} autoComplete="email" className={`mt-1 ${input("email")}`} />
      </label>
      <label className="text-xs font-semibold text-brand-ink-dim sm:col-span-2">
        {t("phone")}
        <input value={v.phone} onChange={set("phone")} maxLength={30} autoComplete="tel" placeholder="+55 11 96123-4567" className={`mt-1 ${input("phone")}`} />
      </label>
      <label className="text-xs font-semibold text-brand-ink-dim sm:col-span-2">
        {t("message")}
        <textarea value={v.text} onChange={set("text")} rows={5} maxLength={3000} className={`mt-1 resize-y ${input("text")}`} />
      </label>
      {/* campo escondido: só robô de spam preenche */}
      <input value={v.website} onChange={set("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" name="website" />
      {state !== "idle" && (
        <p role="alert" className="text-sm text-red-300 sm:col-span-2">
          {t(`err.${state}`)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
        <span className="text-xs text-brand-ink-dim">{t("hint")}</span>
        <button type="submit" disabled={pending} className="rounded-full bg-gradient-to-b from-brand-accent to-brand-accent-dark px-6 py-2.5 text-sm font-bold text-brand-bg shadow-[0_0_24px_rgba(51,214,160,0.3)] hover:brightness-110 disabled:opacity-70">
          {pending ? t("sending") : t("send")}
        </button>
      </div>
    </form>
  );
}
