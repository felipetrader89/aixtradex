"use client";

import { useState } from "react";

// 18/12 (Alesson): CONSULTAR PAGAMENTO - hash da rede (TRC-20, ERC-20, BEP-20, Base, BTC) ou ID de transferência interna da
// Binance ("Off-chain transfer 347714633124") / Binance Pay. Mostra valor, moeda, rede, data e hora exatas (UTC e Brasília),
// destino e se já pagou algum pedido. Três usos: painel avulso em Recebimentos, botão "Conferir" no registro de pagamento
// (preenche valor e data) e "Conferir pagamento" num pedido pago da ficha (liga a referência ao pedido).
export type TxInfo = {
  ok: true;
  amount: string;
  coin: string;
  network: string;
  from: string | null;
  to: string | null;
  at: string;
  done: string | null;
  mine: boolean | null;
  note: string | null;
  source: string;
  txId: string;
  seen: boolean;
  order: { id: string; code: string; userId: string; name: string | null; email: string; amountUsd: string } | null;
};
type Res = TxInfo | { ok: false; error: string; unsupported?: boolean };

export const TX_METHODS = [
  { value: "usdt-trc20", label: "USDT · TRC-20 (Tron)" },
  { value: "usdt-bep20", label: "USDT · BEP-20 (BNB)" },
  { value: "usdt-erc20", label: "USDT · ERC-20 (Ethereum)" },
  { value: "usdc-base", label: "USDC · Base" },
  { value: "usdc-bep20", label: "USDC · BEP-20 (BNB)" },
  { value: "usdc-erc20", label: "USDC · ERC-20 (Ethereum)" },
  { value: "btc", label: "Bitcoin" },
];

const input = "w-full rounded-lg border border-brand-hairline bg-brand-bg px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-accent";
const fmt = (iso: string, tz: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
// datetime-local no horário de Brasília (o formulário do pagamento usa Brasília)
export const brtLocal = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 16);

