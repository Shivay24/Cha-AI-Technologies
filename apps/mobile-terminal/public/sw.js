self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", function (event) {
  const data = event.data
    ? event.data.json()
    : {
        title: "Cha-AI CIO Alert",
        body: "New Institutional Setup Detected",
        url: "/",
      };

  const uniqueTag = data.tag || data.focus_id || `cha-ai-${Date.now()}`;

  event.waitUntil(
    self.registration.showNotification(data.title || "Cha-AI PMS Tech", {
      body: data.body || "",
      icon: "/icon-512.png",
      badge: "/icon-512.png",
      tag: uniqueTag,
      renotify: true,
      silent: false,
      requireInteraction: true,
      vibrate: [300, 100, 300, 100, 300],
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data.url || "/"));
});
