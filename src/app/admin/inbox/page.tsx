import Link from "next/link";
import { and, asc, desc, eq, gt, inArray, notLike, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getAdminEmails, getSetting } from "@/lib/config";
import { WELCOME_DEFAULT, botSettings } from "@/lib/inbox";
import { runReengage } from "@/lib/reengage";
import { botOptionsAction, broadcastAction, exnessNudgeToggleAction, mailTestAction, reengageToggleAction, removeBotAction, replyAction, saveBotAction, statusAction, tgFunnelToggleAction, weeklyDigestToggleAction } from "@/app/actions/inbox";
import { AUDIENCE_LABEL, QUICK_REPLIES, broadcastTargets, type Audience } from "@/lib/tg-bot";
import { QuickReplyBox } from "@/components/admin/QuickReplyBox";
import { runExnessNudge, exnessFunnel } from "@/lib/exness-ib-nudge";
import { runWeeklyDigest } from "@/lib/weekly-digest";
import { AdminTop } from "@/components/admin/AdminTop";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDateTime } from "@/components/admin/ui";
import { FichaModal } from "@/components/admin/customer/FichaModal";
import { CHAT_TAG_LABEL } from "@/lib/chat-ai";
// quando chegou a última mensagem (agoText diz "online agora", que é coisa de cliente no painel)
function when(d: Date) {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 90) return "agora mesmo";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} dias`;
}
import { agoText } from "@/components/admin/customer/customerFicha";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ c?: string; msg?: string; err?: string }> };

const COLS = [
  { key: "new", label: "Novas", hint: "chegaram e ninguém abriu", tone: "text-sky-200", ring: "border-sky-400/40" },
  { key: "pending", label: "Esperando você", hint: "o cliente escreveu", tone: "text-amber-200", ring: "border-amber-400/40" },
  { key: "answered", label: "Esperando o cliente", hint: "você respondeu", tone: "text-brand-accent", ring: "border-brand-accent/40" },
  { key: "done", label: "Resolvidas", hint: "últimos 7 dias", tone: "text-brand-ink-dim", ring: "border-brand-hairline" },
] as const;
const CH_ICON: Record<string, string> = { telegram: "✈️", site: "🌐", whatsapp: "🟢" };
const CH_LABEL: Record<string, string> = { telegram: "Telegram", site: "Contato do site", whatsapp: "WhatsApp" };

// 16/12 (Alesson): CENTRAL DE ATENDIMENTO - conversas do bot do Telegram e do formulário de Contato num quadro por situação
// (estilo Kanban), resposta pelo próprio painel, e a lista de clientes sumidos pra retomar contato.
export default async function InboxPage({ searchParams }: Props) {
  const { c, msg, err } = await searchParams;
  const [convs, bot, reengage, exNudge, weekly] = await Promise.all([
    db()
      .select()
      .from(schema.conversations)
      .where(sql`${schema.conversations.status} <> 'done' or ${schema.conversations.lastAt} > now() - interval '7 days'`)
      .orderBy(desc(schema.conversations.lastAt))
      .limit(300),
    botSettings(),
    getSetting("reengage"),
    getSetting("exness_nudge"),
    getSetting("weekly_digest"),
  ]);
  // 17/12: funil da Exness e email semanal - quantos receberiam agora (prévia sem enviar)
  // 17/12: quantos recebem a mensagem em massa em cada grupo
  const audCounts = await Promise.all((Object.keys(AUDIENCE_LABEL) as Audience[]).map(async (a) => [a, (await broadcastTargets(a).catch(() => [])).length] as const));
  const [exPreview, exTotal, wkPreview] = await Promise.all([
    runExnessNudge(undefined, { dry: true }).catch(() => []),
    exnessFunnel().catch(() => ({ total: 0 })),
    runWeeklyDigest(undefined, { dry: true }).catch(() => []),
  ]);
  const openId = Number(c);
  const open = openId ? convs.find((x) => x.id === openId) ?? (await db().select().from(schema.conversations).where(eq(schema.conversations.id, openId)))[0] : null;
  if (open?.unread) await db().update(schema.conversations).set({ unread: 0, ...(open.status === "new" ? { status: "pending" as const } : {}) }).where(eq(schema.conversations.id, open.id));
  const thread = open ? await db().select().from(schema.messages).where(eq(schema.messages.conversationId, open.id)).orderBy(asc(schema.messages.createdAt)).limit(300) : [];
  const linked = open?.userId ? (await db().select({ id: schema.users.id, name: schema.users.name, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, open.userId)))[0] : null;

  // clientes sumidos (3+ dias sem entrar no painel ou nunca entraram) pra retomar contato
  const admins = new Set((await getAdminEmails()).all);
  const awayAll = await db()
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, phone: schema.users.phone, seen: schema.users.lastSeenAt, created: schema.users.createdAt })
    .from(schema.users)
    .where(and(notLike(schema.users.email, "%.invalid"), sql`coalesce(${schema.users.lastSeenAt}, ${schema.users.createdAt}) < now() - interval '3 days'`))
    .orderBy(sql`${schema.users.lastSeenAt} desc nulls last`)
    .limit(60);
  const away = awayAll.filter((u) => !admins.has(u.email.toLowerCase())).slice(0, 40);
  const lastContact = away.length
    ? await db()
        .select({ userId: schema.contactLog.userId, at: sql<Date>`max(${schema.contactLog.createdAt})`, n: sql<number>`count(*)::int` })
        .from(schema.contactLog)
        .where(inArray(schema.contactLog.userId, away.map((a) => a.id)))
        .groupBy(schema.contactLog.userId)
    : [];
  const lcOf = new Map(lastContact.map((r) => [r.userId, r]));
  const [{ mails7 }] = await db().select({ mails7: sql<number>`count(*)::int` }).from(schema.contactLog).where(and(eq(schema.contactLog.by, "auto"), gt(schema.contactLog.createdAt, sql`now() - interval '7 days'`)));
  const preview = reengage?.enabled ? [] : await runReengage(undefined, { dry: true });

  const byCol = (k: string) => convs.filter((x) => x.status === k);
  const thr = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-h-[50vh] flex-col rounded-2xl border border-brand-hairline bg-brand-surface/60">
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {thread.length === 0 && <p className="text-sm text-brand-ink-dim">Sem mensagens ainda.</p>}
          {thread.map((m) => (
            <div key={m.id} className={`flex ${m.direction === "in" ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                  m.direction === "in" ? "rounded-bl-sm bg-brand-surface-2 text-brand-ink" : m.direction === "bot" ? "rounded-br-sm border border-dashed border-brand-hairline text-brand-ink-dim" : "rounded-br-sm bg-brand-accent/20 text-brand-ink"
                }`}
              >
                {m.text}
                <span className="mt-1 block text-[10px] text-brand-ink-dim">
                  {m.direction === "bot" ? "🤖 automático · " : m.direction === "out" ? `${m.by?.split("@")[0] ?? "você"} · ` : ""}
                  {fmtDateTime(m.createdAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
        {open && open.channel !== "whatsapp" && (
          <form action={replyAction} className="flex flex-col gap-2 border-t border-brand-hairline p-3">
            <input type="hidden" name="id" value={open.id} />
            <QuickReplyBox
              replies={QUICK_REPLIES.map((q) => ({ key: q.key, label: q.label, text: q.text[(["pt", "en", "es"].includes(open.lang ?? "") ? open.lang : "en") as "pt" | "en" | "es"] }))}
              placeholder={open.channel === "telegram" ? "Responder pelo bot do Telegram… (ou toque numa resposta pronta)" : "Responder por email (sai no modelo da marca)…"}
              className={`${adminInput} w-full resize-y`}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-brand-ink-dim">{open.channel === "telegram" ? "Chega no Telegram do cliente, enviado pelo bot." : `Chega no email ${open.email ?? open.externalId}.`}</span>
              <button type="submit" className={adminBtn}>
                Enviar resposta
              </button>
            </div>
          </form>
        )}
      </div>
      {open && (
        <div className="flex flex-col gap-3">
          <Panel title="Contato">
            <ul className="space-y-1.5 text-sm">
              <li>
                {CH_ICON[open.channel]} {CH_LABEL[open.channel]}
              </li>
              {open.username && <li className="text-brand-ink-dim">@{open.username}</li>}
              {open.email && <li className="break-all text-brand-ink-dim">{open.email}</li>}
              {open.phone && <li className="font-mono text-brand-ink-dim">{open.phone}</li>}
              <li className="text-brand-ink-dim">Idioma: {(open.lang ?? "-").toUpperCase()}</li>
              <li className="text-brand-ink-dim">Desde {fmtDateTime(open.createdAt)}</li>
            </ul>
            {linked ? (
              <Link href={`/admin/customers?ficha=${linked.id}`} className="mt-3 inline-block text-sm font-semibold text-brand-accent hover:underline">
                Ficha de {linked.name ?? linked.email} →
              </Link>
            ) : (
              <p className="mt-3 text-xs text-brand-ink-dim">Ainda não ligado a um cadastro{open.channel === "telegram" ? " (liga sozinho quando ele compartilha o telefone)" : ""}.</p>
            )}
          </Panel>
          {(open.aiNote || open.needsHuman || (open.tags?.length ?? 0) > 0) && (
            <Panel title="🤖 Leitura da IA">
              {open.needsHuman && <p className="mb-2 rounded-lg border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-100">🙋 Essa conversa precisa de você (some quando você responder ou resolver).</p>}
              {open.aiNote && <p className="text-sm text-brand-ink">{open.aiNote}</p>}
              {(open.tags?.length ?? 0) > 0 && (
                <p className="mt-2 flex flex-wrap gap-1">
                  {(open.tags ?? []).map((t) => (
                    <span key={t} className="rounded bg-brand-surface-2 px-1.5 py-0.5 text-[11px] text-brand-ink-dim">
                      {CHAT_TAG_LABEL[t] ?? t}
                    </span>
                  ))}
                </p>
              )}
              {open.followupAt && <p className="mt-2 text-[11px] text-brand-ink-dim">Retomada automática em {fmtDateTime(open.followupAt)} se o cliente não responder.</p>}
            </Panel>
          )}
          <Panel title="Situação">
            <div className="grid grid-cols-2 gap-2">
              {COLS.map((col) => (
                <form key={col.key} action={statusAction}>
                  <input type="hidden" name="id" value={open.id} />
                  <input type="hidden" name="status" value={col.key} />
                  <button type="submit" className={`w-full rounded-xl border px-2 py-2 text-xs font-semibold ${open.status === col.key ? "border-brand-accent bg-brand-accent/15 text-brand-ink" : "border-brand-hairline text-brand-ink-dim hover:border-brand-accent/50"}`}>
                    {col.label}
                  </button>
                </form>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminTop icon="support" eyebrow="Clientes" title="Atendimento" description="Conversas do bot do Telegram e do Contato do site num quadro só, por situação. Responda daqui mesmo e retome contato com quem sumiu." />
      <Flash msg={open ? undefined : msg} err={open ? undefined : err} tight />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {COLS.map((col) => (
          <div key={col.key} className={`rounded-2xl border bg-brand-surface/80 p-4 ${col.ring}`}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">{col.label}</p>
            <p className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${col.tone}`}>{byCol(col.key).length}</p>
            <p className="text-[11px] text-brand-ink-dim">{col.hint}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">Sumidos 3+ dias</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-amber-200">{away.length}</p>
          <p className="text-[11px] text-brand-ink-dim">sem entrar no painel</p>
        </div>
        <div className="rounded-2xl border border-brand-hairline bg-brand-surface/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-ink-dim">Emails de retorno</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-brand-ink">{mails7}</p>
          <p className="text-[11px] text-brand-ink-dim">automáticos em 7 dias</p>
        </div>
      </div>

      {/* ===== QUADRO (Kanban) ===== */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map((col) => (
          <section key={col.key} className={`flex min-h-[12rem] flex-col rounded-2xl border bg-brand-surface/50 ${col.ring}`}>
            <p className={`flex items-center justify-between border-b border-brand-hairline px-3 py-2.5 text-sm font-semibold ${col.tone}`}>
              {col.label} <span className="font-mono text-xs">{byCol(col.key).length}</span>
            </p>
            <div className="flex max-h-[28rem] flex-col gap-2 overflow-y-auto p-2">
              {byCol(col.key).length === 0 && <p className="px-1 py-3 text-center text-xs text-brand-ink-dim">Nada aqui.</p>}
              {byCol(col.key).map((x) => (
                <Link key={x.id} href={`/admin/inbox?c=${x.id}`} scroll={false} className="rounded-xl border border-brand-hairline bg-brand-surface p-2.5 no-underline transition hover:border-brand-accent/60">
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold text-brand-ink">
                      {CH_ICON[x.channel]} {x.name ?? x.username ?? x.email ?? "Cliente"}
                    </span>
                    {x.unread > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-amber-950">{x.unread}</span>}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs text-brand-ink-dim">{x.lastText ?? "-"}</span>
                  {/* 18/12: atendimento com IA - etiquetas e "precisa de você" */}
                  {(x.needsHuman || (x.tags?.length ?? 0) > 0) && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {x.needsHuman && <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">🙋 precisa de você</span>}
                      {(x.tags ?? []).slice(0, 3).map((t) => (
                        <span key={t} className="rounded bg-brand-surface-2 px-1.5 py-0.5 text-[10px] text-brand-ink-dim">
                          {CHAT_TAG_LABEL[t] ?? t}
                        </span>
                      ))}
                    </span>
                  )}
                  <span className="mt-1 block text-[10px] text-brand-ink-dim">{when(x.lastAt)}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {/* ===== RETOMAR CONTATO ===== */}
        <Panel title="Retomar contato (sumidos há 3 dias ou mais)">
          <form action={reengageToggleAction} className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-hairline bg-brand-surface-2 p-3">
            <input type="hidden" name="enabled" value={reengage?.enabled ? "0" : "1"} />
            <span className="text-sm text-brand-ink">
              Email automático de retorno (3, 7 e 14 dias sem entrar): {reengage?.enabled ? <Badge tone="ok">ligado</Badge> : <Badge tone="warn">desligado</Badge>}
            </span>
            <button type="submit" className={reengage?.enabled ? adminBtnGhost : adminBtn}>
              {reengage?.enabled ? "Desligar" : "Ligar"}
            </button>
            {!reengage?.enabled && <span className="text-[11px] text-brand-ink-dim">Ligando agora, {preview.length} cliente(s) receberiam um email (até 8 por minuto, um passo por vez: 3, 7 e 14 dias).</span>}
          </form>
          {/* 17/12 (Alesson): funil da Exness (fora do IB) e email semanal - desligados até o Alesson ligar; teste vai pro email dele */}
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-hairline bg-brand-surface-2 p-3">
            <form action={exnessNudgeToggleAction} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="enabled" value={exNudge?.enabled ? "0" : "1"} />
              <span className="text-sm text-brand-ink">
                🟡 Funil Exness - cliente na Exness FORA do seu IB (dias 3, 5 e 7): {exNudge?.enabled ? <Badge tone="ok">ligado</Badge> : <Badge tone="warn">desligado</Badge>}
              </span>
              <button type="submit" className={exNudge?.enabled ? adminBtnGhost : adminBtn}>
                {exNudge?.enabled ? "Desligar" : "Ligar"}
              </button>
            </form>
            <form action={mailTestAction}>
              <input type="hidden" name="what" value="exness" />
              <button type="submit" className={adminBtnGhost}>Enviar os 3 pra mim (teste)</button>
            </form>
            <span className="w-full text-[11px] text-brand-ink-dim">
              {exTotal.total} cliente(s) com conta Exness fora do seu IB. Ligando agora, {exPreview.length} receberiam o próximo email (até 8 por minuto, 48 h entre emails automáticos).
            </span>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-hairline bg-brand-surface-2 p-3">
            <form action={weeklyDigestToggleAction} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="enabled" value={weekly?.enabled ? "0" : "1"} />
              <span className="text-sm text-brand-ink">
                📈 Email semanal - melhores resultados da semana (toda segunda a partir das 12h UTC): {weekly?.enabled ? <Badge tone="ok">ligado</Badge> : <Badge tone="warn">desligado</Badge>}
              </span>
              <button type="submit" className={weekly?.enabled ? adminBtnGhost : adminBtn}>
                {weekly?.enabled ? "Desligar" : "Ligar"}
              </button>
            </form>
            <form action={mailTestAction}>
              <input type="hidden" name="what" value="weekly" />
              <button type="submit" className={adminBtnGhost}>Enviar o desta semana pra mim (teste)</button>
            </form>
            <span className="w-full text-[11px] text-brand-ink-dim">
              {wkPreview.length} cadastrado(s) recebem (quem clicou em &quot;não quero mais receber&quot; fica de fora). Até 20 por minuto, um por semana.{weekly?.lastRun ? ` Último envio: ${fmtDateTime(new Date(weekly.lastRun))}.` : ""}
            </span>
          </div>
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-brand-ink-dim">
                <tr>
                  <th className="px-2 pb-2">Cliente</th>
                  <th className="px-2 pb-2">Painel</th>
                  <th className="px-2 pb-2">Último contato</th>
                  <th className="px-2 pb-2" data-nosort>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {away.map((u) => {
                  const lc = lcOf.get(u.id);
                  return (
                    <tr key={u.id} className="border-t border-brand-hairline/60">
                      <td className="px-2 py-1.5">
                        <span className="block font-semibold text-brand-ink">{u.name ?? "Sem nome"}</span>
                        <span className="block text-[11px] text-brand-ink-dim">{u.email}</span>
                      </td>
                      <td className={`px-2 py-1.5 text-xs ${u.seen ? "text-amber-200" : "text-red-300"}`} data-sort={String(u.seen?.getTime() ?? 0)}>
                        {agoText(u.seen)}
                      </td>
                      <td className="px-2 py-1.5 text-xs text-brand-ink-dim">{lc ? `${fmtDateTime(new Date(lc.at))} · ${lc.n}x` : "nunca"}</td>
                      <td className="px-2 py-1.5 text-right">
                        <Link href={`/admin/customers?ficha=${u.id}&tab=contato`} className="rounded-lg bg-brand-accent px-2.5 py-1 text-[11px] font-bold text-brand-bg no-underline hover:brightness-110">
                          Contatar
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {away.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-2 py-4 text-center text-xs text-brand-ink-dim">
                      Ninguém sumido. 🎉
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        {/* ===== CANAIS ===== */}
        <div className="flex flex-col gap-6">
          <Panel title="Bot do Telegram">
            {bot.tokenBox ? (
              <>
                <p className="text-sm text-brand-ink">
                  <Badge tone="ok">conectado</Badge>{" "}
                  <a href={`https://t.me/${bot.username}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-accent hover:underline">
                    @{bot.username}
                  </a>{" "}
                  <span className="text-xs text-brand-ink-dim">desde {bot.savedAt ? fmtDateTime(new Date(bot.savedAt)) : "-"}</span>
                </p>
                <form action={botOptionsAction} className="mt-4 flex flex-col gap-2">
                  <label className="flex items-center gap-2 text-sm text-brand-ink">
                    <input type="checkbox" name="autoReply" defaultChecked={bot.autoReply !== false} className="accent-[var(--color-brand-accent)]" />
                    Atendimento automático: responde a 1ª mensagem com o menu (Comece grátis, painel, sinais, resultados, conta real) e pede o telefone
                  </label>
                  <p className="text-[11px] text-brand-ink-dim">
                    No 1º contato o cliente escolhe o idioma (Português, English ou Español) e o bot segue nele; /idioma troca depois. <b className="text-brand-ink">{"{nome}"}</b> vira o primeiro nome dele. Menu de comandos no Telegram: /gratis /painel /sinais
                    /resultados /contareal /ajuda /duvidas /idioma (em inglês e espanhol os nomes mudam). Nas boas-vindas tem &quot;Criar conta grátis aqui&quot; (cadastro dentro do bot) e &quot;Dúvidas&quot; (respostas na hora).
                  </p>
                  {(["pt", "en", "es"] as const).map((l) => (
                    <label key={l} className="text-xs">
                      <span className={adminLabel}>Boas-vindas {l.toUpperCase()}</span>
                      <textarea name={l} defaultValue={bot.welcome?.[l]?.trim() || WELCOME_DEFAULT[l]} rows={7} maxLength={900} className={`${adminInput} w-full`} />
                    </label>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className={adminBtnGhost}>
                      Salvar e atualizar no Telegram
                    </button>
                  </div>
                </form>
                <form action={tgFunnelToggleAction} className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-hairline bg-brand-surface-2 p-3">
                  <input type="hidden" name="enabled" value={bot.funnel === false ? "1" : "0"} />
                  <span className="text-sm text-brand-ink">
                    🔁 Funil do quadro: {bot.funnel === false ? <Badge tone="warn">desligado</Badge> : <Badge tone="ok">ligado</Badge>}
                  </span>
                  <button type="submit" className={bot.funnel === false ? adminBtn : adminBtnGhost}>
                    {bot.funnel === false ? "Ligar" : "Desligar"}
                  </button>
                  <span className="w-full text-[11px] text-brand-ink-dim">
                    Mensagem sem resposta há 10 min: o bot avisa &quot;recebi, respondo em até 12 h&quot; e mostra as Dúvidas. Você respondeu e o cliente sumiu 24 h: &quot;conseguiu resolver?&quot;. Mais 48 h sem resposta: vai sozinha pra Resolvidas.
                  </span>
                </form>
                <form action={removeBotAction} className="mt-3">
                  <button type="submit" className="text-xs text-brand-ink-dim hover:text-red-300">
                    Desconectar o bot
                  </button>
                </form>
              </>
            ) : (
              <>
                <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-brand-ink-dim">
                  <li>No Telegram, abra o @BotFather e mande /newbot.</li>
                  <li>Dê um nome (ex.: Ai X TradeX Atendimento) e um usuário que termine em bot (ex.: AiXTradeXBot).</li>
                  <li>Copie o token que ele manda e cole aqui. Nada vai pelo chat.</li>
                </ol>
                <form action={saveBotAction} className="flex flex-col gap-2">
                  <input name="token" type="password" required autoComplete="off" translate="no" placeholder="123456789:AA..." className={`${adminInput} w-full font-mono`} />
                  <div>
                    <button type="submit" className={adminBtn}>
                      Conectar o bot
                    </button>
                  </div>
                </form>
              </>
            )}
          </Panel>
          {bot.tokenBox && (
            <Panel title="Mensagem em massa (Telegram)">
              <form action={broadcastAction} className="flex flex-col gap-2">
                <label className="text-xs">
                  <span className={adminLabel}>Pra quem</span>
                  <select name="audience" defaultValue="all" className={`${adminInput} w-full`}>
                    {audCounts.map(([a, n]) => (
                      <option key={a} value={a}>
                        {AUDIENCE_LABEL[a]} ({n})
                      </option>
                    ))}
                  </select>
                </label>
                {(["pt", "en", "es"] as const).map((l) => (
                  <label key={l} className="text-xs">
                    <span className={adminLabel}>Mensagem {l.toUpperCase()}{l === "pt" ? "" : " (vazio = vai o texto em inglês ou português)"}</span>
                    <textarea name={l} rows={3} maxLength={3500} className={`${adminInput} w-full`} />
                  </label>
                ))}
                <label className="flex items-center gap-2 text-xs text-brand-ink">
                  <input type="checkbox" name="confirm" className="accent-[var(--color-brand-accent)]" /> Conferi o texto e quero enviar agora
                </label>
                <div>
                  <button type="submit" className={adminBtn}>
                    Enviar pelo bot
                  </button>
                </div>
                <p className="text-[11px] text-brand-ink-dim">Cada pessoa recebe no idioma dela. Quem bloqueou o bot não recebe. Use com moderação: promoção, novidade grande, aviso importante.</p>
              </form>
            </Panel>
          )}
          <Panel title="Outros canais">
            <ul className="space-y-3 text-sm">
              <li>
                <span className="font-semibold text-brand-ink">🌐 Contato do site</span> <Badge tone="ok">ligado</Badge>
                <p className="text-xs text-brand-ink-dim">O formulário da página Contato cai aqui. A resposta vai por email no modelo da marca.</p>
              </li>
              <li>
                <span className="font-semibold text-brand-ink">🟢 WhatsApp</span> <Badge tone="warn">precisa da Meta</Badge>
                <p className="text-xs text-brand-ink-dim">
                  A API oficial do WhatsApp (Cloud API da Meta) pede conta Business verificada, um número só pra ela e cobra por conversa iniciada por você. Com isso
                  pronto, o canal entra neste mesmo quadro. Até lá, o botão de WhatsApp da ficha abre a conversa com a mensagem pronta.
                </p>
              </li>
            </ul>
          </Panel>
        </div>
      </div>

      {open && (
        <FichaModal
          title={`${CH_ICON[open.channel]} ${open.name ?? open.username ?? open.email ?? "Cliente"}`}
          subtitle={`${CH_LABEL[open.channel]} · última mensagem ${when(open.lastAt)}`}
          tabs={[{ key: "conversa", label: "Conversa", icon: "💬" }]}
          panels={{ conversa: thr }}
          closeHref="/admin/inbox"
          flash={msg || err ? <div className="mb-4"><Flash msg={msg} err={err} tight /></div> : null}
        />
      )}
    </div>
  );
}
