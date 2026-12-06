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


  /* ---------- icons & tiny charts (inline SVG, trusted static strings) ---------- */
  var IC = {
    home: '<path d="M3.5 11.2 12 4l8.5 7.2"/><path d="M5.5 9.8V19a1 1 0 0 0 1 1h3.7v-5.4h3.6V20h3.7a1 1 0 0 0 1-1V9.8"/>',
    daily: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m8.6 12.4 2.5 2.5 4.4-5"/>',
    money: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H17a1 1 0 0 1 1 1v1.5"/><path d="M4 8.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 1 4 6.2"/><circle cx="15.6" cy="13.8" r="1.1" fill="currentColor" stroke="none"/>',
    user: '<circle cx="12" cy="8.4" r="3.6"/><path d="M4.6 19.6c1.2-3.6 4.2-5 7.4-5s6.2 1.4 7.4 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>', chev: '<path d="m14.5 6-6 6 6 6"/>',
    up: '<path d="M7 17 17 7M9 7h8v8"/>', down: '<path d="M17 7 7 17M7 9v8h8"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    sliders: '<path d="M5 7h9M18 7h1M5 17h1M10 17h9"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6"/>',
    moon: '<path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z"/>',
    sparkle: '<path d="M12 4.5 13.6 10l5.4 2-5.4 2L12 19.5 10.4 14 5 12l5.4-2Z"/>', list: '<path d="M8 7h11M8 12h11M8 17h11"/><circle cx="4.6" cy="7" r=".8" fill="currentColor"/><circle cx="4.6" cy="12" r=".8" fill="currentColor"/><circle cx="4.6" cy="17" r=".8" fill="currentColor"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="3"/><circle cx="15.5" cy="13.5" r="1" fill="currentColor" stroke="none"/>'
  };
  D.icon = function (name, size) {
    var s = document.createElement("span"); s.className = "svg"; s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 22) + '" height="' + (size || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || "") + "</svg>";
    return s;
  };
  function svgEl(html, w, h, cls, label) {
    var d = document.createElement("div"); if (cls) d.className = cls; if (label) { d.setAttribute("role", "img"); d.setAttribute("aria-label", label); } else d.setAttribute("aria-hidden", "true");
    d.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" width="100%" height="100%" preserveAspectRatio="none">' + html + "</svg>"; return d;
  }
  D.spark = function (vals, label) {            // area+line, values oldest->newest (drawn right-to-left for RTL reading)
    var w = 280, h = 64, n = vals.length, max = Math.max.apply(null, vals.concat([1])), pts = vals.map(function (v, i) { return [w - (n === 1 ? 0 : i * w / (n - 1)), h - 6 - (v / max) * (h - 16)]; });
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    var area = line + " L" + pts[n - 1][0] + " " + h + " L" + pts[0][0] + " " + h + " Z";
    return svgEl('<defs><linearGradient id="spg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3FD2C5" stop-opacity=".45"/><stop offset="1" stop-color="#3FD2C5" stop-opacity="0"/></linearGradient></defs><path d="' + area + '" fill="url(#spg)"/><path d="' + line + '" fill="none" stroke="#5EE0D3" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>', w, h, "spark", label);
  };
  D.ring = function (pct, label) {
    var r = 34, c = 2 * Math.PI * r, o = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    var d = svgEl('<defs><linearGradient id="rg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#2BB3A8"/><stop offset="1" stop-color="#168C83"/></linearGradient></defs><circle cx="42" cy="42" r="' + r + '" class="rtrack" fill="none" stroke-width="9"/><circle cx="42" cy="42" r="' + r + '" fill="none" stroke="url(#rg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + o.toFixed(1) + '" transform="rotate(-90 42 42)" class="rbar"/>', 84, 84, "ringsvg", label);
    d.firstChild.setAttribute("preserveAspectRatio", "xMidYMid meet"); return d;
  };
  D.donut = function (parts, label) {             // parts: [{v, h}]
    var tot = parts.reduce(function (s, p) { return s + p.v; }, 0) || 1, r = 38, c = 2 * Math.PI * r, off = 0, out = "";
    parts.forEach(function (p) { var len = p.v / tot * c; out += '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="hsl(' + p.h + ' 58% 48%)" stroke-width="13" stroke-dasharray="' + Math.max(0, len - 2).toFixed(1) + " " + (c - Math.max(0, len - 2)).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 50 50)"/>'; off += len; });
    var d = svgEl('<circle cx="50" cy="50" r="' + r + '" fill="none" class="rtrack" stroke-width="13"/>' + out, 100, 100, "donut", label); d.firstChild.setAttribute("preserveAspectRatio", "xMidYMid meet"); return d;
  };
  D.bars = function (vals, labels) {              // 7-day bars (oldest->newest, drawn RTL)
    var w = 280, h = 90, n = vals.length, max = Math.max.apply(null, vals.concat([1])), bw = w / n, out = "";
    vals.forEach(function (v, i) { var bh = Math.max(3, (v / max) * (h - 18)), x = w - (i + 1) * bw + 6; out += '<rect x="' + x.toFixed(1) + '" y="' + (h - 18 - bh).toFixed(1) + '" width="' + (bw - 12).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="6" class="' + (i === n - 1 ? "bar-on" : "bar-off") + '"/>'; });
    return svgEl(out, w, h, "bars", "المصروف آخر ٧ أيام");
  };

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
