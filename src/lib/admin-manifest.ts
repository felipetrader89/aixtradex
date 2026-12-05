// Manifesto do app do ADMIN ("Ai X Admin"). Usado pela rota /admin-app.webmanifest e pelo src/proxy.ts, que no endereço
// admin.aixtradex.com responde o /manifest.webmanifest com ele (a troca interna de endereço falhava atrás do Caddy).
export function adminManifestResponse(host: string) {
  const adminHost = /^admin\./i.test(host);
  const manifest = {
    id: "/admin",
    name: "Ai X Admin",
    short_name: "Ai X Admin",
    description: "Centro de Comando da Ai X TradeX: vendas, clientes, visitas e operações de todas as contas.",
    start_url: "/admin",
    scope: adminHost ? "/" : "/admin",
    display: "standalone",
    background_color: "#010e20",
    theme_color: "#010e20",
    categories: ["business", "finance"],
    icons: [
      { src: "/app/admin-192.png?v=3", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/admin-512.png?v=3", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/admin-maskable-512.png?v=3", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } });
}
