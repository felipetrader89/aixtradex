import Link from "next/link";
import { desc, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PRODUCT } from "@/lib/plans";
import { deleteVersionAction, setCurrentVersionAction } from "@/app/actions/admin";
import { Badge, Flash, Panel, adminBtn, adminBtnDanger, adminBtnGhost, adminInput, fmtDate, fmtDateTime } from "@/components/admin/ui";
import { getRobotSunset } from "@/lib/robot-update";
import { AdminTop } from "@/components/admin/AdminTop";

type Props = { searchParams: Promise<{ msg?: string }> };

export const dynamic = "force-dynamic";
const CONNECTOR = "pulse-connector";

export default async function AdminFiles({ searchParams }: Props) {
  const { msg } = await searchParams;
  const sunset = await getRobotSunset();
  // 2026-12-03: robô E Ai X Connector (antes o Connector não aparecia em lugar nenhum do admin), com downloads e contas rodando
  const [allVersions, dls, robotsRunning, connRunning] = await Promise.all([
    db()
      .select({
        id: schema.productVersions.id,
        product: schema.productVersions.product,
        version: schema.productVersions.version,
        notes: schema.productVersions.notes,
        fileName: schema.productVersions.fileName,
        size: schema.productVersions.size,
        isCurrent: schema.productVersions.isCurrent,
        createdAt: schema.productVersions.createdAt,
      })
      .from(schema.productVersions)
      .where(inArray(schema.productVersions.product, [PRODUCT.slug, CONNECTOR]))
      .orderBy(desc(schema.productVersions.createdAt)),
    db().execute<{ version_id: number; n: number }>(sql`select version_id, count(distinct user_id)::int n from robot_downloads group by 1`),
    db().execute<{ v: string | null }>(sql`select ea_version v from account_stats where product = ${PRODUCT.slug} and reported_at > now() - interval '7 days'`),
    db().execute<{ v: string | null }>(sql`select conn_version v from signal_settings where last_seen_at > now() - interval '7 days'`),
  ]);
  const dlOf = new Map(dls.map((d) => [d.version_id, d.n]));
  const runningOf = (product: string, version: string) => {
    const want = version.replace(/^v/i, "").trim();
    if (product === CONNECTOR) return connRunning.filter((r) => (r.v ?? "").replace(/^Connector/i, "").trim() === want).length;
    // robô: "PULSE RS v7.9.10 " -> 7.9.10
    return robotsRunning.filter((r) => (/v(\d+(?:\.\d+)+)/i.exec(r.v ?? "")?.[1] ?? "") === want.replace(/\s.*$/, "")).length;
  };
  const versions = allVersions.filter((v) => v.product === PRODUCT.slug);
  const connVersions = allVersions.filter((v) => v.product === CONNECTOR);
  const files = allVersions.length
    ? await db()
        .select({ versionId: schema.productFiles.versionId, lang: schema.productFiles.lang, size: schema.productFiles.size })
        .from(schema.productFiles)
        .where(inArray(schema.productFiles.versionId, allVersions.map((v) => v.id)))
    : [];
  const versionList = (list: typeof allVersions, product: string) => (
    <ul className="flex flex-col gap-3">
      {list.map((v) => {
        const running = runningOf(product, v.version);
        return (
          <li key={v.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-brand-surface-2 p-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-brand-ink">
                {v.version} {v.isCurrent && <Badge tone="ok">Atual</Badge>}
                <span className="text-xs font-normal text-brand-ink-dim">
                  {dlOf.get(v.id) ?? 0} cliente(s) baixaram · rodando em {running} conta(s) (7 dias)
                </span>
              </p>
              <p className="text-xs text-brand-ink-dim">
                {v.fileName} · {(v.size / 1024).toFixed(0)} KB · {langsOf(v.id)} · {fmtDate(v.createdAt)}
              </p>
              {v.notes && <p className="mt-1 whitespace-pre-line text-xs text-brand-ink-dim">{v.notes}</p>}
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <a href={`/api/download/${v.id}`} className={adminBtnGhost}>
                Baixar
              </a>
              {!v.isCurrent && (
                <form action={setCurrentVersionAction}>
                  <input type="hidden" name="versionId" value={v.id} />
                  <input type="hidden" name="back" value="/admin/files" />
                  <button type="submit" className={adminBtnGhost}>
                    Marcar como atual
                  </button>
                </form>
              )}
              {/* 2026-12-03: apagar pede confirmação (antes era um toque só, até na versão atual) */}
              <details className="relative">
                <summary className={`${adminBtnDanger} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>Apagar</summary>
                <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-red-500/40 bg-brand-surface p-3 text-xs text-brand-ink shadow-2xl">
                  <p>
                    Apagar a {v.version}? {v.isCurrent ? "É a versão ATUAL: os clientes ficam sem arquivo pra baixar até você marcar outra." : "Some dos Downloads dos clientes."}
                    {running > 0 ? ` Ainda roda em ${running} conta(s).` : ""}
                  </p>
                  <form action={deleteVersionAction} className="mt-2">
                    <input type="hidden" name="versionId" value={v.id} />
                    <input type="hidden" name="back" value="/admin/files" />
                    <button type="submit" className={adminBtnDanger}>
                      Sim, apagar
                    </button>
                  </form>
                </div>
              </details>
            </div>
          </li>
        );
      })}
    </ul>
  );
  const langsOf = (id: number) =>
    files
      .filter((f) => f.versionId === id)
      .map((f) => f.lang.toUpperCase() || "arquivo único")
      .join(" · ");

  return (
    <div>
      <AdminTop icon="files" eyebrow="Robô e contas" title="Arquivos do robô" description="Versões do robô que o cliente baixa na Minha Conta. Só quem tem licença ativa consegue baixar. Ficam só as 2 últimas versões do robô e do Connector (regra de 11/12): publicar uma nova apaga a 3ª." />
      <Flash msg={msg} />
      {sunset && (
        <p className="mb-4 rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
          ⏳ Prazo do robô: em <b>{fmtDateTime(new Date(sunset.deadline))}</b> as versões abaixo da <b>{sunset.version}</b> são apagadas daqui e dos Downloads do
          cliente. <Link href="/admin/robot-updates" className="font-semibold underline">Mudar o prazo</Link>
        </p>
      )}
      <Panel title={`Enviar versão nova - ${PRODUCT.name}`} className="mb-6">
        <form action="/api/admin/upload" method="post" encType="multipart/form-data" className="grid gap-3 sm:grid-cols-2">
          <input name="version" required placeholder="Versão (ex.: 1.02)" className={`${adminInput} sm:col-span-2`} />
          {/* Um .ex4 por idioma (gerados pelo ea/build_langs.py). O cliente baixa o do idioma dele; o nome do arquivo é o mesmo nos 3. */}
          {[
            ["file_pt", "Arquivo em Português (.ex4)"],
            ["file_en", "Arquivo em Inglês (.ex4)"],
            ["file_es", "Arquivo em Espanhol (.ex4)"],
          ].map(([name, label]) => (
            <label key={name} className="flex flex-col gap-1 text-xs text-brand-ink-dim sm:col-span-2 lg:col-span-1">
              {label}
              <input name={name} type="file" className={`${adminInput} file:mr-3 file:rounded-full file:border-0 file:bg-brand-accent file:px-3 file:py-1 file:text-xs file:font-semibold file:text-brand-bg`} />
            </label>
          ))}
          <p className="text-[11px] text-brand-ink-dim sm:col-span-2">Envie pelo menos um. Idioma sem arquivo = o cliente recebe o inglês.</p>
          <textarea
            name="notes"
            rows={3}
            placeholder="O que mudou nessa versão - Português (aparece pro cliente)"
            className={`${adminInput} sm:col-span-2`}
          />
          <textarea name="notes_en" rows={2} placeholder="Mesma observação em Inglês" className={adminInput} />
          <textarea name="notes_es" rows={2} placeholder="Mesma observação em Espanhol" className={adminInput} />
          <label className="flex items-center gap-2 text-sm text-brand-ink">
            <input type="checkbox" name="current" defaultChecked /> Marcar como versão atual
          </label>
          <div className="sm:text-right">
            <button type="submit" className={adminBtn}>
              Enviar arquivo
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-brand-ink-dim">
          Preencha a observação nos 3 idiomas: o cliente vê a do idioma dele (sem tradução, aparece a em Português). Até 4 MB por arquivo. Pra mandar .ex4 + .set + manual juntos, compacte num .zip.
        </p>
      </Panel>

      <Panel title={`Robô ${PRODUCT.name} · versões (${versions.length})`} className="mb-6">
        {versions.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhum arquivo enviado ainda.</p>}
        {versionList(versions, PRODUCT.slug)}
      </Panel>

      <Panel title={`Ai X Connector (Ai X Signals) · versões (${connVersions.length})`}>
        <p className="mb-3 text-xs text-brand-ink-dim">
          O Connector é publicado direto pelo sistema quando sai versão nova (o cliente baixa em Downloads). Aqui você vê quem baixou, em quantas contas cada
          versão roda, e pode marcar outra como atual ou apagar.
        </p>
        {connVersions.length === 0 && <p className="text-sm text-brand-ink-dim">Nenhuma versão publicada.</p>}
        {versionList(connVersions, CONNECTOR)}
      </Panel>
    </div>
  );
}
