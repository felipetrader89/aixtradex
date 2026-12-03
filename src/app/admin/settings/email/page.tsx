import { resolveMx, resolveTxt } from "node:dns/promises";
import { getSmtpConfig } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { saveSmtpAction, sendTestEmailAction } from "@/app/actions/settings";
import { Badge, Flash, InfoRow, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };
export const dynamic = "force-dynamic";

// 2026-12-03: conferência do domínio do remetente - é o que decide se o email cai na caixa de entrada ou no spam.
type Check = { label: string; ok: boolean | null; value: string; hint: string };
async function domainChecks(domain: string): Promise<Check[]> {
  const txt = async (name: string) => {
    try {
      return (await resolveTxt(name)).map((r) => r.join(""));
    } catch {
      return [];
    }
  };
  const [root, dmarc, mx, ...dkims] = await Promise.all([
    txt(domain),
    txt(`_dmarc.${domain}`),
    resolveMx(domain).catch(() => []),
    // seletores da Hostinger: hostingermail-a/-b/-c (só o -a tem chave; b e c ficam com "p=" vazio, reservados pra troca de chave)
    ...["hostingermail-a", "hostingermail-b", "hostingermail-c", "hostingermail1", "default", "mail"].map((s) => txt(`${s}._domainkey.${domain}`)),
  ]);
  const spf = root.find((r) => r.startsWith("v=spf1"));
  const dm = dmarc.find((r) => r.toUpperCase().startsWith("V=DMARC1"));
  const dkim = dkims.find((list) => list.some((r) => /p=[A-Za-z0-9+/]{20}/.test(r)));
  return [
    {
      label: "SPF (quem pode enviar pelo domínio)",
      ok: Boolean(spf),
      value: spf ?? "não encontrado",
      hint: spf?.includes("hostinger") ? "Inclui a Hostinger: ok." : "Precisa incluir o servidor de envio (na Hostinger: include:_spf.mail.hostinger.com).",
    },
    {
      label: "DKIM (assinatura dos emails)",
      ok: dkim ? true : null,
      value: dkim ? "assinatura publicada" : "não achei nos seletores mais comuns",
      hint: dkim ? "Os emails saem assinados." : "Confira em hPanel → Emails → DNS: a Hostinger costuma criar sozinha (hostingermail1/2/3).",
    },
    {
      label: "DMARC (política contra falsificação)",
      ok: Boolean(dm),
      value: dm ?? "não encontrado",
      hint: dm ? "Gmail e Outlook confiam mais no domínio." : "Sem DMARC o Gmail pode mandar pro spam. Registro TXT em _dmarc com v=DMARC1; p=none (começo).",
    },
    {
      label: "MX (recebimento)",
      ok: mx.length > 0,
      value: mx.length ? mx.map((m) => m.exchange).join(", ") : "não encontrado",
      hint: "Onde chegam as respostas dos clientes.",
    },
  ];
}

const SENDS = [
  { what: "Código de login", when: "Toda vez que alguém entra no site ou no painel (em PT, EN ou ES)." },
  { what: "Login sem cadastro", when: "Quando um email que não tem conta tenta entrar: avisa como se cadastrar." },
  { what: "Pedido de acesso (clientes antigos)", when: "Recebido e aprovado em /admin/claims." },
  { what: "Pagamento confirmado", when: "Pro cliente, com a licença e o que fazer a seguir (manual ou automático)." },
  { what: "Avisos pra você", when: "Pedido pago, recebimento e alertas do sistema - vão pros administradores." },
];

