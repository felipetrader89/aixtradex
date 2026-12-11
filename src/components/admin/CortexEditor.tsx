"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addCortexLabAction, saveCortexAction } from "@/app/actions/cortex";
import { adminBtn, adminBtnGhost, adminInput, adminLabel } from "@/components/admin/ui";
import { TileBody, tileClass } from "@/components/ui/Tiles";

// Ai X CORTEX - ficha da estratégia (editar campos, situação, anotar teste).
const STATUS = [
  { k: "study", icon: "📚", label: "Em estudo" },
  { k: "lab", icon: "🧪", label: "No laboratório" },
  { k: "demo", icon: "🖥️", label: "Nas demos" },
  { k: "approved", icon: "✅", label: "Aprovada" },
  { k: "rejected", icon: "⛔", label: "Descartada" },
] as const;
const FIELDS: { k: string; label: string; rows: number }[] = [
  { k: "method", label: "Método (tendência, retração, rompimento, reversão...)", rows: 1 },
  { k: "timeframe", label: "Tempo gráfico", rows: 1 },
  { k: "sessions", label: "Horários / sessões", rows: 1 },
  { k: "fundamentals", label: "Fundamento (por que funciona)", rows: 3 },
  { k: "confluences", label: "Confluências obrigatórias antes de abrir", rows: 4 },
  { k: "entry", label: "Entrada (gatilho exato)", rows: 3 },
  { k: "exits", label: "Stop, alvo e saídas", rows: 3 },
  { k: "management", label: "Gerenciamento (risco, parciais, stop móvel, regra 1:2 / 3:1)", rows: 3 },
  { k: "weak", label: "Ponto fraco e como tratar", rows: 3 },
  { k: "notes", label: "Anotações / o que testar", rows: 3 },
];

export type CortexEditable = {
  id: number;
  name: string;
  status: string;
  assets: string[];
  bankId: string | null;
  signalMethod: string | null;
} & Record<string, string | null | string[] | number>;

export function CortexEditor({ s }: { s: CortexEditable }) {
  const router = useRouter();
  const [v, setV] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = { name: s.name, status: s.status, assets: s.assets.join(", "), bankId: s.bankId ?? "", signalMethod: s.signalMethod ?? "" };
    for (const f of FIELDS) o[f.k] = (s[f.k] as string | null) ?? "";
    return o;
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [lab, setLab] = useState({ title: "", where: "", trades: "", winRate: "", result: "", verdict: "pass", note: "" });
  const set = (k: string, val: string) => {
    setV((o) => ({ ...o, [k]: val }));
    setMsg(null);
  };
  const save = () =>
    start(async () => {
      const r = await saveCortexAction(s.id, v as never);
      setMsg(r.ok ? { ok: true, text: "Ficha salva." } : { ok: false, text: r.error ?? "Não deu pra salvar." });
      router.refresh();
    });
  const addLab = () =>
    start(async () => {
      if (!lab.title || !lab.result) return setMsg({ ok: false, text: "Preencha o teste e o resultado." });
      await addCortexLabAction(s.id, { title: lab.title, where: lab.where, trades: Number(lab.trades) || 0, winRate: Number(lab.winRate) || 0, result: lab.result, verdict: lab.verdict as "pass" | "fail" | "info", note: lab.note || undefined });
      setLab({ title: "", where: "", trades: "", winRate: "", result: "", verdict: "pass", note: "" });
      setMsg({ ok: true, text: "Resultado anotado." });
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className={adminLabel}>Situação</p>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {STATUS.map((x) => (
            <button key={x.k} type="button" onClick={() => set("status", x.k)} className={tileClass(v.status === x.k, "accent", true)}>
              <TileBody icon={x.icon} label={x.label} />
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col">
          <span className={adminLabel}>Nome</span>
          <input value={v.name} onChange={(e) => set("name", e.target.value)} className={adminInput} />
        </label>
        <label className="flex flex-col">
          <span className={adminLabel}>Ativos (separados por vírgula)</span>
          <input value={v.assets} onChange={(e) => set("assets", e.target.value)} className={`${adminInput} font-mono`} placeholder="XAUUSD, EURUSD" />
        </label>
        {FIELDS.map((f) => (
          <label key={f.k} className={`flex flex-col ${f.rows > 1 ? "md:col-span-2" : ""}`}>
            <span className={adminLabel}>{f.label}</span>
            {f.rows > 1 ? (
              <textarea rows={f.rows} value={v[f.k]} onChange={(e) => set(f.k, e.target.value)} className={adminInput} />
            ) : (
              <input value={v[f.k]} onChange={(e) => set(f.k, e.target.value)} className={adminInput} />
            )}
          </label>
        ))}
        <label className="flex flex-col">
          <span className={adminLabel}>Estratégia pronta ligada (id do Ai X Estratégias)</span>
          <input value={v.bankId} onChange={(e) => set("bankId", e.target.value)} className={`${adminInput} font-mono`} placeholder="ex.: gold-pdhl" />
        </label>
        <label className="flex flex-col">
          <span className={adminLabel}>Método na sala de sinais</span>
          <input value={v.signalMethod} onChange={(e) => set("signalMethod", e.target.value)} className={`${adminInput} font-mono`} placeholder="ex.: turtle" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={save} className={adminBtn}>
          💾 Salvar ficha
        </button>
        {msg && <span className={`text-sm font-semibold ${msg.ok ? "text-brand-accent" : "text-red-300"}`}>{msg.text}</span>}
      </div>

      <div className="rounded-2xl border border-brand-hairline bg-brand-bg/40 p-4">
        <p className="mb-2 text-sm font-bold text-brand-ink">🧪 Anotar resultado de teste</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <input value={lab.title} onChange={(e) => setLab({ ...lab, title: e.target.value })} placeholder="Teste (ex.: Ouro 2024-26, stop 2x alvo)" className={adminInput} />
          <input value={lab.where} onChange={(e) => setLab({ ...lab, where: e.target.value })} placeholder="Onde (laboratório, demo FP...)" className={adminInput} />
          <input value={lab.result} onChange={(e) => setLab({ ...lab, result: e.target.value })} placeholder="Resultado (ex.: +5,9R)" className={adminInput} />
          <input value={lab.trades} onChange={(e) => setLab({ ...lab, trades: e.target.value })} placeholder="Operações" inputMode="numeric" className={adminInput} />
          <input value={lab.winRate} onChange={(e) => setLab({ ...lab, winRate: e.target.value })} placeholder="Acerto %" inputMode="decimal" className={adminInput} />
          <select value={lab.verdict} onChange={(e) => setLab({ ...lab, verdict: e.target.value })} className={adminInput}>
            <option value="pass">✅ Passou</option>
            <option value="fail">❌ Não passou</option>
            <option value="info">ℹ️ Informativo</option>
          </select>
          <input value={lab.note} onChange={(e) => setLab({ ...lab, note: e.target.value })} placeholder="Observação" className={`${adminInput} sm:col-span-3`} />
        </div>
        <button type="button" disabled={pending} onClick={addLab} className={`${adminBtnGhost} mt-2`}>
          ➕ Anotar
        </button>
      </div>
    </div>
  );
}
