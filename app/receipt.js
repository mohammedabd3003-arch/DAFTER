/* DAFTER SCAN: receipt text parser, validator, duplicate detector and image maths. Pure functions, no DOM, no network, no AI.
   Input is OCR text (any engine). Output is a DRAFT: nothing here saves anything. Works in the browser (Dafter.receipt) and in Node tests. */
(function (root) {
  "use strict";
  var R = {};

  /* ---------- text normalisation ---------- */
  R.digits = function (s) {
    return String(s || "").replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }).replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); }).replace(/٫/g, ".").replace(/[٬،]/g, ",");
  };
  var MAP = { "أ": "ا", "إ": "ا", "آ": "ا", "ة": "ه", "ى": "ي", "ؤ": "و", "ئ": "ي", "چ": "ج", "گ": "ك", "ک": "ك", "ی": "ي", "ڤ": "ف", "پ": "ب" };
  R.norm = function (s) { var o = ""; s = R.digits(s).toLowerCase(); for (var i = 0; i < s.length; i++) o += MAP[s[i]] || s[i]; return o.replace(/[ً-ْـ]/g, ""); };
  function has(s, list) { for (var i = 0; i < list.length; i++) if (s.indexOf(list[i]) >= 0) return true; return false; }

  /* "25,000" "25.000" "1,250.50" "12,50" "٢٥٬٠٠٠" -> number. Returns null if not a clean amount. */
  R.toAmount = function (tok) {
    var s = R.digits(tok).replace(/\s/g, ""); if (!/^\d[\d.,]*$/.test(s)) return null;
    var lc = s.lastIndexOf(","), ld = s.lastIndexOf("."), sep = Math.max(lc, ld);
    if (sep < 0) return +s;
    var after = s.length - sep - 1, hasBoth = lc >= 0 && ld >= 0, count = (s.match(/[.,]/g) || []).length;
    if (hasBoth) return +(s.slice(0, sep).replace(/[.,]/g, "") + "." + s.slice(sep + 1));
    if (count > 1 || after === 3) return +s.replace(/[.,]/g, "");                 // thousands separators only
    return +(s.slice(0, sep) + "." + s.slice(sep + 1));                            // decimal
  };

  /* numeric tokens of one line. OCR often confuses O/o->0, I/l/|->1, S->5 inside numbers; we repair those and report it. */
  R.numbers = function (line) {
    var s = R.digits(line).replace(/\d+(?:[.,]\d+)?\s*%/g, " "), out = [], re = /[\dOoIl|S][\dOoIl|S.,]{1,}|\d/g, m;
    while ((m = re.exec(s))) {
      var t = m[0], real = (t.match(/\d/g) || []).length;
      if (!real || (real / t.length < 0.6 && !/[.,]/.test(t))) continue;
      var fixed = t.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1").replace(/S/g, "5"), v = R.toAmount(fixed.replace(/[.,]+$/, ""));
      if (v !== null && isFinite(v)) out.push({ value: v, raw: t, repaired: fixed !== t, index: m.index });
    }
    return out;
  };

  /* ---------- keyword tables (normalised, no tashkeel) ---------- */
  var KW = {
    total: ["الاجمالي", "اجمالي", "المجموع الكلي", "المجموع النهائي", "الصافي", "صافي", "المبلغ المطلوب", "المبلغ المستحق", "المبلغ الكلي", "المطلوب دفعه", "grand total", "total due", "amount due", "net total", "balance due", "total amount", "to pay", "total"],
    sub: ["المجموع الفرعي", "الاجمالي الفرعي", "subtotal", "sub total", "sub-total"],
    sum: ["المجموع"],
    discount: ["خصم", "تخفيض", "discount", "savings", "promo"],
    tax: ["ضريبه", "ضريبة", "رسوم خدمه", "رسم خدمه", "tax", "vat", "service charge", "service fee"],
    paid: ["نقدي", "نقد", "المدفوع", "المستلم", "الباقي", "المتبقي", "الراجع", "cash", "paid", "tendered", "change", "card", "visa", "رصيد سابق"],
    meta: ["فاتوره", "invoice", "receipt", "رقم", "هاتف", "تلفون", "tel", "phone", "عنوان", "address", "www", "http", "شكرا", "thank", "كاشير", "cashier", "تاريخ", "date", "time", "الوقت"]
  };
  function lineKind(n) {                                   // n = normalised line
    if (has(n, KW.paid) && !has(n, ["الاجمالي", "total"])) return "paid";
    if (has(n, KW.sub)) return "sub";
    if (has(n, KW.discount)) return "discount";
    if (has(n, KW.tax)) return "tax";
    if (has(n, KW.total)) return /(^|[^a-z])total/.test(n) && /sub/.test(n) ? "sub" : "total";
    if (has(n, KW.sum)) return "sum";
    return "";
  }

  /* ---------- dates / time / serial / currency / store ---------- */
  var MONTHS = { "كانون الثاني": 1, "يناير": 1, "jan": 1, "شباط": 2, "فبراير": 2, "feb": 2, "اذار": 3, "مارس": 3, "mar": 3, "نيسان": 4, "ابريل": 4, "apr": 4, "ايار": 5, "مايو": 5, "may": 5, "حزيران": 6, "يونيو": 6, "jun": 6, "تموز": 7, "يوليو": 7, "jul": 7, "اب": 8, "اغسطس": 8, "aug": 8, "ايلول": 9, "سبتمبر": 9, "sep": 9, "تشرين الاول": 10, "اكتوبر": 10, "oct": 10, "تشرين الثاني": 11, "نوفمبر": 11, "nov": 11, "كانون الاول": 12, "ديسمبر": 12, "dec": 12 };
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function validYMD(y, m, d) { if (m < 1 || m > 12 || d < 1 || d > 31) return false; var dt = new Date(Date.UTC(y, m - 1, d)); return dt.getUTCMonth() === m - 1; }
  R.findDate = function (text, today) {
    var s = R.norm(text), hits = [], m;
    var re1 = /(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/g; while ((m = re1.exec(s))) if (validYMD(+m[1], +m[2], +m[3])) hits.push({ y: +m[1], m: +m[2], d: +m[3], fmt: "ymd" });
    var re2 = /(?<![\d])(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})(?![\d])/g;
    while ((m = re2.exec(s))) { var a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000; var d = a, mo = b, amb = false; if (b > 12 && a <= 12) { d = b; mo = a; } else if (a <= 12 && b <= 12 && a !== b) amb = true; if (validYMD(y, mo, d)) hits.push({ y: y, m: mo, d: d, fmt: "dmy", ambiguous: amb }); }
    Object.keys(MONTHS).sort(function (x, y2) { return y2.length - x.length; }).forEach(function (name) { var r = new RegExp("(\\d{1,2})\\s*" + name + "\\s*,?\\s*(\\d{4})", "g"), mm; while ((mm = r.exec(s))) if (validYMD(+mm[2], MONTHS[name], +mm[1])) hits.push({ y: +mm[2], m: MONTHS[name], d: +mm[1], fmt: "name" }); });
    if (!hits.length) return null;
    var h = hits[0], iso = h.y + "-" + pad(h.m) + "-" + pad(h.d), warn = [];
    if (today) { var lim = new Date(today + "T12:00:00Z").getTime(); var t = new Date(iso + "T12:00:00Z").getTime(); if (t > lim + 864e5) warn.push("future"); if (t < lim - 5 * 366 * 864e5) warn.push("old"); }
    return { date: iso, ambiguous: !!h.ambiguous, warn: warn };
  };
  R.findTime = function (text) {
    var s = R.norm(text), m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|ص|م)?/.exec(s); if (!m) return null;
    var h = +m[1], mi = +m[2], ap = m[3]; if (mi > 59 || h > 23) return null; if ((ap === "pm" || ap === "م") && h < 12) h += 12; if ((ap === "am" || ap === "ص") && h === 12) h = 0; return pad(h) + ":" + pad(mi);
  };
  R.findSerial = function (text) {
    var s = R.digits(text), m = /(?:رقم\s*(?:ال)?(?:فاتور[هة]|وصل|ايصال|قائمه|الطلب)|(?:فاتور[هة]|وصل|ايصال)\s*(?:رقم|no\.?|#)|invoice\s*(?:no\.?|number|#)?|inv\.?\s*(?:no\.?|#)?|receipt\s*(?:no\.?|#)?|bill\s*(?:no\.?|#)?|order\s*(?:no\.?|#)?)\s*[:#\-]?\s*([A-Za-z]{0,4}[-\/]?\d[\w\-\/]{1,18})/i.exec(s);
    return m ? m[1] : null;
  };
  R.findCurrency = function (text) {
    var s = R.norm(text); if (/\$|usd|دولار/.test(s)) return "USD"; if (/د\.?\s?ع|دينار|iqd|\bid\b/.test(s)) return "IQD"; return null;
  };
  var CATS = [
    ["العلاج والأدوية", ["صيدليه", "pharmacy", "دواء", "ادويه", "مستشفى", "عياده", "مختبر", "clinic", "hospital"], "صيدلية / عيادة"],
    ["البنزين", ["محطه وقود", "محطه", "وقود", "بنزين", "fuel", "petrol", "gas station", "كازيه"], "محطة وقود"],
    ["الشاي والقهوة", ["كوفي", "coffee", "كافيه", "cafe", "قهوه", "شاي"], "كافيه"],
    ["المطاعم", ["مطعم", "restaurant", "شاورما", "برجر", "burger", "pizza", "بيتزا", "مشويات", "kitchen", "grill", "وجبه", "meal"], "مطعم"],
    ["المواد الغذائية", ["سوبر ماركت", "سوبرماركت", "supermarket", "ماركت", "market", "mart", "بقاله", "grocery", "مواد غذائيه", "مخبز", "bakery", "خضار", "لحوم"], "مواد غذائية"],
    ["الملابس", ["ملابس", "clothing", "fashion", "shoes", "احذيه", "garments", "boutique"], "ملابس"],
    ["الدراسة والجامعة", ["مكتبه", "قرطاسيه", "جامعه", "bookstore", "stationery", "كتب"], "دراسة"],
    ["التسوق", ["مول", "mall", "shopping", "متجر", "store", "shop", "معرض", "electronics", "الكترونيات"], "تسوق"]
  ];
  R.suggestCategory = function (text) { var s = R.norm(text); for (var i = 0; i < CATS.length; i++) if (has(s, CATS[i][1])) return { category: CATS[i][0], activity: CATS[i][2] }; return null; };

  function looksLikeStore(line) {
    var n = R.norm(line).trim(); if (n.length < 3 || n.length > 42) return false; if (!/[a-z؀-ۿ]{3,}/.test(n)) return false;
    if (has(n, KW.meta) || lineKind(n)) return false; if (R.numbers(line).filter(function (x) { return x.value > 99; }).length) return false; return true;
  }

  /* ---------- the parser ---------- */
  R.parse = function (text, opts) {
    opts = opts || {}; var raw = String(text || ""), lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var out = { kind: "receipt", store: "", date: null, time: null, serial: null, currency: null, subtotal: null, discount: null, tax: null, total: null, totalSource: "", items: [], category: null, activity: null, conf: { total: "none", date: "none", store: "none", category: "none" }, warnings: [], checks: {}, repaired: false };
    var nums = []; lines.forEach(function (l, i) { R.numbers(l).forEach(function (n) { nums.push({ line: i, n: n }); }); });
    if (nums.length < 2) { out.kind = "not_receipt"; out.warnings.push("not_receipt"); return out; }

    var cand = { total: [], sub: [], sum: [], discount: [], tax: [] };
    lines.forEach(function (l, i) {
      var k = lineKind(R.norm(l)); if (!k || k === "paid") return; var ns = R.numbers(l); if (!ns.length) { var nx = R.numbers(lines[i + 1] || ""); if (nx.length && !lineKind(R.norm(lines[i + 1]))) ns = nx; }   // value on next line
      if (!ns.length) return; var pick = ns.reduce(function (a, b) { return b.value >= a.value ? b : a; }); if (pick.repaired) out.repaired = true;
      cand[k].push({ value: pick.value, line: i });
    });
    var sub = cand.sub.length ? cand.sub[cand.sub.length - 1].value : null, disc = cand.discount.length ? cand.discount[cand.discount.length - 1].value : null, tax = cand.tax.length ? cand.tax[cand.tax.length - 1].value : null;
    if (sub === null && cand.sum.length && cand.total.length) sub = cand.sum[0].value;                // "المجموع" before an explicit total = subtotal
    var totals = cand.total.slice(); if (!totals.length && cand.sum.length && sub === null) totals = cand.sum.slice();
    var expected = sub !== null ? sub - (disc || 0) + (tax || 0) : null, tol = function (v) { return Math.max(1, v * 0.005); };
    out.subtotal = sub; out.discount = disc; out.tax = tax;
    if (totals.length) {
      var chosen = totals[totals.length - 1];                                                         // grand total sits last
      if (expected !== null) { var match = totals.filter(function (t) { return Math.abs(t.value - expected) <= tol(expected); })[0]; if (match) chosen = match; }
      out.total = chosen.value; out.totalSource = "keyword"; out.conf.total = "high";
    } else if (expected !== null) { out.total = expected; out.totalSource = "computed"; out.conf.total = "medium"; out.warnings.push("total_computed"); }
    else { var mx = nums.reduce(function (a, b) { return b.n.value > a.n.value ? b : a; }); out.total = mx.n.value; out.totalSource = "largest"; out.conf.total = "low"; out.warnings.push("total_guess"); }
    if (expected !== null && totals.length) { out.checks.totalMatches = Math.abs(out.total - expected) <= tol(expected); if (!out.checks.totalMatches) { out.warnings.push("total_mismatch"); out.conf.total = "low"; } }
    if (out.repaired && out.conf.total === "high") { out.conf.total = "medium"; out.warnings.push("digits_repaired"); }
    if (out.total <= 0) { out.warnings.push("total_zero"); out.conf.total = "low"; }

    /* items: name + optional qty/unit + line total. Skip keyword lines, dates, serials. */
    lines.forEach(function (l, i) {
      var n = R.norm(l); if (lineKind(n) || has(n, KW.meta) || has(n, KW.paid)) return; if (/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/.test(n) || /\d{1,2}:\d{2}/.test(n)) return;
      var ns = R.numbers(l); if (!ns.length) return; var name = l.replace(/[\dOoIl|S][\dOoIl|S.,]*/g, function (t) { return (t.match(/\d/g) || []).length / t.length >= 0.6 ? " " : t; }).replace(/[xX×*@]/g, " ").replace(/\s+/g, " ").trim();
      if (!/[A-Za-z؀-ۿ]{2,}/.test(name)) return;
      var price = ns[ns.length - 1].value, qty = 1, unit = null;
      if (ns.length >= 3) { var q = ns[ns.length - 3].value, u = ns[ns.length - 2].value; if (q > 0 && q < 100 && Math.abs(q * u - price) <= Math.max(1, price * 0.01)) { qty = q; unit = u; } }
      else if (ns.length === 2 && ns[0].value > 0 && ns[0].value < 100 && ns[0].value % 1 === 0 && price >= ns[0].value) { var q2 = ns[0].value; if (/[xX×]/.test(l) || ns[1].value > 99) { qty = q2; unit = price / q2; price = ns[1].value; if (Math.abs(unit * qty - price) > Math.max(1, price * 0.01)) { unit = null; } } }
      out.items.push({ name: name, qty: qty, unit: unit, price: price });
    });
    var base = sub !== null ? sub : out.total, isum = out.items.reduce(function (s, it) { return s + Math.round(it.price * 100); }, 0) / 100;
    if (out.items.length) { out.checks.itemsSum = isum; out.checks.itemsMatch = Math.abs(isum - base) <= Math.max(1, base * 0.01); if (!out.checks.itemsMatch) out.warnings.push("items_partial"); }

    var d = R.findDate(raw, opts.today); if (d) { out.date = d.date; out.conf.date = d.ambiguous ? "medium" : "high"; if (d.ambiguous) out.warnings.push("date_ambiguous"); d.warn.forEach(function (w) { out.warnings.push("date_" + w); out.conf.date = "low"; }); } else out.warnings.push("date_missing");
    out.time = R.findTime(raw); out.serial = R.findSerial(raw); out.currency = R.findCurrency(raw) || "IQD"; if (out.currency !== "IQD") out.warnings.push("currency_" + out.currency);
    for (var i = 0; i < Math.min(6, lines.length); i++) if (looksLikeStore(lines[i])) { out.store = lines[i].replace(/[*#=_\-]{2,}/g, "").trim(); out.conf.store = i < 3 ? "medium" : "low"; break; }
    var sc = R.suggestCategory(out.store + " " + out.items.map(function (x) { return x.name; }).join(" ") + " " + raw.slice(0, 300)); if (sc) { out.category = sc.category; out.activity = sc.activity; out.conf.category = out.store && R.suggestCategory(out.store) ? "medium" : "low"; }
    return out;
  };

  /* ---------- duplicates ---------- */
  R.fingerprint = function (r) { return [R.norm(r.store || "").replace(/\s+/g, " ").trim(), r.date || "", r.total || "", (r.serial || "").toLowerCase()].join("|"); };
  function sameStore(a, b) { a = R.norm(a || "").trim(); b = R.norm(b || "").trim(); return !a || !b || a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0; }
  R.aHash = function (gray, w, h) {                                   // 8x8 average hash of a grayscale array -> 16 hex chars
    var cells = [], sum = 0, bw = w / 8, bh = h / 8;
    for (var cy = 0; cy < 8; cy++) for (var cx = 0; cx < 8; cx++) { var s = 0, c = 0; for (var y = Math.floor(cy * bh); y < Math.floor((cy + 1) * bh); y++) for (var x = Math.floor(cx * bw); x < Math.floor((cx + 1) * bw); x++) { s += gray[y * w + x]; c++; } var v = c ? s / c : 0; cells.push(v); sum += v; }
    var mean = sum / 64, bits = cells.map(function (v) { return v >= mean ? 1 : 0; }), hex = ""; for (var i = 0; i < 64; i += 4) hex += (bits[i] * 8 + bits[i + 1] * 4 + bits[i + 2] * 2 + bits[i + 3]).toString(16); return hex;
  };
  R.hamming = function (a, b) { var d = 0; for (var i = 0; i < Math.min(a.length, b.length); i++) { var x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } } return d; };
  /* rec: draft {store,date,total,serial,imageHash,fileHash}; existing: expenses rows {id, amount, spent_on, receipt_hash, receipt_fp, receipt_meta:{store,serial,fileHash}} */
  R.checkDuplicate = function (rec, existing) {
    var res = { level: "none", match: null, reason: "" };
    function up(level, m, why) { var rank = { none: 0, possible: 1, likely: 2, exact: 3 }; if (rank[level] > rank[res.level]) res = { level: level, match: m, reason: why }; }
    (existing || []).forEach(function (e) {
      var meta = e.receipt_meta || {};
      if (rec.fileHash && meta.fileHash && rec.fileHash === meta.fileHash) up("exact", e, "same_file");
      if (rec.imageHash && e.receipt_hash && R.hamming(rec.imageHash, e.receipt_hash) <= 4) up("exact", e, "same_image");
      if (rec.serial && meta.serial && rec.serial.toLowerCase() === String(meta.serial).toLowerCase() && sameStore(rec.store, meta.store)) up("exact", e, "same_serial");
      if (rec.date && rec.total && e.spent_on === rec.date && Math.abs(+e.amount - rec.total) < 0.5) up(sameStore(rec.store, meta.store || e.description) && (rec.store || meta.store) ? "likely" : "possible", e, "same_date_amount");
    });
    return res;
  };

  /* ---------- image maths (grayscale arrays) ---------- */
  R.autoLevels = function (gray) {                                    // stretch 2nd..98th percentile to 0..255
    var hist = new Array(256).fill(0), n = gray.length; for (var i = 0; i < n; i++) hist[gray[i]]++;
    var lo = 0, hi = 255, acc = 0; for (var a = 0; a < 256; a++) { acc += hist[a]; if (acc >= n * 0.02) { lo = a; break; } } acc = 0; for (var b = 255; b >= 0; b--) { acc += hist[b]; if (acc >= n * 0.02) { hi = b; break; } }
    if (hi - lo < 20) return gray; var out = new Uint8ClampedArray(n), k = 255 / (hi - lo); for (var j = 0; j < n; j++) out[j] = Math.max(0, Math.min(255, (gray[j] - lo) * k)); return out;
  };
  R.mean = function (gray) { var s = 0; for (var i = 0; i < gray.length; i++) s += gray[i]; return s / gray.length; };
  R.contrast = function (gray) { var m = R.mean(gray), s = 0; for (var i = 0; i < gray.length; i++) s += (gray[i] - m) * (gray[i] - m); return Math.sqrt(s / gray.length); };
  /* skew angle (degrees, positive = text runs downward to the right) by maximising row-projection sharpness over -10..10 */
  R.estimateSkew = function (gray, w, h) {
    var thr = R.mean(gray) * 0.85, pts = [], step = Math.max(1, Math.floor(Math.max(w, h) / 400));
    for (var y = 0; y < h; y += step) for (var x = 0; x < w; x += step) if (gray[y * w + x] < thr) pts.push(x, y);
    if (pts.length < 200) return 0; var best = 0, bestScore = -1, cy = h / 2, cx = w / 2;
    for (var a = -10; a <= 10; a += 0.5) {
      var rad = a * Math.PI / 180, sin = Math.sin(rad), cos = Math.cos(rad), rows = new Float32Array(h * 2 + 4);
      for (var i = 0; i < pts.length; i += 2) { var yy = Math.round((pts[i + 1] - cy) * cos - (pts[i] - cx) * sin + h); if (yy >= 0 && yy < rows.length) rows[yy]++; }
      var sc = 0; for (var r = 1; r < rows.length; r++) { var dd = rows[r] - rows[r - 1]; sc += dd * dd; }
      if (sc > bestScore + 1e-6) { bestScore = sc; best = a; }
    }
    return best;
  };
  R.mergePages = function (texts) { return texts.map(function (t) { return String(t || "").trim(); }).filter(Boolean).join("\n"); };

  if (typeof module !== "undefined" && module.exports) module.exports = R; else { root.Dafter = root.Dafter || {}; root.Dafter.receipt = R; }
})(typeof window !== "undefined" ? window : global);