export async function lookup(method: string, txId: string): Promise<Res> {
  try {
    const r = await fetch("/api/admin/tx-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ method, txId }) });
    const j = (await r.json().catch(() => null)) as Res | null;
    return j ?? { ok: false, error: `Resposta inválida (HTTP ${r.status}).` };
  } catch (e) {
    return { ok: false, error: `Sem conexão: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export function TxResult({ r, orderLink = true }: { r: Res; orderLink?: boolean }) {
  if (!r.ok) return <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{r.error}</p>;
  const rows: [string, React.ReactNode][] = [
    ["Valor", <b key="v" className="font-mono text-brand-ink">{r.amount ? `${r.amount} ${r.coin}` : r.coin}</b>],
    ["Onde", `${r.source === "rede" ? `rede ${r.network}` : r.source}${r.note ? ` · ${r.note}` : ""}`],
    ["Data e hora (Brasília)", <span key="b" className="font-mono">{fmt(r.at, "America/Sao_Paulo")}</span>],
    ["Data e hora (UTC)", <span key="u" className="font-mono">{fmt(r.at, "UTC")}</span>],
  ];
  if (r.done) rows.push(["Liberado na conta (Brasília)", <span key="d" className="font-mono">{fmt(r.done, "America/Sao_Paulo")}</span>]);
  if (r.from) rows.push(["Quem mandou", <span key="f" className="break-all font-mono text-xs">{r.from}</span>]);
  if (r.to) rows.push(["Pra onde foi", <span key="t" className="break-all font-mono text-xs">{r.to}{r.mine === true ? " ✓ sua" : r.mine === false ? " ✗ NÃO é a carteira cadastrada" : ""}</span>]);
  rows.push(["Referência", <span key="r" className="break-all font-mono text-xs">{r.txId}</span>]);
  return (
    <div className="rounded-xl border border-brand-accent/40 bg-brand-accent/5 p-3.5 text-sm">
      <p className="mb-2 font-semibold text-brand-accent">✓ Pagamento encontrado {r.source === "rede" ? "na rede" : "na sua Binance"}</p>
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[auto_minmax(0,1fr)]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-xs text-brand-ink-dim">{k}</dt>
            <dd className="min-w-0 text-brand-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className={`mt-3 rounded-lg px-3 py-2 text-xs ${r.order ? "bg-amber-400/10 text-amber-100" : "bg-brand-surface-2 text-brand-ink-dim"}`}>
        {r.order ? (
          <>
            Já pagou o pedido <b className="font-mono">{r.order.code}</b> de {r.order.name || r.order.email} (US$ {r.order.amountUsd}).{" "}
            {orderLink && (
              <a href={`/admin/customers?ficha=${r.order.userId}&tab=pedidos`} className="font-semibold text-brand-accent hover:underline">
                Abrir a ficha →
              </a>
            )}
          </>
        ) : r.seen ? (
          "O portal já tinha visto esse recebimento, mas ele ainda não está ligado a nenhum pedido."
        ) : (
          "Ainda não está ligado a nenhum pedido no portal."
        )}
      </p>
    </div>
  );
}

// painel avulso (Recebimentos): só consulta, não grava nada
export function TxLookupPanel() {
  const [method, setMethod] = useState("usdt-trc20");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tx.trim()) return setRes({ ok: false, error: "Cole a hash ou o ID da transferência." });
    setBusy(true);
    setRes(await lookup(method, tx));
    setBusy(false);
  };
  return (
    <form onSubmit={go} className="flex flex-col gap-3" translate="no" noValidate>
      <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)_auto]">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={input} aria-label="Rede">
          {TX_METHODS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
        <input value={tx} onChange={(e) => setTx(e.target.value)} placeholder='hash (64 letras e números) ou "Off-chain transfer 347714633124"' className={`${input} font-mono text-xs`} />
        <button type="submit" disabled={busy} className="rounded-full bg-brand-accent px-4 py-2 text-xs font-semibold text-brand-bg hover:brightness-110 disabled:opacity-60">
          {busy ? "Consultando..." : "Consultar"}
        </button>
      </div>
      <p className="text-[11px] text-brand-ink-dim">
        Transferência interna da Binance (“Off-chain transfer …”) ou Binance Pay: procura no histórico da sua Binance (até 4 anos, pode levar uns segundos) e a rede escolhida não importa. Hash: confere direto na rede escolhida.
      </p>
      {res && <TxResult r={res} />}
    </form>
  );
}

// pedido pago da ficha: conferir e ligar a hash / o ID ao pedido (corrige data, hora e valor pelo que a Binance/rede diz)
export function AttachTxButton({ orderId, code, back }: { orderId: string; code: string; back: string }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("usdt-trc20");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const check = async () => {
    setErr(null);
    if (!tx.trim()) return setErr("Cole a hash ou o ID da transferência.");
    setBusy(true);
    setRes(await lookup(method, tx));
    setBusy(false);
  };
  const attach = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/orders/attach-tx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, method, txId: tx }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; checkTxt?: string; amountChanged?: { from: string; to: string } | null };
      if (!j.ok) {
        setErr(j.error ?? `Não deu pra ligar (HTTP ${r.status}).`);
        setBusy(false);
        return;
      }
      const url = new URL(back, window.location.origin);
      url.searchParams.set("msg", `Pedido ${code}: ${j.checkTxt}.${j.amountChanged ? ` Valor corrigido de US$ ${j.amountChanged.from} pra US$ ${j.amountChanged.to}.` : ""} Data e hora do pedido e do recebimento agora são as reais.`);
      window.location.href = url.pathname + url.search;
    } catch (e) {
      setErr(`Sem conexão: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  };
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="ml-2 rounded-md border border-brand-accent/40 px-1.5 py-0.5 text-[10px] font-semibold text-brand-accent hover:bg-brand-accent/10">
        Conferir pagamento
      </button>
    );
  return (
    <div className="mt-2 flex w-full flex-col gap-2 rounded-xl border border-brand-hairline bg-brand-surface-2 p-3 text-left" translate="no">
      <div className="grid gap-2 sm:grid-cols-[200px_minmax(0,1fr)]">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={input} aria-label="Rede">
          {TX_METHODS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
        <input value={tx} onChange={(e) => { setTx(e.target.value); setRes(null); }} placeholder='hash ou "Off-chain transfer 347714633124"' className={`${input} font-mono text-xs ${err ? "border-red-400" : ""}`} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={check} className="rounded-full border border-brand-accent/50 px-3 py-1.5 text-xs font-semibold text-brand-accent hover:bg-brand-accent/10 disabled:opacity-60">
          {busy && !res ? "Consultando..." : "Consultar"}
        </button>
        {res?.ok && !(res.order && res.order.id !== orderId) && (
          <button type="button" disabled={busy} onClick={attach} className="rounded-full bg-brand-accent px-3 py-1.5 text-xs font-semibold text-brand-bg hover:brightness-110 disabled:opacity-60">
            {busy ? "Salvando..." : `Ligar ao pedido ${code}`}
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-brand-ink-dim hover:text-brand-ink">
          Fechar
        </button>
      </div>
      {err && <p className="text-xs text-red-300">{err}</p>}
      {res && <TxResult r={res} orderLink={false} />}
      {res?.ok && <p className="text-[11px] text-brand-ink-dim">Ligar corrige a data e a hora do pedido pro horário real, o valor (em USDT/USDC) e guarda a referência no recebimento. A licença não muda.</p>}
    </div>
  );
}
