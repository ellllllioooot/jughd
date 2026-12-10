/* Jughd service worker: notification display path (research §3).
   Posture alerts are client-side — the page messages this worker and the
   notification shows regardless of tab focus. */

const ICON = "/icons/owl-192.png";
const BADGE = "/icons/badge-96.png"; // white silhouette: Android draws it in the status bar

// an updated worker takes over at once instead of waiting for every tab to close
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "show-notification") {
    // posture alerts carry YES/NO buttons so the user can answer without leaving their app;
    // one shared tag means a newer alert replaces an unanswered older one
    const ask = typeof data.verdictFor === "string";
    event.waitUntil(
      self.registration.showNotification(data.title, {
        body: data.body,
        tag: data.tag,
        dir: "rtl",
        lang: "fa",
        icon: ICON,
        badge: BADGE,
        // the page plays its own beep when sound is on; the OS sound would double it or ignore the toggle
        silent: data.silent === true,
        timestamp: Date.now(),
        data: ask ? { clientKey: data.verdictFor } : undefined,
        actions: ask
          ? [
              { action: "REAL", title: "آره" },
              { action: "FALSE", title: "نه" },
            ]
          : undefined,
        requireInteraction: ask,
        renotify: ask,
      })
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const clientKey = event.notification.data && event.notification.data.clientKey;
  if (clientKey && (event.action === "REAL" || event.action === "FALSE")) {
    // answered from the notification: the monitoring tab records it, the user stays where they are
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
        for (const client of list) client.postMessage({ type: "verdict", clientKey, verdict: event.action });
      })
    );
    return;
  }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow("/");
    })
  );
});

// Server-initiated Web Push (quota warnings etc.) — posture alerts never
// round-trip through the server (research §3).
self.addEventListener("push", (event) => {
  let payload = { title: "جغد", body: "" };
  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    /* keep defaults */
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      dir: "rtl",
      lang: "fa",
      icon: ICON,
      badge: BADGE,
    })
  );
});
