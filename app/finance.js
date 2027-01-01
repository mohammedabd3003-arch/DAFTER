/* DAFTER finance engine. Pure functions, no DOM, no network, no AI. Works in the browser (Dafter.fin) and in Node tests.
   Money is summed as integer cents so 0.1 + 0.2 never drifts. Separation rules (see docs/FINANCE.md):
   - income: only status=received counts as money in hand; expected/due are shown apart
   - commitments: only PAID payments (commitment_payments) count; a due-but-unpaid commitment is "expected", never "spent"
   - work costs (expenses.is_business) leave the pocket but are their own bucket: never in personal spending, categories or budgets
   - variable spending: the other rows in `expenses`; planned expenses count only once marked paid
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
  function monthEnd(ms) { return ymd(+ms.slice(0, 4), +ms.slice(5, 7), dim(+ms.slice(0, 4), +ms.slice(5, 7))); }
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

  /* the same list for any period, e.g. salary to salary: due dates from..to, both included */
  F.commitmentsRange = function (commitments, payments, from, to) {
    var out = [], ms = from.slice(0, 7) + "-01";
    while (ms <= to) {
      out = out.concat(F.commitmentsMonth(commitments, payments, ms).filter(function (i) { return i.due_date >= from && i.due_date <= to; }));
      var y = +ms.slice(0, 4), m = +ms.slice(5, 7); ms = m === 12 ? ymd(y + 1, 1, 1) : ymd(y, m + 1, 1);
    }
    return out;
  };

  /* the whole month, every bucket kept apart.
     d = { income: [...], expenses: [...], commitments: [...], commitmentPayments: [...], planned: [...], debtPayments: [...], budgets: [...] } */
  F.month = function (d, ms) { return F.period(d, ms.slice(0, 7) + "-01", monthEnd(ms)); };
  /* the same figures for any from..to (both included) */
  F.period = function (d, from, to) {
    function inP(x) { if (!x) return false; x = String(x).slice(0, 10); return x >= from && x <= to; }
    var received = sum(d.income.filter(function (x) { return x.status === "received" && inP(x.received_date); }), function (x) { return x.amount; });
    var incomeExpected = sum(d.income.filter(function (x) { return (x.status === "expected" || x.status === "due") && inP(x.expected_date); }), function (x) { return x.amount; });
    var items = F.commitmentsRange(d.commitments || [], d.commitmentPayments || [], from, to);
    var commitExpectedTotal = sum(items.filter(function (i) { return i.status !== "skipped"; }), function (i) { return i.expected; });
    var unpaidItems = items.filter(function (i) { return i.status === "due"; });
    var commitUnpaid = sum(unpaidItems, function (i) { return i.expected; });
    var commitPaid = sum((d.commitmentPayments || []).filter(function (p) { return p.status === "paid" && inP(p.paid_on); }), function (p) { return p.actual_amount; });   // cash basis
    var varRows = (d.expenses || []).filter(function (x) { return inP(x.spent_on); });
    var business = sum(varRows.filter(function (x) { return x.is_business; }), function (x) { return x.amount; });   // work costs: money that left, but not personal spending
    varRows = varRows.filter(function (x) { return !x.is_business; });
    var variable = sum(varRows, function (x) { return x.amount; });
    var plannedRows = d.planned || [];
    var plannedPaid = sum(plannedRows.filter(function (p) { return p.status === "paid" && inP(p.paid_on); }), function (p) { return p.paid_amount; });
    var plannedDue = sum(plannedRows.filter(function (p) { return p.status === "planned" && inP(p.expected_date); }), function (p) { return p.target_amount; });
    var debtPaid = sum((d.debtPayments || []).filter(function (p) { return inP(p.paid_on); }), function (p) { return p.amount; });
    var out = (c(commitPaid) + c(variable) + c(business) + c(plannedPaid) + c(debtPaid)) / 100;
    var actualRemaining = (c(received) - c(out)) / 100;
    var expectedRemaining = (c(actualRemaining) - c(commitUnpaid)) / 100;       // after still-unpaid commitments (planned is shown apart)
    var byCat = {}; varRows.forEach(function (x) { var k = x.category_id || ""; byCat[k] = (byCat[k] || 0) + c(x.amount); }); Object.keys(byCat).forEach(function (k) { byCat[k] /= 100; });
    return { received: received, incomeExpected: incomeExpected, commitments: items, commitExpectedTotal: commitExpectedTotal, commitPaid: commitPaid, commitUnpaid: commitUnpaid,
      variable: variable, variableCount: varRows.length, business: business, plannedPaid: plannedPaid, plannedDue: plannedDue, debtPaid: debtPaid, totalOut: out,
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


  /* ---------- date helpers (UTC-safe, YYYY-MM-DD strings) ---------- */
  function addD(ymdStr, n) { var t = Date.UTC(+ymdStr.slice(0, 4), +ymdStr.slice(5, 7) - 1, +ymdStr.slice(8, 10)) + n * 864e5, d = new Date(t); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function dow(ymdStr) { return new Date(ymdStr + "T12:00:00Z").getUTCDay(); }   // 0=Sun ... 5=Fri, 6=Sat
  F.addD = addD; F.dow = dow;

  /* "من راتب إلى راتب": which days the current salary covers.
     o = { income, sources, payDay, today } → { from, to, next, days, state, salary }
     state: ok   = the salary is received and the next one is still ahead
            late = the next payday has passed and nothing is recorded: the period goes on, no new salary is assumed
            none = no salary is recorded for this period at all
     A salary belongs to the payday it is nearest to: from 10 days early until 11 days before the next payday.
     Only status=received rows count, so an expected salary never starts a period. */
  var EARLY = 10, PAY_KINDS = ["gov_salary", "private_salary", "monthly"];
  F.payDate = function (ym, payDay) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7); return ymd(y, m, Math.min(payDay, dim(y, m))); };   // day 31 = last day of a short month
  function shiftYm(ym, n) { var t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return Math.floor(t / 12) + "-" + pad(t % 12 + 1); }
  F.daysFrom = function (a, b) { return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5); };
  F.payCycle = function (o) {
    var pd = +o.payDay, today = o.today; if (!(pd >= 1 && pd <= 31)) return null;
    var src = (o.sources || []).filter(function (s) { return PAY_KINDS.indexOf(s.kind) >= 0; }), main = src.filter(function (s) { return +s.pay_day === pd; }), known = src.length > 0;
    var ids = (main.length ? main : src).map(function (s) { return s.id; });
    var rows = (o.income || []).filter(function (x) {
      if (x.status !== "received" || !x.received_date || String(x.received_date).slice(0, 10) > today) return false;
      return x.source_id ? ids.indexOf(x.source_id) >= 0 : !known || /راتب|معاش/.test(x.note || "");
    });
    function salaryOf(ym) {
      var a = addD(F.payDate(ym, pd), -EARLY), b = addD(F.payDate(shiftYm(ym, 1), pd), -EARLY - 1);
      var l = rows.filter(function (x) { var r = String(x.received_date).slice(0, 10); return r >= a && r <= b; });
      /* a known salary in parts starts with its first part; without a source the biggest amount is the salary, not a small gift */
      l.sort(function (x, y) { var t = String(x.received_date) < String(y.received_date) ? -1 : String(x.received_date) > String(y.received_date) ? 1 : 0; return known ? t : c(y.amount) - c(x.amount) || t; });
      return l[0] || null;
    }
    /* the payday whose window today is in */
    var cur = shiftYm(today.slice(0, 7), 1); while (addD(F.payDate(cur, pd), -EARLY) > today) cur = shiftYm(cur, -1);
    var s = salaryOf(cur), from, next, state = "ok";
    if (s) { from = String(s.received_date).slice(0, 10); next = F.payDate(shiftYm(cur, 1), pd); }
    else {
      s = salaryOf(shiftYm(cur, -1)); next = F.payDate(cur, pd);
      if (s) { from = String(s.received_date).slice(0, 10); if (next <= today) state = "late"; }
      else { state = "none"; if (next <= today) { from = next; next = F.payDate(shiftYm(cur, 1), pd); } else from = F.payDate(shiftYm(cur, -1), pd); }
    }
    return { from: from, to: state === "late" ? today : addD(next, -1), next: next, days: state === "late" ? 0 : F.daysFrom(today, next), lateBy: state === "late" ? F.daysFrom(next, today) : 0, state: state, salary: s };
  };

  /* "تكدر تصرف اليوم": (expected remaining − planned-but-unpaid this month) / days left.
     Days left: until next payday if payDay is known (today counts), otherwise until month end (today counts).
     opts.days (from payCycle) replaces both. m = F.month(...) result; opts = { today, payDay, days, todaySpent, avgDaily, daysWithSpend } */
  F.safeToSpendToday = function (m, opts) {
    var today = opts.today, y = +today.slice(0, 4), mo = +today.slice(5, 7), day = +today.slice(8), last = dim(y, mo), days;
    if (opts.days >= 1) days = opts.days;
    else if (opts.payDay >= 1 && opts.payDay <= 31) {
      var pd = Math.min(opts.payDay, last);
      days = pd > day ? pd - day : last - day + Math.min(opts.payDay, dim(mo === 12 ? y + 1 : y, mo === 12 ? 1 : mo + 1));
    } else days = last - day + 1;
    days = Math.max(1, days);
    var pool = (c(m.expectedRemaining) - c(m.plannedDue)) / 100, perDay = Math.floor(pool / days);
    var res = { pool: pool, days: days, perDay: perDay, status: "ok", todaySpent: opts.todaySpent || 0 };
    if (!(m.received > 0)) { res.status = "no_income"; return res; }
    if (pool <= 0) { res.status = "negative"; return res; }
    if ((opts.daysWithSpend || 0) >= 3 && opts.avgDaily > 0 && (opts.todaySpent || 0) >= 2 * opts.avgDaily) res.status = "caution";
    return res;
  };

  /* Weekly summary (Saturday..Friday). Shown on Friday and Saturday. Rule-based, no AI; every insight has a minimum-data gate.
     d = { expenses, tasks, commitments, commitmentPayments }, catMap = {id: name} */
  F.weekWindow = function (today) { var w = dow(today); if (w !== 5 && w !== 6) return null; var end = w === 5 ? today : addD(today, -1), start = addD(end, -6); return { from: start, to: end }; };
  F.weeklySummary = function (d, today, catMap) {
    var win = F.weekWindow(today); if (!win) return { show: false, items: [] };
    catMap = catMap || {}; var items = [];
    function inWin(x, a, b) { return x >= a && x <= b; }
    var ex = d.expenses.filter(function (x) { return inWin(x.spent_on, win.from, win.to); });
    var byCat = {}; ex.forEach(function (x) { var k = x.category_id || ""; byCat[k] = (byCat[k] || 0) + c(x.amount); });
    if (ex.length >= 3) {                                                                  // gate: ≥3 expenses this week
      var prevFrom = addD(win.from, -28), prevTo = addD(win.from, -1), prevEx = d.expenses.filter(function (x) { return inWin(x.spent_on, prevFrom, prevTo); }), prevBy = {}, prevN = {};
      prevEx.forEach(function (x) { var k = x.category_id || ""; prevBy[k] = (prevBy[k] || 0) + c(x.amount); prevN[k] = (prevN[k] || 0) + 1; });
      Object.keys(byCat).forEach(function (k) {
        var avg = (prevBy[k] || 0) / 4;                                                     // 4-week weekly average, in cents
        if ((prevN[k] || 0) >= 3 && avg > 0 && byCat[k] >= 1000000 && byCat[k] > avg * 1.25) items.push({ type: "category_up", category: k, name: catMap[k] || "بدون تصنيف", amount: byCat[k] / 100, avg: Math.round(avg) / 100, pct: Math.round((byCat[k] / avg - 1) * 100) });
      });
      var big = ex.slice().sort(function (a, b) { return c(b.amount) - c(a.amount); })[0];
      items.push({ type: "biggest", amount: +big.amount, description: big.description || "", name: catMap[big.category_id] || "بدون تصنيف", date: big.spent_on });
    }
    var tk = (d.tasks || []).filter(function (t) { return t.scheduled_date && inWin(t.scheduled_date, win.from, win.to) && t.status !== "dropped"; });
    if (tk.length >= 3) { var done = tk.filter(function (t) { return t.status === "done"; }).length; items.push({ type: "tasks", done: done, total: tk.length, pct: Math.round(done / tk.length * 100) }); }
    var nextFrom = addD(win.to, 1), nextTo = addD(win.to, 7), due = [];
    [nextFrom.slice(0, 7) + "-01", nextTo.slice(0, 7) + "-01"].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (ms) {
      F.commitmentsMonth(d.commitments || [], d.commitmentPayments || [], ms).forEach(function (i) { if (i.status === "due" && inWin(i.due_date, nextFrom, nextTo)) due.push({ type: "commitment_due", name: i.commitment.name, amount: i.expected, due_date: i.due_date, id: i.commitment.id }); });
    });
    due.sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; }).forEach(function (x) { items.push(x); });
    return { show: items.length > 0, window: win, items: items, total: F.sum(ex, function (x) { return x.amount; }) };
  };

  /* savings goal progress. Money is summed in integer cents. contributions: [{savings_goal_id, amount}] (negative = withdrawal) */
  /* Today's progress: share of today's tasks that are done. Postponed/dropped tasks are not counted. Returns null when nothing is scheduled (no fake 0%). */
  F.dayProgress = function (tasks, today) {
    var list = (tasks || []).filter(function (t) { return !t.deleted_at && t.scheduled_date === today && t.status !== "dropped" && t.status !== "postponed"; });
    if (!list.length) return null;
    var done = list.filter(function (t) { return t.status === "done"; }).length;
    return { done: done, total: list.length, pct: Math.round(done / list.length * 100) };
  };
  /* Shares for the spending donut. Zero/negative parts are dropped; percentages are whole numbers that add up to exactly 100 (largest remainder). */
  F.shares = function (parts) {
    var list = parts.filter(function (p) { return p.value > 0; }), total = 0; list.forEach(function (p) { total += c(p.value); });
    if (!total) return { total: 0, items: [] };
    var items = list.map(function (p) { var raw = c(p.value) / total * 100; return { key: p.key, label: p.label, value: p.value, pct: Math.floor(raw), rem: raw - Math.floor(raw) }; });
    var left = 100 - items.reduce(function (a, x) { return a + x.pct; }, 0);
    items.slice().sort(function (a, b) { return b.rem - a.rem; }).slice(0, left).forEach(function (x) { x.pct++; });
    items.forEach(function (x) { delete x.rem; });
    return { total: total / 100, items: items };
  };

  F.goalProgress = function (goal, contributions, today) {
    var cents = 0; (contributions || []).forEach(function (c) { if (c.savings_goal_id === goal.id) cents += Math.round(Number(c.amount) * 100); });
    var saved = cents / 100, target = Number(goal.target_amount) || 0, remaining = Math.max(0, Math.round((target - saved) * 100) / 100);
    var pct = target > 0 ? Math.max(0, Math.min(100, Math.floor(saved / target * 100))) : 0;
    var out = { saved: saved, target: target, remaining: remaining, pct: pct, daysLeft: null, monthlyNeeded: null, status: "no_deadline" };
    if (target > 0 && saved >= target) { out.status = "done"; return out; }
    if (goal.target_date) {
      var d = Math.round((Date.parse(goal.target_date + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 86400000); out.daysLeft = d;
      if (d < 0) { out.status = "overdue"; return out; }
      out.monthlyNeeded = Math.ceil(remaining / Math.max(1, d / 30.4375));
      var start = goal.start_date || today, total = Math.round((Date.parse(goal.target_date + "T12:00:00Z") - Date.parse(start + "T12:00:00Z")) / 86400000), el2 = total - d;
      var expected = total > 0 ? Math.max(0, Math.min(100, el2 / total * 100)) : 100;
      out.status = pct + 10 < expected ? "behind" : "on_track";
    }
    return out;
  };

  /* history of one commitment: paid payments newest first */
  F.history = function (payments, id) { return payments.filter(function (p) { return p.commitment_id === id && p.status === "paid"; }).sort(function (a, b) { return a.paid_on < b.paid_on ? 1 : -1; }); };

  if (typeof module !== "undefined" && module.exports) module.exports = F; else { root.Dafter = root.Dafter || {}; root.Dafter.fin = F; }
})(typeof window !== "undefined" ? window : this);
