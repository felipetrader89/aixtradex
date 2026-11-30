import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

// Cabeçalhos de segurança (2026-11-30, revisão antes do lançamento): ninguém abre o site dentro de outro site (golpe de clique
// falso), o navegador não "adivinha" tipo de arquivo, o endereço completo não vaza pra sites de fora e câmera/microfone/local ficam
// desligados. O HSTS (só https) vem do Caddy.
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // geoip-country lê os arquivos de dados do próprio pacote (país do visitante pelo IP, sem serviço externo)
  serverExternalPackages: ["geoip-country"],
};

export default withNextIntl(nextConfig);
