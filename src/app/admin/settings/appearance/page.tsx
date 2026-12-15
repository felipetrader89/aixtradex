import { getSetting } from "@/lib/config";
import {
  MENU_STYLES,
  MOBILE_MENUS,
  parseMenuStyle,
  parseMobileDefault,
  type MenuStyle,
  type MobileMenu,
} from "@/lib/panel";
import { saveUiAction } from "@/app/actions/settings";
import { Flash, Panel, adminBtn } from "@/components/admin/ui";

type Props = { searchParams: Promise<{ msg?: string; err?: string }> };

const INFO: Record<MenuStyle, { name: string; text: string }> = {
  pills: {
    name: "Pílulas",
    text: "Ícone e nome lado a lado, numa linha. É o atual.",
  },
  tiles: {
    name: "Quadrados",
    text: "Ícone em cima e nome embaixo, todos do mesmo tamanho numa faixa (como no celular).",
  },
  compact: {
    name: "Compacto",
    text: "Menor e mais junto: cabe tudo numa linha, mesmo com muitos itens.",
  },
  icons: {
    name: "Só ícones",
    text: "Só os ícones; o nome aparece ao passar o mouse e no item aberto. O mais limpo.",
  },
  groupTiles: {
    name: "Blocos retangulares (novo)",
    text: "Cada título vira um retângulo com ícone + nome (cantos pouco arredondados); ao abrir, os itens aparecem em quadradinhos ícone + nome. Na lateral: blocos em retângulo com os itens em grade.",
  },
  mega: {
    name: "Mega menu (novo)",
    text: "Passou o mouse em qualquer título, abre um painel largo com TODOS os blocos lado a lado em colunas - dá pra ver o painel inteiro de uma vez. Na lateral: blocos em retângulo com grade.",
  },
  groups: {
    name: "Títulos com submenus (novo)",
    text: "Os itens ficam dentro do título do bloco (Operar, Estratégias, Ferramentas, Conta). No topo: uma fileira de títulos que abrem a lista; na lateral: sanfonas. Cabe muito menu sem apertar.",
  },
  rail: {
    name: "Lateral recolhível (novo)",
    text: "Na lateral fica uma barra fina só com ícones; passou o mouse, ela abre com os nomes por cima da página. Mais espaço pra trabalhar.",
  },
};

// 2026-12-06 (Alesson): menu do celular escolhido aqui pra cada painel (o "compacto" saiu).
const MOBILE_INFO: Record<MobileMenu, { name: string; text: string }> = {
  drawerGrid: {
    name: "☰ + Grade (novo, recomendado)",
    text: "Botão ☰ no topo; ao tocar, abre a grade de quadrados com tudo. Rápido e limpo.",
  },
  drawer: {
    name: "☰ + Lista",
    text: "Botão ☰ no topo; ao tocar, abre a lista em 2 colunas (o de antes, agora sem travar).",
  },
  grid: {
    name: "Grade sempre aberta",
    text: "Todos os quadrados à vista no topo de cada página, sem botão.",
  },
  bottom: {
    name: "Barra embaixo (estilo app)",
    text: '4 atalhos fixos embaixo, na altura do polegar, e "Menu" abre a grade com o resto. Como os apps de banco.',
  },
};

