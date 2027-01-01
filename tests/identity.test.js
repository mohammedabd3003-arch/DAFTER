/* node tests/identity.test.js — roles, suggested layout, the «على مقاسك» rows */
const I = require("../app/identity.js"), assert = require("assert"); let n = 0; const eq = (m, a, b) => { n++; assert.deepStrictEqual(a, b, m); };
const IDS = ["tiles", "mine", "plan", "nasi", "finance", "safe", "weekly", "goals", "family"], HID = ["finance", "family"], L = (s) => I.layout(s, IDS, HID);
eq("nothing answered: standard page", L({}), { order: IDS, hidden: HID, custom: false });
eq("old roles without the new questions change nothing", L({ answers: { roles: ["homemaker"] } }).order, IDS);
let r = L({ identity_at: "x", answers: { roles: ["daily_income"], focus: ["family", "saving"] } });
eq("focus order first, then role", r.order, ["tiles", "mine", "family", "goals", "safe", "plan", "nasi", "finance", "weekly"]); eq("family is shown", r.hidden, ["finance"]);
eq("nothing is lost or repeated", r.order.slice().sort(), IDS.slice().sort());
r = L({ identity_at: "x", answers: { focus: ["family"] }, dashboard: { order: ["goals", "tiles", "plan", "goals", "gone"], hidden: ["plan"] } });
eq("manual order wins, new sections go after their neighbour", r, { order: ["goals", "family", "tiles", "mine", "plan", "nasi", "finance", "safe", "weekly"], hidden: ["plan"], custom: true });
eq("4th tile choice with the untouched order is not manual", L({ identity_at: "x", answers: { focus: ["saving"] }, dashboard: { order: IDS.filter((x) => x !== "mine"), hidden: HID, tile4: "safe" } }).custom, false);
eq("arranged by hand back to the standard order is still manual", L({ identity_at: "x", answers: { focus: ["saving"] }, dashboard: { order: IDS, hidden: HID, manual: true } }), { order: IDS, hidden: HID, custom: true });
eq("only a hidden change is manual", L({ dashboard: { order: IDS, hidden: ["finance"] } }).custom, true); eq("tile only", L({ dashboard: { tile4: "safe" } }).custom, false); eq("inputs untouched", HID, ["finance", "family"]);
for (const [a, b] of [[[], null], [["gov_employee", "freelancer"], "multi_income"], [["school_student"], "student"], [["retired"], "other"], [["job_seeker"], "other"], [["homemaker"], "homemaker"], [undefined, null]]) eq("occupation " + a, I.occupation(a), b);
const sql = require("fs").readFileSync(__dirname + "/../supabase/migrations/0001_init.sql", "utf8").match(/occupation\s+text check \(occupation in \(([^)]*)\)/)[1];
I.ROLES.forEach((x) => eq("database accepts " + x[0], sql.includes("'" + I.occupation([x[0]]) + "'"), true)); eq("the 11 requested + medical", I.ROLES.length, 12);
eq("other uses the user's own words", I.roleNames({ roles: ["other", "gov_employee"], roleOther: " مصوّر " }), ["موظف حكومي", "مصوّر"]); eq("no roles", I.roleNames(null), []);
const d = { today: "2026-03-10", tasks: [{ status: "todo", category: "study", title: "ب", scheduled_date: "2026-03-12" }, { status: "todo", category: "study", title: "أ", scheduled_date: "2026-03-01" }, { status: "done", category: "study", scheduled_date: "2026-03-11" }, { status: "todo", category: "work" }],
  inc: [{ status: "received", received_date: "2026-03-10", amount: 20000 }, { status: "received", received_date: "2026-03-02", amount: 30000 }, { status: "received", received_date: "2026-02-10", amount: 7 }, { status: "expected", expected_date: "2026-03-10", amount: 999 }] };
const row = (roles, k, dd) => I.rows({ roles }, dd || d).find((x) => x.k === k);
eq("study: two open, next is not the past one", [row(["student"], "study").n, row(["student"], "study").next.title], [2, "ب"]);
eq("earn: received only, never expected", [row(["daily_income"], "earn").today, row(["daily_income"], "earn").month], [20000, 50000]);
eq("salary recorded", row(["retired"], "salary").ok, true); eq("salary last month only", row(["gov_employee"], "salary", { ...d, inc: [d.inc[2]] }).ok, false);
const mix = { ...d, src: [{ id: "s1", kind: "gov_salary" }], inc: [...d.inc, { status: "received", received_date: "2026-03-10", amount: 900000, source_id: "s1" }] };
eq("salary + own work: work income is not a salary", [row(["gov_employee", "freelancer"], "salary").ok, row(["gov_employee", "freelancer"], "salary", mix).ok], [false, true]); eq("salary is not work income", row(["gov_employee", "freelancer"], "earn", mix).month, 50000);
eq("shared rows are not repeated", I.rows({ roles: ["gov_employee", "private_employee", "freelancer", "business_owner", "daily_income"] }, d).map((x) => x.k), ["salary", "earn"]); eq("no roles, no rows", I.rows({}, d), []); eq("other alone, no rows", I.rows({ roles: ["other"] }, d), []);
/* the big card on the home page */
const G = (roles, x) => I.main({ roles, ...x }); eq("one card for each way of life", [["school_student"], ["student"], ["daily_income"], ["freelancer"], ["business_owner"], ["gov_employee"], ["private_employee"], ["retired"], ["homemaker"], ["job_seeker"], ["other"], [], undefined].map((r) => G(r)), ["study", "study", "earn", "earn", "earn", "salary", "salary", "pension", "home", "job", "none", "none", "none"]);
eq("employee and student: salary until he chooses", [G(["student", "gov_employee"]), G(["student", "gov_employee"], { main: "study" })], ["salary", "study"]); eq("a choice that no longer fits is ignored", G(["daily_income"], { main: "study" }), "earn");
eq("asked only when there are two kinds", [["student", "school_student"], ["student", "gov_employee"], ["other", "student"], []].map((roles) => I.mustAsk({ roles })), [false, true, false, false]); eq("not asked twice", I.mustAsk({ roles: ["student", "gov_employee"], main: "study" }), false);
const says = (a, s) => /راتب/.test(JSON.stringify(I.words(a, s))); eq("«راتب» only for those who have one", [says({ roles: ["student"] }), says({ roles: ["school_student"] }), says({ roles: ["daily_income"] }), says({ roles: [] }), says({}), says({ roles: ["homemaker"] }), says({ roles: ["gov_employee"] }), says({ roles: ["retired"] }), says({ roles: ["student", "gov_employee"], main: "study" }), says({ roles: ["student"], incomeKinds: ["private_salary"] }), says({ roles: [] }, [{ kind: "gov_salary" }])], [false, false, false, false, false, false, true, true, true, true, true]);
eq("student words", I.words({ roles: ["student"] }).add, "سجّل مصروفك الواصل"); eq("earner words", I.words({ roles: ["freelancer"] }).add, "سجّل دخل اليوم");
eq("new account", [I.isNew({ tasks: [], inc: [], career: { patterns: [], overrides: [], jobs: [], tracks: [] } }), I.isNew({ tasks: [{}] }), I.isNew({ contacts: [{}] }), I.isNew({ career: { patterns: [{}], overrides: [], jobs: [] } })], [true, false, false, false]);
console.log("identity: " + n + "/" + n + " passed");
