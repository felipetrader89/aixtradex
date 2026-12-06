import type { MetadataRoute } from "next";

// App instalável (PWA): no celular vira um ícone na tela inicial e, no computador (Chrome/Edge no Windows, Mac e Linux),
// um atalho na área de trabalho/menu iniciar. Abre direto no painel do cliente, em janela própria (sem barra do navegador).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/account",
    name: "Ai X TradeX",
    short_name: "Ai X TradeX",
    description: "AI trading for MetaTrader 4: your accounts, live orders and the senior trader's analysis.",
    start_url: "/account",
    scope: "/",
    display: "standalone",
    background_color: "#010e20",
    theme_color: "#010e20",
    categories: ["finance", "business"],
    // deixa o site saber se o app já está instalado neste aparelho (navigator.getInstalledRelatedApps)
    related_applications: [{ platform: "webapp", url: "https://app.aixtradex.com/manifest.webmanifest" }],
    icons: [
      { src: "/app/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