// Miniatura de como o menu fica no computador (desenho simples, sem dados).
function Mock({ style }: { style: MenuStyle }) {
  const n = 6;
  if (style === "groupTiles" || style === "mega")
    return (
      <div className="relative h-[5.25rem] rounded-lg border border-brand-hairline bg-brand-bg p-2">
        <div className="mb-1.5 flex gap-1">
          {["Operar", "Estrat.", "Ferram."].map((g, i) => (
            <span key={g} className={`flex items-center gap-0.5 rounded-[4px] border px-1.5 py-0.5 text-[7px] font-bold ${i === 0 ? "border-brand-accent/60 bg-brand-accent/20 text-brand-accent" : "border-brand-hairline text-brand-ink-dim"}`}>
              ■ {g}
            </span>
          ))}
        </div>
        {style === "mega" ? (
          <div className="grid grid-cols-3 gap-1 rounded border border-brand-hairline bg-brand-surface p-1">
            {[0, 1, 2].map((c) => (
              <div key={c} className="flex flex-col gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className={`block h-1.5 rounded ${c === 0 && i === 0 ? "bg-brand-accent/60" : "bg-brand-ink-dim/30"}`} />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="grid w-24 grid-cols-3 gap-0.5 rounded border border-brand-hairline bg-brand-surface p-1">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className={`h-3 rounded-[3px] border ${i === 0 ? "border-brand-accent/60 bg-brand-accent/25" : "border-brand-hairline"}`} />
            ))}
          </div>
        )}
      </div>
    );
  if (style === "groups")
    return (
      <div className="h-[5.25rem] rounded-lg border border-brand-hairline bg-brand-bg p-2">
        <div className="mb-1.5 flex gap-1">
          {["Operar", "Estrat.", "Ferram.", "Conta"].map((g, i) => (
            <span key={g} className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[7px] font-bold ${i === 0 ? "bg-brand-accent/25 text-brand-accent" : "text-brand-ink-dim"}`}>
              {g} ▾
            </span>
          ))}
        </div>
        <div className="ml-1 w-20 rounded border border-brand-hairline bg-brand-surface p-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`mb-0.5 block h-1.5 rounded ${i === 0 ? "bg-brand-accent/60" : "bg-brand-ink-dim/30"}`} />
          ))}
        </div>
      </div>
    );
  if (style === "rail")
    return (
      <div className="flex h-[5.25rem] gap-2 rounded-lg border border-brand-hairline bg-brand-bg p-2">
        <div className="flex w-5 flex-col items-center gap-1.5 rounded border-r border-brand-hairline pr-1">
          {Array.from({ length: 5 }, (_, i) => (
            <span
              key={i}
              className={`h-2 w-2 rounded-sm ${i === 0 ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`}
            />
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <span className="h-2 w-12 rounded bg-brand-ink-dim/40" />
          <div className="flex-1 rounded bg-brand-surface/60" />
        </div>
      </div>
    );
  return (
    <div className="rounded-lg border border-brand-hairline bg-brand-bg p-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="h-2 w-10 rounded bg-brand-ink-dim/40" />
        <span className="h-2 w-6 rounded bg-brand-ink-dim/30" />
      </div>
      {style === "tiles" ? (
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: n }, (_, i) => (
            <span
              key={i}
              className={`flex h-7 flex-col items-center justify-center gap-0.5 rounded border ${i === 0 ? "border-brand-accent/60 bg-brand-accent/20" : "border-brand-hairline"}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-sm ${i === 0 ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`}
              />
              <span className="h-0.5 w-3 rounded bg-brand-ink-dim/40" />
            </span>
          ))}
        </div>
      ) : style === "icons" ? (
        <div className="flex gap-1">
          {Array.from({ length: n }, (_, i) => (
            <span
              key={i}
              className={`flex h-4 items-center gap-1 rounded px-1 ${i === 0 ? "bg-brand-accent" : ""}`}
            >
              <span
                className={`h-2 w-2 rounded-sm ${i === 0 ? "bg-brand-bg" : "bg-brand-ink-dim/50"}`}
              />
              {i === 0 && <span className="h-1 w-5 rounded bg-brand-bg/70" />}
            </span>
          ))}
        </div>
      ) : (
        <div
          className={`flex flex-wrap ${style === "compact" ? "gap-0.5" : "gap-1"}`}
        >
          {Array.from({ length: n }, (_, i) => (
            <span
              key={i}
              className={`flex items-center gap-0.5 rounded-full ${style === "compact" ? "h-3 px-1" : "h-4 px-1.5"} ${i === 0 ? "bg-brand-accent" : "bg-brand-surface-2"}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-sm ${i === 0 ? "bg-brand-bg" : "bg-brand-ink-dim/50"}`}
              />
              <span
                className={`h-0.5 rounded ${style === "compact" ? "w-3" : "w-5"} ${i === 0 ? "bg-brand-bg/70" : "bg-brand-ink-dim/40"}`}
              />
            </span>
          ))}
        </div>
      )}
      <div className="mt-2 h-8 rounded bg-brand-surface/60" />
    </div>
  );
}

// Miniatura de celular: à esquerda a tela normal, à direita o que aparece ao abrir o menu.
function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex h-36 w-[4.5rem] flex-col overflow-hidden rounded-xl border-2 border-brand-ink-dim/40 bg-brand-bg p-1.5">
      {children}
    </div>
  );
}
function Tiles({ n = 9 }: { n?: number }) {
  return (
    <div className="grid grid-cols-3 gap-0.5">
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={`flex h-3.5 items-center justify-center rounded-sm border ${i === 0 ? "border-brand-accent/60 bg-brand-accent/25" : "border-brand-hairline"}`}
        >
          <span
            className={`h-1 w-1 rounded-[1px] ${i === 0 ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`}
          />
        </span>
      ))}
    </div>
  );
}
function Top({ burger }: { burger?: boolean }) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <span className="h-1.5 w-6 rounded bg-brand-ink-dim/50" />
      {burger && (
        <span className="flex h-3 w-3 flex-col justify-center gap-[1.5px] rounded-sm border border-brand-accent/60 px-[2px]">
          <span className="h-px bg-brand-accent" />
          <span className="h-px bg-brand-accent" />
          <span className="h-px bg-brand-accent" />
        </span>
      )}
    </div>
  );
}
function Page() {
  return <div className="flex-1 rounded bg-brand-surface/60" />;
}
function MobileMock({ mode }: { mode: MobileMenu }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-lg border border-brand-hairline bg-brand-surface/40 p-2">
      <Phone>
        <Top burger={mode === "drawer" || mode === "drawerGrid"} />
        {mode === "grid" && (
          <div className="mb-1">
            <Tiles n={6} />
          </div>
        )}
        <Page />
        {mode === "bottom" && (
          <div className="mt-1 grid grid-cols-5 gap-0.5 border-t border-brand-hairline pt-1">
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                className={`mx-auto h-1.5 w-1.5 rounded-sm ${i === 0 ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`}
              />
            ))}
          </div>
        )}
      </Phone>
      {mode !== "grid" && (
        <>
          <span className="text-xs text-brand-ink-dim">→</span>
          <Phone>
            <Top />
            {mode === "drawer" ? (
              <div className="grid grid-cols-2 gap-0.5">
                {Array.from({ length: 8 }, (_, i) => (
                  <span
                    key={i}
                    className={`flex h-3 items-center gap-0.5 rounded-sm border px-0.5 ${i === 0 ? "border-brand-accent/60 bg-brand-accent/25" : "border-brand-hairline"}`}
                  >
                    <span
                      className={`h-1 w-1 rounded-[1px] ${i === 0 ? "bg-brand-accent" : "bg-brand-ink-dim/50"}`}
                    />
                    <span className="h-px w-3 bg-brand-ink-dim/40" />
                  </span>
                ))}
              </div>
            ) : (
              <Tiles n={15} />
            )}
          </Phone>
        </>
      )}
    </div>
  );
}

function Choices({ name, value }: { name: string; value: MenuStyle }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {MENU_STYLES.map((s) => (
        <label key={s} className="group cursor-pointer">
          <input
            type="radio"
            name={name}
            value={s}
            defaultChecked={value === s}
            className="peer sr-only"
          />
          <div className="flex h-full flex-col gap-2 rounded-xl border border-brand-hairline p-3 transition peer-checked:border-brand-accent peer-checked:bg-brand-accent/10 hover:border-brand-ink-dim">
            <Mock style={s} />
            <p className="text-sm font-semibold text-brand-ink">
              {INFO[s].name}
            </p>
            <p className="text-xs text-brand-ink-dim">{INFO[s].text}</p>
          </div>
        </label>
      ))}
    </div>
  );
}

function MobileChoices({ name, value }: { name: string; value: MobileMenu }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {MOBILE_MENUS.map((m) => (
        <label key={m} className="group cursor-pointer">
          <input
            type="radio"
            name={name}
            value={m}
            defaultChecked={value === m}
            className="peer sr-only"
          />
          <div className="flex h-full flex-col gap-2 rounded-xl border border-brand-hairline p-3 transition peer-checked:border-brand-accent peer-checked:bg-brand-accent/10 hover:border-brand-ink-dim">
            <MobileMock mode={m} />
            <p className="text-sm font-semibold text-brand-ink">
              {MOBILE_INFO[m].name}
            </p>
            <p className="text-xs text-brand-ink-dim">{MOBILE_INFO[m].text}</p>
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
        <Panel title="📱 Menu no celular - painel do admin">
          <p className="mb-3 text-sm text-brand-ink-dim">
            Como o menu abre no seu celular e no app Ai X Admin.
          </p>
          <MobileChoices
            name="adminMobile"
            value={parseMobileDefault(ui?.adminMobile)}
          />
        </Panel>
        <Panel title="📱 Menu no celular - painel dos clientes">
          <p className="mb-3 text-sm text-brand-ink-dim">
            O padrão de todos os clientes no celular e no app instalado. Cada um
            ainda pode trocar no próprio celular (no rodapé do menu).
          </p>
          <MobileChoices
            name="clientMobile"
            value={parseMobileDefault(ui?.clientMobile)}
          />
          <label className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-sm text-brand-ink">
            <input
              type="checkbox"
              name="forceMobile"
              className="mt-0.5 accent-[var(--color-brand-accent)]"
            />
            <span>
              <b>Valer agora pra todo mundo</b>
              <span className="block text-xs text-brand-ink-dim">
                Quem já tinha trocado o menu no próprio celular (admin e
                clientes) volta pro padrão escolhido aqui. Sem marcar, o padrão
                vale só pra quem nunca trocou.
              </span>
            </span>
          </label>
        </Panel>
        <Panel title="🧭 Menu flutuante da Home (site, computador)">
          <p className="mb-3 text-sm text-brand-ink-dim">
            Na Home, o menu fica no topo enquanto a abertura aparece. Ao rolar a página ele se recolhe num botão &quot;☰ Menu&quot; flutuante. Escolha onde o botão fica e como o menu abre.
            As outras páginas do site não mudam.
          </p>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-brand-ink-dim">Onde o botão fica</p>
          <div className="grid gap-3 sm:grid-cols-4">
            {(
              [
                ["right", "Direita", "No meio da lateral direita da tela."],
                ["left", "Esquerda", "No meio da lateral esquerda da tela."],
                ["top", "Topo", "No alto da tela, no centro."],
                ["bottom", "Fundo", "Embaixo, no centro da tela."],
              ] as const
            ).map(([v, name, text]) => (
              <label key={v} className="cursor-pointer">
                <input type="radio" name="homeMenuPos" value={v} defaultChecked={(ui?.homeMenuPos ?? "right") === v} className="peer sr-only" />
                <div className="flex h-full flex-col gap-1 rounded-xl border border-brand-hairline p-3 transition peer-checked:border-brand-accent peer-checked:bg-brand-accent/10 hover:border-brand-ink-dim">
                  <p className="text-sm font-semibold text-brand-ink">{name}</p>
                  <p className="text-xs text-brand-ink-dim">{text}</p>
                </div>
              </label>
            ))}
          </div>
          <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-brand-ink-dim">Como o menu abre</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["drawer", "Gaveta lateral", "Desliza da lateral com a logomarca no topo e os grupos de páginas em quadros (igual ao celular)."],
                ["panel", "Painel suspenso", "Um painel ao lado do botão: logomarca no topo e as páginas uma embaixo da outra, com ícones."],
              ] as const
            ).map(([v, name, text]) => (
              <label key={v} className="cursor-pointer">
                <input type="radio" name="homeMenuStyle" value={v} defaultChecked={(ui?.homeMenuStyle ?? "drawer") === v} className="peer sr-only" />
                <div className="flex h-full flex-col gap-1 rounded-xl border border-brand-hairline p-3 transition peer-checked:border-brand-accent peer-checked:bg-brand-accent/10 hover:border-brand-ink-dim">
                  <p className="text-sm font-semibold text-brand-ink">{name}</p>
                  <p className="text-xs text-brand-ink-dim">{text}</p>
                </div>
              </label>
            ))}
          </div>
        </Panel>
        <Panel title="📡 Faixa de notícias e análises (painel dos clientes)">
          <p className="mb-3 text-sm text-brand-ink-dim">
            No celular fica sempre só a barrinha &quot;📡 Notícias e análises ● Ver todas&quot;. No computador, escolha como ela começa - cada cliente ainda pode ocultar ou mostrar
            no próprio aparelho.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["open", "Aberta", "As duas colunas (notícias e análises) passando, com o botão Ocultar."],
                ["closed", "Só a barrinha", "Uma linha fina com os atalhos; o cliente toca em Mostrar se quiser ver passando."],
              ] as const
            ).map(([v, name, text]) => (
              <label key={v} className="cursor-pointer">
                <input type="radio" name="feedDesktop" value={v} defaultChecked={(ui?.feedDesktop === "closed" ? "closed" : "open") === v} className="peer sr-only" />
                <div className="flex h-full flex-col gap-1 rounded-xl border border-brand-hairline p-3 transition peer-checked:border-brand-accent peer-checked:bg-brand-accent/10 hover:border-brand-ink-dim">
                  <p className="text-sm font-semibold text-brand-ink">{name}</p>
                  <p className="text-xs text-brand-ink-dim">{text}</p>
                </div>
              </label>
            ))}
          </div>
        </Panel>
        <Panel title="🖥️ Menu do painel do admin (computador)">
          <p className="mb-3 text-sm text-brand-ink-dim">
            Como o menu aparece pra você no computador. Salve e veja na hora; dá
            pra trocar quando quiser.
          </p>
          <Choices name="adminMenu" value={parseMenuStyle(ui?.adminMenu)} />
        </Panel>
        <Panel title="🖥️ Menu do painel dos clientes (computador)">
          <p className="mb-3 text-sm text-brand-ink-dim">
            Vale pra todos os clientes. Você também é cliente: abra o seu painel
            (Área do cliente) pra conferir antes de deixar. Com o menu na
            lateral, &quot;Quadrados&quot; vira uma grade de 2 colunas e
            &quot;Só ícones&quot; vira a lista compacta; com o menu no topo,
            &quot;Lateral recolhível&quot; vira &quot;Só ícones&quot;.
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
