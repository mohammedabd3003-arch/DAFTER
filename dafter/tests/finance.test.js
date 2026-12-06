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
console.log(n + " checks, " + bad + " failed"); process.exit(bad ? 1 : 0);
