"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AVATARS, RobotAvatar } from "@/components/brand/RobotAvatar";
import { saveAvatarAction, saveProfileAction } from "@/app/actions/profile";

// Perfil (2026-12-02): escolha do avatar (robozinhos) e edição de nome, país e telefone.
export function AvatarPicker({ current }: { current: string | null }) {
  const t = useTranslations("Portal.me");
  const router = useRouter();
  const [sel, setSel] = useState(current ?? "m1");
  const [pending, start] = useTransition();
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">{t("avatarTitle")}</p>
      <div className="mt-3 grid grid-cols-6 gap-2 sm:gap-3">
        {AVATARS.map((a) => (
          <button
            key={a}
            type="button"
            disabled={pending}
            aria-pressed={sel === a}
            onClick={() => {
              setSel(a);
              start(async () => {
                await saveAvatarAction(a);
                router.refresh();
              });
            }}
            className={`flex items-center justify-center rounded-2xl border p-1.5 transition hover:scale-105 ${sel === a ? "border-brand-accent bg-brand-accent/15 shadow-[0_0_18px_rgba(51,214,160,0.35)]" : "border-brand-hairline bg-brand-bg/40"}`}
          >
            <RobotAvatar id={a} size={44} className="h-auto w-full max-w-[52px]" />
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-brand-ink-dim">{pending ? t("saving") : t("avatarHint")}</p>
    </div>
  );
}

export function ProfileForm({ name, country, phone }: { name: string; country: string; phone: string }) {
  const t = useTranslations("Portal.me");
  const router = useRouter();
  const [v, setV] = useState({ name, country, phone });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = "w-full rounded-xl border border-brand-hairline bg-brand-surface-2 px-3 py-2.5 text-sm text-brand-ink";
  return (
    <form
      className="grid gap-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveProfileAction(v.name, v.country, v.phone).catch(() => null);
          if (r?.ok) {
            setMsg({ ok: true, text: t("saved") });
            router.refresh();
          } else setMsg({ ok: false, text: t(`err_${r && !r.ok ? r.error : "denied"}`) });
        });
      }}
    >
      {(["name", "country", "phone"] as const).map((k) => (
        <label key={k} className="flex flex-col gap-1 text-xs text-brand-ink-dim">
          {t(k)}
          <input value={v[k]} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setMsg(null); }} className={field} inputMode={k === "phone" ? "tel" : "text"} />
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button type="submit" disabled={pending} className="rounded-full bg-brand-accent px-6 py-2.5 text-sm font-bold text-brand-bg disabled:opacity-50">
          {pending ? t("saving") : t("save")}
        </button>
        {msg && <p className={`text-xs font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</p>}
      </div>
    </form>
  );
}