export default async function EmailSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const [smtp, me] = await Promise.all([getSmtpConfig(), getCurrentUser()]);
  const fromName = smtp.from.replace(/\s*<.*>\s*$/, "") || "Ai X TradeX";
  const domain = (smtp.user.split("@")[1] ?? "").toLowerCase();
  const checks = domain ? await domainChecks(domain) : [];

  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Situação" className="lg:col-span-2">
          <InfoRow label="Envio">{smtp.pass ? <Badge tone="ok">Configurado</Badge> : <Badge tone="bad">Sem senha</Badge>}</InfoRow>
          <InfoRow label="Remetente">{smtp.from}</InfoRow>
          <InfoRow label="Servidor">
            {smtp.host}:{smtp.port}
          </InfoRow>
          <InfoRow label="Origem">{smtp.source === "admin" ? "Painel" : "Servidor (.env)"}</InfoRow>
          <p className="mt-4 text-xs text-brand-ink-dim">
            Usado pros códigos de login, confirmações de pagamento e avisos pra você. Se trocar a senha do email na Hostinger,
            atualize aqui também.
          </p>
        </Panel>

        <Panel title="Servidor de envio (SMTP)" className="lg:col-span-3">
          <form action={saveSmtpAction} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={adminLabel} htmlFor="user">
                Email que envia
              </label>
              <input id="user" name="user" type="email" required defaultValue={smtp.user} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="fromName">
                Nome que aparece
              </label>
              <input id="fromName" name="fromName" defaultValue={fromName} className={`${adminInput} w-full`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="pass">
                Senha do email
              </label>
              <input
                id="pass"
                name="pass"
                type="password"
                autoComplete="new-password"
                placeholder={smtp.pass ? "Deixe em branco pra manter" : "Senha da caixa de email"}
                className={`${adminInput} w-full`}
              />
            </div>
            <div>
              <label className={adminLabel} htmlFor="host">
                Servidor
              </label>
              <input id="host" name="host" required defaultValue={smtp.host} className={`${adminInput} w-full font-mono`} />
            </div>
            <div>
              <label className={adminLabel} htmlFor="port">
                Porta
              </label>
              <input id="port" name="port" type="number" required defaultValue={smtp.port} className={`${adminInput} w-full font-mono`} />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className={adminBtn}>
                Conferir e salvar
              </button>
              <p className="mt-2 text-xs text-brand-ink-dim">
                O painel testa usuário e senha com o servidor de email antes de salvar. A senha fica criptografada. Hostinger:
                smtp.hostinger.com, porta 465.
              </p>
            </div>
          </form>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={`Domínio ${domain || "-"}: chega na caixa de entrada?`}>
          <ul className="flex flex-col gap-2">
            {checks.map((c) => (
              <li key={c.label} className="rounded-xl border border-brand-hairline bg-brand-bg/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-brand-ink">{c.label}</span>
                  <Badge tone={c.ok ? "ok" : c.ok === null ? "warn" : "bad"}>{c.ok ? "ok" : c.ok === null ? "conferir" : "falta"}</Badge>
                </div>
                <p className="mt-1 break-all font-mono text-[11px] text-brand-ink-dim">{c.value}</p>
                <p className="mt-1 text-xs text-brand-ink-dim">{c.hint}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-brand-ink-dim">Lido agora no DNS público. Mudou algo no hPanel? Pode levar até algumas horas pra aparecer aqui.</p>
        </Panel>
        <Panel title="O que o sistema envia">
          <ul className="flex flex-col divide-y divide-brand-hairline">
            {SENDS.map((s) => (
              <li key={s.what} className="py-2.5">
                <p className="text-sm font-semibold text-brand-ink">{s.what}</p>
                <p className="text-xs text-brand-ink-dim">{s.when}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-brand-ink-dim">Tudo sai pelo remetente {smtp.from}.</p>
        </Panel>
      </div>

      <Panel title="Enviar email de teste">
        <form action={sendTestEmailAction} className="flex flex-wrap gap-2">
          <input name="to" type="email" defaultValue={me?.email} className={`${adminInput} min-w-0 flex-1`} />
          <button type="submit" className={adminBtnGhost}>
            Enviar teste
          </button>
        </form>
      </Panel>
    </div>
  );
}
