const F = require("../app/finance.js"); let n = 0, bad = 0;
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "got", a, "want", b); } }
const ms = "2026-12-01";
// precision
eq(F.sum([0.1, 0.2]), 0.3, "cents precision");
// occurrences
eq(F.occurrences({ frequency: "monthly", due_day: 31 }, "2026-02-01"), ["2026-02-28"], "monthly clamps to month end");
eq(F.occurrences({ frequency: "monthly", due_day: 5, start_date: "2026-12-10" }, ms), [], "not before start");
eq(F.occurrences({ frequency: "monthly", due_day: 5, end_date: "2026-11-30" }, ms), [], "not after end");
eq(F.occurrences({ frequency: "weekly", start_date: "2026-12-01" }, ms), ["2026-12-01","2026-12-08","2026-12-15","2026-12-22","2026-12-29"], "weekly");
eq(F.occurrences({ frequency: "yearly", start_date: "2025-12-15" }, ms), ["2026-12-15"], "yearly in its month");
eq(F.occurrences({ frequency: "yearly", start_date: "2025-03-15" }, ms), [], "yearly other month");
eq(F.occurrences({ frequency: "custom", interval_days: 10, start_date: "2026-11-25" }, ms), ["2026-12-05","2026-12-15","2026-12-25"], "custom");
// scenario
const rent = { id: "r", name: "إيجار", expected_amount: 500000, amount_type: "fixed", frequency: "monthly", due_day: 1, is_active: true };
const gen = { id: "g", name: "مولدة", expected_amount: 40000, amount_type: "variable", frequency: "monthly", due_day: 10, is_active: true };
const net = { id: "n", name: "نت", expected_amount: 30000, frequency: "monthly", due_day: 20, is_active: true };
const d = {
  income: [{ amount: 1000000, status: "received", received_date: "2026-12-02" }, { amount: 300000, status: "expected", expected_date: "2026-12-25" }, { amount: 99999, status: "received", received_date: "2026-11-30" }],
  expenses: [{ amount: 15000, spent_on: "2026-12-03", category_id: "a" }, { amount: 5000, spent_on: "2026-12-04", category_id: "a" }, { amount: 7000, spent_on: "2026-12-05", category_id: "b" }, { amount: 9999, spent_on: "2026-11-30", category_id: "a" }],
  commitments: [rent, gen, net],
  commitmentPayments: [{ commitment_id: "r", due_date: "2026-12-01", status: "paid", actual_amount: 500000, paid_on: "2026-12-01" }, { commitment_id: "g", due_date: "2026-12-10", status: "paid", actual_amount: 52000, paid_on: "2026-12-11" }],
  planned: [{ name: "صيانة", status: "planned", target_amount: 200000, expected_date: "2026-12-28" }, { name: "جهاز", status: "paid", target_amount: 100000, paid_amount: 90000, paid_on: "2026-12-06" }, { name: "سفر", status: "planned", target_amount: 800000, expected_date: "2027-03-01" }],
  debtPayments: [{ amount: 100000, paid_on: "2026-12-07" }],
  budgets: [{ month: "2026-12-01", category_id: null, limit_amount: 25000 }, { month: "2026-12-01", category_id: "a", limit_amount: 30000 }, { month: "2026-11-01", category_id: "a", limit_amount: 1 }],
};
const m = F.month(d, ms);
eq(m.received, 1000000, "received excludes expected and last month");
eq(m.incomeExpected, 300000, "expected shown apart");
eq(m.commitPaid, 552000, "commitment paid = ACTUAL amounts (variable generator 52k, not 40k)");
eq(m.commitUnpaid, 30000, "unpaid commitment is expected, not spent");
eq(m.commitExpectedTotal, 570000, "expected total of month");
eq(m.variable, 27000, "variable only this month");
eq(m.plannedPaid, 90000, "planned counts only when paid, with paid amount");
eq(m.plannedDue, 200000, "planned not yet paid is not deducted");
eq(m.debtPaid, 100000, "debt repayment own bucket");
eq(m.totalOut, 552000 + 27000 + 90000 + 100000, "total out = sum of 4 distinct buckets");
eq(m.actualRemaining, 1000000 - 769000, "actual remaining ignores unpaid/planned/expected");
eq(m.expectedRemaining, 231000 - 30000, "expected remaining subtracts unpaid commitments only");
eq(m.afterPlanned, 201000 - 200000, "after planned is separate");
eq(m.commitments.length, 3, "3 occurrences");
eq(m.commitments.filter(i => i.status === "due").map(i => i.commitment.id), ["n"], "only net unpaid");
// no double count: paying a commitment must not change variable
eq(m.variable + m.commitPaid + m.plannedPaid + m.debtPaid, m.totalOut, "no double counting");
// skipped commitment is excluded
const d2 = JSON.parse(JSON.stringify(d)); d2.commitmentPayments.push({ commitment_id: "n", due_date: "2026-12-20", status: "skipped" });
eq(F.month(d2, ms).commitUnpaid, 0, "skipped removed from unpaid");
// budgets
const bs = F.budgetStatus(d.budgets, m.byCat, m.variable, ms);
eq(bs.length, 2, "only this month's budgets");
eq([bs[0].spent, bs[0].over, bs[0].left], [27000, true, -2000], "overall over budget");
eq([bs[1].spent, bs[1].pct, bs[1].over], [20000, 67, false], "category budget");
eq(m.totalOut, F.month(Object.assign({}, d, { budgets: [] }), ms).totalOut, "budgets never change money");
// history
eq(F.history(d.commitmentPayments, "g").length, 1, "history");

