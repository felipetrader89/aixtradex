"use client";

import { useState } from "react";

// 17/12 (Alesson): registrar o pagamento antigo de um cliente na ficha (plano, valor, data/hora, forma de pagamento, comprovante).
// Manda pro /api/admin/orders/manual; campo errado fica em vermelho com o motivo (nunca falha calado).
type Opt = { value: string; label: string };
type Props = { userId: string; back: string; plans: Opt[]; products: Opt[]; methods: Opt[]; licenses: Opt[] };

const input = "w-full rounded-lg border bg-brand-bg px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-accent";
const label = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-brand-ink-dim";

// foto grande vira JPEG de até 1800 px (o comprovante continua legível e o banco não enche)
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 1_200_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export function ManualOrderForm({ userId, back, plans, products, methods, licenses }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bad, setBad] = useState<Record<string, string>>({});
  const cls = (k: string) => `${input} ${bad[k] ? "border-red-400" : "border-brand-hairline"}`;
  const hint = (k: string) => (bad[k] ? <p className="mt-1 text-xs text-red-300">{bad[k]}</p> : null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    // confere antes de mandar (o servidor confere de novo)
    const miss: Record<string, string> = {};
    if (!(Number(String(fd.get("amount") ?? "").replace(",", ".")) > 0)) miss.amount = "Valor pago em dólar (ex.: 499).";
    if (!String(fd.get("paidAt") ?? "")) miss.paidAt = "Data e hora do pagamento.";
    setBad(miss);
    if (Object.keys(miss).length) {
      setErr("Confira os campos marcados em vermelho.");
      return;
    }
    const file = fd.get("receipt");
    if (file instanceof File && file.size > 0) fd.set("receipt", await shrink(file));
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/orders/manual", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; code?: string; error?: string; fields?: Record<string, string>; licenseInfo?: string | null; checkTxt?: string | null; typedDiff?: number | null };
      if (!j.ok) {
        setBad(j.fields ?? {});
        setErr(j.error ?? `Não deu pra salvar (HTTP ${r.status}).`);
        setBusy(false);
        return;
      }
      const url = new URL(back, window.location.origin);
      const parts = [
        `Pedido ${j.code} registrado como pago (receita da data do pagamento e Recebimentos).`,
        j.licenseInfo ? `Licença: ${j.licenseInfo}.` : null,
        j.checkTxt ? `Hash ${j.checkTxt}.` : null,
        j.typedDiff != null ? `O valor digitado (US$ ${j.typedDiff}) foi trocado pelo valor real da rede.` : null,
      ];
      url.searchParams.set("msg", parts.filter(Boolean).join(" "));
      window.location.href = url.pathname + url.search;
    } catch (error) {
      setErr(`Sem conexão: ${error instanceof Error ? error.message : String(error)}`);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" translate="no" noValidate>
      <input type="hidden" name="userId" value={userId} />
      <div>
        <label className={label} htmlFor="mo-plan">Plano</label>
        <select id="mo-plan" name="plan" defaultValue="lifetime" className={cls("plan")}>
          {plans.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {hint("plan")}
      </div>
      <div>
        <label className={label} htmlFor="mo-product">Produto</label>
        <select id="mo-product" name="product" className={cls("product")}>
          {products.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {hint("product")}
      </div>
      <div>
        <label className={label} htmlFor="mo-amount">Valor pago (US$)</label>
        <input id="mo-amount" name="amount" inputMode="decimal" placeholder="499" className={cls("amount")} />
        {hint("amount")}
      </div>
      <div>
        <label className={label} htmlFor="mo-when">Data e hora do pagamento (Brasília)</label>
        <input id="mo-when" name="paidAt" type="datetime-local" className={cls("paidAt")} />
        {hint("paidAt")}
      </div>
      <div>
        <label className={label} htmlFor="mo-method">Forma de pagamento</label>
        <select id="mo-method" name="method" defaultValue="usdt-trc20" className={cls("method")}>
          {methods.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {hint("method")}
      </div>
      <div>
        <label className={label} htmlFor="mo-coin">Quantidade recebida na moeda (opcional)</label>
        <input id="mo-coin" name="coinAmount" inputMode="decimal" placeholder="ex.: 499 USDT ou 0,0071 BTC" className={cls("coinAmount")} />
        {hint("coinAmount")}
      </div>
      <div className="sm:col-span-2">
        <label className={label} htmlFor="mo-tx">Código da transação / hash (opcional)</label>
        <input id="mo-tx" name="txId" placeholder="cole o hash da transação, se tiver" className={`${cls("txId")} font-mono text-xs`} />
        {hint("txId")}
      </div>
      <div>
        <label className={label} htmlFor="mo-lic">Ligar à licença</label>
        <select id="mo-lic" name="licenseId" defaultValue={licenses[0]?.value ?? ""} className={cls("licenseId")}>
          <option value="">Nenhuma</option>
          {licenses.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {hint("licenseId")}
      </div>
      <div>
        <label className={label} htmlFor="mo-file">Comprovante (foto ou PDF, até 4 MB)</label>
        <input id="mo-file" name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className={`${cls("receipt")} file:mr-3 file:rounded-md file:border-0 file:bg-brand-accent/15 file:px-2 file:py-1 file:text-brand-accent`} />
        {hint("receipt")}
      </div>
      <div className="sm:col-span-2">
        <label className={label} htmlFor="mo-note">Observação (opcional)</label>
        <input id="mo-note" name="note" placeholder="ex.: pagou pelo WhatsApp em 2025" className={cls("note")} />
      </div>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-brand-accent px-4 py-2 text-xs font-semibold text-brand-bg transition-[filter] hover:brightness-110 disabled:opacity-60">
          {busy ? "Salvando..." : "Registrar pagamento"}
        </button>
        {err && <p className="text-sm text-red-300">{err}</p>}
      </div>
      <p className="sm:col-span-2 text-xs leading-relaxed text-brand-ink-dim">
        Cria o pedido já pago na data do pagamento (entra na receita daquele dia, mês e ano), o recebimento em Recebimentos e guarda o comprovante. Com a hash, confere na rede o valor
        real, a carteira e a data. Atualiza a licença escolhida pro plano pago (Vitalícia = sem vencimento). Não manda email pro cliente e não gera comissão de indicação.
      </p>
    </form>
  );
}
