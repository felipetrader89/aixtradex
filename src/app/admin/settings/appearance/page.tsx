import { getSetting } from "@/lib/config";
import { MENU_STYLES, parseMenuStyle, type MenuStyle } from "@/lib/panel";
import { saveUiAction } from "@/app/actions/settings";
import { Flash, Panel, adminBtn } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

const INFO: Record<MenuStyle, { name: string; text: string }> = {
  pills: { name: "Pílulas", text: "Ícone e nome lado a lado, numa linha. É o atual." },
  tiles: { name: "Quadrados", text: "Ícone em cima e nome embaixo, todos do mesmo tamanho numa faixa (como no celular)." },
  compact: { name: "Compacto", text: "Menor e mais junto: cabe tudo numa linha, mesmo com muitos itens." },
  icons: { name: "Só ícones", text: "Só os ícones; o nome aparece ao passar o mouse e no item aberto. O mais limpo." },
};

// Miniatura de como o menu fica (desenho simples, sem dados).
function Mock({ style }: { style: MenuStyle }) {
  const n = 6;
  return (
    <div className="rounded-lg border border-brand-hairline bg-brand-bg p-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="h-2 w-10 rounded bg-brand-ink-dim/40" />
        <span className="h-2 w-6 rounded bg-brand-ink-dim/30" />
      </div>
      {style === "tiles" ? (
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className={`flex h-7 flex-col items-center justify-center gap-0.5 rounded border ${i === 0 ? "border-brand-accent/60 bg-brand-accent/20" : "border-brand-hairline"}`}>
              <span className={`h-1.5 w-1.5 rounded-sm ${i === 0 ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`} />
              <span className="h-0.5 w-3 rounded bg-brand-ink-dim/40" />
            </span>
          ))}
        </div>
      ) : style === "icons" ? (
        <div className="flex gap-1">
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className={`flex h-4 items-center gap-1 rounded px-1 ${i === 0 ? "bg-brand-accent" : ""}`}>
              <span className={`h-2 w-2 rounded-sm ${i === 0 ? "bg-brand-bg" : "bg-brand-ink-dim/50"}`} />
              {i === 0 && <span className="h-1 w-5 rounded bg-brand-bg/70" />}
            </span>
          ))}
        </div>
      ) : (
        <div className={`flex flex-wrap ${style === "compact" ? "gap-0.5" : "gap-1"}`}>
          {Array.from({ length: n }, (_, i) => (
            <span
              key={i}
              className={`flex items-center gap-0.5 rounded-full ${style === "compact" ? "h-3 px-1" : "h-4 px-1.5"} ${i === 0 ? "bg-brand-accent" : "bg-brand-surface-2"}`}
            >
              <span className={`h-1.5 w-1.5 rounded-sm ${i === 0 ? "bg-brand-bg" : "bg-brand-ink-dim/50"}`} />
              <span className={`h-0.5 rounded ${style === "compact" ? "w-3" : "w-5"} ${i === 0 ? "bg-brand-bg/70" : "bg-brand-ink-dim/40"}`} />
            </span>
          ))}
        </div>
      )}
      <div className="mt-2 h-8 rounded bg-brand-surface/60" />
    </div>
  );
}

function Choices({ name, value }: { name: string; value: MenuStyle }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {MENU_STYLES.map((s) => (
        <label key={s} className="group cursor-pointer">
          <input type="radio" name={name} value={s} defaultChecked={value === s} className="peer sr-only" />
          <div className="flex h-full flex-col gap-2 rounded-xl border border-brand-hairline p-3 transition peer-checked:border-brand-accent peer-checked:bg-brand-accent/10 hover:border-brand-ink-dim">
            <Mock style={s} />
            <p className="text-sm font-semibold text-brand-ink">{INFO[s].name}</p>
            <p className="text-xs text-brand-ink-dim">{INFO[s].text}</p>
          </div>
        </label>
      ))}
    </div>
  );
}

export default async function AppearanceSettings({ searchParams }: Props) {
  const { msg, err } = await searchParams;
  const ui = await getSetting("ui");
  return (
    <div className="flex flex-col gap-6">
      <Flash msg={msg} err={err} tight />
      <form action={saveUiAction} className="flex flex-col gap-6">
        <Panel title="Menu do painel do admin (computador)">
          <p className="mb-3 text-sm text-brand-ink-dim">Como o menu aparece pra você no computador. Salve e veja na hora; dá pra trocar quando quiser.</p>
          <Choices name="adminMenu" value={parseMenuStyle(ui?.adminMenu)} />
        </Panel>
        <Panel title="Menu do painel dos clientes (computador)">
          <p className="mb-3 text-sm text-brand-ink-dim">
            Vale pra todos os clientes. Você também é cliente: abra o seu painel (Ver painel do cliente) pra conferir antes de deixar. No celular o menu
            continua sendo a grade de quadrados. Com o menu na lateral, &quot;Quadrados&quot; vira uma grade de 2 colunas e &quot;Só ícones&quot; vira a lista compacta.
          </p>
          <Choices name="clientMenu" value={parseMenuStyle(ui?.clientMenu)} />
        </Panel>
        <div>
          <button type="submit" className={adminBtn}>
            Salvar aparência
          </button>
        </div>
      </form>
    </div>
  );
}
