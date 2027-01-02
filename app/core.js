(function (W) {
  "use strict";
  var D = W.Dafter = {};
  var CFG = W.DAFTER_CONFIG || {};
  D.LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  D.cfg = CFG; D.sb = null; D.user = null;

  /* ---------- helpers ---------- */
  D.$ = function (id) { return document.getElementById(id); };
  D.el = function (tag, attrs, kids) {
    if (tag === "input" && attrs && attrs.type === "date") return D.dateInput(attrs);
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
  /* day / month-name / year selects: same on every phone, no 12/03 confusion. Acts like <input type=date> (.value "YYYY-MM-DD", "change" event). */
  var MONTHS_AR = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
  D.monthsAr = MONTHS_AR;
  D.dateInput = function (attrs) {
    var wrap = document.createElement("div"), init = /^\d{4}-\d{2}-\d{2}$/.test(attrs.value || "") ? attrs.value : "", ty = new Date().getFullYear();
    wrap.className = "dsel " + (attrs.class || ""); if (attrs.id) wrap.id = attrs.id; wrap.setAttribute("role", "group"); wrap.setAttribute("aria-label", attrs["aria-label"] || "التاريخ");
    function mk(label, n, from, textOf, cls) { var s = document.createElement("select"); s.setAttribute("aria-label", label); s.className = cls; var o0 = document.createElement("option"); o0.value = ""; o0.textContent = label; s.appendChild(o0); for (var i = 0; i < n; i++) { var o = document.createElement("option"); o.value = String(from + i); o.textContent = textOf(from + i); s.appendChild(o); } return s; }
    var lo = attrs.past ? ty - +attrs.past : ty - 6, hi = attrs.past ? ty : ty + 6, yFrom = Math.min(lo, init ? +init.slice(0, 4) : ty), yTo = Math.max(hi, init ? +init.slice(0, 4) : ty);   // past: a birth date, that many years back
    var dd = mk("اليوم", 31, 1, String, "d-d"), mm = mk("الشهر", 12, 1, function (i) { return MONTHS_AR[i - 1]; }, "d-m"), yy = attrs.past ? mk("السنة", yTo - yFrom + 1, -yTo, function (v) { return String(-v); }, "d-y") : mk("السنة", yTo - yFrom + 1, yFrom, String, "d-y");
    if (attrs.past) [].forEach.call(yy.options, function (o) { if (o.value) o.value = String(-o.value); });   // newest year first
    wrap.appendChild(dd); wrap.appendChild(mm); wrap.appendChild(yy);
    function set(v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); dd.value = m ? String(+m[3]) : ""; mm.value = m ? String(+m[2]) : ""; yy.value = m ? m[1] : ""; }
    function get() { if (!dd.value || !mm.value || !yy.value) return ""; var y = +yy.value, m = +mm.value, d = Math.min(+dd.value, new Date(Date.UTC(y, m, 0)).getUTCDate()); return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2); }
    Object.defineProperty(wrap, "value", { get: get, set: set }); set(init);
    [dd, mm, yy].forEach(function (s) { s.addEventListener("change", function (e) { e.stopPropagation(); wrap.dispatchEvent(new Event("change", { bubbles: true })); }); });
    return wrap;
  };
  D.fmt = function (n) { return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(n || 0) || 0); };
  D.uuid = function () {
    if (W.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  };
  /* the user's own time zone (from the device); Baghdad when the browser does not say */
  D.tz = function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Baghdad"; } catch (e) { return "Asia/Baghdad"; } };
  D.now = function () {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: D.tz(), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return { ymd: o.year + "-" + o.month + "-" + o.day, hour: parseInt(o.hour, 10) % 24, min: parseInt(o.minute, 10) };
  };
  D.addDays = function (ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  D.monthStart = function () { return D.now().ymd.slice(0, 7) + "-01"; };
  D.reduceMotion = function () { return W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; };
  D.greet = function () { var h = D.now().hour; return h < 5 ? "ليلة سعيدة" : h < 12 ? "صباح الخير" : h < 18 ? "مساء الخير" : "مساء النور"; };
  D.arDate = function (ymd) {
    return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { timeZone: D.tz(), weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(ymd ? new Date(ymd + "T12:00:00Z") : new Date());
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
  /* page-shaped placeholder while a page loads: a title, a big card, two tiles and a list (feels faster than a blank or a spinner) */
  D.skeletonPage = function () {
    var e = D.el;
    return e("div", { class: "skp", "aria-busy": "true", "aria-label": "يحمّل…" }, [e("i", { class: "sk sk-h" }), e("i", { class: "sk sk-hero" }),
      e("div", { class: "sk-2" }, [e("i", { class: "sk sk-tile" }), e("i", { class: "sk sk-tile" })]), e("i", { class: "sk sk-row" }), e("i", { class: "sk sk-row" }), e("i", { class: "sk sk-row short" })]);
  };
  D.skeleton = function (n) { var a = []; for (var i = 0; i < (n || 3); i++) a.push(D.el("div", { class: "skel" })); return D.el("div", { class: "stack", "aria-busy": "true", "aria-label": "جارٍ التحميل" }, a); };
  /* plain-Arabic error text. Never claims a save worked; says what to do. */
  D.friendly = function (x, what) {
    var m = String(x && x.message ? x.message : x || ""), pre = (what || "تعذّر") + ": ";
    if (typeof navigator !== "undefined" && navigator.onLine === false || /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(m)) return pre + "ما كو اتصال بالإنترنت. تأكد من الشبكة وحاول مرة ثانية.";
    if (/jwt|expired|not authenticated|invalid.*token|session/i.test(m)) return pre + "انتهت جلستك. سجّل دخول من جديد.";
    if (/row-level security|permission denied|violates row/i.test(m)) return pre + "ما عندك صلاحية لهذي العملية. إذا تكرر، سجّل خروج ودخول.";
    if (/relation .* does not exist|could not find the table|schema cache/i.test(m)) return pre + "قاعدة البيانات تحتاج تحديث (ملف SQL ما انشغّل بعد).";
    if (/duplicate key|unique/i.test(m)) return pre + "هذا السجل موجود من قبل.";
    return pre + m;
  };
  /* offline notice (the app does not queue offline edits yet: say so) */
  (function () {
    var bar = null;
    function show() { if (bar || typeof document === "undefined" || !document.body) return; bar = document.createElement("div"); bar.className = "offline-bar"; bar.setAttribute("role", "status"); bar.textContent = D.outbox && D.outbox.on() ? "ما كو إنترنت. المصروف الجديد ينتظر على جهازك وينرسل من يرجع النت. باقي التعديلات ما تنحفظ." : "ما كو إنترنت. تكدر تشوف اللي محمّل، بس التعديلات الجديدة ما راح تنحفظ لحد ما يرجع الاتصال."; document.body.appendChild(bar); }
    function hide() { if (bar) { bar.remove(); bar = null; } }
    if (typeof window !== "undefined") { window.addEventListener("offline", show); window.addEventListener("online", function () { hide(); if (D.toast) D.toast("رجع الاتصال"); }); document.addEventListener("DOMContentLoaded", function () { if (navigator.onLine === false) show(); }); }
  })();
  D.errBox = function (x, retry) {
    return D.el("div", { class: "msg err", role: "alert" }, [document.createTextNode(D.friendly(x, "تعذّر التحميل") + " "), retry ? D.el("button", { class: "btn secondary sm", type: "button", text: "حاول مرة ثانية", onclick: retry }) : null]);
  };
  D.fail = function (x) { throw (x && x.message ? x : new Error(String(x))); };


  /* ---------- icons & tiny charts (inline SVG, trusted static strings) ---------- */
  var IC = {
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    fuel: '<path d="M3 22h12"/><path d="M4 9h10"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2 2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>',
    house: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    coffee: '<path d="M10 2v2M14 2v2M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    cap: '<path d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="6" width="20" height="14" rx="2"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', later: '<rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M8 2.8v3.4M16 2.8v3.4M3.5 9.5h17M15 15H9M11.500 12.500 9 15l2.500 2.500"/>',
    next: '<path d="m9.5 6 6 6-6 6"/>', trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    pencil: '<path d="M21.2 5.9a2.1 2.1 0 0 0-3-3L3 18l-1 4 4-1Z"/><path d="m15 5 4 4"/>', check: '<path d="m5 12.5 4.5 4.5L19 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>', swap: '<path d="M7 7h13l-3-3M17 17H4l3 3"/>',
    home: '<path d="M3.5 11.2 12 4l8.5 7.2"/><path d="M5.5 9.8V19a1 1 0 0 0 1 1h3.7v-5.4h3.6V20h3.7a1 1 0 0 0 1-1V9.8"/>',
    daily: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m8.6 12.4 2.5 2.5 4.4-5"/>',
    money: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H17a1 1 0 0 1 1 1v1.5"/><path d="M4 8.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 1 4 6.2"/><circle cx="15.6" cy="13.8" r="1.1" fill="currentColor" stroke="none"/>',
    user: '<circle cx="12" cy="8.4" r="3.6"/><path d="M4.6 19.6c1.2-3.6 4.2-5 7.4-5s6.2 1.4 7.4 5"/>',
    camera: '<path d="M4 8h3l1.6-2.4h6.8L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.8"/>', scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 9h8M8 12h8M8 15h5"/>', plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>', chev: '<path d="m14.5 6-6 6 6 6"/>',
    up: '<path d="M7 17 17 7M9 7h8v8"/>', down: '<path d="M17 7 7 17M7 9v8h8"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>', lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    sliders: '<path d="M5 7h9M18 7h1M5 17h1M10 17h9"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6"/>',
    moon: '<path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z"/>',
    sparkle: '<path d="M12 4.5 13.6 10l5.4 2-5.4 2L12 19.5 10.4 14 5 12l5.4-2Z"/>', list: '<path d="M8 7h11M8 12h11M8 17h11"/><circle cx="4.6" cy="7" r=".8" fill="currentColor"/><circle cx="4.6" cy="12" r=".8" fill="currentColor"/><circle cx="4.6" cy="17" r=".8" fill="currentColor"/>',
    key: '<circle cx="8" cy="15" r="3.6"/><path d="m10.6 12.4 8.4-8.4M16 7l2.4 2.4M13.6 9.4l2 2"/>', download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>', logout: '<path d="M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H10M15 8l4 4-4 4M19 12H9.5"/>',
    play: '<path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.2 5.1A.8.8 0 0 0 8 5.8Z"/>', shield: '<path d="M12 3.5 5 6.2v5.3c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6.2Z"/><path d="m9.2 12 2 2 3.6-3.8"/>',
    building: '<path d="M4 20.5h16M6 20.5V8.5l6-4 6 4v12"/><path d="M9.5 12h.01M14.5 12h.01M9.5 16h.01M14.5 16h.01"/>', store: '<path d="M4.5 9.5 6 4.5h12l1.5 5"/><path d="M4.5 9.5a2.6 2.6 0 0 0 5 0 2.6 2.6 0 0 0 5 0 2.6 2.6 0 0 0 5 0"/><path d="M5.5 12.5v7h13v-7M10 19.5v-4h4v4"/>',
    laptop: '<rect x="5" y="5.5" width="14" height="9.5" rx="1.6"/><path d="M3 19h18"/>', wrench: '<path d="M14.5 6.5a4 4 0 0 0 4.9 4.9l-7.9 7.9a2.1 2.1 0 0 1-3-3l7.9-7.9a4 4 0 0 0-1.9-1.9Z"/>',
    book: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14.5H6.5A1.5 1.5 0 0 0 5 20Z"/><path d="M5 20a1.5 1.5 0 0 0 1.5 1.5H19"/>', sunrise: '<path d="M7 17a5 5 0 0 1 10 0M12 5v3.5M4.6 11.6l1.5 1.5M19.4 11.6l-1.5 1.5M3 17h18M7 20.5h10"/>',
    sunset: '<path d="M7 16.5a5 5 0 0 1 10 0M12 8.5V5M4.6 11.6l1.5 1.5M19.4 11.6l-1.5 1.5M3 16.5h18M7 20h10"/>', scissors: '<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="m8.5 8.5 11 8.5M8.5 15.5 19.5 7"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>', eyeoff: '<path d="M3.5 3.5l17 17M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3.2 3.9M6.3 7.6A15.700 15.700 0 0 0 2.5 12S6 18.5 12 18.5c1.500 0 2.800-.4 4-.9M10 10a2.800 2.800 0 0 0 4 4"/>', bolt: '<path d="m13 3.5-7 10h5l-1 7 7-10h-5Z"/>', chart: '<path d="M5 19.5V5M5 19.5h14.5M9 15.5v-4M13 15.5v-7M17 15.5V10"/>', bot: '<rect x="5" y="8" width="14" height="10.5" rx="3"/><path d="M12 8V5M9.5 13h.01M14.5 13h.01M9.5 16h5"/>', alert: '<path d="M12 4.5 3.8 18.5h16.4Z"/><path d="M12 10v4M12 16.8h.01"/>', smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.6 14.2c1 1.3 2.1 1.9 3.4 1.9s2.4-.6 3.4-1.9M9.3 9.8h.01M14.7 9.8h.01"/>',
    star: '<path d="m12 3.6 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z"/>', checklist: '<path d="m4 7 1.6 1.6L8.8 5.4M4 15l1.6 1.6 3.2-3.2M12.5 7H20M12.5 15H20"/>',
    phone: '<path d="M21 16.4v2.9a1.9 1.9 0 0 1-2.1 1.9 18.8 18.8 0 0 1-8.2-2.9 18.5 18.5 0 0 1-5.7-5.7A18.8 18.8 0 0 1 2.1 4.4 1.9 1.9 0 0 1 4 2.3h2.9a1.9 1.9 0 0 1 1.9 1.6c.1.9.3 1.7.6 2.5a1.9 1.9 0 0 1-.4 2L7.8 9.6a15.200 15.200 0 0 0 5.700 5.700l1.200-1.200a1.900 1.900 0 0 1 2-.4c.8.3 1.600.5 2.500.6a1.900 1.900 0 0 1 1.600 1.900Z"/>',
    chat: '<path d="M7.900 19.600A8.700 8.700 0 1 0 4.400 16L3 21Z"/><path d="M8.500 11.500h.01M12 11.500h.01M15.500 11.500h.01"/>', bookmark: '<path d="M6.500 3.500h11a1 1 0 0 1 1 1V21l-6.500-4-6.500 4V4.500a1 1 0 0 1 1-1Z"/>',
    nasi: '<path d="M12 20.500s-7.500-4.400-7.500-10A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 7.500 2.900c0 5.600-7.500 10-7.500 10Z"/><path d="M9 11.300h1.600l1-1.800 1.400 3.500 1-1.700H15"/>',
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
    return svgEl('<defs><linearGradient id="spg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".35"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="' + area + '" fill="url(#spg)"/><path d="' + line + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>', w, h, "spark", label);
  };
  D.ring = function (pct, label) {
    var r = 34, c = 2 * Math.PI * r, o = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    var d = svgEl('<defs><linearGradient id="rg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#2BB3A8"/><stop offset="1" stop-color="#168C83"/></linearGradient></defs><circle cx="42" cy="42" r="' + r + '" class="rtrack" fill="none" stroke-width="9"/><circle cx="42" cy="42" r="' + r + '" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + o.toFixed(1) + '" transform="rotate(-90 42 42)" class="rbar"/>', 84, 84, "ringsvg", label);
    d.firstChild.setAttribute("preserveAspectRatio", "xMidYMid meet"); return d;
  };
  D.donut = function (parts, label) {             // parts: [{v, h}]
    var tot = parts.reduce(function (s, p) { return s + p.v; }, 0) || 1, r = 38, c = 2 * Math.PI * r, off = 0, out = "";
    parts.forEach(function (p) { var len = p.v / tot * c; out += '<circle cx="50" cy="50" r="' + r + '" fill="none" style="stroke:' + p.c + '" stroke-width="13" stroke-dasharray="' + Math.max(0, len - 2).toFixed(1) + " " + (c - Math.max(0, len - 2)).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 50 50)"/>'; off += len; });
    var d = svgEl('<circle cx="50" cy="50" r="' + r + '" fill="none" class="rtrack" stroke-width="13"/>' + out, 100, 100, "donut", label); d.firstChild.setAttribute("preserveAspectRatio", "xMidYMid meet"); return d;
  };
  D.bars = function (vals, hi) {              // 7-day bars (oldest->newest, drawn RTL)
    var w = 280, h = 90, n = vals.length, max = Math.max.apply(null, vals.concat([1])), bw = w / n, out = "";
    vals.forEach(function (v, i) { var bh = Math.max(3, (v / max) * (h - 18)), g = Math.min(12, bw * 0.3), x = w - (i + 1) * bw + g / 2; out += '<rect x="' + x.toFixed(1) + '" y="' + (h - 18 - bh).toFixed(1) + '" width="' + (bw - g).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="6" class="' + (i === (hi === undefined ? n - 1 : hi) ? "bar-on" : "bar-off") + '"/>'; });
    return svgEl(out, w, h, "bars", "المصروف آخر ٧ أيام");
  };

  /* ---------- category visual system: one icon + one named colour per category ---------- */
  var CAT = [ // [keyword, icon, colour]
    ["المطاعم", "utensils", "orange"], ["الغذائية", "cart", "sage"], ["سوبر", "cart", "sage"], ["القهوة", "coffee", "clay"], ["الشاي", "coffee", "clay"],
    ["البنزين", "fuel", "butter"], ["صيانة", "car", "slate"], ["المواصلات", "car", "sky"], ["الكهرباء", "zap", "butter"], ["المولد", "zap", "butter"],
    ["الإنترنت", "wifi", "lavender"], ["الهاتف", "wifi", "lavender"], ["الإيجار", "house", "clay"], ["البيت", "house", "clay"], ["الماء", "drop", "sky"],
    ["العلاج", "heart", "coral"], ["الصحة", "heart", "coral"], ["الدراسة", "cap", "lavender"], ["التعليم", "cap", "lavender"], ["الملابس", "bag", "rose"], ["التسوق", "bag", "rose"],
    ["المناسبات", "ticket", "orange"], ["الضيافة", "coffee", "orange"], ["العائلة", "users", "sage"], ["الأقساط", "card", "slate"], ["الديون", "card", "slate"],
    ["الترفيه", "ticket", "coral"], ["السفر", "plane", "sky"], ["الفواتير", "receipt", "butter"]
  ];
  D.catStyle = function (name) { for (var i = 0; i < CAT.length; i++) if (name && name.indexOf(CAT[i][0]) !== -1) return { icon: CAT[i][1], color: CAT[i][2] }; return { icon: "more", color: "slate" }; };
  D.catBadge = function (name, size) { var st = D.catStyle(name), b = D.el("span", { class: "cbadge k-" + st.color, "aria-hidden": "true" }); b.appendChild(D.icon(st.icon, size || 20)); return b; };
  D.catColorVar = function (name) { return "var(--k-" + D.catStyle(name).color + ")"; };

  /* ---------- data layer (live Supabase or in-memory preview) ---------- */
  var mem = { setup: {}, setupDone: null, name: "", occupation: null };
  function memT(t) { return mem[t] || (mem[t] = []); }
  var DB = D.db = {};
  function ok(r) { if (r.error) { var e = new Error(r.error.message); e.code = r.error.code || ""; e.status = r.status; throw e; } return r.data; }      // code and status: app/once.js needs them
  DB.all = function (t, o) {
    o = o || {};
    if (!D.LIVE) {
      var rows = memT(t).filter(function (r) { return !r.deleted_at && (!o.gte || String(r[o.gte[0]]) >= o.gte[1]) && (!o.lt || String(r[o.lt[0]]) < o.lt[1]) && (!o.has || r[o.has]) && (!o.is || r[o.is[0]] === o.is[1]); });
      return Promise.resolve(rows.slice().sort(function (a, b) { return String(b.created_at) < String(a.created_at) ? -1 : 1; }));
    }
    var q = D.sb.from(t).select("*").is("deleted_at", null);
    if (o.gte) q = q.gte(o.gte[0], o.gte[1]);
    if (o.lt) q = q.lt(o.lt[0], o.lt[1]);
    if (o.has) q = q.not(o.has, "is", null);                       // only rows linked to somebody
    if (o.is) q = q.eq(o.is[0], o.is[1]);
    return q.order("created_at", { ascending: false }).limit(1000).then(ok);
  };
  DB.get = function (t, id) {
    if (!D.LIVE) return Promise.resolve(memT(t).filter(function (r) { return r.id === id && !r.deleted_at; })[0] || null);
    return D.sb.from(t).select("*").eq("id", id).is("deleted_at", null).maybeSingle().then(ok);
  };
  /* the row a form already sent under this id, deleted or not */
  DB.byClient = function (t, id) {
    if (!D.LIVE) return Promise.resolve(memT(t).filter(function (r) { return r.client_id === id; })[0] || null);
    return D.sb.from(t).select("*").eq("client_id", id).maybeSingle().then(ok);
  };
  DB.insert = function (t, row) {
    if (!D.LIVE && row.client_id && memT(t).some(function (x) { return x.client_id === row.client_id; })) { var twice = new Error("duplicate key value violates unique constraint \"" + t + "_client_id_uq\""); twice.code = "23505"; twice.status = 409; return Promise.reject(twice); }
    if (!D.LIVE) { var DEF = { tasks: { status: "todo", priority: 2, completion_pct: 0, category: "personal" }, income_transactions: { status: "expected" }, commitments: { is_active: true, frequency: "monthly", amount_type: "fixed", kind: "other" }, commitment_payments: { status: "paid" }, planned_expenses: { status: "planned" }, contacts: { circle: "relatives", channel: "call", paused: false }, contact_logs: { kind: "call" }, day_tags: { repeat: "none" }, member_events: { kind: "other", done: false }, career_tracks: { status: "none", remind_days: [90, 30, 7], checklist: [] }, work_patterns: { start_time: "08:00", end_time: "15:00" }, edu_grades: { max_score: 100 }, expenses: { is_business: false }, debts: { direction: "i_owe", kind: "debt", is_closed: false } };
      var r = Object.assign({ id: D.uuid(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }, DEF[t] || {}, row); memT(t).push(r); return Promise.resolve(r); }
    return D.sb.from(t).insert(Object.assign({ client_id: D.uuid() }, row)).select().single().then(ok);
  };
  DB.update = function (t, id, patch) {
    if (!D.LIVE) { var r = memT(t).filter(function (x) { return x.id === id; })[0]; if (r) Object.assign(r, { updated_at: new Date().toISOString() }, patch); return Promise.resolve(r); }
    return D.sb.from(t).update(patch).eq("id", id).select().single().then(ok);
  };
  DB.remove = function (t, id) { return DB.update(t, id, { deleted_at: new Date().toISOString() }); };
  /* really gone, not just hidden: used for a child's picture */
  DB.purge = function (t, id) {
    if (!D.LIVE) { mem[t] = memT(t).filter(function (x) { return x.id !== id; }); return Promise.resolve(); }
    return D.sb.from(t).delete().eq("id", id).then(ok);
  };
  DB.loadSetup = function () {
    if (!D.LIVE) return Promise.resolve({ setup: mem.setup, done: mem.setupDone, name: mem.name });
    return Promise.all([
      D.sb.from("user_preferences").select("setup,setup_completed_at").eq("user_id", D.user.id).maybeSingle(),
      D.sb.from("profiles").select("display_name").eq("id", D.user.id).maybeSingle()
    ]).then(function (rs) {
      if (rs[0].error) ok(rs[0]);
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
  /* where a freshly saved task shows up: its own list filter, so the person sees it right away */
  D.taskListFor = function (ymd, pri) { var today = D.now().ymd; if (!ymd) return "/daily?f=today"; if (pri === 1 && ymd > today) return "/daily?f=urgent"; return ymd === today ? "/daily?f=today" : ymd > today ? "/daily?f=soon" : "/daily?f=overdue"; };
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
        var token = ++D.renderToken, shown = false, keepY = D._shownHash === location.hash ? W.scrollY : 0;   // same page refreshed (a tick, a new task): stay where you are
        /* keep the old page for a blink; only show the placeholder if loading takes longer (no flash on fast pages) */
        setTimeout(function () { if (token === D.renderToken && !shown) { main.textContent = ""; main.appendChild(D.skeletonPage()); } }, 90);
        Promise.resolve().then(function () { return routes[i].def.view(params, p.q); }).then(function (node) {
          if (token !== D.renderToken) return;
          shown = true; main.textContent = ""; if (node) main.appendChild(node);
          var h = main.querySelector("h1"); if (h) { h.setAttribute("tabindex", "-1"); }
          D._shownHash = location.hash; W.scrollTo(0, keepY); if (D.syncEye) D.syncEye();
        }).catch(function (x) { if (token === D.renderToken) { shown = true; main.textContent = ""; main.appendChild(D.errBox(x, D.render)); } });
        return;
      }
    }
    D.go("/");
  };
  D.renderToken = 0;
  W.addEventListener("hashchange", function () { if (D.shell && D.shell.active) D.render(); });
})(window);
