// Hanya untuk menampilkan notifikasi selama aplikasi terbuka; tidak menyimpan cache apa pun.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window" }).then((list) => (list[0] ? list[0].focus().then((c) => c.navigate(url)) : self.clients.openWindow(url))),
  );
});
