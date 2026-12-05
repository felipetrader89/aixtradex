// App do ADMIN (2026-12-05): instalado a partir de qualquer página /admin, vira um ícone separado ("Ai X Admin", com a faixa ADMIN)
// que abre direto no Centro de Comando. O app do cliente continua sendo o /manifest.webmanifest (abre no painel do cliente).
// 2026-12-05 (2ª versão): o app do admin mora em admin.aixtradex.com (endereço só dele = app separado de verdade, com notificação
// própria). No app.aixtradex.com o app do cliente cobre o site todo e o Chrome dizia "já instalado".
export function GET(req: Request) {
  const adminHost = /^admin\./i.test(req.headers.get("host") ?? "");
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
      { src: "/app/admin-192.png?v=2", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/admin-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/admin-maskable-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } });
}
