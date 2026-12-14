/* DAFTER service worker — push notifications only. No caching, so updates are never stale. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  var base = self.registration.scope;
  e.waitUntil(self.registration.showNotification(d.title || "نرتّبها", {
    body: d.body || "", dir: "rtl", lang: "ar", tag: d.tag || "dafter", renotify: false,
    icon: base + "public/brand/nr-icon-192.png", badge: base + "public/brand/nr-icon-192.png", data: { url: d.url || "" }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var target = self.registration.scope + (e.notification.data && e.notification.data.url ? e.notification.data.url : "");
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf(self.registration.scope) === 0 && "focus" in cs[i]) { cs[i].navigate(target); return cs[i].focus(); } }
    return self.clients.openWindow(target);
  }));
});
