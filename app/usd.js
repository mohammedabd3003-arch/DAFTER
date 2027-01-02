/* نرتّبها: amounts typed in dollars. Pure rules first (also run in Node tests), then the field.
   - `amount` is always dinars, so no total anywhere changes. usd_amount + usd_rate (dinars for 100 dollars) are kept beside it.
   - The rate is fixed when the row is saved. Yesterday's expense never moves with today's price.
   - No rate, or an old one: the person types it or presses the last known one. Nothing is guessed. */
(function (root) {
  "use strict";
  var P = root.DafterParse, A = root.DafterAmount, X = {}, MARK = 7777000;
  if (typeof module !== "undefined" && module.exports) A = A || require("./amount.js");
  function parser() { return P || root.DafterParse || (root.window && root.window.DafterParse); }
  X.MIN = 50000; X.MAX = 500000; X.TOP = 5000000;      // same limits as fx_rates; above 5 million dollars is extra zeros
  X.MSG = { rate: "اكتب سعر 100 دولار بالدينار، مثل 168,450.", cents: "الدولار بيه سنتين بعد النقطة بس، مثل 12.50.", format: "شكل المبلغ مو واضح. اكتبه أرقام بس، مثل 20 أو 12.50.", zero: A.MSG.zero, big: A.MSG.too_big, mixed: "بالجملة أكثر من مبلغ. اكتب المبلغ الصحيح هنا." };

  X.parse = function (str) {
    var s = A.digits(str).replace(/\$|دولارات|دولار|usd/ig, "").replace(/[\s\u200e\u200f]/g, ""), no = function (m) { return { ok: false, value: null, msg: m }; };
    if (!s) return no(A.MSG.empty); if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return no(X.MSG.format);
    var f = /\.(\d+)$/.exec(s); if (f && f[1].length > 2) return no(X.MSG.cents);
    var v = +s.replace(/,/g, ""); return v <= 0 ? no(X.MSG.zero) : v > X.TOP ? no(X.MSG.big) : { ok: true, value: v, msg: "" };
  };
  X.goodRate = function (r) { return r >= X.MIN && r <= X.MAX && Math.round(r) === r; };
  /* cents and the rate are whole numbers, so the product is exact before the one rounding */
  X.iqd = function (usd, rate) { return Math.round(Math.round(usd * 100) * rate / 10000); };
  X.fmt = function (v) { var c = Math.round(v * 100), w = Math.floor(c / 100), r = c % 100; return A.fmt(w) + (r ? "." + (r < 10 ? "0" : "") + r : "") + "$"; };
  X.iso = function (v) { return "\u2066" + X.fmt(v) + "\u2069"; };      // keeps the sign on the right side inside an Arabic sentence
  /* the dollars of a saved row, or null. If an old copy of the app changed only the dinars, they no longer match and are not shown */
  X.of = function (row) { var u = row && +row.usd_amount, r = row && +row.usd_rate; return u > 0 && r > 0 && Math.abs(X.iqd(u, r) - +row.amount) <= 1 ? { usd: u, rate: r } : null; };

  /* "صرفت 20 دولار مطعم", "$20", "مية دولار", "20 بالدولار" -> { usd, text } where text has a dinar placeholder the usual reader understands */
  var WORD = "(?:ب?ال)?(?:دولارات|دولار)", NA = "(?![\\u0600-\\u06FF])", TENS = { "عشرين": 20, "ثلاثين": 30, "اربعين": 40, "خمسين": 50, "ستين": 60, "سبعين": 70, "ثمانين": 80, "تسعين": 90, "ميتين": 200, "متين": 200, "مئتين": 200, "الفين": 2000, "واحد": 1, "ثلاث": 3, "ثلاثه": 3, "اربع": 4, "اربعه": 4, "خمس": 5, "خمسه": 5, "ست": 6, "سته": 6, "سبع": 7, "سبعه": 7, "ثمان": 8, "ثمانيه": 8, "ثماني": 8, "تسع": 9, "تسعه": 9, "عشر": 10, "عشره": 10, "مئه": 100, "ميه": 100, "مايه": 100, "مائه": 100, "الف": 1000 };
  var NUM = "\\d[\\d,]*(?:\\.\\d+)?", RES = [
    [new RegExp("(" + NUM + ")\\s*(الف|الاف|تلاف|لاف|k)?\\s*(?:\\$|usd|" + WORD + NA + ")", "i"), 1, 2],
    [new RegExp("(?:\\$|usd)\\s*(" + NUM + ")", "i"), 1, 0], [new RegExp("(?:^|[^\\u0600-\\u06FF])دولار\\s+(" + NUM + ")(?!\\s*(?:الف|الاف|دينار|مليون))"), 1, 0],
    [new RegExp("(?:^|\\s)ب?(" + Object.keys(TENS).sort(function (a, b) { return b.length - a.length; }).join("|") + ")\\s+" + WORD + NA), 1, 0]];
  /* the words around an unreadable amount, without any number in them */
  function bare(s) { return s.split(/\s+/).filter(function (w) { var q = A.digits(parser().normalize(w)).replace(/^و/, ""); return !/\d/.test(q) && !TENS[q] && !/^(الف|الاف|تلاف|لاف|مليون|مليونين|ملايين|دينار|نص|نصف|ربع|و)?$/.test(q); }).join(" "); }
  X.find = function (text) {
    var raw = String(text || ""), norm = A.digits(parser().normalize(raw)), m = null, k;
    for (k = 0; k < RES.length && !m; k++) m = RES[k][0].exec(norm);
    /* dollars and a number that cannot be read together ("الف ومية دولار"): ask. "سعر الدولار" is not money spent */
    if (!m) { var w = new RegExp("\\$|usd|" + WORD + NA, "i").exec(norm); return w && !/سعر/.test(norm) && parser().findAmount(norm) ? { usd: null, msg: X.MSG.mixed, text: bare(raw.slice(0, w.index)) + " " + MARK + " دينار " + bare(raw.slice(w.index + w[0].length)) } : null; }
    var hit = RES[k - 1], n = m[hit[1]], lead = k > 2 && /^[^\d\u0600-\u06FF]/.test(m[0]) ? 1 : 0, rest = norm.slice(0, m.index) + " " + norm.slice(m.index + m[0].length), got = TENS[n] ? { ok: true, value: TENS[n] } : X.parse(n);
    var prev = norm.slice(0, m.index + lead);
    var v = got.ok ? got.value * (hit[2] && m[hit[2]] ? 1000 : 1) : null, mixed = new RegExp(NUM + "\\s*(الف|الاف|تلاف|لاف|مليون|ملايين|دينار|د\\.ع|\\$|دولار)").test(rest) || /(^|\s)(نص|ربع|نصف)?\s*(مليون|مليونين)(\s|$)/.test(rest) || (k > 3 && /[\u0600-\u06FF]\s+و$|(الف|ميه|مئه|مايه)\s*و?\s*$/.test(prev)) || (k === 1 && /(الف|ميه|مئه)\s*و\s*$/.test(prev));
    var cut = function (s) { return mixed ? bare(s) : s; };
    return { usd: mixed || !(v > 0) || v > X.TOP ? null : v, msg: mixed ? X.MSG.mixed : got.ok ? v > X.TOP ? X.MSG.big : "" : got.msg, text: cut(raw.slice(0, m.index)) + " " + MARK + " دينار " + cut(raw.slice(m.index + m[0].length)) };
  };
  /* the quick sheet's reader: same answer as DafterParse.parseEntry, with p.usd instead of an amount */
  X.parseEntry = function (text, today) {
    var u = X.find(text), p = parser().parseEntry(u ? u.text : text, today); if (!u) return p;
    p.raw = text; p.usd = u.usd; p.usdMsg = u.msg; p.isUsd = true; p.amount = undefined; p.alternatives = undefined; p.reasons = (p.reasons || []).filter(function (r) { return r !== "amount_unit_ambiguous"; }); return p;
  };
  /* wraps smart.classify: dollars never pass through as dinars. ctx.usdRate: today's fresh rate, or nothing */
  X.classify = function (base, text, ctx) {
    var u = X.find(text); if (!u) return base(text, ctx);
    var d = base(u.text, ctx), f = d.fields; if (f.amount !== MARK) return base(text, ctx);
    d.raw = text; d.usd = { usd: u.usd, rate: u.usd && X.goodRate(ctx.usdRate) ? ctx.usdRate : null }; d.summary = d.summary.replace(A.fmt(MARK) + " د.ع", u.usd ? X.iso(u.usd) : "دولار"); f.amount = d.usd.rate ? X.iqd(u.usd, d.usd.rate) : null;
    if (f.amount && (d.kind === "expense" || d.kind === "income")) { f.usd_amount = u.usd; f.usd_rate = d.usd.rate; } if (u.msg) d.warn.push(u.msg);
    if (!f.amount) { d.needs.push("usd"); d.ok = false; } return d;
  };

  root.DafterUsd = X; if (typeof module !== "undefined" && module.exports) { module.exports = X; return; }

  /* ---------- the field ---------- */
  var D = root.Dafter, el = D.el, ready = false; D.usd = X;
  /* saving dollars needs migration 0020. Before it the switch does not appear, and a sentence with dollars is still turned into dinars correctly */
  X.ready = function () { return ready || D.offlineMode ? Promise.resolve(ready) : D.db.all("expenses", { has: "usd_amount", gte: ["spent_on", "9999-01-01"] }).then(function () { return (ready = true); }).catch(function () { return false; }); };
  X.known = function () { ready = true; };      // without net: this account already used the two columns
  X.isReady = function () { return ready; };
  X.rate = function () { return D.fx.latest().then(function (r) { return r ? { rate: +r.per_100_usd, old: D.fx.stale(r), when: D.fx.whenRow(r) } : null; }); };
  X.tag = function (row) { var o = X.of(row); return o ? D.mtext(function (f) { return f === D.fmt ? X.fmt(o.usd) : "$"; }, "bdi", { class: "usd-t", dir: "ltr" }) : null; };
  X.cell = function (row, v, cls, opts) { var n = D.mnum(v, cls, opts), t = X.tag(row); return t ? el("span", { class: "usd-c" }, [n, t]) : n; };

  /* inp: an input already made by D.amount.field. Returns the element to place instead of it.
     inp.num()/inp.bad() keep working and always speak dinars; inp.usdRow(old) gives the two columns to save.
     opts: row (being edited), date() of the entry, unit (an existing «د.ع» label to replace), wait (shown even before 0020) */
  X.attach = function (inp, opts) {
    opts = opts || {}; var num0 = inp.num, bad0 = inp.bad, cur = "iqd", touched = false, keep = {}, same = {}, info = null, asked = false, canSave = false;
    var rate = A.field(el("input", { type: "text", inputmode: "numeric", autocomplete: "off", class: "num usd-r", "aria-label": "سعر 100 دولار بالدينار" })), eq = el("bdi", { dir: "ltr", class: "num" }), note = el("span", { class: "usd-n" }), use = el("button", { type: "button", class: "chip", hidden: true });
    var line = el("div", { class: "usd-l", hidden: true }, [el("p", { class: "usd-eq", role: "status" }, [document.createTextNode("= "), eq, document.createTextNode(" د.ع")]), el("label", { class: "usd-rl" }, [el("span", { text: "سعر \u2066100$\u2069" }), rate]), note, use]);
    var sw = el("div", { class: "usd-sw", role: "radiogroup", "aria-label": "العملة", hidden: true }, [["iqd", "د.ع", "دينار"], ["usd", "$", "دولار"]].map(function (x) { return el("button", { type: "button", role: "radio", "data-cur": x[0], "aria-label": x[2], text: x[1], onclick: function () { if (cur !== x[0]) { flip(x[0]); inp.focus(); } } }); }));
    var top = opts.unit ? null : el("div", { class: "usd-top" }, [inp, sw]), box = el("div", { class: "usd-f" }, [top || sw, line]);
    function value() { return X.parse(inp.value); }
    function dinars() { var v = value(), r = rate.num(); if (!v.ok || !X.goodRate(r)) return NaN; var n = X.iqd(v.value, r); return n > 0 && n <= A.MAX ? n : NaN; }
    function paint() {
      [].forEach.call(sw.children, function (b) { var on = b.dataset.cur === cur; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
      line.hidden = cur !== "usd"; if (opts.unit) { opts.unit.textContent = cur === "usd" ? "$" : "د.ع"; } inp.setAttribute("inputmode", cur === "usd" ? "decimal" : "numeric"); if (cur !== "usd") return;
      var n = dinars(); eq.textContent = n ? A.fmt(n) : "—";
      var day = opts.date && opts.date(), past = day && day < D.now().ymd && !opts.row, r = rate.num(), known = info && !info.old && r === info.rate;
      note.textContent = !r ? (info ? "آخر سعر معروف قديم (" + info.when + "). اكتب سعر اليوم." : asked ? "ماكو سعر محفوظ. اكتب السعر اللي صرّفت بيه." : "") : !X.goodRate(r) ? X.MSG.rate : opts.row && r === opts.row.usd_rate ? "السعر المحفوظ ويا العملية." : known ? "سعر بغداد · " + info.when + (past ? ". التاريخ قديم، عدّل السعر إذا چان غيره." : "") : "سعر كتبته إنت.";
      use.hidden = !(info && info.old && r !== info.rate); if (!use.hidden) use.textContent = "استعمل " + A.fmt(info.rate);
    }
    function ask() { if (asked) return; X.rate().then(function (r) { asked = true; info = r; if (r && !r.old && !rate.value) rate.value = A.fmt(r.rate); paint(); if (opts.change) opts.change(); }); }
    function flip(to) {
      var n = cur === "usd" ? dinars() : 0, was = inp.value, back = same[to] === was ? keep[to] : undefined; keep[cur] = was;
      if (to === "iqd") inp.value = back !== undefined ? back : n ? A.fmt(n) : ""; else inp.value = back !== undefined ? back : touched ? was : "";
      same = {}; same[cur] = inp.value; cur = to; inp.removeAttribute("aria-invalid"); if (to === "usd") ask(); paint(); if (opts.change) opts.change();
    }
    inp.addEventListener("input", function () { touched = true; paint(); if (opts.change) opts.change(); }); rate.addEventListener("input", function () { paint(); if (opts.change) opts.change(); }); use.addEventListener("click", function () { rate.value = A.fmt(info.rate); paint(); if (opts.change) opts.change(); });
    inp.num = function () { if (cur === "iqd") return num0(); return String(inp.value).trim() ? dinars() : 0; };
    inp.bad = function () { if (cur === "iqd") return bad0(); if (!String(inp.value).trim()) return ""; var v = value(); if (!v.ok) return v.msg; if (!X.goodRate(rate.num())) return X.MSG.rate; return dinars() ? "" : X.MSG.big; };
    inp.isUsd = function () { return cur === "usd"; };
    inp.setIqd = function (v) { cur = "iqd"; keep = {}; same = {}; touched = false; inp.value = v ? A.fmt(v) : ""; paint(); };
    inp.setUsd = function (v, r) { cur = "usd"; keep = {}; same = {}; touched = true; inp.value = v ? X.fmt(v).slice(0, -1) : ""; if (r) rate.value = A.fmt(r); ask(); paint(); };
    inp.usdRow = function (old) { if (cur === "usd" && canSave) return { usd_amount: value().value, usd_rate: rate.num() }; return old && old.usd_amount != null ? { usd_amount: null, usd_rate: null } : {}; };
    inp.usdPaint = paint; inp.usdRate = function () { return rate.num(); };
    X.ready().then(function (y) { canSave = y; sw.hidden = !y; }); var was = opts.row && X.of(opts.row); if (was) inp.setUsd(was.usd, was.rate); else paint(); return box;
  };
})(typeof window !== "undefined" ? window : global);
