import { getAiKey, getBinanceCreds, getBinanceSettings, getSmtpConfig } from "@/lib/config";
import { getExnessSettings } from "@/lib/exness-partner";
import { SettingsTabs } from "@/components/admin/AdminNav";
import { AdminTop } from "@/components/admin/AdminTop";


// Configurações do portal: tudo que antes precisava mexer no servidor agora fica aqui.
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const [creds, binance, smtp, ai, exness] = await Promise.all([getBinanceCreds(), getBinanceSettings(), getSmtpConfig(), getAiKey(), getExnessSettings()]);
  const exnessDot = !exness.passBox ? "warn" : exness.lastTest && !exness.lastTest.ok ? "bad" : "ok";
  const test = binance.lastTest;
  const binanceDot = !creds ? "warn" : test && !test.ok ? "bad" : "ok";
  const checks = Object.values(binance.walletCheck?.results ?? {});
  const walletsDot = checks.length === 0 ? "warn" : checks.every((r) => r === "ok") ? "ok" : "warn";

  return (
    <div>
      <AdminTop icon="settings" eyebrow="Configurações"
        title="Configurações"
        description="Tudo que controla o portal, o robô e os sinais: padrões dos clientes, pagamentos, email, IA, oferta e administradores. O que você salva aqui vale na hora, sem mexer no servidor."
      />
      <SettingsTabs
        tabs={[
          { href: "/admin/settings", label: "Visão geral", icon: "dashboard", desc: "O que está ok, pendente ou com erro + corretoras parceiras", exact: true },
          { href: "/admin/settings/robot", label: "Robô", icon: "robot", desc: "Estratégia padrão, padrões e o que o cliente pode mudar" },
          { href: "/admin/settings/signals", label: "Ai X Signals", icon: "signal", desc: "Padrões do Connector das contas" },
          { href: "/admin/settings/founder", label: "Oferta de lançamento", icon: "gift", desc: "Vagas, preços, cupom e prazo" },
          { href: "/admin/settings/affiliates", label: "Indique e ganhe", icon: "gift", desc: "Comissões, bônus, prazo e saque mínimo" },
          { href: "/admin/settings/book", label: "Ai X Book", icon: "files", desc: "Contas suas publicadas nos resultados verificados (/book)" },
          { href: "/admin/settings/sounds", label: "Sons e avisos", icon: "bell", desc: "Som de cada aviso (clientes e admin) e quais avisos os clientes recebem" },
          { href: "/admin/settings/binance", label: "Binance", icon: "coin", desc: "Chave só leitura e leitura dos pagamentos", dot: binanceDot },
          { href: "/admin/settings/exness", label: "Exness parceiro", icon: "globe", desc: "Login da área de parceiro: confere se o cliente está no seu IB", dot: exnessDot },
          { href: "/admin/settings/wallets", label: "Carteiras", icon: "wallet", desc: "Endereços do checkout", dot: walletsDot },
          { href: "/admin/settings/email", label: "Email", icon: "mail", desc: "Envio dos códigos e avisos", dot: smtp.pass ? "ok" : "bad" },
          { href: "/admin/settings/ai", label: "IA", icon: "intel", desc: "Chave, modelos e limite de gasto", dot: ai ? "ok" : "warn" },
          { href: "/admin/settings/appearance", label: "Aparência", icon: "palette", desc: "Menus e visual do painel" },
          { href: "/admin/settings/admins", label: "Administradores", icon: "shield", desc: "Quem entra no admin" },
          { href: "/admin/settings/system", label: "Sistema", icon: "server", desc: "Saúde, backup e histórico" },
        ]}
      />
      {children}
    </div>
  );
}
