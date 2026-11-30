import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  // geoip-country lê os arquivos de dados do próprio pacote (país do visitante pelo IP, sem serviço externo)
  serverExternalPackages: ["geoip-country"],
};

export default withNextIntl(nextConfig);
