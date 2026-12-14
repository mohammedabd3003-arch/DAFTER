/* DAFTER amount reader (R01): one rule for every money field and every typed sentence.
   Pure and offline; works in the browser and in Node tests.
   - ٢٥٠٠٠ / ۲۵۰۰۰ / 25000 / 25,000 / 25٬000 all read as 25000.
   - IQD has no fractions: "12.50" is refused with a clear message, never turned into 1250.
   - "25.000" is ambiguous (25 or 25,000?) so it is refused, never guessed.
   - "2 مليون و200 الف" = 2,200,000 (the leading multiplier is kept). */
(function (root) {
  "use strict";
  var A = {}, MAX = 10000000000; // 10 مليار دينار: above this is almost always extra zeros
  A.MAX = MAX;

  var DIG = {};
  for (var i = 0; i < 10; i++) { DIG[String.fromCharCode(0x0660 + i)] = String(i); DIG[String.fromCharCode(0x06f0 + i)] = String(i); }
  /* Arabic-Indic and Persian digits -> Latin; Arabic thousands sign / comma -> ","; Arabic decimal sign -> "." */
  A.digits = function (s) {
    return String(s == null ? "" : s)
      .replace(/[٠-٩۰-۹]/g, function (c) { return DIG[c]; })
      .replace(/[٬،]/g, ",").replace(/٫/g, ".");
  };
  A.fmt = function (n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); };

  var MSG = {
    empty: "اكتب المبلغ.",
    zero: "المبلغ لازم يكون أكبر من صفر.",
    fraction: "الدينار ما بيه كسور. اكتب المبلغ بدون فارزة عشرية، مثل 12500.",
    dot3: "النقطة بالمبلغ مو واضحة: تقصد آلاف لو كسور؟ اكتبه بدون نقطة، مثل 25000.",
    format: "شكل المبلغ مو واضح. اكتبه أرقام بس، مثل 25000.",
    too_big: "المبلغ كبير كلش. تأكد من عدد الأصفار."
  };
  A.MSG = MSG;
  function res(ok, value, reason) { return { ok: ok, value: ok ? value : null, reason: reason || null, msg: ok ? "" : MSG[reason] }; }
  function check(n) {
    if (!isFinite(n) || n <= 0) return res(false, null, "zero");
    if (n > MAX) return res(false, null, "too_big");
    if (Math.round(n) !== n) return res(false, null, "fraction");
    return res(true, n);
  }

  /* ---- compound phrases in a sentence (input already normalised by DafterParse.normalize) ---- */
  var LEAD = { "واحد": 1, "اثنين": 2, "ثلاث": 3, "ثلاثه": 3, "اربع": 4, "اربعه": 4, "خمس": 5, "خمسه": 5, "ست": 6, "سته": 6, "سبع": 7, "سبعه": 7, "ثمان": 8, "ثمانيه": 8, "تسع": 9, "تسعه": 9, "عشر": 10, "عشره": 10 };
  var HUND = { "مئه": 100, "ميه": 100, "مايه": 100, "مائه": 100, "مية": 100, "ميتين": 200, "متين": 200, "مئتين": 200, "مايتين": 200 };
  var LEADW = Object.keys(LEAD).join("|"), HUNDW = Object.keys(HUND).join("|");
  var COMPOUND = new RegExp("(?:(\\d+(?:\\.\\d+)?|" + LEADW + ")\\s*)?(مليونين|ملايين|مليون)\\s*و\\s*(\\d[\\d,]*|" + HUNDW + "|نص|نصف|ربع)\\s*(الف|الاف)?");
  /* Returns the corrected amount, or the base parser's amount when there is nothing to correct. */
  A.compound = function (norm, amount) {
    var s = A.digits(norm), m = COMPOUND.exec(s);
    if (m) {
      var lead = m[2] === "مليونين" ? 2 : m[1] ? (LEAD[m[1]] || +m[1]) : 1, add;
      var t = m[3];
      if (t === "نص" || t === "نصف") add = 500000;
      else if (t === "ربع") add = 250000;
      else if (HUND[t]) add = HUND[t] * 1000;
      else { var k = +t.replace(/,/g, ""); add = (m[4] || k < 1000) ? k * 1000 : k; }
      return Math.round(lead * 1000000 + add);
    }
    if (/(^|[^؀-ۿ])مليونين($|[^؀-ۿ])/.test(s)) return 2000000;
    if (!amount && /(^|[^؀-ۿ])الفين($|[^؀-ۿ])/.test(s)) return 2000;
    return amount;
  };

  /* ---- a money field ---- */
  A.parse = function (str) {
    var s = A.digits(str).trim().replace(/\s*(د\.?\s?ع|دينار|iqd)\s*$/i, "");
    if (!s) return res(false, null, "empty");
    if (/[؀-ۿ]/.test(s)) {           // words typed in the field: "25 الف", "2 مليون و200 الف"
      var P = root.DafterParse; if (!P) return res(false, null, "format");
      var norm = P.normalize(s), hit = P.findAmount(norm);
      return hit ? check(A.compound(norm, hit.amount)) : res(false, null, "format");
    }
    s = s.replace(/[\s ‎‏]/g, "");
    if (/^\d+$/.test(s)) return check(+s);
    if (/^\d{1,3}(,\d{3})+$/.test(s)) return check(+s.replace(/,/g, ""));
    var m = /^(\d{1,3}(?:,\d{3})+|\d+)\.(\d+)$/.exec(s);
    if (m) {
      var whole = +m[1].replace(/,/g, "");
      if (m[2].length === 3 && m[1].indexOf(",") < 0) return res(false, null, "dot3");   // 25.000 / 25.500
      if (/^0+$/.test(m[2])) return check(whole);                                      // 12.0 / 1,250.00
      return res(false, null, "fraction");                                             // 12.50
    }
    return res(false, null, "format");
  };

  /* Live formatting while typing. Never deletes a dot or a letter: what you typed is what gets checked. */
  A.attach = function (inp) {
    inp.addEventListener("input", function () {
      var raw = inp.value, s = A.digits(raw), plain = s.replace(/[,\s]/g, "");
      if (/^\d+$/.test(plain) && plain.length <= 15) s = A.fmt(+plain);
      if (s !== raw) inp.value = s;
      inp.removeAttribute("aria-invalid");
    });
    return inp;
  };
  /* Make an <input> a money field: live formatting plus
     inp.num()  -> the value; 0 when empty; NaN when what was typed can't be read safely
     inp.bad()  -> "" when fine or empty, otherwise the reason to show the user */
  A.field = function (inp) {
    A.attach(inp);
    inp.num = function () { var v = String(inp.value || "").trim(); if (!v) return 0; var r = A.parse(v); return r.ok ? r.value : NaN; };
    inp.bad = function () { var v = String(inp.value || "").trim(); if (!v) return ""; var r = A.parse(v); return r.ok ? "" : r.msg; };
    return inp;
  };
  /* Read a field. Valid -> number. Invalid -> null, with the reason shown in `host` (if given).
     opts.optional: an empty field reads as 0 with no message. */
  A.val = function (inp, host, opts) {
    var v = inp ? inp.value : "";
    if (opts && opts.optional && !String(v || "").trim()) return 0;
    var r = A.parse(v);
    if (r.ok) return r.value;
    try { inp.setAttribute("aria-invalid", "true"); } catch (e) {}
    var D = root.Dafter;
    if (D) { if (host && D.msg) D.msg(host, r.msg, true); else if (D.toast) D.toast(r.msg, true); }
    return null;
  };

  root.DafterAmount = A;
  if (root.Dafter) root.Dafter.amount = A;
  if (typeof module !== "undefined" && module.exports) module.exports = A;
})(typeof window !== "undefined" ? window : global);