// ---- safeToSpendToday
const mk = (received, expRem, planned) => ({ received, expectedRemaining: expRem, plannedDue: planned });
let r = F.safeToSpendToday(mk(1000000, 300000, 0), { today: "2026-12-06" });
eq([r.days, r.perDay, r.status], [26, 11538, "ok"], "month-end: 26 days left incl today");
r = F.safeToSpendToday(mk(1000000, 300000, 100000), { today: "2026-12-06" }); eq(r.perDay, 7692, "planned unpaid reduces pool");
r = F.safeToSpendToday(mk(1000000, -5000, 0), { today: "2026-12-06" }); eq(r.status, "negative", "negative pool");
r = F.safeToSpendToday(mk(1000000, 5000, 10000), { today: "2026-12-06" }); eq(r.status, "negative", "planned makes it negative");
r = F.safeToSpendToday(mk(1000000, 30000, 0), { today: "2026-12-31" }); eq([r.days, r.perDay], [1, 30000], "last day of month = 1 day");
r = F.safeToSpendToday(mk(0, 0, 0), { today: "2026-12-06" }); eq(r.status, "no_income", "no income received");
r = F.safeToSpendToday(mk(1000000, 280000, 0), { today: "2026-12-06", payDay: 28 }); eq([r.days, r.perDay], [22, 12727], "until payday");
r = F.safeToSpendToday(mk(1000000, 300000, 0), { today: "2026-12-29", payDay: 28 }); eq(r.days, 30, "payday passed: 2 days left in Dec + 28 into Jan");
r = F.safeToSpendToday(mk(1000000, 300000, 0), { today: "2026-12-06", todaySpent: 60000, avgDaily: 25000, daysWithSpend: 5 }); eq(r.status, "caution", "spent double the average");
r = F.safeToSpendToday(mk(1000000, 300000, 0), { today: "2026-12-06", todaySpent: 60000, avgDaily: 25000, daysWithSpend: 2 }); eq(r.status, "ok", "not enough history for caution");
// ---- weekly summary (2026-12-04 is Friday)
eq(F.weekWindow("2026-12-04"), { from: "2026-11-28", to: "2026-12-04" }, "Friday window Sat..Fri");
eq(F.weekWindow("2026-12-05"), { from: "2026-11-28", to: "2026-12-04" }, "Saturday shows the week that just ended");
eq(F.weekWindow("2026-12-02"), null, "midweek: no summary");
const E = (id, amt, day, cat, desc) => ({ id, amount: amt, spent_on: day, category_id: cat, description: desc });
const prev = [E(1,50000,"2026-11-02","f"),E(2,50000,"2026-11-09","f"),E(3,50000,"2026-11-16","f"),E(4,50000,"2026-11-23","f")];   // avg 50k/week
const wk = [E(5,100000,"2026-11-29","f","غداء كبير"),E(6,20000,"2026-12-01","t"),E(7,15000,"2026-12-02","t")];
let ws = F.weeklySummary({ expenses: prev.concat(wk), tasks: [], commitments: [], commitmentPayments: [] }, "2026-12-04", { f: "المطاعم", t: "المواصلات" });
eq(ws.items.filter(i => i.type === "category_up").map(i => [i.name, i.pct]), [["المطاعم", 100]], "category +100% vs 4-week avg");
eq(ws.items.filter(i => i.type === "biggest").map(i => i.amount), [100000], "biggest expense");
ws = F.weeklySummary({ expenses: wk.slice(0, 2), tasks: [{ scheduled_date: "2026-12-01", status: "done" }], commitments: [], commitmentPayments: [] }, "2026-12-04", {});
eq([ws.show, ws.items.length], [false, 0], "below minimum data: nothing generated");
ws = F.weeklySummary({ expenses: [], tasks: [1,2,3,4].map((n, i) => ({ scheduled_date: "2026-12-0" + (i + 1), status: i < 3 ? "done" : "todo" })), commitments: [], commitmentPayments: [] }, "2026-12-04", {});
eq(ws.items.map(i => [i.type, i.pct]), [["tasks", 75]], "task completion 3/4");
ws = F.weeklySummary({ expenses: [], tasks: [], commitments: [{ id: "g", name: "المولدة", expected_amount: 40000, frequency: "monthly", due_day: 8, is_active: true }, { id: "r", name: "الإيجار", expected_amount: 500000, frequency: "monthly", due_day: 20, is_active: true }], commitmentPayments: [] }, "2026-12-04", {});
eq(ws.items.map(i => [i.type, i.name]), [["commitment_due", "المولدة"]], "only commitments due within next 7 days");
ws = F.weeklySummary({ expenses: [], tasks: [], commitments: [{ id: "g", name: "المولدة", expected_amount: 40000, frequency: "monthly", due_day: 8, is_active: true }], commitmentPayments: [{ commitment_id: "g", due_date: "2026-12-08", status: "paid", actual_amount: 40000, paid_on: "2026-12-03" }] }, "2026-12-04", {});
eq(ws.show, false, "already-paid commitment not listed");

