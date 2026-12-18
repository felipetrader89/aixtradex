import NextLink from "next/link";
import { cookies, headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, count, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import {
  loadAccountsWithStats,
  paidAccess,
  requireCustomer,
} from "@/lib/portal";
import { isValidFullName } from "@/lib/names";
import { countryOf } from "@/lib/visits";
import { getCountries } from "@/lib/countries";
import { ProfileGate } from "@/components/account/ProfileGate";
import {
  AccountsGate,
  type GateLicense,
} from "@/components/account/AccountsGate";
import { licenseState } from "@/lib/licensing";
import { logoutAction } from "@/app/actions/auth";
import { LogoMark } from "@/components/brand/LogoMark";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import {
  PanelShell,
  type PanelNavItem,
} from "@/components/panel/PanelShell";
import {
  ACCOUNT_COOKIE,
  MENU_COOKIE,
  MOBILE_MENU_COOKIE,
  isDemoServer,
  parseMenuPosition,
  parseMenuStyle,
  parseMobileDefault,
  parseMobileMenu,
} from "@/lib/panel";
import { ReloadButton } from "@/components/pwa/ReloadButton";
import { getSetting } from "@/lib/config";
import {
  AccountSwitcher,
  type SwitchAccount,
} from "@/components/panel/AccountSwitcher";
import { hasLogo } from "@/lib/logo";
import { siteConfig } from "@/lib/site-config";
import { ClientBell } from "@/components/account/ClientBell";
import { InstallApp, InstallButton } from "@/components/pwa/InstallApp";
import { ScrollToTopButton } from "@/components/ui/ScrollToTopButton";
import { FounderBanner } from "@/components/founder/FounderBanner";
import { RobotUpdateBanner } from "@/components/account/RobotUpdateBanner";
import { connectorUpdateFor, robotUpdateFor } from "@/lib/robot-update";
import { TrialBanner, type TrialInfo } from "@/components/account/TrialBanner";
import { WEEK1_DAYS } from "@/lib/plans";
import { ExpiryBanner, MarketClock } from "@/components/account/Countdown";
import { WeekendBanner } from "@/components/account/WeekendBanner";
import { TelegramConnectBanner } from "@/components/account/TelegramConnectBanner";
import { telegramLinkUrl } from "@/lib/tg-bot";
import { RobotAvatar } from "@/components/brand/RobotAvatar";

// Área do cliente: painel com menu (esquerda, direita ou topo - o cliente escolhe).
export default async function AccountLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCustomer(locale);
  const t = await getTranslations("Portal");

  // Cadastro incompleto (só o email do login): pede nome e sobrenome + país antes de abrir o painel. País já vem sugerido pelo IP.
  // 2026-12-01: telefone também (clientes que entraram antes respondem uma vez só)
  if (!isValidFullName(user.name) || !user.country || !user.phone) {
    let country = user.country ?? "";
    const ip =
      (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const ipCountry = countryOf(ip);
    if (!country)
      country =
        (ipCountry &&
          getCountries(locale).find((c) => c.code === ipCountry)?.name) ||
        "";
    return (
      <ProfileGate
        locale={locale}
        email={user.email}
        initialName={user.name ?? ""}
        initialCountry={country}
        initialPhone={user.phone ?? ""}
        ipCountry={ipCountry}
        brand={<LogoMark variant="header" hasLogo={hasLogo()} />}
      />
    );
  }

  // 2026-12-05 (Alesson): depois do nome, cada licença ativa precisa do mínimo de contas MT4 (Mensal/Passe 1, Vitalícia 2)
  if (!user.isAdmin) {
    const lics = await db()
      .select({
        id: schema.licenses.id,
        plan: schema.licenses.plan,
        max: schema.licenses.maxAccounts,
        status: schema.licenses.status,
        expiresAt: schema.licenses.expiresAt,
      })
      .from(schema.licenses)
      .where(eq(schema.licenses.userId, user.id));
    const active = lics.filter((l) => licenseState(l) === "active");
    if (active.length) {
      const accs = await db()
        .select({
          licenseId: schema.licenseAccounts.licenseId,
          login: schema.licenseAccounts.login,
        })
        .from(schema.licenseAccounts)
        .where(
          inArray(
            schema.licenseAccounts.licenseId,
            active.map((l) => l.id),
          ),
        )
        .orderBy(schema.licenseAccounts.id);
      const missing: GateLicense[] = active
        .map((l) => ({
          id: l.id,
          plan: l.plan,
          max: Math.max(1, l.max),
          need: 1,   // 2026-12-15: todo plano abre com 1 conta (a Vitalícia exigia 2 e travava quem subia do grátis com a demo)
          logins: accs.filter((a) => a.licenseId === l.id).map((a) => a.login),
        }))
        .filter((l) => l.logins.length < l.need);
      if (missing.length)
        return (
          <AccountsGate
            locale={locale}
            email={user.email}
            licenses={missing}
            brand={<LogoMark variant="header" hasLogo={hasLogo()} />}
          />
        );
    }
  }

  const [[pending], jar, { rows }, ui, access] = await Promise.all([
    db()
      .select({ n: count() })
      .from(schema.orders)
      .where(
        and(
          eq(schema.orders.userId, user.id),
          eq(schema.orders.status, "pending"),
        ),
      ),
    cookies(),
    loadAccountsWithStats(user.id),
    getSetting("ui"),
    paidAccess(user),
  ]);
  // Sem licença ativa: o menu mostra só o caminho da compra (Visão geral, Licenças, Pedidos, Suporte). Ver (paid)/layout.tsx.
  const paid = access.paid;
  // 2026-12-06 TESTE GRÁTIS: relógio do teste, aviso de conta real e o fim do teste (some quando houver licença paga ativa)
  const trialRow = rows.find((r) => r.license.freeTrial && r.licenseState === "active");
  const endedTrial = !trialRow && !rows.some((r) => !r.license.freeTrial && r.licenseState === "active") ? rows.find((r) => r.license.freeTrial) : undefined;
  // 2026-12-06: licença Mensal vencendo em até 7 dias → relógio + Renovar (a que vence primeiro)
  const monthlySoon = rows
    .filter((r) => r.license.plan === "monthly" && r.licenseState === "active" && r.license.expiresAt && r.license.expiresAt.getTime() - new Date().getTime() < 7 * 86_400_000)
    .map((r) => r.license.expiresAt!.toISOString())
    .sort()[0];
  const trialInfo: TrialInfo | null = trialRow
    ? {
        login: trialRow.account.login,
        // 2026-12-14 plano grátis sem prazo: o relógio mostra o fim da 1ª SEMANA (preço especial, lib/offers.ts)
        state: !trialRow.license.trialStartedAt ? "waiting" : trialRow.license.trialStartedAt.getTime() + WEEK1_DAYS * 86_400_000 > new Date().getTime() ? "week1" : "free",
        endsAt: trialRow.license.trialStartedAt ? new Date(trialRow.license.trialStartedAt.getTime() + WEEK1_DAYS * 86_400_000).toISOString() : null,
        real: Boolean(trialRow.account.lastServer && !isDemoServer(trialRow.account.lastServer)),
        steps: await trialSteps(user.id, trialRow.account.login, Boolean(trialRow.account.lastCheckAt)),
      }
    : endedTrial
      ? { login: endedTrial.account.login, state: "ended", endsAt: null, real: false }
      : null;
  // 2026-12-01: versão nova do robô → aviso no topo até o cliente baixar e a conta rodar a versão nova
  const update = paid
    ? await robotUpdateFor(user.id, locale, rows).catch(() => null)
    : null;
  // 2026-12-03: aviso de versão nova do Ai X Signals (Connector) pra quem tem a sala ligada em alguma conta
  const sigUpdate = paid
    ? await connectorUpdateFor(
        user.id,
        locale,
        rows.map((r) => r.account.login),
      ).catch(() => null)
    : null;

  // Contas MT4 do cliente pro seletor do topo (a escolhida fica num cookie; sem cookie = a primeira da lista).
  const switchAccounts: SwitchAccount[] = rows.map((r) => ({
    login: r.account.login,
    company: r.stats?.company ?? null,
    server: r.stats?.server ?? null,
    balance: r.stats?.balance ?? null,
    equity: r.stats?.equity ?? null,
    currency: r.stats?.currency ?? null,
    // 16/12: sem servidor ainda (robô nunca conectou) não marca REAL - antes toda conta nova aparecia como REAL
    demo: r.stats?.server || r.account.lastServer ? isDemoServer(r.stats?.server ?? r.account.lastServer) : null,
    online: r.state === "running",
  }));
  const chosen = jar.get(ACCOUNT_COOKIE)?.value;
  const selected =
    switchAccounts.find((a) => a.login === chosen)?.login ??
    switchAccounts[0]?.login;

  const base = `/${locale}/account`;
  // 2026-12-03 (Alesson): menu em 4 blocos - Operar, Estratégias, Ferramentas, Conta
  const gOp = t("navGroup.trade"),
    gSt = t("navGroup.strategies"),
    gTo = t("navGroup.tools"),
    gAc = t("navGroup.account");
  const nav: PanelNavItem[] = [
    {
      href: base,
      label: t("nav.overview"),
      icon: "dashboard",
      exact: true,
      group: gOp,
    },
    ...(paid
      ? ([
          {
            href: `${base}/room`,
            label: t("nav.room"),
            icon: "room",
            group: gOp,
          },
          {
            href: `${base}/signals`,
            label: t("nav.signals"),
            icon: "room",
            exact: true,
            group: gOp,
          },
          // 2026-12-05: conta virtual do Ai X Signals (roda no servidor, sem MT4)
          {
            href: `${base}/signals/virtual`,
            label: t("nav.virtual"),
            icon: "room",
            group: gOp,
          },
          // 17/12: Ai X Cloud - sinais direto na conta Exness pelo servidor (grátis no IB do Alesson)
          {
            href: `${base}/cloud`,
            label: t("nav.cloud"),
            icon: "cloud",
            group: gOp,
          },
          {
            href: `${base}/accounts`,
            label: t("nav.accounts"),
            icon: "accounts",
            group: gOp,
          },
          // 2026-12-11: histórico das operações com a origem de cada uma (estratégia, notícias, Price Action ou sinal)
          {
            href: `${base}/history`,
            label: t("nav.history"),
            icon: "accounts",
            group: gOp,
          },
          {
            href: `${base}/strategies`,
            label: t("nav.bank"),
            icon: "intel",
            group: gSt,
          },
          {
            href: `${base}/start`,
            label: t("nav.start"),
            icon: "intel",
            group: gSt,
          },
          // 2026-12-08: estratégia de notícias em passo a passo (antes só dentro do Configurar robô)
          {
            href: `${base}/news`,
            label: t("nav.newsStrategy"),
            icon: "globe",
            group: gSt,
          },
          // 2026-12-10: Price Action em passo a passo (regra: toda estratégia se ativa num passo a passo com Parabéns)
          {
            href: `${base}/price-action`,
            label: t("nav.priceAction"),
            icon: "intel",
            group: gSt,
          },
          {
            href: `${base}/ranking`,
            label: t("nav.ranking"),
            icon: "ranking",
            group: gSt,
          },
          // 2026-12-05: loja dos adicionais (estratégias e contas extras)
          {
            href: `${base}/addons`,
            label: t("nav.addons"),
            icon: "gift",
            group: gSt,
          },
          {
            href: `${base}/tools`,
            label: t("nav.tools"),
            icon: "tools",
            group: gTo,
          },
          // 2026-12-06: Central de Notícias com IA (plano de cada notícia forte + o que o robô faz nela)
          {
            href: `${base}/news-center`,
            label: t("nav.newsCenter"),
            icon: "globe",
            group: gTo,
          },
          {
            href: `${base}/downloads`,
            label: t("nav.downloads"),
            icon: "downloads",
            group: gTo,
          },
          {
            href: `${base}/guide`,
            label: t("nav.guide"),
            icon: "guide",
            group: gTo,
          },
          // 2026-12-06: passo a passo do backtest no MT4 com a configuração do painel
          {
            href: `${base}/backtest`,
            label: t("nav.backtest"),
            icon: "backtest",
            group: gTo,
          },
        ] as PanelNavItem[])
      : []),
    {
      href: `${base}/profile`,
      label: t("nav.profile"),
      icon: "profile",
      group: gAc,
    },
    // 2026-12-06: relatório das notificações ("Ver tudo" do sininho) - só pra quem tem o sininho (licença ativa)
    ...(paid
      ? ([
          { href: `${base}/notifications`, label: t("nav.notifications"), icon: "bell", group: gAc },
        ] as PanelNavItem[])
      : []),
    {
      href: `${base}/affiliate`,
      label: t("nav.affiliate"),
      icon: "gift",
      group: gAc,
    },
    // 2026-12-14 planos novos: os preços ficam só aqui dentro (o site de fora leva pro "Comece grátis")
    {
      href: `${base}/plans`,
      label: t("nav.plans"),
      icon: "coin",
      group: gAc,
    },
    // 16/12: passo a passo da demo pra conta real numa corretora parceira
    {
      href: `${base}/go-live`,
      label: t("nav.goLive"),
      icon: "accounts",
      group: gAc,
    },
    {
      href: `${base}/licenses`,
      label: t("nav.licenses"),
      icon: "licenses",
      group: gAc,
    },
    {
      href: `${base}/orders`,
      label: t("nav.orders"),
      icon: "orders",
      count: pending.n,
      group: gAc,
    },
    // 17/12 (Alesson): Suporte = página igual à de contato do site (bot do Telegram, formulário, grupo, email) - antes abria o privado
    {
      href: `${base}/support`,
      label: t("nav.support"),
      icon: "support",
      group: gAc,
    },
    // admin: atalho pro painel admin em todo menu (inclusive na grade do celular)
    ...(user.isAdmin
      ? ([
          { href: "/admin", label: t("admin"), icon: "swap", group: gAc },
        ] as PanelNavItem[])
      : []),
  ];

  const logout = (
    <form action={logoutAction}>
      <input type="hidden" name="locale" value={locale} />
      <button
        type="submit"
        className="text-xs text-brand-ink-dim hover:text-red-300"
      >
        {t("logout")}
      </button>
    </form>
  );

  return (
    <>
      {/* oferta de lançamento: só pra quem ainda está no caminho da compra; quem já pagou não precisa dela aqui dentro */}
      {!paid && <FounderBanner />}
      <PanelShell
        actions={
          selected && paid ? (
            <ClientBell
              login={selected}
              homeHref={base}
              roomHref={`${base}/room`}
              toolsHref={`${base}/tools`}
            />
          ) : undefined
        }
        brand={
          <NextLink
            href={`/${locale}`}
            aria-label={siteConfig.name}
            className="block"
          >
            <LogoMark variant="header" hasLogo={hasLogo()} />
          </NextLink>
        }
        items={nav}
        account={
          selected && paid ? (
            <div className="w-full lg:w-auto">
            <AccountSwitcher
              accounts={switchAccounts}
              selected={selected}
              labels={{
                demo: t("switcher.demo"),
                real: t("switcher.real"),
                choose: t("switcher.choose"),
                balance: t("switcher.balance"),
                equity: t("switcher.equity"),
                noData: t("switcher.noData"),
                online: t("switcher.online"),
                offline: t("switcher.offline"),
              }}
            />
            </div>
          ) : undefined
        }
        initialPosition={parseMenuPosition(jar.get(MENU_COOKIE)?.value)}
        menuStyle={parseMenuStyle(ui?.clientMenu)}
        initialMobileMenu={parseMobileMenu(
          jar.get(MOBILE_MENU_COOKIE)?.value,
          parseMobileDefault(ui?.clientMobile),
          ui?.mobileRev ?? 0,
        )}
        mobileRev={ui?.mobileRev ?? 0}
        mobileLabels={{
          title: t("mmenu.title"),
          drawerGrid: t("mmenu.drawerGrid"),
          drawer: t("mmenu.drawer"),
          grid: t("mmenu.grid"),
          bottom: t("mmenu.bottom"),
          open: t("mmenu.open"),
          close: t("mmenu.close"),
          more: t("mmenu.more"),
          favHint: t("mmenu.favHint"),
          favTitle: t("mmenu.favTitle"),
        }}
        switchLabels={{
          title: t("menu.title"),
          left: t("menu.left"),
          top: t("menu.top"),
          right: t("menu.right"),
        }}
        // 17/12 (Alesson): área de trabalho SEMPRE na tela toda (100%) - a escolha centralizada/tela toda saiu do painel do cliente
        initialWidth="full"
        // 17/12 (modelo da Exness): avatar + primeiro nome no topo, com Perfil, formato do menu, Ver o site e Sair
        userMenu={{
          name: user.name?.split(" ")[0] ?? user.email.split("@")[0],
          email: user.email,
          avatar: <RobotAvatar id={user.avatar} size={36} />,
          avatarSmall: <RobotAvatar id={user.avatar} size={32} />,
          profileHref: `${base}/profile`,
          siteHref: `/${locale}`,
          labels: { profile: t("nav.profile"), site: t("viewSite"), menu: t("signedInAs"), layout: t("menu.title") },
          logout,
          install: <InstallButton />,
        }}
        mobileExtra={logout}
        favKey="client"
        sideFooter={
          <>
            <div className="flex items-center justify-between gap-2">
              <NextLink
                href={`/${locale}`}
                className="text-xs text-brand-ink-dim hover:text-brand-accent"
              >
                {t("viewSite")} ↗
              </NextLink>
              <LanguageSwitcher up />
            </div>
            <NextLink
              href={`${base}/profile`}
              className="flex min-w-0 items-center gap-2.5 rounded-xl p-1 hover:bg-brand-surface-2"
            >
              <RobotAvatar id={user.avatar} size={36} />
              <span className="min-w-0">
                <span className="block text-[10px] uppercase tracking-wide text-brand-ink-dim">
                  {t("signedInAs")}
                </span>
                <span
                  className="block truncate text-xs text-brand-ink"
                  title={user.email}
                >
                  {user.name?.split(" ")[0] ?? user.email}
                </span>
              </span>
            </NextLink>
            {logout}
          </>
        }
        topRight={
          <>
            <ReloadButton label={t("reload")} />
            {/* no notebook o "Instalar app" fica dentro do menu do avatar (a logo grande precisa do espaço) */}
            <span className="flex lg:hidden min-[1536px]:flex">
              <InstallButton />
            </span>
            <LanguageSwitcher />
          </>
        }
      >
        {/* 17/12 (Alesson): a faixa "Notícias e comentários" saiu - o título da página (ícone + nome) fica nesse lugar */}
        {!(selected && paid) && <MarketClock />}
        {monthlySoon && <ExpiryBanner endsAt={monthlySoon} href={`${base}/licenses`} />}
        {trialInfo && <TrialBanner trial={trialInfo} buyHref={`${base}/plans`} base={base} />}
        {update && <RobotUpdateBanner update={update} locale={locale} />}
        {sigUpdate && (
          <RobotUpdateBanner update={sigUpdate} locale={locale} signals />
        )}
        {/* 2026-12-05: fim de semana = lembrete de cripto (só cliente pagante) */}
        {paid && <WeekendBanner wizardHref={`${base}/weekend`} />}
        {/* 18/12 (Alesson): faixa "Conectar Telegram" até o cliente ligar - some sozinha quando o bot confirma (users.tg_chat) */}
        {!user.isAdmin && !user.tgChat && (
          <TelegramConnectBanner
            linkUrl={telegramLinkUrl(user.id)}
            labels={{ title: t("tgBanner.title"), body: t("tgBanner.body"), button: t("tgBanner.button"), waiting: t("tgBanner.waiting") }}
          />
        )}
        {children}
      </PanelShell>
      <InstallApp />
      {/* 2026-12-05 (Alesson): foguetinho de voltar ao topo também no painel */}
      <ScrollToTopButton />
    </>
  );
}

// 2026-12-06: passos do checklist do teste grátis (baixou o robô, robô conectou, escolheu estratégia, ligou os sinais)
async function trialSteps(userId: string, login: string, connected: boolean) {
  const [[dl], [rs], [ss]] = await Promise.all([
    db().select({ n: count() }).from(schema.robotDownloads).where(eq(schema.robotDownloads.userId, userId)),
    db().select({ updatedAt: schema.robotSettings.updatedAt }).from(schema.robotSettings).where(eq(schema.robotSettings.login, login)).limit(1),
    db().select({ active: schema.signalSettings.active }).from(schema.signalSettings).where(eq(schema.signalSettings.login, login)).limit(1),
  ]);
  return { download: (dl?.n ?? 0) > 0 || connected, connected, strategy: Boolean(rs), signals: Boolean(ss?.active) };
}
