import { desc, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSetting } from "@/lib/config";
import { botSettings } from "@/lib/inbox";
import { settingsOf } from "@/lib/tg-groups";
import { POST_LABEL, kindFor, type PostKind } from "@/lib/tg-posts";
import { funnelBoard } from "@/lib/tg-funnel";
import { challengeParticipants, challengeState } from "@/lib/tg-challenge";
import { tgAiToggleAction, tgWeeklyToggleAction, tgBusinessToggleAction, tgGroupRefreshAction, tgGroupSaveAction, tgLinkCreateAction, tgPostNowAction, tgPostingSaveAction, tgPreviewToMeAction, tgRefreshAction } from "@/app/actions/telegram";
import { AdminTop } from "@/components/admin/AdminTop";
import { Badge, Flash, Panel, adminBtn, adminBtnGhost, adminInput, adminLabel, fmtDateTime } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

const ROLE_LABEL: Record<string, string> = { open: "🌍 Grupo aberto", clients: "🔒 Grupo de clientes" };
const SOURCE_LABEL: Record<string, string> = { organic: "Abriu o bot direto", join: "Entrou no grupo (aprovação)", group: "Entrou no grupo", welcome: "Boas-vindas do grupo", "group-cmd": "Comando no grupo", pinned: "Post fixado", business: "Seu privado" };
const sourceLabel = (s: string) => (s.startsWith("post:") ? `Post: ${POST_LABEL[s.slice(5) as PostKind] ?? s.slice(5)}` : s.startsWith("link:") ? `Link: ${s.slice(5)}` : (SOURCE_LABEL[s] ?? s));
const RIGHTS: [keyof NonNullable<(typeof schema.tgGroups.$inferSelect)["rights"]>, string][] = [["admin", "Administrador"], ["delete", "Apagar"], ["ban", "Banir"], ["invite", "Convidar"], ["pin", "Fixar"]];
const SLOTS = [
  ["s08", "08h", "Mercado do dia (seg-sex) · Cripto (sáb e dom)"],
  ["s14", "14h", "Sala de sinais ao vivo (seg-sex) · Aula da Academy (sáb e dom) · Clientes: dica de uso"],
  ["s21", "21h", "Resultado do dia (seg-sex) · Ranking (sáb) · Resumo da semana (dom)"],
  ["poll", "11h", "Enquete do ouro (seg e qui, só no grupo aberto)"],
] as const;
const PREVIEWS: PostKind[] = ["morning", "live", "result", "crypto", "academy", "ranking", "week", "tip", "target", "start", "challenge"];

// hora de Brasília agora (fora do componente: a regra de pureza do React)
function clock() {
  const now = Date.now();
  const brt = new Date(now - 3 * 3600_000);
  return { dow: brt.getUTCDay(), today: new Date(Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate()) + 3 * 3600_000), weekAgo: new Date(now - 7 * 86_400_000).toISOString().slice(0, 10) };
}

