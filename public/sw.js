// Service worker do app Ai X TradeX (PWA).
// - Deixa o site instalável (ícone na tela inicial / atalho no computador).
// - Mostra as notificações do painel (operação fechada com lucro ou perda) - no Android o navegador só mostra notificação por aqui.
// - Não guarda páginas em cache (o painel é ao vivo); sem internet, mostra um aviso simples.
const OFFLINE = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ai X TradeX</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#010e20;color:#d7e0e6;font-family:system-ui,sans-serif;text-align:center;padding:24px}
h1{font-size:20px;margin:16px 0 8px}p{color:#8fa0ac;font-size:14px}button{margin-top:16px;background:#33d6a0;color:#010e20;border:0;border-radius:12px;padding:10px 18px;font-weight:700}</style></head>
<body><div><img src="/app/icon-192.png" width="96" height="96" alt=""><h1>Sem conexão / No connection</h1><p>Confira a internet e tente de novo.<br>Check your internet and try again.</p>
<button onclick="location.reload()">↻</button></div></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("aix-v1").then((c) => c.add("/app/icon-192.png")).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});

// Clique na notificação: abre (ou traz pra frente) o painel na Sala de Operações.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/account/room";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

// Aviso com o app fechado (Web Push, 2026-11-29): o portal manda quando o robô fecha operações.
// Com o painel aberto e na frente, não mostra (o próprio painel já avisa com som e o cartão).
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {}
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // 2026-12-05: só não mostra quando a MESMA área (admin ou cliente) está aberta e na frente - ela já toca o som do sininho
      const admin = d.area === "admin";
      const sameArea = (c) => {
        try {
          const p = new URL(c.url).pathname;
          return admin ? p.startsWith("/admin") : p.includes("/account");
        } catch (e) {
          return false;
        }
      };
      if (list.some((c) => c.visibilityState === "visible" && c.focused && sameArea(c))) return;
      const icon = admin ? "/app/admin-icon-192.png?v=4" : "/app/icon-192.png";
      return self.registration.showNotification(d.title || (admin ? "Ai X Admin" : "Ai X TradeX"), {
        body: d.body || "",
        icon,
        badge: icon,
        tag: d.tag || "aix",
        renotify: true,
        silent: false,
        vibrate: [180, 80, 180],
        timestamp: Date.now(),
        data: { url: d.url || (admin ? "/admin" : "/account/room") },
      });
    })
  );
});
