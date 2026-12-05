"use client";

import { useState, useTransition } from "react";
import { playSound, unlockAudio } from "@/lib/sound-player";
import { ADMIN_EVENTS, CLIENT_EVENTS, CLIENT_TOGGLES, SOUNDS, SOUND_DEFAULT, SOUND_GROUPS, type SoundConfig, type SoundEvent } from "@/lib/sound-catalog";
import { saveSoundsAction } from "@/app/actions/sounds";

// Admin → Configurações → Sons e avisos (2026-12-05): o som de cada aviso do cliente e do admin, volume, quais avisos novos
// os clientes recebem e a biblioteca inteira pra ouvir. Salvar vale na próxima consulta do sininho (até 20 s).
export function SoundsForm({ initial }: { initial: SoundConfig }) {
  const [cfg, setCfg] = useState<SoundConfig>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const test = (id: string) => {
    unlockAudio();
    void playSound(id, cfg.volume);
  };
  const set = (side: "client" | "admin", key: string, id: string) => {
    setCfg((c) => ({ ...c, [side]: { ...c[side], [key]: id } }));
    test(id);
  };
  const save = () =>
    start(async () => {
      const r = await saveSoundsAction(JSON.stringify(cfg));
      setMsg(r.ok ? "Salvo. Os sininhos pegam a escolha nova em até 20 segundos." : "Não consegui salvar.");
    });

  const select = (side: "client" | "admin", ev: SoundEvent) => (
    <div key={ev.key} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-brand-hairline bg-brand-surface-2/40 p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 sm:w-56">
        <p className="text-sm font-semibold text-brand-ink">{ev.label}</p>
        {ev.hint && <p className="text-[11px] text-brand-ink-dim">{ev.hint}</p>}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <select
          value={cfg[side][ev.key]}
          onChange={(e) => set(side, ev.key, e.target.value)}
          className="w-full min-w-0 flex-1 rounded-lg border border-brand-hairline bg-brand-surface px-2.5 py-2 text-sm text-brand-ink"
        >
          {SOUND_GROUPS.map((g) => (
            <optgroup key={g.key} label={g.label}>
              {SOUNDS.filter((s) => s.group === g.key).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="button" onClick={() => test(cfg[side][ev.key])} className="shrink-0 rounded-full bg-brand-accent/15 px-3 py-2 text-xs font-bold text-brand-accent hover:bg-brand-accent/25">
          ▶ Ouvir
        </button>
        {cfg[side][ev.key] !== ev.def && (
          <button type="button" onClick={() => set(side, ev.key, ev.def)} title="Voltar pro padrão" className="shrink-0 rounded-full px-2 py-2 text-xs text-brand-ink-dim hover:text-brand-ink">
            ↺
          </button>
        )}
      </div>
    </div>
  );

  const toggleLabels: Record<string, string> = Object.fromEntries(CLIENT_EVENTS.map((e) => [e.key, e.label]));

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-chrome">🔊 Volume dos avisos</h2>
            <p className="text-xs text-brand-ink-dim">Vale pro admin e pros clientes. 1,0 = normal · 1,4 = padrão · 2,5 = bem alto.</p>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.1}
              value={cfg.volume}
              onChange={(e) => setCfg((c) => ({ ...c, volume: Number(e.target.value) }))}
              className="w-44 accent-[#33d6a0]"
            />
            <span className="w-10 font-mono text-sm font-bold text-brand-ink">{cfg.volume.toFixed(1)}</span>
            <button type="button" onClick={() => test(cfg.client.win)} className="rounded-full bg-brand-accent/15 px-3 py-1.5 text-xs font-bold text-brand-accent">
              ▶ Testar
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold text-chrome">👥 Sons dos clientes</h2>
        <p className="mb-3 text-xs text-brand-ink-dim">O padrão de todos os clientes. Cada cliente ainda pode trocar o dele no sininho (🎵 Meus sons) ou desligar o som.</p>
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">{CLIENT_EVENTS.map((e) => select("client", e))}</div>
      </section>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold text-chrome">📣 Avisos novos que os clientes recebem</h2>
        <p className="mb-3 text-xs text-brand-ink-dim">Aparecem no sininho, tocam o som acima e chegam no aparelho de quem ligou o aviso no celular/computador.</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {CLIENT_TOGGLES.map((k) => (
            <label key={k} className="flex items-center gap-2.5 rounded-xl border border-brand-hairline bg-brand-surface-2/40 px-3 py-2.5 text-sm text-brand-ink">
              <input
                type="checkbox"
                checked={cfg.clientOn[k] !== false}
                onChange={(e) => setCfg((c) => ({ ...c, clientOn: { ...c.clientOn, [k]: e.target.checked } }))}
                className="h-4 w-4 accent-[#33d6a0]"
              />
              {toggleLabels[k] ?? k}
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold text-chrome">🛡️ Sons do admin (você)</h2>
        <p className="mb-3 text-xs text-brand-ink-dim">O sininho do admin toca o som de cada acontecimento. Ligar/desligar o som e os efeitos continua no próprio sininho.</p>
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">{ADMIN_EVENTS.map((e) => select("admin", e))}</div>
      </section>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold text-chrome">📲 Avisos no celular do admin</h2>
        <p className="mb-3 text-xs text-brand-ink-dim">O que chega no app “Ai X Admin” mesmo com ele fechado. Visitas e operações de todas as contas podem ser muitas por dia - desligue aqui se ficar demais.</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {ADMIN_EVENTS.map((e) => (
            <label key={e.key} className="flex items-center gap-2.5 rounded-xl border border-brand-hairline bg-brand-surface-2/40 px-3 py-2.5 text-sm text-brand-ink">
              <input
                type="checkbox"
                checked={cfg.adminPush[e.key] !== false}
                onChange={(ev) => setCfg((c) => ({ ...c, adminPush: { ...c.adminPush, [e.key]: ev.target.checked } }))}
                className="h-4 w-4 accent-[#33d6a0]"
              />
              {e.label}
            </label>
          ))}
        </div>
      </section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-accent/30 bg-brand-surface/95 p-3 shadow-2xl shadow-black/40 backdrop-blur">
        <button type="button" onClick={save} disabled={pending} className="rounded-full bg-brand-accent px-6 py-2.5 text-sm font-bold text-brand-bg hover:brightness-110 disabled:opacity-60">
          {pending ? "Salvando..." : "Salvar sons e avisos"}
        </button>
        <button type="button" onClick={() => setCfg(SOUND_DEFAULT)} className="rounded-full px-4 py-2 text-xs font-semibold text-brand-ink-dim hover:text-brand-ink">
          Voltar tudo pro padrão
        </button>
        {msg && <span className="text-xs text-brand-accent">{msg}</span>}
      </div>

      <section className="rounded-2xl border border-brand-hairline bg-brand-surface/90 p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold text-chrome">🎧 Biblioteca de sons ({SOUNDS.length - 1})</h2>
        <p className="mb-3 text-xs text-brand-ink-dim">
          Clique pra ouvir. 💥 = sons combinados (mais fortes). Arquivos do Freesound (domínio público, CC0) e do Mixkit (licença livre, uso comercial permitido).
        </p>
        {SOUND_GROUPS.map((g) => (
          <div key={g.key} className="mb-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{g.label}</p>
            <div className="flex flex-wrap gap-2">
              {SOUNDS.filter((s) => s.group === g.key && s.id !== "none").map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => test(s.id)}
                  className="rounded-full border border-brand-hairline bg-brand-surface-2/60 px-3 py-1.5 text-xs text-brand-ink transition hover:border-brand-accent/50 hover:text-brand-accent"
                >
                  ▶ {s.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
