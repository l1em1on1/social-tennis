// The service worker: shows a push on this device, and opens what it's about when tapped. The app registers it as
// someone turns notifications on (src/lib/push.ts). It caches nothing, so nothing works offline.
// The API's PushChannel writes the message: { title, path, tag }.

// A new version takes over at once: it keeps no state an open page could depend on.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("push", (event) => {
  const { title, path, tag } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      icon: "/icons/icon-192.png",
      // Later news of the same thing takes the place of the one before, and still makes itself heard.
      tag: tag ?? path ?? "/",
      renotify: true,
      data: { path: path ?? "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((one) => one.url === url);
      if (!open) return self.clients.openWindow(url);
      // The page was read before this news: push-device-keeper.tsx reads it again.
      open.postMessage("refresh");
      return open.focus();
    }),
  );
});
