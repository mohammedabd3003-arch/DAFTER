/* DAFTER finance engine. Pure functions, no DOM, no network, no AI. Works in the browser (Dafter.fin) and in Node tests.
   Money is summed as integer cents so 0.1 + 0.2 never drifts. Separation rules (see docs/FINANCE.md):
   - income: only status=received counts as money in hand; expected/due are shown apart
   - commitments: only PAID payments (commitment_payments) count; a due-but-unpaid commitment is "expected", never "spent"
   - variable spending: rows in `expenses`; planned expenses count only once marked paid
   - debt repayments are their own bucket (principal is not consumer spending)
   - budgets are limits, never money movement */
(function (root) {
  "use strict";
  var F = {};
  function c(x) { return Math.round((+x || 0) * 100); }
  function sum(a, f) { var t = 0; a.forEach(function (x) { t += c(f ? f(x) : x); }); return t / 100; }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dim(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }       // m = 1..12
  function ymd(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }
  function inMonth(d, ms) { return !!d && String(d).slice(0, 7) === ms.slice(0, 7); }
  F.c = c; F.sum = sum;

  /* due dates of one commitment inside month ms ("YYYY-MM-01") */
  F.occurrences = function (cm, ms) {
    var y = +ms.slice(0, 4), m = +ms.slice(5, 7), last = dim(y, m), out = [];
    var start = cm.start_date ? String(cm.start_date).slice(0, 10) : null, end = cm.end_date ? String(cm.end_date).slice(0, 10) : null;
    function ok(d) { return (!start || d >= start) && (!end || d <= end); }
    var f = cm.frequency || "monthly";
    if (f === "monthly") { var d = Math.min(cm.due_day || (start ? +start.slice(8) : 1), last); out.push(ymd(y, m, d)); }
    else if (f === "yearly") { var sm = start ? +start.slice(5, 7) : m; if (sm === m) out.push(ymd(y, m, Math.min(cm.due_day || (start ? +start.slice(8) : 1), last))); }
    else if (f === "weekly" || f === "custom") {
      var step = f === "weekly" ? 7 : Math.max(1, +cm.interval_days || 30), anchor = start || ymd(y, m, 1);
      var a = Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1, +anchor.slice(8, 10)), first = Date.UTC(y, m - 1, 1), lastMs = Date.UTC(y, m - 1, last);
      var t = a; if (t < first) t += Math.ceil((first - t) / (step * 864e5)) * step * 864e5;
      for (; t <= lastMs; t += step * 864e5) { var dt = new Date(t); out.push(ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())); }
    }
    return out.filter(ok);
  };

  /* commitments for a month: occurrences matched to payments */
  F.commitmentsMonth = function (commitments, payments, ms) {
    var pay = {}; payments.forEach(function (p) { pay[p.commitment_id + "|" + String(p.due_date).slice(0, 10)] = p; });
    var items = [];
    commitments.forEach(function (cm) {
      if (cm.is_active === false) return;
      F.occurrences(cm, ms).forEach(function (d) {
        var p = pay[cm.id + "|" + d], st = p ? (p.status === "paid" ? "paid" : p.status === "skipped" ? "skipped" : "due") : "due";
        items.push({ commitment: cm, due_date: d, payment: p || null, status: st, expected: +cm.expected_amount || 0, actual: st === "paid" ? +p.actual_amount : null });
      });
    });
    items.sort(function (a, b) { return a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0; });
    return items;
  };

  /* the whole month, every bucket kept apart.
     d = { income: [...], expenses: [...], commitments: [...], commitmentPayments: [...], planned: [...], debtPayments: [...], budgets: [...] } */
  F.month = function (d, ms) {
    var received = sum(d.income.filter(function (x) { return x.status === "received" && inMonth(x.received_date, ms); }), function (x) { return x.amount; });
    var incomeExpected = sum(d.income.filter(function (x) { return (x.status === "expected" || x.status === "due") && inMonth(x.expected_date, ms); }), function (x) { return x.amount; });
    var items = F.commitmentsMonth(d.commitments || [], d.commitmentPayments || [], ms);
    var commitExpectedTotal = sum(items.filter(function (i) { return i.status !== "skipped"; }), function (i) { return i.expected; });
    var unpaidItems = items.filter(function (i) { return i.status === "due"; });
    var commitUnpaid = sum(unpaidItems, function (i) { return i.expected; });
    var commitPaid = sum((d.commitmentPayments || []).filter(function (p) { return p.status === "paid" && inMonth(p.paid_on, ms); }), function (p) { return p.actual_amount; });   // cash basis
    var varRows = (d.expenses || []).filter(function (x) { return inMonth(x.spent_on, ms); });
    var variable = sum(varRows, function (x) { return x.amount; });
    var plannedRows = d.planned || [];
    var plannedPaid = sum(plannedRows.filter(function (p) { return p.status === "paid" && inMonth(p.paid_on, ms); }), function (p) { return p.paid_amount; });
    var plannedDue = sum(plannedRows.filter(function (p) { return p.status === "planned" && inMonth(p.expected_date, ms); }), function (p) { return p.target_amount; });
    var debtPaid = sum((d.debtPayments || []).filter(function (p) { return inMonth(p.paid_on, ms); }), function (p) { return p.amount; });
    var out = (c(commitPaid) + c(variable) + c(plannedPaid) + c(debtPaid)) / 100;
    var actualRemaining = (c(received) - c(out)) / 100;
    var expectedRemaining = (c(actualRemaining) - c(commitUnpaid)) / 100;       // after still-unpaid commitments (planned is shown apart)
    var byCat = {}; varRows.forEach(function (x) { var k = x.category_id || ""; byCat[k] = (byCat[k] || 0) + c(x.amount); }); Object.keys(byCat).forEach(function (k) { byCat[k] /= 100; });
    return { received: received, incomeExpected: incomeExpected, commitments: items, commitExpectedTotal: commitExpectedTotal, commitPaid: commitPaid, commitUnpaid: commitUnpaid,
      variable: variable, variableCount: varRows.length, plannedPaid: plannedPaid, plannedDue: plannedDue, debtPaid: debtPaid, totalOut: out,
      actualRemaining: actualRemaining, expectedRemaining: expectedRemaining, afterPlanned: (c(expectedRemaining) - c(plannedDue)) / 100, byCat: byCat,
      spentRatio: received > 0 ? Math.min(1, out / received) : (out > 0 ? 1 : 0) };
  };

  /* budgets vs actual variable spending (budget rows: month=YYYY-MM-01, category_id null = overall) */
  F.budgetStatus = function (budgets, byCat, variableTotal, ms) {
    var rows = budgets.filter(function (b) { return String(b.month).slice(0, 7) === ms.slice(0, 7); });
    return rows.map(function (b) {
      var spent = b.category_id ? (byCat[b.category_id] || 0) : variableTotal, lim = +b.limit_amount || 0;
      return { budget: b, spent: spent, limit: lim, left: (c(lim) - c(spent)) / 100, pct: lim > 0 ? Math.round(spent / lim * 100) : (spent > 0 ? 100 : 0), over: c(spent) > c(lim) };
    });
  };

  /* history of one commitment: paid payments newest first */
  F.history = function (payments, id) { return payments.filter(function (p) { return p.commitment_id === id && p.status === "paid"; }).sort(function (a, b) { return a.paid_on < b.paid_on ? 1 : -1; }); };

  if (typeof module !== "undefined" && module.exports) module.exports = F; else { root.Dafter = root.Dafter || {}; root.Dafter.fin = F; }
})(typeof window !== "undefined" ? window : this);
