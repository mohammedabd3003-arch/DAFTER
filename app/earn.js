/* نرتّبها «شغلي» (كاسب، عمل حر، صاحب مشروع): rules only, no DOM, no network, no AI. Tested by tests/earn.test.js.
   - Work income = money RECEIVED that is neither a salary nor family support. Expected income is listed apart and never added.
   - Work costs = expenses the person marked as «مصروف شغل» (expenses.is_business). They are never part of personal spending.
   - The daily goal is compared with what was received that day; the net (received - costs) is always shown beside it.
   - Averages and best days appear only when there is enough data; nothing is guessed. */
(function (root) {
  "use strict";
  var node = typeof module !== "undefined" && module.exports, F = node ? require("./finance.js") : root.Dafter.fin, E = {};
  var AWAY = ["gov_salary", "private_salary", "family_support"];
  E.ROLES = ["daily_income", "business_owner", "freelancer"];
  E.DOW = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  E.isEarner = function (roles) { return (roles || []).some(function (r) { return E.ROLES.indexOf(r) >= 0; }); };
  function day(x) { return x ? String(x).slice(0, 10) : ""; }
  function diff(a, b) { return Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 864e5); }
  function shiftM(ym, n) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + "-" + (m < 9 ? "0" : "") + (m + 1); }
  function weekStart(ymd) { return F.addD(ymd, -((F.dow(ymd) + 1) % 7)); }        // Saturday
  E.weekStart = weekStart;

  E.isWorkIncome = function (x, src) { var s = (src || []).filter(function (y) { return y.id === x.source_id; })[0]; return !s || AWAY.indexOf(s.kind) < 0; };
  E.income = function (inc, src) { return (inc || []).filter(function (x) { return !x.deleted_at && x.status === "received" && x.received_date && E.isWorkIncome(x, src); }); };
  E.expected = function (inc, src) { return (inc || []).filter(function (x) { return !x.deleted_at && (x.status === "expected" || x.status === "due") && E.isWorkIncome(x, src); }).sort(function (a, b) { return String(a.expected_date || "9") < String(b.expected_date || "9") ? -1 : 1; }); };
  E.split = function (expenses) { var p = [], b = []; (expenses || []).forEach(function (x) { (x.is_business ? b : p).push(x); }); return { personal: p, business: b }; };

  function amt(x) { return x.amount; }
  /* totals of [from, to], both days included */
  E.range = function (inc, biz, from, to) {
    var i = F.sum(inc.filter(function (x) { var d = day(x.received_date); return d >= from && d <= to; }), amt), c = F.sum(biz.filter(function (x) { var d = day(x.spent_on); return !x.deleted_at && d >= from && d <= to; }), amt);
    return { income: i, costs: c, net: (F.c(i) - F.c(c)) / 100 };
  };
  /* d = { inc: all income rows, src, biz: work expenses }; work = the saved answers { what, steady, amount, goal, days, costs } */
  E.summary = function (d, work, today) {
    work = work || {}; var inc = E.income(d.inc, d.src), biz = (d.biz || []).filter(function (x) { return !x.deleted_at; }), ym = today.slice(0, 7), t = E.range(inc, biz, today, today), goal = +work.goal || 0;
    var ws = weekStart(today), week = E.range(inc, biz, ws, today), seen = {}; inc.forEach(function (x) { var on = day(x.received_date); if (on >= ws && on <= today) seen[on] = 1; });
    var out = { today: t, goal: goal, pct: goal > 0 ? Math.max(0, Math.round(t.income / goal * 100)) : null, left: goal > 0 ? Math.max(0, (F.c(goal) - F.c(t.income)) / 100) : null, week: week, daysWorked: Object.keys(seen).length, daysPlan: +work.days || 0 };
    out.month = E.range(inc, biz, ym + "-01", ym + "-31");
    /* six months: income, costs, net */
    out.months = []; for (var i = 5; i >= 0; i--) { var m = shiftM(ym, -i), r = E.range(inc, biz, m + "-01", m + "-31"); r.ym = m; out.months.push(r); }
    var first = inc.reduce(function (a, x) { var on = day(x.received_date); return !a || on < a ? on : a; }, ""); out.first = first;
    /* weekly average: whole weeks that ended before this one, at most 8 */
    out.avgWeek = null; out.weeks = 0;
    if (first && first <= today) { var n = Math.min(8, Math.round(diff(ws, weekStart(first)) / 7)); if (n >= 1) { out.weeks = n; out.avgWeek = Math.round(E.range(inc, biz, F.addD(ws, -7 * n), F.addD(ws, -1)).income / n); } }
    /* monthly average: whole months that ended, at most 6, counted from the first month that has income */
    out.avgMonth = null; out.monthsN = 0;
    if (first) { var k = 0, a = 0; for (var j = 1; j <= 6; j++) { var pm = shiftM(ym, -j); if (pm < first.slice(0, 7)) break; k++; a += F.c(E.range(inc, biz, pm + "-01", pm + "-31").income); } if (k) { out.monthsN = k; out.avgMonth = Math.round(a / 100 / k); } }
    out.best = E.bestDays(inc, today);
    /* a comparison needs something in the month before */
    var now = out.months[5], prev = out.months[4]; out.prev = prev; out.diff = prev.net > 0 ? Math.round((now.net - prev.net) / prev.net * 100) : null;
    return out;
  };
  /* average received per weekday over the last 90 days, only for days that had work. Needs 7 working days; a weekday needs 2 */
  E.bestDays = function (inc, today) {
    var from = F.addD(today, -90), per = {}; inc.forEach(function (x) { var on = day(x.received_date); if (on >= from && on <= today) per[on] = (per[on] || 0) + F.c(x.amount); });
    var days = Object.keys(per); if (days.length < 7) return [];
    var w = {}; days.forEach(function (d) { var k = F.dow(d); w[k] = w[k] || { dow: k, n: 0, sum: 0 }; w[k].n++; w[k].sum += per[d]; });
    return Object.keys(w).map(function (k) { return { dow: w[k].dow, name: E.DOW[w[k].dow], n: w[k].n, avg: Math.round(w[k].sum / w[k].n / 100) }; }).filter(function (x) { return x.n >= 2; }).sort(function (a, b) { return b.avg - a.avg || a.dow - b.dow; });
  };
  /* clean answers before saving: wrong values are dropped, not stored */
  E.clean = function (w) {
    var o = {}, t = String(w.what || "").trim().slice(0, 60); if (t) o.what = t; if (w.steady === "fixed" || w.steady === "varies") o.steady = w.steady;
    if (+w.amount > 0 && o.steady === "fixed") o.amount = Math.round(+w.amount); if (+w.goal > 0) o.goal = Math.round(+w.goal); if (+w.days >= 1 && +w.days <= 7) o.days = Math.round(+w.days); if (w.costs === "yes" || w.costs === "no") o.costs = w.costs; return o;
  };
  if (node) module.exports = E; else { root.Dafter = root.Dafter || {}; root.Dafter.earn = E; }
})(typeof window !== "undefined" ? window : this);