/* savings goals */
let g = { id: "g1", target_amount: 1000000, start_date: "2026-01-01", target_date: "2026-12-31" };
let gp = F.goalProgress(g, [{ savings_goal_id: "g1", amount: 250000.1 }, { savings_goal_id: "g1", amount: 249999.9 }, { savings_goal_id: "other", amount: 999999 }], "2026-07-01");
eq([gp.saved, gp.pct, gp.remaining], [500000, 50, 500000], "goal sums only its contributions, in cents");
eq(gp.status, "on_track", "50% at ~half time is on track");
gp = F.goalProgress(g, [{ savings_goal_id: "g1", amount: 100000 }], "2026-07-01"); eq([gp.pct, gp.status], [10, "behind"], "10% at half time is behind");
eq(F.goalProgress(g, [{ savings_goal_id: "g1", amount: 1000000 }], "2026-07-01").status, "done", "reaching target is done");
eq(F.goalProgress(g, [{ savings_goal_id: "g1", amount: 1 }], "2027-01-05").status, "overdue", "past deadline and not done is overdue");
eq(F.goalProgress({ id: "g2", target_amount: 500 }, [], "2026-07-01").status, "no_deadline", "no deadline");
gp = F.goalProgress(g, [{ savings_goal_id: "g1", amount: 600000 }, { savings_goal_id: "g1", amount: -100000 }], "2026-07-01"); eq(gp.saved, 500000, "withdrawal reduces saved");
gp = F.goalProgress({ id: "g3", target_amount: 1200000, target_date: "2026-12-31", start_date: "2026-01-01" }, [], "2026-07-01"); eq(gp.monthlyNeeded > 0 && gp.monthlyNeeded < 250000, true, "monthly needed is sensible");
var dp = F.dayProgress([{ scheduled_date: "2026-12-10", status: "done" }, { scheduled_date: "2026-12-10", status: "todo" }, { scheduled_date: "2026-12-10", status: "postponed" }, { scheduled_date: "2026-12-09", status: "done" }, { scheduled_date: "2026-12-10", status: "done", deleted_at: "x" }], "2026-12-10");
eq(dp.total === 2 && dp.done === 1 && dp.pct === 50, true, "dayProgress counts only today, not postponed/deleted");
eq(F.dayProgress([], "2026-12-10"), null, "dayProgress: no tasks -> null (no fake 0%)");
eq(F.dayProgress([{ scheduled_date: "2026-12-10", status: "dropped" }], "2026-12-10"), null, "dayProgress: only dropped -> null");
eq(F.dayProgress([{ scheduled_date: "2026-12-10", status: "done" }], "2026-12-10").pct, 100, "dayProgress 100");
var sh = F.shares([{ key: "a", label: "A", value: 1 }, { key: "b", label: "B", value: 1 }, { key: "c", label: "C", value: 1 }, { key: "z", label: "Z", value: 0 }]);
eq(sh.items.length, 3, "shares drop zeros");
eq(sh.items.reduce(function (a, x) { return a + x.pct; }, 0), 100, "shares add up to exactly 100 (thirds)");
eq(F.shares([{ key: "a", value: 0 }]).items.length, 0, "shares empty");
var sh2 = F.shares([{ key: "a", value: 400012.5 }, { key: "b", value: 505000 }, { key: "c", value: 7 }]);
eq(sh2.items.reduce(function (a, x) { return a + x.pct; }, 0), 100, "shares 100 with odd amounts");
eq(sh2.total, 905019.5, "shares total");

