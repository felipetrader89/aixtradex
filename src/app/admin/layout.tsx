import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Inter, Poppins } from "next/font/google";
import Link from "next/link";
import { count, eq, inArray } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logoutAction } from "@/app/actions/auth";
import {
  PanelIconSvg,
  PanelShell,
  type PanelNavItem,
} from "@/components/panel/PanelShell";
import { AdminBell } from "@/components/admin/AdminBell";
import { AdminLive } from "@/components/admin/AdminLive";
import { CommandPalette } from "@/components/admin/CommandPalette";
import {
  MENU_COOKIE,
  parseMenuPosition,
  parseMenuStyle,
  MOBILE_MENU_COOKIE,
  parseMobileDefault,
  parseMobileMenu,
  WIDTH_COOKIE,
  parsePanelWidth,
} from "@/lib/panel";
import { ReloadButton } from "@/components/pwa/ReloadButton";
import { getSetting } from "@/lib/config";
import { AdminApp } from "@/components/admin/AdminApp";
import { ADMIN_APP_FLAG, AdminSplash } from "@/components/admin/AdminSplash";
import "../globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-poppins",
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Admin - Ai X TradeX",
  robots: { index: false, follow: false },
  // 2026-12-05: app próprio do admin (ícone "Ai X Admin", abre no Centro de Comando) - src/app/admin-app.webmanifest
  manifest: "/admin-app.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Ai X Admin",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/app/admin-icon-192.png?v=4",
    icon: "/app/admin-icon-192.png?v=4",
  },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/pt/login?next=/admin");
  if (!user.isAdmin) notFound();

  const [[pending], [unmatched], [claims], jar, ui, [inbox]] = await Promise.all([
    db()
      .select({ n: count() })
      .from(schema.orders)
      .where(eq(schema.orders.status, "pending")),
    db()
      .select({ n: count() })
      .from(schema.cryptoDeposits)
      .where(eq(schema.cryptoDeposits.status, "unmatched")),
    db()
      .select({ n: count() })
      .from(schema.licenseClaims)
      .where(eq(schema.licenseClaims.status, "pending")),
    cookies(),
    getSetting("ui"),
    // 16/12: conversas esperando resposta na Central de Atendimento
    db().select({ n: count() }).from(schema.conversations).where(inArray(schema.conversations.status, ["new", "pending"])),
  ]);

  // 2026-12-06: blocos (Painel, Vendas, Clientes, Robô e sinais, Sistema) - o estilo "Títulos com submenus" usa os blocos
  const nav: PanelNavItem[] = [
    { href: "/admin", label: "Centro de Comando", icon: "dashboard", exact: true, group: "Painel" },
    { href: "/admin/trades", label: "Operações ao vivo", icon: "live", group: "Painel" },
    { href: "/admin/visitors", label: "Visitas ao vivo", icon: "globe", group: "Painel" },
    { href: "/admin/notifications", label: "Notificações", icon: "bell", group: "Painel" },
    { href: "/admin/orders", label: "Pedidos", icon: "orders", count: pending.n, group: "Vendas" },
    { href: "/admin/binance", label: "Recebimentos", icon: "receipts", count: unmatched.n, group: "Vendas" },
    { href: "/admin/licenses", label: "Licenças", icon: "licenses", group: "Vendas" },
    { href: "/admin/affiliates", label: "Rede de indicação", icon: "gift", group: "Vendas" },
    { href: "/admin/customers", label: "Clientes", icon: "customers", group: "Clientes" },
    { href: "/admin/accounts", label: "Contas MT4", icon: "accounts", group: "Clientes" },
    { href: "/admin/inbox", label: "Atendimento", icon: "support", count: inbox.n, group: "Clientes" },
    // 18/12: bot do Telegram nos grupos - posts com imagem, funil, grupo de clientes, privado do Alesson
    { href: "/admin/telegram", label: "Telegram", icon: "send", group: "Clientes" },
    { href: "/admin/claims", label: "Pedidos de acesso", icon: "claims", count: claims.n, group: "Clientes" },
    { href: "/admin/emails", label: "Emails", icon: "mail", group: "Clientes" },
    // 2026-12-11: Ai X Cortex - o cérebro da Ai X (fichas das estratégias, fontes e provas)
    { href: "/admin/cortex", label: "Ai X Cortex", icon: "brain", group: "Robô e sinais" },
    { href: "/admin/signals", label: "Ai X Signals", icon: "signal", group: "Robô e sinais" },
    // 2026-12-17: Ai X Cloud - contas da plataforma Exness operadas pelo servidor pela API de negociação
    { href: "/admin/cloud", label: "Ai X Cloud", icon: "cloud", group: "Robô e sinais" },
    { href: "/admin/intelligence", label: "Ai X Intelligence", icon: "intel", group: "Robô e sinais" },
    { href: "/admin/files", label: "Arquivos do robô", icon: "files", group: "Robô e sinais" },
    { href: "/admin/robot-updates", label: "Atualização do robô", icon: "update", group: "Robô e sinais" },
    { href: "/admin/settings", label: "Configurações", icon: "settings", group: "Sistema" },
    // atalho pro painel de cliente (aparece em todo menu, inclusive na grade do celular)
    { href: "/pt/account", label: "Área do cliente", icon: "swap", group: "Sistema" },
  ];

  const logout = (
    <form action={logoutAction}>
      <input type="hidden" name="locale" value="pt" />
      <button
        type="submit"
        className="text-xs text-brand-ink-dim hover:text-red-300"
      >
        Sair
      </button>
    </form>
  );

  return (
    <html lang="pt" suppressHydrationWarning>
      <body
        className={`${poppins.variable} ${inter.variable} font-body antialiased`}
      >
        {/* app instalado do admin: abertura dourada (AdminSplash) */}
        <script dangerouslySetInnerHTML={{ __html: ADMIN_APP_FLAG }} />
        <AdminSplash />
        <PanelShell
          brand={
            <Link
              href="/admin"
              className="whitespace-nowrap font-display text-base font-extrabold leading-none text-chrome"
            >
              Ai X <span className="text-brand-accent">Admin</span>
            </Link>
          }
          items={nav}
          actions={
            <span className="flex items-center gap-2">
              <CommandPalette pages={nav} />
              <AdminLive />
              <AdminBell />
            </span>
          }
          mobileExtra={logout}
          favKey="admin"
          initialPosition={parseMenuPosition(jar.get(MENU_COOKIE)?.value)}
          menuStyle={parseMenuStyle(ui?.adminMenu)}
          initialMobileMenu={parseMobileMenu(
            jar.get(MOBILE_MENU_COOKIE)?.value,
            parseMobileDefault(ui?.adminMobile),
            ui?.mobileRev ?? 0,
          )}
          mobileRev={ui?.mobileRev ?? 0}
          switchLabels={{
            title: "Posição do menu",
            left: "Menu à esquerda",
            top: "Menu no topo",
            right: "Menu à direita",
          }}
          initialWidth={parsePanelWidth(jar.get(WIDTH_COOKIE)?.value)}
          widthLabels={{
            center: "Área de trabalho centralizada",
            full: "Área de trabalho na tela toda",
          }}
          sideFooter={
            <>
              <Link
                href="/pt"
                className="text-xs text-brand-ink-dim hover:text-brand-accent"
              >
                Ver o site ↗
              </Link>
              <p className="truncate text-xs text-brand-ink" title={user.email}>
                {user.email}
              </p>
              {logout}
            </>
          }
          topRight={
            <>
              <ReloadButton label="Recarregar a página" />
              <Link
                href="/admin/settings/sounds#app"
                className="flex items-center gap-1 text-xs text-brand-ink-dim hover:text-brand-accent"
                title="App do admin no celular"
              >
                📲<span className="hidden 2xl:inline">App admin</span>
              </Link>
              <Link
                href="/pt"
                className="flex items-center gap-1 text-xs text-brand-ink-dim hover:text-brand-accent"
                title="Ver o site"
              >
                <PanelIconSvg name="site" className="h-4 w-4" />
                <span className="hidden 2xl:inline">Ver o site</span>
              </Link>
              <span
                className="hidden max-w-48 truncate text-xs text-brand-ink-dim min-[1800px]:inline"
                title={user.email}
              >
                {user.email}
              </span>
              <span className="hidden lg:inline-flex">{logout}</span>
            </>
          }
        >
          {children}
        </PanelShell>
        <AdminApp boot />
      </body>
    </html>
  );
}
