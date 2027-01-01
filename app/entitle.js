/* نرتّبها «حاسبة العلاوة والترفيع»: pure rules. No screen code here (see app/entitle-ui.js).
   Every number has a source (E.SOURCES). Every result is an estimate: the administrative order is what counts.
   A thank-you letter, a penalty or an unpaid leave changes a date only after the person confirms it. */
(function (root) {
  "use strict";
  var C = typeof module !== "undefined" && module.exports ? require("./career.js") : root.Dafter.career, E = {};
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  /* grade: [salary of step 1, yearly raise, years before promotion], thousands of dinars. Gazette 4389, decision 400 of 2015 */
  E.TABLE = { 1: [910, 20, null], 2: [723, 17, 5], 3: [600, 10, 5], 4: [509, 8, 5], 5: [429, 6, 5], 6: [362, 6, 4], 7: [296, 6, 4], 8: [260, 3, 4], 9: [210, 3, 4], 10: [170, 3, 4] };
  E.STEPS = 11;
  /* law 22 of 2008 as amended: articles 10 to 16, percent of the nominal salary */
  E.CERT = { "دكتوراه": 100, "ماجستير": 75, "دبلوم عالي": 55, "بكالوريوس": 45, "دبلوم": 35, "إعدادية": 25 };
  E.CRAFT = 15; E.DANGER = [20, 30]; E.CAP = 200; E.FAMILY = 50000; E.CHILD = 10000; E.CHILDREN = 4;
  E.POSTS = [["", "ما عندي منصب"], ["dep", "معاون مدير عام (30%)"], ["head", "مدير مدرسة أو معهد، مشرف، مدير تشكيل (25%)"], ["sec", "مدير قسم (20%)"], ["unit", "رئيس شعبة أو معاون مدير (15%)"]];
  E.POST = { dep: 30, head: 25, sec: 20, unit: 15 };
  E.PLACES = [["", "ما عندي"], ["60000", "منطقة نائية (60 ألف)"], ["50000", "قرية أو ريف (50 ألف)"], ["40000", "مركز ناحية (40 ألف)"], ["30000", "مركز قضاء (30 ألف)"], ["20000", "مركز محافظة بدون نقل مجاني (20 ألف)"]];
  /* discipline law 14 of 1991, article 8: months of delay */
  E.PENALTIES = [["look", "لفت نظر", 3], ["warn", "إنذار", 6], ["cut", "قطع راتب", 5], ["blame", "توبيخ", 12], ["less", "إنقاص راتب", 24]];
  E.SOURCES = [
    ["جدول الرواتب والعلاوة وسنوات الترفيع", "الوقائع العراقية 4389، قرار مجلس الوزراء 400 لسنة 2015", "https://moj.gov.iq/uploaded/4389.pdf"],
    ["المخصصات وشروط الترفيع", "قانون رواتب موظفي الدولة 22 لسنة 2008 المعدل بقانون 103 لسنة 2012", "https://www.iraqilaws.com/2024/05/22-2008.html"],
    ["حساب المدة والإجازات", "ضوابط وزارة المالية لتنفيذ القانون، 2008", "https://uodiyala.edu.iq/wp-content/uploads/2024/04/1672-%D8%B1%D9%88%D8%A7%D8%AA%D8%A8-%D9%85%D9%88%D8%B8%D9%81%D9%8A-%D8%A7%D9%84%D8%AF%D9%88%D9%84%D8%A9-%D9%88%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D8%B9-%D8%A7%D9%84%D8%B9%D8%A7%D9%85-%D8%B1%D9%82%D9%85-22-%D9%84%D8%B3%D9%86%D8%A9-2008.pdf"],
    ["كتب الشكر والعقوبات", "قانون انضباط موظفي الدولة 14 لسنة 1991، المواد 8 و9 و21", "https://uodiyala.edu.iq/wp-content/uploads/2024/04/4623-%D8%A7%D9%86%D8%B6%D8%A8%D8%A7%D8%B7-%D9%85%D9%88%D8%B8%D9%81%D9%8A-%D8%A7%D9%84%D8%AF%D9%88%D9%84%D8%A9-%D9%88%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D8%B9-%D8%A7%D9%84%D8%A7%D8%B4%D8%AA%D8%B1%D8%A7%D9%83%D9%8A-%D8%B1%D9%82%D9%85-14-%D9%84%D8%B3%D9%86%D8%A9-1991.pdf"],
    ["الشكر ينحسب للعلاوة والترفيع", "قرار تمييزي 427 لسنة 2012، وزارة العدل", "https://moj.gov.iq/view.343/"]
  ];

  function grade(v) { v = +v; return E.TABLE[v] ? v : null; }
  function step(v) { v = +v; return v >= 1 && v <= E.STEPS ? v : null; }
  E.salary = function (g, s) { g = grade(g); s = step(s); return g && s ? (E.TABLE[g][0] + E.TABLE[g][1] * (s - 1)) * 1000 : null; };
  /* what the calculation stands on: the typed salary unless the person chose the table */
  E.base = function (det) {
    var t = E.salary(det.grade, det.step), mine = +det.nominal || null, use = (det.calc || {}).use;
    return { table: t, mine: mine, differ: !!(t && mine && t !== mine), from: mine && (use !== "table" || !t) && mine !== t ? "mine" : t ? "table" : null, value: mine && (use !== "table" || !t) ? mine : t };
  };
  /* article 8: same as a step = the step after it, between two steps = the higher one */
  E.fit = function (g, sal) {
    g = grade(g); if (!g || !sal) return null; var i, v;
    for (i = 1; i <= E.STEPS; i++) { v = E.salary(g, i); if (sal < v) return { grade: g, step: i, value: v }; if (sal === v) return i < E.STEPS ? { grade: g, step: i + 1, value: E.salary(g, i + 1) } : null; }
    return null;
  };
  E.afterRaise = function (det) {
    var g = grade(det.grade), b = E.base(det).value; if (!g || !b) return null;
    var s = step(det.step), top = s === E.STEPS, add = E.TABLE[g][1] * 1000;
    return { grade: g, step: s && !top ? s + 1 : s, top: top, add: add, value: b + add };
  };
  E.afterPromotion = function (det, raises) {
    var g = grade(det.grade), b = E.base(det).value; if (!g || g === 1 || !b) return null;
    return E.fit(g - 1, b + E.TABLE[g][1] * 1000 * (raises || 0));
  };
  /* the career details once a raise or a promotion is really received */
  E.advance = function (det, kind) {
    var x = kind === "raise" ? E.afterRaise(det) : E.afterPromotion(det), p = {}; if (!x || (kind === "raise" && !x.step)) return null;
    p.grade = String(x.grade); p.step = String(x.step); if (det.nominal) p.nominal = x.value; return p;
  };

  E.allowances = function (det, sal) {
    var o = det.calc || {}, l = [], fixed = [], pc = function (k, t, p) { l.push({ k: k, t: t, p: p, v: Math.round(sal * p / 100) }); }; if (!sal) return null;
    if (E.CERT[det.cert]) pc("cert", "مخصصات الشهادة: " + det.cert, E.CERT[det.cert]); else if (o.craft) pc("craft", "مخصصات الحرفة", E.CRAFT);
    if (+o.danger >= E.DANGER[0] && +o.danger <= E.DANGER[1]) pc("danger", "مخصصات الخطورة", +o.danger);
    if (E.POST[o.post]) pc("post", "مخصصات المنصب", E.POST[o.post]);
    if (+o.geo) l.push({ k: "geo", t: "مخصصات الموقع الجغرافي", v: +o.geo });
    if (o.family) fixed.push({ k: "family", t: "مخصصات الزوجية", v: E.FAMILY });
    var n = Math.min(E.CHILDREN, Math.max(0, +o.kids || 0)); if (n) fixed.push({ k: "kids", t: "مخصصات الأطفال (" + n + ")", v: n * E.CHILD });
    var sum = l.reduce(function (a, x) { return a + x.v; }, 0), max = sal * E.CAP / 100, fx = fixed.reduce(function (a, x) { return a + x.v; }, 0);
    return { lines: l.concat(fixed), capped: sum > max, sum: Math.min(sum, max) + fx, total: sal + Math.min(sum, max) + fx };
  };

  E.addM = function (ymd, n) { var ym = C.shiftM(ymd.slice(0, 7), n), e = C.monthEnd(ym), d = ymd.slice(8, 10); return ym + "-" + (d > e.slice(8) ? e.slice(8) : d); };
  E.delay = function (p) { var k = E.PENALTIES.filter(function (x) { return x[0] === p.k; })[0]; return !k ? 0 : p.k === "cut" ? Math.max(5, Math.min(10, +p.days || 0)) : k[2]; };
  /* base date + the legal period, then only what the person confirmed. adj = { letters:[{on,m}], leaves:[{from,to,mode}], pens:[{k,days,on,raise,promotion}] } */
  E.due = function (kind, base, years, adj) {
    adj = adj || {}; var months = 0, days = 0, per = {}, used = { letters: 0, leaves: 0, pen: null }, ev = [];
    function at() { return C.addD(E.addM(base, years * 12 - months), days); }
    (adj.letters || []).forEach(function (x) { if (x.m) ev.push({ on: x.on, letter: x }); }); (adj.leaves || []).forEach(function (x) { if (x.mode === "none" || x.mode === "half") ev.push({ on: x.from, leave: x }); });
    ev.sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : 0; }).forEach(function (e) {
      if (e.letter) {
        if (e.on <= base || e.on > at()) return; var m = +e.letter.m, y = e.on.slice(0, 4);
        if (m === 1) { if ((per[y] || 0) >= 3) { used.over = true; return; } per[y] = (per[y] || 0) + 1; }      // one month each, three in a year
        months += m; used.letters++;
      } else {
        var from = e.on <= base ? C.addD(base, 1) : e.on, to = e.leave.to || e.on; if (to < from || from > at()) return;
        var n = C.diff(to, from) + 1; n = e.leave.mode === "half" ? Math.ceil(n / 2) : n; days += n; used.leaves++;
      }
    });
    var plain = at(), pen = (adj.pens || []).filter(function (p) { return p[kind] && p.on > base && p.on <= plain; }).sort(function (a, b) { return E.delay(b) - E.delay(a); })[0] || null;      // article 9: counted from the due date, the harshest one only
    used.pen = pen;
    return { date: pen ? E.addM(plain, E.delay(pen)) : plain, base: base, years: years, minus: months, plus: days, used: used };
  };
  function later(a, b) { return !a ? b : !b ? a : a > b ? a : b; }
  /* d = { det, raise: last raise, promotion: last promotion, adj }. need = what is missing */
  E.raise = function (d, today) {
    var b = later(d.raise, d.promotion), hired = !b; b = b || d.det.hired; if (!b) return { need: "last" };
    var x = E.due("raise", b, 1, d.adj); if (hired && x.date < today) return { need: "last" };
    x.from = hired ? "hired" : b === d.raise ? "raise" : "promotion"; return x;
  };
  E.promotion = function (d, today) {
    var g = grade(d.det.grade); if (!g) return { need: "grade" }; if (g === 1) return { need: "top" };
    var b = d.promotion || d.det.hired, hired = !d.promotion; if (!b) return { need: "last" };
    var x = E.due("promotion", b, E.TABLE[g][2], d.adj); if (hired && x.date < today) return { need: "last" };
    x.from = hired ? "hired" : "promotion"; return x;
  };
  /* raises expected before the promotion, so the estimate starts from the salary of that day */
  E.raisesBefore = function (r, p) { var n = 0, d = r && r.date; while (d && p && p.date && d < p.date && n < 12) { n++; d = E.addM(r.date, 12 * n); } return n; };
  E.pct = function (v) { v = String(v || "").replace(/[٠-٩]/g, function (c) { return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }).replace(/[%٪\s]/g, ""); if (!v) return ""; return /^\d{2}$/.test(v) && +v >= E.DANGER[0] && +v <= E.DANGER[1] ? +v : null; };

  if (typeof module !== "undefined" && module.exports) module.exports = E; else root.Dafter.entitle = E;
})(typeof window !== "undefined" ? window : this);
