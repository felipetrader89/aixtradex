// Aviso no aparelho com o app fechado (Web Push) - lado do navegador (2026-11-29).
// Liga pelo sininho: pede a permissão de notificação, cria a inscrição no navegador e manda pro portal (/api/account/push).
// "aix_push" no aparelho: "1" ligado, "0" desligado pelo cliente (não liga sozinho de novo).

const FLAG = "aix_push";

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";

export function pushFlag() {
  try {
    return localStorage.getItem(FLAG);
  } catch {
    return null;
  }
}

function setFlag(v: "1" | "0") {
  try {
    localStorage.setItem(FLAG, v);
  } catch {}
}

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

// Cria (ou renova) a inscrição deste aparelho. Precisa da permissão já concedida.
export async function enablePush(locale: string) {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    const res = await fetch("/api/account/push", { cache: "no-store" });
    const { key } = (await res.json()) as { key: string | null };
    if (!key) return false;
    const reg = await navigator.serviceWorker.ready;
    const want = keyBytes(key);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub.options.applicationServerKey, want)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
    const ok = await fetch("/api/account/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...sub.toJSON(), locale }),
    });
    if (!ok.ok) return false;
    setFlag("1");
    return true;
  } catch {
    return false;
  }
}

export async function disablePush() {
  setFlag("0");
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/account/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    await sub.unsubscribe();
  } catch {}
}
