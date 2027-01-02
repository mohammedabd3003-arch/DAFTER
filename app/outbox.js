/* نرتّبها: new expenses that could not reach the server wait here, on this phone (IndexedDB), until the net is back. Rules only; screens are in app/outbox-ui.js.
   - Only NEW EXPENSES wait. Everything else still needs the net.
   - A waiting expense keeps the client_id of the try that got no answer (app/once.js), so sending it again can never make a second copy.
   - It belongs to one account. It is listed and sent only while that account is signed in, and user_id travels with it, so the database refuses it under any other account.
   - It is removed from the phone only after the server confirmed it. It is never counted in a balance before that.
   state: wait = to send | failed = the server said no | ask = the first try was saved and the person changed it afterwards | cancel = deleted here, still to be checked on the server */
(function (W) {
  "use strict";
  var D = W.Dafter, O = D.outbox = {}, dbp = null, hear = [], busy = null, flying = "", LIMIT = 12000;
  var LAST = "dafter-last-user";

  /* ---------- storage ---------- */
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!W.indexedDB) return rej(new Error("no indexedDB"));
      var r = W.indexedDB.open("nratbha-outbox", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("items", { keyPath: "id" }).createIndex("user", "user"); r.result.createObjectStore("meta", { keyPath: "user" }); };
      r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); dbp = null; }; res(r.result); };
      r.onerror = function () { rej(r.error); }; r.onblocked = function () { rej(new Error("blocked")); };
    });
    dbp.catch(function () { dbp = null; }); return dbp;
  }
  /* resolves when the phone really wrote it (transaction complete), not when it was asked to */
  function tx(store, mode, fn) {
    return open().then(function (db) { return new Promise(function (res, rej) {
      var t = db.transaction(store, mode), out = fn(t.objectStore(store));
      t.oncomplete = function () { res(out && "result" in out ? out.result : undefined); }; t.onerror = t.onabort = function () { rej(t.error || new Error("storage")); };
    }); });
  }
  function get(id) { return tx("items", "readonly", function (s) { return s.get(id); }); }
  function put(x) { return tx("items", "readwrite", function (s) { return s.put(x); }); }
  function drop(id) { return tx("items", "readwrite", function (s) { return s.delete(id); }); }
  function me() { return D.user && D.user.id; }
  function changed() { hear.forEach(function (f) { try { f(); } catch (e) {} }); }
  O.listen = function (f) { hear.push(f); };
  /* only a real account has a place to send to */
  O.on = function () { return !!(D.LIVE && me() && W.indexedDB); };

  /* ---------- the list of this account ---------- */
  O.list = function () {
    if (!O.on()) return Promise.resolve([]); var u = me();
    return tx("items", "readonly", function (s) { return s.index("user").getAll(u); }).then(function (l) { return (l || []).sort(function (a, b) { return a.at - b.at; }); }).catch(function () { return []; });
  };
  O.waiting = function () { return O.list().then(function (l) { return l.filter(function (x) { return x.state !== "cancel"; }); }); };
  /* x: { id, row, tried, edited, cat } */
  O.add = function (x) {
    if (!O.on()) return Promise.reject(new Error("no account"));
    return put({ id: x.id, user: me(), row: x.row, cat: x.cat || "", tried: !!x.tried, edited: !!x.edited, at: Date.now(), rev: 1, state: "wait", error: "" }).then(function () { changed(); O.later(); });
  };
  /* fields that were there before and are not now must be emptied on the server, not left behind */
  function full(old, row) { var o = {}; Object.keys(old).forEach(function (k) { if (!(k in row)) o[k] = k === "is_business" ? false : null; }); return Object.assign(o, row); }
  function mine(id) { return get(id).then(function (x) { if (!x || x.user !== me()) throw new Error("انرسل هذا المصروف قبل شوي. عدّله من «المصروفات»."); if (flying === id) throw new Error("دينرسل هسه. انتظر ثواني وجرّب."); return x; }); }
  O.edit = function (id, row, cat) { return mine(id).then(function (x) { x.row = full(x.row, row); x.cat = cat || ""; x.edited = x.edited || x.tried; x.rev++; if (x.state === "failed") x.state = "wait"; x.error = ""; return put(x); }).then(function () { changed(); O.later(); }); };
  /* a try without an answer may have arrived: the server is checked before the row is forgotten */
  O.remove = function (id) { return mine(id).then(function (x) { if (!x.tried) return drop(id); x.state = "cancel"; x.rev++; return put(x); }).then(function () { changed(); O.later(); }); };
  O.retry = function (id) { return mine(id).then(function (x) { x.state = "wait"; x.error = ""; return put(x); }).then(function () { changed(); return O.flush(); }); };

  /* ---------- sending ---------- */
  O.limit = function (p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { var e = new Error("timeout"); e.status = 0; rej(e); }, ms || LIMIT); p.then(function (v) { clearTimeout(t); res(v); }, function (x) { clearTimeout(t); rej(x); }); }); };
  function stop() { var e = new Error("stop"); e.stop = true; return e; }
  /* no answer, signed out for a moment, or too many requests: nothing is wrong with the expense itself */
  function notNow(x) { return D.unsure(x) || x.stop || x.status === 401 || x.status === 429 || /^PGRST30/.test(x.code || "") || /jwt/i.test(x.message || ""); }
  /* the reason in plain words: the database speaks English */
  function why(e) { var t = D.friendly(e, "ما انرسل"); return /[a-z]{4}/i.test(t) ? "الخادم ما قبل هذا المصروف. راجع المبلغ والتاريخ والتصنيف، وجرّب مرة ثانية." : t; }
  function done(x, kept) { return get(x.id).then(function (now) { if (!now) return kept; if (now.rev !== x.rev) { now.tried = true; now.edited = true; return put(now).then(function () { return kept; }); } return drop(x.id).then(function () { return kept; }); }); }
  function sendOne(x) {
    if (me() !== x.user || D.offlineMode) return Promise.reject(stop());
    if (x.state === "cancel") return O.limit(D.db.byClient("expenses", x.id)).then(function (old) { return old && !old.deleted_at ? O.limit(D.db.remove("expenses", old.id)) : null; }).then(function () { return drop(x.id); }).then(function () { return 0; });
    x.tried = true;      // written before the try: the app may be closed in the middle of it
    return put(x).then(function () { return O.limit(D.db.insert("expenses", Object.assign({}, x.row, { client_id: x.id, user_id: x.user }))); }).then(function () { return done(x, 1); }, function (e) {
      if (!D.repeated(e)) throw e;
      return O.limit(D.db.byClient("expenses", x.id)).then(function (old) {
        if (!old) throw e;
        if (!x.edited || D.sameRow(x.row, old)) return done(x, old.deleted_at ? 0 : 1);      // it arrived the first time; what happened to it later in the app stays
        if (old.deleted_at) { var n = Object.assign({}, x, { id: D.uuid(), tried: false, edited: false }); return put(n).then(function () { return drop(x.id); }).then(function () { return sendOne(n); }); }
        x.state = "ask"; return put(x).then(function () { return 0; });
      });
    });
  }
  function run() {
    var u = me(), sent = 0;
    return D.sb.auth.getSession().then(function (s) {
      s = s && s.data && s.data.session; if (!s || s.user.id !== u) throw stop();
      return O.list();
    }).then(function (l) {
      return l.filter(function (x) { return x.state === "wait" || x.state === "cancel"; }).reduce(function (p, x) {
        return p.then(function () { return get(x.id); }).then(function (now) {
          if (!now || (now.state !== "wait" && now.state !== "cancel")) return;
          flying = now.id; changed();
          return sendOne(now).then(function (n) { sent += n || 0; flying = ""; changed(); }, function (e) {
            flying = ""; if (notNow(e)) throw e;
            return get(now.id).then(function (y) { if (!y) return; y.state = y.state === "cancel" ? "cancel" : "failed"; y.error = why(e); return put(y); }).then(changed);
          });
        });
      }, Promise.resolve());
    }).then(function () { return { sent: sent, net: true }; }, function (e) { flying = ""; changed(); if (!notNow(e)) throw e; return { sent: sent, net: false }; });
  }
  /* one sender at a time, also with two open tabs */
  O.flush = function () {
    if (busy) return busy; if (!O.on() || D.offlineMode || !D.sb) return Promise.resolve({ sent: 0, net: false });
    var go = W.navigator.locks ? W.navigator.locks.request("nratbha-outbox", run) : run();
    busy = Promise.resolve(go).catch(function () { return { sent: 0, net: false }; }).then(function (r) { busy = null; if (r.sent && O.onSent) O.onSent(r.sent); O.later(); return r; }); return busy;
  };
  O.sending = function () { return flying; };
  /* «online» is not reliable on phones, so what waits is also tried every half minute while the app is on the screen */
  var timer = null;
  O.later = function () { clearTimeout(timer); timer = null; if (!O.on() || D.offlineMode) return; O.list().then(function (l) { if (l.some(function (x) { return x.state === "wait" || x.state === "cancel"; }) && !timer) timer = setTimeout(function () { timer = null; if (document.visibilityState === "visible" && W.navigator.onLine !== false) O.flush(); else O.later(); }, 30000); }); };
  W.addEventListener("online", function () { O.flush(); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && W.navigator.onLine !== false) O.flush(); });

  /* the person's answer when the first try was saved and then changed here */
  O.settle = function (id) {
    return mine(id).then(function (x) { return O.limit(D.db.byClient("expenses", id)).then(function (old) {
      if (!old || old.deleted_at) { x.state = "wait"; return put(x).then(function () { changed(); return O.flush(); }); }
      return D.onceAsk("expenses", old, "expenses", x.row).then(function (a) {
        if (a === "replace") return O.limit(D.db.update("expenses", old.id, x.row)).then(function () { return drop(id); });
        if (a === "second") return put(Object.assign({}, x, { id: D.uuid(), tried: false, edited: false, state: "wait" })).then(function () { return drop(id); }).then(O.flush);
        if (a === "back") return drop(id);
      });
    }); }).then(changed);
  };

  /* ---------- what the form needs without net: names of the categories, kept per account ---------- */
  O.saveMeta = function (m) { if (!O.on()) return Promise.resolve(); var u = me(); return tx("meta", "readwrite", function (s) { return s.put(Object.assign({ user: u }, m)); }).catch(function () {}); };
  O.meta = function () { return tx("meta", "readonly", function (s) { return s.get(me()); }).catch(function () { return null; }).then(function (m) { return m || { cats: [], biz: false, usd: false }; }); };
  /* who used the app last on this phone: an id and a first name, no password and no key. Cleared on sign-out */
  O.remember = function (id, name) { try { localStorage.setItem(LAST, JSON.stringify({ id: id, name: name || "" })); } catch (e) {} };
  O.last = function () { try { var x = JSON.parse(localStorage.getItem(LAST)); return x && x.id ? x : null; } catch (e) { return null; } };
  O.forget = function () { var l = O.last(); try { localStorage.removeItem(LAST); } catch (e) {} return l ? tx("meta", "readwrite", function (s) { return s.delete(l.id); }).catch(function () {}) : Promise.resolve(); };
  /* everything of one account on this phone */
  O.wipe = function (id) { return tx("items", "readwrite", function (s) { var r = s.index("user").getAllKeys(id); r.onsuccess = function () { r.result.forEach(function (k) { s.delete(k); }); }; }).catch(function () {}).then(changed); };
})(window);
