// Service worker do app Ai X TradeX (PWA).
// - Deixa o site instalável (ícone na tela inicial / atalho no computador).
// - Mostra as notificações do painel (operação fechada com lucro ou perda) - no Android o navegador só mostra notificação por aqui.
// - Não guarda páginas em cache (o painel é ao vivo); servidor reiniciando ou sem internet = "Reconectando..." que volta sozinho.
// 2026-12-06 (Alesson: o app do admin ficava parado na página "HTTP ERROR 502" do Chrome): quando o servidor está reiniciando
// (publicação nova) ou a internet caiu, em vez da página de erro mostra "Reconectando..." e TENTA DE NOVO sozinha a cada poucos
// segundos - assim que o servidor responde, volta pra mesma página. Vale pra 502/503/504 (servidor reiniciando) e sem rede.
const RECONNECT = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ai X - reconectando</title><style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1929;color:#d7e0e6;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}
.ring{width:92px;height:92px;margin:0 auto;border-radius:50%;border:3px solid rgba(51,214,160,.18);border-top-color:#33d6a0;animation:s 1s linear infinite;box-shadow:0 0 40px rgba(51,214,160,.25)}
@keyframes s{to{transform:rotate(360deg)}}
h1{font-size:20px;margin:22px 0 6px;color:#fff}p{margin:4px 0;color:#8fa3b3;font-size:14px}small{display:block;margin-top:14px;color:#5f7686;font-size:12px}
button{margin-top:18px;background:#33d6a0;color:#04131f;border:0;border-radius:12px;padding:11px 20px;font-weight:800;font-size:14px;cursor:pointer;display:none}
</style></head><body><div><div class="ring"></div><h1>Reconectando...</h1><p>O servidor está atualizando. A página volta sozinha em alguns segundos.</p>
<p>Updating the server - this page will come back on its own.</p><small id="t"></small><button id="b" onclick="location.reload()">Tentar agora / Retry</button></div>
<script>
var n=0,wait=2000;function go(){n++;document.getElementById("t").textContent="tentativa "+n;
fetch(location.href,{cache:"no-store",credentials:"include"}).then(function(r){if(r.status<500){location.reload()}else{again()}}).catch(again)}
function again(){wait=Math.min(wait*1.3,8000);if(n>=40)document.getElementById("b").style.display="inline-block";setTimeout(go,wait)}
setTimeout(go,wait);window.addEventListener("online",go);
</script></body></html>`;
const reconnect = () => new Response(RECONNECT, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request)
      .then((r) => (r.status === 502 || r.status === 503 || r.status === 504 ? reconnect() : r))
      .catch(() => reconnect())
  );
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
      const icon = admin ? "/app/admin-icon-192.png?v=4" : "/app/app-icon-192.png";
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
