(function (W) {
  "use strict";
  var D = W.Dafter = {};
  var CFG = W.DAFTER_CONFIG || {};
  D.LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  D.cfg = CFG; D.sb = null; D.user = null;

  /* ---------- helpers ---------- */
  D.$ = function (id) { return document.getElementById(id); };
  D.el = function (tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k]; if (v === null || v === undefined || v === false) continue;
      if (k === "text") e.textContent = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  };
  D.fmt = function (n) { return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(n || 0)); };
  D.uuid = function () {
    if (W.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  };
  D.now = function () {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return { ymd: o.year + "-" + o.month + "-" + o.day, hour: parseInt(o.hour, 10) % 24, min: parseInt(o.minute, 10) };
  };
  D.addDays = function (ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  D.monthStart = function () { return D.now().ymd.slice(0, 7) + "-01"; };
  D.reduceMotion = function () { return W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; };
  D.greet = function () { var h = D.now().hour; return h < 5 ? "ليلة سعيدة" : h < 12 ? "صباح الخير" : h < 18 ? "مساء الخير" : "مساء النور"; };
  D.arDate = function (ymd) {
    return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: "Asia/Baghdad", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(ymd ? new Date(ymd + "T12:00:00Z") : new Date());
  };
  D.shortDate = function (ymd) { return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(ymd + "T12:00:00Z")); };
  D.countUp = function (node, to, signed) {
    var neg = to < 0, target = Math.abs(to);
    function show(v) { node.textContent = (neg ? "-" : signed ? "+" : "") + D.fmt(v); }
    if (D.reduceMotion() || target === 0) return show(target);
    var t0 = performance.now(), dur = 600;
    (function step(t) { var k = Math.min(1, (t - t0) / dur); show(target * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(t0);
  };
  D.toast = function (text, err) {
    var t = D.el("div", { class: "toast" + (err ? " err" : ""), role: err ? "alert" : "status", text: text });
    document.body.appendChild(t); setTimeout(function () { t.classList.add("out"); setTimeout(function () { t.remove(); }, 300); }, err ? 4200 : 2200);
  };
  D.msg = function (parent, text, err) {
    var old = parent.querySelector(":scope > .msg"); if (old) old.remove();
    if (text) parent.appendChild(D.el("div", { class: "msg" + (err ? " err" : ""), role: err ? "alert" : "status", text: text }));
  };
  D.skeleton = function (n) { var a = []; for (var i = 0; i < (n || 3); i++) a.push(D.el("div", { class: "skel" })); return D.el("div", { class: "stack", "aria-busy": "true", "aria-label": "جارٍ التحميل" }, a); };
  D.errBox = function (x, retry) {
    return D.el("div", { class: "msg err", role: "alert" }, [document.createTextNode("تعذّر التحميل: " + (x && x.message ? x.message : x) + " "), retry ? D.el("button", { class: "btn secondary sm", type: "button", text: "حاول مرة ثانية", onclick: retry }) : null]);
  };
  D.fail = function (x) { throw (x && x.message ? x : new Error(String(x))); };

  /* ---------- categories look ---------- */
  var ICONS = { "المطاعم": "🍽️", "الطعام": "🍽️", "السوبرماركت": "🛒", "المواصلات": "🚗", "الوقود": "⛽", "البنزين": "⛽", "الفواتير": "🧾", "الصحة": "🏥", "التعليم": "📚", "الدراسة": "📚", "الترفيه": "🎉", "القهوة": "☕", "الكهرباء": "💡", "المولدة": "💡", "الإنترنت": "📱", "الهاتف": "📱", "الإيجار": "🏠", "البيت": "🏠", "الأقساط": "💳", "العائلة": "👨‍👩‍👧‍👦", "الملابس": "👕", "السفر": "✈️", "المناسبات": "🎁" };
  D.catIcon = function (name) {
    if (!name) return "•";
    for (var k in ICONS) if (name.indexOf(k) !== -1) return ICONS[k];
    return "🏷️";
  };
  D.catHue = function (name) { var h = 0; for (var i = 0; i < (name || "").length; i++) h = (h * 31 + name.charCodeAt(i)) % 360; return h; };

  /* ---------- data layer (live Supabase or in-memory preview) ---------- */
  var mem = { setup: {}, setupDone: null, name: "", occupation: null };
  function memT(t) { return mem[t] || (mem[t] = []); }
  var DB = D.db = {};
  function ok(r) { if (r.error) throw new Error(r.error.message); return r.data; }
  DB.all = function (t, o) {
    o = o || {};
    if (!D.LIVE) {
      var rows = memT(t).filter(function (r) { return !r.deleted_at && (!o.gte || String(r[o.gte[0]]) >= o.gte[1]); });
      return Promise.resolve(rows.slice().sort(function (a, b) { return String(b.created_at) < String(a.created_at) ? -1 : 1; }));
    }
    var q = D.sb.from(t).select("*").is("deleted_at", null);
    if (o.gte) q = q.gte(o.gte[0], o.gte[1]);
    return q.order("created_at", { ascending: false }).limit(1000).then(ok);
  };
  DB.get = function (t, id) {
    if (!D.LIVE) return Promise.resolve(memT(t).filter(function (r) { return r.id === id && !r.deleted_at; })[0] || null);
    return D.sb.from(t).select("*").eq("id", id).is("deleted_at", null).maybeSingle().then(ok);
  };
  DB.insert = function (t, row) {
    if (!D.LIVE) { var DEF = { tasks: { status: "todo", priority: 2, completion_pct: 0, category: "personal" }, income_transactions: { status: "expected" } };
      var r = Object.assign({ id: D.uuid(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }, DEF[t] || {}, row); memT(t).push(r); return Promise.resolve(r); }
    return D.sb.from(t).insert(Object.assign({ client_id: D.uuid() }, row)).select().single().then(ok);
  };
  DB.update = function (t, id, patch) {
    if (!D.LIVE) { var r = memT(t).filter(function (x) { return x.id === id; })[0]; if (r) Object.assign(r, patch); return Promise.resolve(r); }
    return D.sb.from(t).update(patch).eq("id", id).select().single().then(ok);
  };
  DB.remove = function (t, id) { return DB.update(t, id, { deleted_at: new Date().toISOString() }); };
  DB.loadSetup = function () {
    if (!D.LIVE) return Promise.resolve({ setup: mem.setup, done: mem.setupDone, name: mem.name });
    return Promise.all([
      D.sb.from("user_preferences").select("setup,setup_completed_at").eq("user_id", D.user.id).maybeSingle(),
      D.sb.from("profiles").select("display_name").eq("id", D.user.id).maybeSingle()
    ]).then(function (rs) {
      if (rs[0].error) throw new Error(rs[0].error.message);
      var p = rs[0].data || {}, n = rs[1].data || {};
      return { setup: p.setup || {}, done: p.setup_completed_at || null, name: n.display_name || "" };
    });
  };
  DB.saveSetup = function (setup, done, name, occupation) {
    if (!D.LIVE) { mem.setup = setup; if (done) mem.setupDone = new Date().toISOString(); if (name !== undefined) mem.name = name; return Promise.resolve(); }
    var patch = { setup: setup }; if (done) patch.setup_completed_at = new Date().toISOString();
    var ops = [D.sb.from("user_preferences").update(patch).eq("user_id", D.user.id).then(ok)];
    if (name !== undefined) { var pp = { display_name: name || null }; if (occupation) pp.occupation = occupation; ops.push(D.sb.from("profiles").update(pp).eq("id", D.user.id).then(ok)); }
    return Promise.all(ops);
  };
  DB.categories = function () {
    if (!D.LIVE) {
      if (!mem.cats) mem.cats = ["مصروف البيت", "المواد الغذائية", "المطاعم", "الشاي والقهوة", "المواصلات", "البنزين", "صيانة السيارة", "الكهرباء", "المولد الأهلي", "الإنترنت", "الهاتف", "الإيجار", "الماء", "العلاج والأدوية", "الدراسة والجامعة", "الملابس", "التسوق", "المناسبات الاجتماعية", "الضيافة", "التزامات العائلة", "الأقساط", "الديون", "الترفيه", "السفر", "مصاريف أخرى"].map(function (n, i) { return { id: "p" + i, name: n, sort_order: i }; });
      return Promise.resolve(mem.cats);
    }
    return D.sb.from("expense_categories").select("id,name,sort_order").is("deleted_at", null).order("sort_order").then(ok);
  };

  /* ---------- derived numbers (all computed in code, never by AI) ---------- */
  D.calc = function (expenses, income, ms) {
    var m = ms.slice(0, 7), spent = 0, received = 0, pending = 0, byCat = {};
    expenses.forEach(function (x) { if (String(x.spent_on).slice(0, 7) === m) { spent += +x.amount; byCat[x.category_id || ""] = (byCat[x.category_id || ""] || 0) + +x.amount; } });
    income.forEach(function (x) {
      if (x.status === "received" && String(x.received_date).slice(0, 7) === m) received += +x.amount;
      else if ((x.status === "expected" || x.status === "due") && String(x.expected_date || "").slice(0, 7) === m) pending += +x.amount;
    });
    return { spent: spent, received: received, pending: pending, left: received - spent, byCat: byCat };
  };

  /* ---------- router ---------- */
  var routes = [], navCount = 0;
  D.route = function (pattern, def) {
    var keys = [], re = new RegExp("^" + pattern.replace(/:([a-z]+)/g, function (_, k) { keys.push(k); return "([^/]+)"; }) + "$");
    routes.push({ re: re, keys: keys, def: def });
  };
  D.go = function (h) { if (location.hash === "#" + h) D.render(); else location.hash = h; };
  D.back = function (fallback) { if (navCount > 1) history.back(); else D.go(fallback || "/"); };
  D.parse = function () {
    var h = (location.hash || "#/").slice(1), q = {}, i = h.indexOf("?");
    if (i >= 0) { h.slice(i + 1).split("&").forEach(function (p) { var kv = p.split("="); q[kv[0]] = decodeURIComponent(kv[1] || ""); }); h = h.slice(0, i); }
    return { path: h || "/", q: q };
  };
  D.render = function () {
    var p = D.parse(), main = D.$("view"); if (!main) return;
    for (var i = 0; i < routes.length; i++) {
      var m = routes[i].re.exec(p.path);
      if (m) {
        var params = {}; routes[i].keys.forEach(function (k, j) { params[k] = decodeURIComponent(m[j + 1]); });
        navCount++;
        D.shell.setRoute(routes[i].def, params);
        main.textContent = ""; main.appendChild(D.skeleton(3));
        var token = ++D.renderToken;
        Promise.resolve().then(function () { return routes[i].def.view(params, p.q); }).then(function (node) {
          if (token !== D.renderToken) return;
          main.textContent = ""; if (node) main.appendChild(node);
          var h = main.querySelector("h1"); if (h) { h.setAttribute("tabindex", "-1"); }
          W.scrollTo(0, 0);
        }).catch(function (x) { if (token === D.renderToken) { main.textContent = ""; main.appendChild(D.errBox(x, D.render)); } });
        return;
      }
    }
    D.go("/");
  };
  D.renderToken = 0;
  W.addEventListener("hashchange", function () { if (D.shell && D.shell.active) D.render(); });
})(window);
