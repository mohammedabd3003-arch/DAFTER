/* نرتّبها service worker: phone notifications, and opening the app without net.
   The net always comes first, so an update is never hidden by an old copy. The copy kept on the phone is used only when there is no net, or no answer for 5 seconds.
   - It is one complete set of files from one version. A new set replaces it only after every file of it arrived, so versions never mix.
   - A page opened from it is marked (NR_STORED) and its files carry ?nr=<set>, so it loads nothing from another version and only records expenses (app/outbox-ui.js).
   - Nothing of the person is kept here: only the app's own public files. Answers of the database are never kept. */
var META = "nr-meta", SET = "nr-set-", WAIT = 5000, keeping = null;
function scope(p) { return new URL(p || "", self.registration.scope).href; }
function current() { return caches.open(META).then(function (c) { return c.match(scope("current")); }).then(function (r) { return r ? r.json() : null; }); }
function files(html) { var out = {}, re = /(?:src|href)="((?:app|src|public)\/[^"?]+)"/g, m; while ((m = re.exec(html))) out[m[1]] = 1; return Object.keys(out).concat("public/brand/nr-mark-gold.svg").filter(function (x, i, a) { return a.indexOf(x) === i; }); }
function fresh(p) { return fetch(scope(p), { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(p + " " + r.status); return r; }); }
/* after a normal opening: is there a newer version? then bring all of it, and only then switch */
function keep() {
  if (keeping) return keeping;
  keeping = Promise.all([current(), fresh("index.html")]).then(function (a) {
    var now = a[0], index = a[1], tag = index.headers.get("etag") || "", when = [Date.parse(index.headers.get("last-modified"))];
    if (now && tag && now.tag === tag) return;
    var id = String(Date.now()), name = SET + id;
    return index.text().then(function (html) {
      return caches.open(name).then(function (c) {
        return Promise.all(files(html).map(function (p) { return fresh(p).then(function (r) { when.push(Date.parse(r.headers.get("last-modified"))); return c.put(scope(p), r); }); })).then(function () {
          /* the site stamps every file when it publishes. Different stamps = an update was being published right now: leave it for the next opening */
          var t = when.filter(function (x) { return !isNaN(x); }); if (t.length && Math.max.apply(null, t) - Math.min.apply(null, t) > 120000) throw new Error("mixed versions");
          html = html.replace(/<link[^>]*fonts\.g[^>]*>/g, "").replace(/((?:src|href)="(?:app|src|public)\/[^"?]+)"/g, '$1?nr=' + id + '"').replace("<head>", "<head><script>window.NR_STORED=1</scr" + "ipt>");
          return c.put(scope("index.html"), new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));
        });
      }).then(function () { return caches.open(META); }).then(function (c) { return c.put(scope("current"), new Response(JSON.stringify({ id: id, tag: tag }))); })
        .then(function () { return caches.keys(); }).then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf(SET) === 0 && n !== name; }).map(function (n) { return caches.delete(n); })); })
        .catch(function (x) { return caches.delete(name).then(function () { throw x; }); });
    });
  }).then(function () { keeping = null; }, function () { keeping = null; }); return keeping;
}
var LATE = new Error("late");
function soon(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(LATE); }, ms); })]); }
function stored() { return current().then(function (n) { return n ? caches.open(SET + n.id).then(function (c) { return c.match(scope("index.html")); }) : undefined; }).catch(function () {}); }
function page(url) {
  var net = fetch(url, { cache: "no-cache" }).then(function (r) { if (r.status >= 500) throw new Error("down"); return r; });
  var slow = new Promise(function (res) { setTimeout(res, self.navigator.onLine === false ? 0 : WAIT); });
  return Promise.race([net.catch(function () {}), slow]).then(function (r) { return r || stored().then(function (s) { return s || net; }); });
}
self.addEventListener("fetch", function (e) {
  var q = e.request, u = new URL(q.url), base = self.registration.scope; if (q.method !== "GET" || u.href.indexOf(base) !== 0) return;
  var p = u.href.split(/[?#]/)[0].slice(base.length);
  if (q.mode === "navigate") { if (p === "" || p === "index.html") e.respondWith(page(base + (p || ""))); return; }
  var id = u.searchParams.get("nr");
  if (id) return e.respondWith(caches.open(SET + id).then(function (c) { return c.match(scope(p)); }).then(function (r) { return r || fetch(q); }));
  /* pictures the scripts ask for: the net first here too */
  if (/^public\//.test(p)) e.respondWith(soon(fetch(q), 3000).catch(function (x) { return current().then(function (n) { return n ? caches.open(SET + n.id).then(function (c) { return c.match(scope(p)); }) : null; }).then(function (r) { if (r) return r; if (x === LATE) return fetch(q); throw x; }); }));
});
self.addEventListener("message", function (e) { if (e.data === "keep") e.waitUntil(keep()); });
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim().then(keep)); });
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
