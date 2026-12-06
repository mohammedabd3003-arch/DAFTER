global.window = {}; require("../app/parse-entry.global.js"); global.DafterParse = window.DafterParse;
const S = require("../app/smart.js"); let n = 0, bad = 0;
function eq(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "\n  got ", JSON.stringify(a), "\n  want", JSON.stringify(b)); } }
const today = "2026-12-06";
const cats = [{ id: "c-fuel", name: "البنزين" }, { id: "c-rest", name: "المطاعم" }];
const gen = { id: "g", name: "المولدة الأهلية", kind: "generator", expected_amount: 40000, amount_type: "variable", frequency: "monthly", due_day: 10, is_active: true };
const rent = { id: "r", name: "إيجار البيت", kind: "rent", expected_amount: 500000, amount_type: "fixed", frequency: "monthly", due_day: 1, is_active: true };
const ctx = { today, categories: cats, commitments: [gen, rent], commitmentPayments: [{ commitment_id: "r", due_date: "2026-12-01", status: "paid", actual_amount: 500000, paid_on: "2026-12-01" }] };
const c = (t, x) => S.classify(t, x || ctx);
// 1 variable expense
let r = c("بنزين 25 الف"); eq([r.kind, r.fields.amount, r.fields.categoryId, r.fields.date, r.ok], ["expense", 25000, "c-fuel", today, true], "expense: بنزين 25 الف");
r = c("هدايا صغيرة 12 الف"); eq([r.kind, r.fields.amount, r.needs], ["expense", 12000, ["category"]], "expense without known category asks for category only");
r = c("بنزين"); eq([r.kind, r.needs], ["expense", ["amount"]], "category without amount asks for amount");
// 2 commitment payment, matched, not an expense
r = c("دفعت المولدة 40 الف"); eq([r.kind, r.fields.commitmentId, r.fields.amount, r.fields.dueDate, r.ok], ["commitment_payment", "g", 40000, "2026-12-10", true], "commitment payment matches existing");
r = c("دفعت المولدة"); eq([r.kind, r.needs], ["commitment_payment", ["amount"]], "variable commitment without amount asks for amount");
r = c("سددت الايجار"); eq([r.kind, r.needs], ["commitment_payment", ["occurrence"]], "rent already paid this month -> not saved twice");
r = c("دفعت الانترنت 30 الف"); eq([r.kind, r.ok], ["commitment_missing", false], "unknown commitment is NOT turned into an expense");
// 3 planned
r = c("باچر اشتري هدية 50 الف"); eq([r.kind, r.fields.amount, r.fields.planKind, r.fields.date, r.ok], ["planned", 50000, "occasion", "2026-12-07", true], "planned expense for tomorrow");
// 4 income
r = c("استلمت الراتب مليون ومية"); eq([r.kind, r.fields.amount, r.ok], ["income", 1100000, true], "income with compound amount");
r = c("استلمت راتب"); eq([r.kind, r.needs], ["income", ["amount"]], "income without amount asks amount");
r = c("استلمت 200 الف"); eq([r.kind, r.fields.amount], ["income", 200000], "plain income");
// 5 task
r = c("اتصل بأبو علي العصر"); eq([r.kind, r.fields.title, r.fields.time, r.fields.date, r.ok], ["task", "اتصل بأبو علي", "16:00", today, true], "task with time word");
r = c("باچر مراجعة المحاضرة الصبح"); eq([r.kind, r.fields.title, r.fields.date, r.fields.time], ["task", "مراجعة المحاضرة", "2026-12-07", "09:00"], "task tomorrow morning");
// misc
eq(S.adjustAmount("مليون و200 الف", 1000000), 1200000, "مليون و200 الف");
eq(S.adjustAmount("مليون", 1000000), 1000000, "plain million untouched");
r = c(""); eq(r.needs, ["text"], "empty");
r = c("موعد دكتور الساعة 5"); eq(r.kind, "unsupported", "appointments unsupported here");
console.log(n + " checks, " + bad + " failed"); process.exit(bad ? 1 : 0);