// 18/12 (Alesson aprovou tudo do bot): Admin → Telegram
export default async function TelegramPage({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const bot = await botSettings();
  const { dow, today, weekAgo } = clock();
  const [groups, posting, biz, weekly, links, board, lastPosts, days, viaRows] = await Promise.all([
    db().select().from(schema.tgGroups).orderBy(desc(schema.tgGroups.members)),
    getSetting("tg_posting").then((v) => v ?? {}),
    getSetting("tg_business").then((v) => v ?? {}),
    getSetting("tg_weekly").then((v) => v ?? {}),
    getSetting("tg_links").then((v) => v ?? []),
    funnelBoard(30).catch(() => ({ rows: [], posts: [], total: { leads: 0, started: 0, signed: 0, paid: 0, drip: 0 } })),
    db().select().from(schema.tgPosts).orderBy(desc(schema.tgPosts.createdAt)).limit(12),
    db().select().from(schema.tgGroupDays).where(gte(schema.tgGroupDays.day, weekAgo)),
    db().select({ chat: schema.tgMembers.chatId, via: schema.tgMembers.via, n: sql<number>`count(*)::int` }).from(schema.tgMembers).where(sql`${schema.tgMembers.via} is not null`).groupBy(schema.tgMembers.chatId, schema.tgMembers.via),
  ]);
  // 18/12: desafio da semana - quem já participa esta semana e os últimos ganhadores
  const [chPeople, chState] = await Promise.all([challengeParticipants().catch(() => []), challengeState().catch(() => ({}))]);
  const chLast = Object.entries(chState).sort(([a], [b]) => b.localeCompare(a)).slice(0, 4);
  const t = board.total ?? { leads: 0, started: 0, signed: 0, paid: 0, drip: 0 };
  const sentToday = lastPosts.filter((p) => p.status === "sent" && p.createdAt >= today).length;
  const open = groups.find((g) => g.role === "open");
  // prévias no idioma do grupo aberto (o texto da imagem não é traduzido pelo Telegram)
  const pLang = open?.lang ?? "pt";
  const tiles = [
    { icon: "👥", label: "Membros no grupo aberto", value: open?.members?.toLocaleString("pt-BR") ?? "-" },
    { icon: "🖼️", label: "Posts hoje", value: String(sentToday) },
    { icon: "🤖", label: "Abriram o bot (30 dias)", value: String(t.started) },
    { icon: "🎁", label: "Cadastros pelo Telegram", value: String(t.signed) },
    { icon: "💳", label: "Compraram", value: String(t.paid) },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminTop icon="send" eyebrow="Telegram" title="Bot nos grupos" description="O @AiXTradeXBot como administrador dos grupos: posts com imagem 3 vezes por dia com os números reais, boas-vindas, limpeza, entrada por aprovação com mensagem no privado, grupo de clientes pela licença e o placar do funil." />
      <Flash msg={msg} err={err} tight />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-2xl border border-brand-hairline bg-brand-surface p-4">
            <p className="text-2xl">{x.icon}</p>
            <p className="mt-2 text-2xl font-black text-brand-ink">{x.value}</p>
            <p className="text-xs text-brand-ink-dim">{x.label}</p>
          </div>
        ))}
      </div>

      {!bot.tokenBox ? (
        <Panel title="Bot desligado">
          <p className="text-sm text-brand-ink-dim">Conecte o bot em Admin → Atendimento primeiro.</p>
        </Panel>
      ) : (
        <form action={tgRefreshAction} className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-hairline bg-brand-surface p-3 text-sm text-brand-ink">
          <span>
            ✈️ @{bot.username} · {groups.length} grupo(s) · o bot ouve: mensagens, botões, grupos, entradas e o seu privado
          </span>
          <button type="submit" className={adminBtnGhost}>
            Atualizar bot e grupos
          </button>
        </form>
      )}

      {/* ------------------------------------------------ GRUPOS */}
      <Panel title="Grupos">
        {groups.length === 0 ? (
          <p className="text-sm text-brand-ink-dim">Nenhum grupo ainda. Adicione o @AiXTradeXBot como administrador e mande qualquer mensagem no grupo - ele aparece aqui sozinho.</p>
        ) : (
          <div className={groups.length > 1 ? "grid gap-4 xl:grid-cols-2" : "grid gap-4"}>
            {groups.map((g) => {
              const st = settingsOf(g);
              const d = days.filter((x) => x.chatId === g.chatId);
              const joins = d.reduce((a, x) => a + x.joins, 0);
              const leaves = d.reduce((a, x) => a + x.leaves, 0);
              const vias = viaRows.filter((v) => v.chat === g.chatId);
              const missing = RIGHTS.filter(([k]) => !g.rights?.[k]).map(([, l]) => l);
              return (
                <div key={g.chatId} id={`g${g.chatId}`} className="rounded-2xl border border-brand-hairline bg-brand-surface-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-brand-ink">{g.title ?? g.chatId}</p>
                      <p className="text-xs text-brand-ink-dim">
                        {g.username ? `@${g.username}` : "privado"} · {g.members?.toLocaleString("pt-BR") ?? "?"} membros · 7 dias: +{joins} / -{leaves}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {g.role ? <Badge tone="ok">{ROLE_LABEL[g.role]}</Badge> : <Badge tone="warn">escolha a função</Badge>}
                      {g.botStatus === "administrator" ? <Badge tone="ok">bot admin</Badge> : <Badge tone="bad">bot {g.botStatus ?? "?"}</Badge>}
                    </div>
                  </div>
                  {missing.length > 0 && g.botStatus !== "left" && <p className="mt-2 text-xs text-amber-200">⚠️ Falta permissão pro bot: {missing.join(", ")}</p>}
                  {g.role === "clients" && g.inviteLink && (
                    <p className="mt-2 break-all text-xs text-brand-ink-dim">
                      🔗 Link de entrada do painel (o bot aprova só plano pago ativo): <span className="text-brand-ink">{g.inviteLink}</span>
                    </p>
                  )}
                  <form action={tgGroupSaveAction} className="mt-3 flex flex-col gap-3">
                    <input type="hidden" name="chat" value={g.chatId} />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <label className="text-xs">
                        <span className={adminLabel}>Função</span>
                        <select name="role" defaultValue={g.role ?? ""} className={`${adminInput} w-full`}>
                          <option value="">Nenhuma (só limpeza)</option>
                          <option value="open">Grupo aberto (conversão)</option>
                          <option value="clients">Grupo de clientes</option>
                        </select>
                      </label>
                      <label className="text-xs">
                        <span className={adminLabel}>Idioma dos posts</span>
                        <select name="lang" defaultValue={g.lang} className={`${adminInput} w-full`}>
                          <option value="pt">Português</option>
                          <option value="en">English</option>
                          <option value="es">Español</option>
                        </select>
                      </label>
                      <label className="text-xs">
                        <span className={adminLabel}>Tópico dos posts</span>
                        <input name="thread" defaultValue={st.thread ?? ""} placeholder={g.isForum ? "nº do tópico" : "sem tópicos"} disabled={!g.isForum} className={`${adminInput} w-full`} />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 text-xs text-brand-ink sm:grid-cols-2">
                      {(
                        [
                          ["posts", "🖼️ Posts automáticos com imagem"],
                          ["welcome", "👋 Boas-vindas com o botão do bot"],
                          ["clean", "🧹 Apagar avisos de entrou/saiu"],
                          ["antiLink", "🚫 Apagar links de fora (quem entrou hoje e manda link sai)"],
                          ["approve", "✅ Aprovar entradas e chamar no privado"],
                          ["faq", "❓ Responder perguntas comuns"],
                          ["polls", "🗳️ Enquetes"],
                        ] as const
                      ).map(([k, label]) => (
                        <label key={k} className="flex items-center gap-2">
                          <input type="checkbox" name={k} defaultChecked={st[k] !== false} className="h-4 w-4 accent-[var(--color-brand-accent)]" /> {label}
                        </label>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className={adminBtn}>
                        Salvar
                      </button>
                    </div>
                  </form>
                  <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-brand-hairline pt-3">
                    <form action={tgPostNowAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="chat" value={g.chatId} />
                      <label className="text-xs">
                        <span className={adminLabel}>Publicar agora</span>
                        <select name="kind" defaultValue="start" className={adminInput}>
                          {PREVIEWS.filter((k) => k !== "target").map((k) => (
                            <option key={k} value={k}>
                              {POST_LABEL[k]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 pb-2 text-xs text-brand-ink">
                        <input type="checkbox" name="confirm" className="accent-[var(--color-brand-accent)]" /> Conferi
                      </label>
                      <button type="submit" className={adminBtnGhost}>
                        Publicar no grupo
                      </button>
                    </form>
                    <form action={tgGroupRefreshAction}>
                      <input type="hidden" name="chat" value={g.chatId} />
                      <button type="submit" className={adminBtnGhost}>
                        Atualizar
                      </button>
                    </form>
                  </div>
                  {vias.length > 0 && <p className="mt-2 text-xs text-brand-ink-dim">Entraram por link: {vias.map((v) => `${v.via} (${v.n})`).join(" · ")}</p>}
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-3 text-[11px] text-brand-ink-dim">
          &quot;Comece aqui&quot; publica o post de apresentação e FIXA no grupo. Pedido de entrada no grupo aberto: o bot manda a mensagem no privado da pessoa e aprova na hora - pra isso, ligue &quot;Aprovar novos membros&quot; nas configurações do grupo no Telegram.
        </p>
      </Panel>

      {/* ------------------------------------------------ POSTS */}
      <div id="posts" />
      <Panel title="Posts automáticos (horário de Brasília)">
        <form action={tgPostingSaveAction} className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm font-bold text-brand-ink">
            <input type="checkbox" name="enabled" defaultChecked={posting.enabled === true} className="h-5 w-5 accent-[var(--color-brand-accent)]" />
            Posts automáticos {posting.enabled ? <Badge tone="ok">LIGADOS</Badge> : <Badge tone="warn">desligados</Badge>}
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {SLOTS.map(([k, h, what]) => (
              <label key={k} className="flex items-start gap-2 rounded-xl border border-brand-hairline bg-brand-surface-2 p-3 text-xs text-brand-ink">
                <input type="checkbox" name={k} defaultChecked={posting.slots?.[k] !== false} className="mt-0.5 h-4 w-4 accent-[var(--color-brand-accent)]" />
                <span>
                  <b className="text-sm">{h}</b> · {what}
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-brand-ink">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="targets" defaultChecked={posting.targets !== false} className="h-4 w-4 accent-[var(--color-brand-accent)]" /> 🎯 &quot;Alvo batido&quot; na hora (TP2 ou mais, sem entrada e stop, das 7h às 23h)
            </label>
            <label className="flex items-center gap-2">
              até <input name="targetsMax" type="number" min={0} max={6} defaultValue={posting.targetsMax ?? 2} className={`${adminInput} w-16`} /> por dia
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-bold text-brand-ink">
            <input type="checkbox" name="challenge" defaultChecked={posting.challenge === true} className="h-5 w-5 accent-[var(--color-brand-accent)]" />
            🏁 Desafio da semana {posting.challenge ? <Badge tone="ok">LIGADO</Badge> : <Badge tone="warn">desligado</Badge>}
          </label>
          <p className="-mt-2 text-[11px] text-brand-ink-dim">
            Segunda 14h no grupo aberto: &quot;ligue o robô na demo até domingo e concorra a 30 dias de Pro&quot;. Domingo 21h o bot sorteia entre quem ligou o robô pela 1ª vez na semana (plano grátis), dá 30 dias de Pro na própria licença (volta sozinha ao grátis), avisa o ganhador e o seu celular. No grupo só aparece o primeiro nome e o país.
            {" "}Esta semana: <b className="text-brand-ink">{chPeople.length}</b> participante(s).
            {chLast.length > 0 && <> Últimos: {chLast.map(([k, v]) => `${k.slice(8, 10)}/${k.slice(5, 7)} ${v.winner ? `${v.winner.first} (${v.winner.country})` : "ninguém participou"}`).join(" · ")}.</>}
          </p>
          <label className="flex items-center gap-2 text-sm font-bold text-brand-ink">
            <input type="checkbox" name="drip" defaultChecked={posting.drip === true} className="h-5 w-5 accent-[var(--color-brand-accent)]" />
            Sequência no privado {posting.drip ? <Badge tone="ok">LIGADA</Badge> : <Badge tone="warn">desligada</Badge>}
          </label>
          <p className="-mt-2 text-[11px] text-brand-ink-dim">Quem abriu o bot e não se cadastrou: 2 h, 1, 3, 5 e 7 dias (placar, como funciona, resultados, demo, última chamada). Quem fez o grátis: 1 dia (ligou o robô?) e 4 dias (planos). Cada um no idioma dele; quem bloqueia o bot sai da lista.</p>
          <div>
            <button type="submit" className={adminBtn}>
              Salvar
            </button>
          </div>
        </form>
        <p className="mt-4 text-xs text-brand-ink-dim">
          Hoje ({["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][dow]}) no grupo aberto: 08h {POST_LABEL[kindFor("open", "s08", dow)]} · 14h {POST_LABEL[kindFor("open", "s14", dow)]} · 21h {POST_LABEL[kindFor("open", "s21", dow)]}
        </p>

        <p className={`${adminLabel} mt-5`}>Como cada post sai (números de agora)</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {PREVIEWS.map((k) => (
            <div key={k} className="flex flex-col gap-2 rounded-xl border border-brand-hairline bg-brand-surface-2 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/tg/poster?kind=${k}&lang=${pLang}&role=${k === "tip" ? "clients" : "open"}`} alt={POST_LABEL[k]} loading="lazy" className="aspect-square w-full rounded-lg bg-brand-bg object-cover" />
              <p className="text-xs font-semibold text-brand-ink">{POST_LABEL[k]}</p>
              <form action={tgPreviewToMeAction} className="flex items-center gap-1.5">
                <input type="hidden" name="kind" value={k} />
                <input type="hidden" name="role" value={k === "tip" ? "clients" : "open"} />
                <select name="lang" defaultValue={pLang} className={`${adminInput} !px-2 !py-1 text-xs`}>
                  <option value="pt">PT</option>
                  <option value="en">EN</option>
                  <option value="es">ES</option>
                </select>
                <button type="submit" className="flex-1 whitespace-nowrap rounded-full border border-brand-hairline px-2 py-1 text-[11px] text-brand-ink-dim hover:border-brand-accent/60 hover:text-brand-accent">
                  ✈️ Enviar pra mim
                </button>
              </form>
            </div>
          ))}
        </div>

        {lastPosts.length > 0 && (
          <>
            <p className={`${adminLabel} mt-5`}>Últimos posts</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-brand-ink-dim">
                  <tr>
                    <th className="py-1.5 pr-3">Quando</th>
                    <th className="pr-3">Grupo</th>
                    <th className="pr-3">Post</th>
                    <th className="pr-3">Situação</th>
                    <th className="pr-3">Abriram o bot</th>
                  </tr>
                </thead>
                <tbody>
                  {lastPosts.map((p) => (
                    <tr key={p.id} className="border-t border-brand-hairline text-brand-ink">
                      <td className="py-1.5 pr-3 whitespace-nowrap">{fmtDateTime(p.createdAt)}</td>
                      <td className="pr-3">{groups.find((g) => g.chatId === p.chatId)?.title ?? p.chatId}</td>
                      <td className="pr-3">{POST_LABEL[p.kind as PostKind] ?? p.kind}</td>
                      <td className="pr-3">{p.status === "sent" ? <Badge tone="ok">publicado</Badge> : p.status === "skipped" ? <Badge tone="muted">sem dados</Badge> : <Badge tone="bad">{p.error?.slice(0, 40) ?? p.status}</Badge>}</td>
                      <td className="pr-3">{p.starts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      {/* ------------------------------------------------ FUNIL */}
      <Panel title="Placar do funil (30 dias)">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
          {[
            ["Pessoas", t.leads],
            ["Abriram o bot", t.started],
            ["Cadastraram", t.signed],
            ["Compraram", t.paid],
            ["Receberam a sequência", t.drip],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl border border-brand-hairline bg-brand-surface-2 p-3">
              <p className="text-xl font-black text-brand-ink">{v}</p>
              <p className="text-[11px] text-brand-ink-dim">{l}</p>
            </div>
          ))}
        </div>
        {board.rows.length === 0 ? (
          <p className="mt-3 text-sm text-brand-ink-dim">O placar enche conforme as pessoas tocam nos botões dos posts, entram no grupo e abrem o bot.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-brand-ink-dim">
                <tr>
                  <th className="py-1.5 pr-3">De onde veio</th>
                  <th className="pr-3">Pessoas</th>
                  <th className="pr-3">Abriram o bot</th>
                  <th className="pr-3">Cadastraram</th>
                  <th className="pr-3">Compraram</th>
                  <th className="pr-3">Conversão</th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((r) => (
                  <tr key={r.source} className="border-t border-brand-hairline text-brand-ink">
                    <td className="py-1.5 pr-3">{sourceLabel(r.source)}</td>
                    <td className="pr-3">{r.leads}</td>
                    <td className="pr-3">{r.started}</td>
                    <td className="pr-3">{r.signed}</td>
                    <td className="pr-3">{r.paid}</td>
                    <td className="pr-3">{r.leads ? `${Math.round((r.signed / r.leads) * 100)}%` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {board.posts.length > 0 && (
          <p className="mt-3 text-xs text-brand-ink-dim">
            Por tipo de post: {board.posts.map((p) => `${POST_LABEL[p.kind as PostKind] ?? p.kind} ${p.posts} post(s), ${p.starts} abriram o bot${p.failed ? `, ${p.failed} falharam` : ""}`).join(" · ")}
          </p>
        )}
      </Panel>

      {/* ------------------------------------------------ LINKS */}
      <div id="links" />
      <Panel title="Links de convite com nome">
        <p className="text-xs text-brand-ink-dim">Um link pra cada lugar (Instagram, YouTube, TikTok, indicação de alguém). Quem entra por ele fica contado aqui e no placar do funil.</p>
        {groups.length > 0 && (
          <form action={tgLinkCreateAction} className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-xs">
              <span className={adminLabel}>Grupo</span>
              <select name="chat" defaultValue={open?.chatId} className={adminInput}>
                {groups.map((g) => (
                  <option key={g.chatId} value={g.chatId}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              <span className={adminLabel}>Nome</span>
              <input name="name" maxLength={32} placeholder="Instagram" className={adminInput} />
            </label>
            <label className="flex items-center gap-1.5 pb-2 text-xs text-brand-ink">
              <input type="checkbox" name="approval" defaultChecked className="accent-[var(--color-brand-accent)]" /> Com aprovação (o bot chama no privado)
            </label>
            <button type="submit" className={adminBtn}>
              Criar link
            </button>
          </form>
        )}
        {links.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5 text-xs">
            {[...links].reverse().map((l) => (
              <li key={l.link} className="flex flex-wrap items-center gap-2 rounded-lg border border-brand-hairline bg-brand-surface-2 px-3 py-2 text-brand-ink">
                <b>{l.name}</b>
                <span className="break-all text-brand-ink-dim">{l.link}</span>
                <span className="ml-auto text-brand-ink-dim">{viaRows.find((v) => v.chat === l.chat && v.via === l.name)?.n ?? 0} entraram</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* ------------------------------------------------ PRIVADO */}
      <div id="business" />
      <Panel title="O bot no seu privado (Telegram Business)">
        {!biz.id ? (
          <div className="text-sm text-brand-ink-dim">
            <p>Ainda não ligado. Precisa do Telegram Premium na sua conta pessoal:</p>
            <ol className="mt-2 list-decimal pl-5 text-xs leading-relaxed">
              <li>Telegram → Configurações → Telegram Business → Chatbots</li>
              <li>Digite @AiXTradeXBot e escolha &quot;Todas as conversas, exceto contatos&quot; (seus amigos e família ficam de fora)</li>
              <li>Deixe marcado &quot;Responder mensagens&quot;</li>
            </ol>
            <p className="mt-2 text-xs">Assim que ligar, esta parte mostra &quot;ligado&quot; sozinha.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 text-sm text-brand-ink">
            <p>
              {biz.enabled ? <Badge tone="ok">ligado</Badge> : <Badge tone="warn">desligado no Telegram</Badge>} {biz.canReply ? <Badge tone="ok">pode responder</Badge> : <Badge tone="bad">sem permissão de responder</Badge>} desde {biz.at ? fmtDateTime(new Date(biz.at)) : "-"}
            </p>
            <p className="text-xs text-brand-ink-dim">
              {biz.ai === false
                ? "IA desligada: 1ª mensagem = boas-vindas com os botões; depois, dúvida conhecida = resposta pronta."
                : "🤖 IA ligada: lê a mensagem (e as fotos), responde no idioma da pessoa, nunca fala preço (só 'comece grátis'), marca a conversa com etiquetas e avisa no seu celular quando precisa de você (pagamento, reclamação, compra do HFT...)."}{" "}
              Você escreveu na conversa = o bot fica quieto 12 h nela. Tudo aparece no Atendimento com &quot;(seu privado)&quot; no nome. A IA também responde no privado do @AiXTradeXBot.
            </p>
            <form action={tgWeeklyToggleAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="on" value={weekly.enabled === false ? "1" : "0"} />
              <span className="text-xs text-brand-ink-dim">📊 Resumo da semana da conta no Telegram (sábado, pra quem ligou o Telegram): {weekly.enabled === false ? "desligado" : "ligado"}{weekly.lastRun ? ` · último ${fmtDateTime(new Date(weekly.lastRun))}` : ""}</span>
              <button type="submit" className={adminBtnGhost}>{weekly.enabled === false ? "Ligar" : "Desligar"}</button>
            </form>
            <form action={tgAiToggleAction}>
              <input type="hidden" name="ai" value={biz.ai === false ? "1" : "0"} />
              <button type="submit" className={biz.ai === false ? adminBtn : adminBtnGhost}>
                {biz.ai === false ? "🤖 Ligar o atendimento com IA" : "Desligar a IA (voltar às respostas prontas)"}
              </button>
            </form>
            <form action={tgBusinessToggleAction}>
              <input type="hidden" name="auto" value={biz.auto === false ? "1" : "0"} />
              <button type="submit" className={biz.auto === false ? adminBtn : adminBtnGhost}>
                {biz.auto === false ? "Ligar as respostas automáticas" : "Parar as respostas automáticas"}
              </button>
            </form>
          </div>
        )}
      </Panel>

      <Panel title="Entrar pelo Telegram">
        <p className="text-xs leading-relaxed text-brand-ink-dim">
          Quem ligou o Telegram ao cadastro toca /painel no bot (ou &quot;Entrar pelo Telegram&quot; na página de login) e entra sem o código do email: 📱 o painel abre dentro do Telegram, ou 🌐 um link de 10 minutos (uma vez só) abre no navegador já logado.
        </p>
      </Panel>
    </div>
  );
}