// ---- salary to salary
const src25 = [{ id: "s", kind: "gov_salary", pay_day: 25 }], inc = (date, amount, x) => Object.assign({ source_id: "s", status: "received", received_date: date, amount: amount || 1000000 }, x);
const cyc = (today, income, payDay, sources) => { const r = F.payCycle({ income, sources: sources || src25, payDay: payDay || 25, today }); return r && [r.from, r.to, r.next, r.days, r.state]; };
// the example in the request
const ex = { income: [inc("2027-01-25")], expenses: [{ amount: 200000, spent_on: "2027-01-30" }], commitments: [{ id: "k", name: "قسط", expected_amount: 100000, frequency: "monthly", due_day: 20, start_date: "2027-02-01" }], commitmentPayments: [] };
let pc = F.payCycle({ income: ex.income, sources: src25, payDay: 25, today: "2027-02-01" }), pm = F.period(ex, pc.from, pc.to);
eq([pm.received, pm.totalOut, pm.commitUnpaid, pm.actualRemaining, pm.expectedRemaining], [1000000, 200000, 100000, 800000, 700000], "1,000,000 on the 25th: 700,000 left on 1 Feb");
eq([pc.from, pc.to, pc.next, pc.days, pc.state], ["2027-01-25", "2027-02-24", "2027-02-25", 24, "ok"], "its period");
eq(F.safeToSpendToday(pm, { today: "2027-02-01", days: pc.days }).perDay, 29166, "a day's share until the next salary");
eq(F.month(ex, "2027-02-01").received, 0, "the calendar month still starts from zero");
// early, late, missing
eq(cyc("2027-02-22", [inc("2027-01-25"), inc("2027-02-20")]), ["2027-02-20", "2027-03-24", "2027-03-25", 31, "ok"], "early salary starts the new period");
eq(cyc("2027-02-19", [inc("2027-01-25")]), ["2027-01-25", "2027-02-24", "2027-02-25", 6, "ok"], "near payday, not received yet");
eq(cyc("2027-02-25", [inc("2027-01-25")]), ["2027-01-25", "2027-02-25", "2027-02-25", 0, "late"], "payday, not recorded");
eq(cyc("2027-02-28", [inc("2027-01-25")]), ["2027-01-25", "2027-02-28", "2027-02-25", 0, "late"], "late: the old period goes on");
eq(cyc("2027-03-03", [inc("2027-01-25"), inc("2027-03-02")]), ["2027-03-02", "2027-03-24", "2027-03-25", 22, "ok"], "late salary starts on the day it came");
eq(cyc("2027-02-28", [inc("2027-01-25"), inc("2027-02-25", 1000000, { status: "expected" })])[4], "late", "an expected salary is not counted");
eq(cyc("2027-02-28", [inc("2027-01-25"), inc("2027-03-01")])[4], "late", "a date still ahead is not counted");
eq(cyc("2027-04-02", [inc("2027-01-25")]), ["2027-03-25", "2027-04-24", "2027-04-25", 23, "none"], "two salaries not recorded: an old one is not stretched");
eq(cyc("2027-02-01", []), ["2027-01-25", "2027-02-24", "2027-02-25", 24, "none"], "nothing recorded");
// short months
const s31 = [{ id: "s", kind: "gov_salary", pay_day: 31 }];
eq([F.payDate("2027-02", 31), F.payDate("2028-02", 31), F.payDate("2027-04", 31), F.payDate("2027-04", 30)], ["2027-02-28", "2028-02-29", "2027-04-30", "2027-04-30"], "day 31 in short months");
eq(cyc("2027-02-10", [inc("2027-01-31")], 31, s31), ["2027-01-31", "2027-02-27", "2027-02-28", 18, "ok"], "31 Jan to 28 Feb");
eq(cyc("2027-03-10", [inc("2027-02-28")], 31, s31), ["2027-02-28", "2027-03-30", "2027-03-31", 21, "ok"], "28 Feb to 31 Mar");
eq(cyc("2026-12-30", [inc("2026-12-29")], 1, [{ id: "s", kind: "gov_salary", pay_day: 1 }]), ["2026-12-29", "2027-01-31", "2027-02-01", 33, "ok"], "payday 1, paid before the new year");
// which income is the salary
eq(cyc("2027-02-01", [inc("2027-01-20", 50000, { source_id: "gift" }), inc("2027-01-25")])[0], "2027-01-25", "other income does not start a period");
eq(cyc("2027-02-01", [inc("2027-01-18", 900000, { source_id: "p" }), inc("2027-01-25")], 25, src25.concat([{ id: "p", kind: "private_salary", pay_day: 18 }]))[0], "2027-01-25", "two salaries: the one of the chosen payday");
eq(cyc("2027-02-01", [inc("2027-01-25", 600000), inc("2027-01-29", 400000)])[0], "2027-01-25", "a salary in two parts starts with the first");
eq(cyc("2027-02-01", [inc("2027-01-26", 1000000, { source_id: null, note: "راتب" })])[0], "2027-01-26", "written as «راتب» without a source");
eq(cyc("2027-02-01", [inc("2027-01-28", 20000, { source_id: null })])[4], "none", "small income without a source is not the salary");
eq(cyc("2027-02-01", [inc("2027-01-20", 20000, { source_id: null }), inc("2027-01-25", 800000, { source_id: null })], 25, [])[0], "2027-01-25", "no source at all: the biggest amount");
eq([F.payCycle({ income: [], payDay: 0, today: "2027-02-01" }), F.payCycle({ income: [], today: "2027-02-01" })], [null, null], "no payday: no period");
// every day of four years, every payday: the period always holds today and never turns round
let bd = 0; for (let t = "2026-01-01"; t < "2030-01-01"; t = F.addD(t, 1)) for (const p of [1, 5, 15, 25, 28, 29, 30, 31]) for (const list of [[], [inc(F.payDate(t.slice(0, 7), p))]]) { const r = F.payCycle({ income: list, sources: [{ id: "s", kind: "gov_salary", pay_day: p }], payDay: p, today: t }); if (!(r.from <= t && r.to >= t && (r.state === "late" ? r.next <= t : r.next > t && r.days >= 1 && r.days <= 41))) { if (!bd++) console.log(t, p, r); } }
eq(bd, 0, "every day of four years");
// commitments over two calendar months, once each
const two = F.commitmentsRange([{ id: "a", expected_amount: 1, frequency: "monthly", due_day: 28 }, { id: "b", expected_amount: 1, frequency: "monthly", due_day: 1 }, { id: "c", expected_amount: 1, frequency: "monthly", due_day: 25 }], [{ commitment_id: "b", due_date: "2027-02-01", status: "paid", actual_amount: 1, paid_on: "2027-02-01" }], "2027-01-25", "2027-02-24").map((i) => i.commitment.id + i.due_date + i.status);
eq(two, ["c2027-01-25due", "a2027-01-28due", "b2027-02-01paid"], "commitments inside the period only");
console.log(n + " checks, " + bad + " failed"); process.exit(bad ? 1 : 0);
