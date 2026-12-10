const fs = require("fs"), H = require("../app/household.js");
const src = fs.readFileSync(__dirname + "/../supabase/functions/send-reminders/index.ts", "utf8");
const block = src.split("// BEGIN DIGEST")[1].split("\n").slice(1).join("\n").split("// END DIGEST")[0];
const M = new Function(block + "; return { buildDigest, hStatus, weekStart };")();
let n = 0, f = 0; function ok(c, m) { n++; if (!c) { f++; console.log("FAIL", m); } }
// parity with the app's household engine
const today = "2026-12-10";
for (let i = 0; i < 400; i++) {
  const t = { every_days: [1, 3, 7, 14, 30, 90, 365][i % 7], is_active: i % 11 !== 0, last_done_on: i % 3 === 0 ? null : H.addD(today, -(i % 40)), created_at: H.addD(today, -(i % 20)) + "T08:00:00Z" };
  const a = H.status(t, today), b = M.hStatus(t, today);
  const norm = (k) => k === "soon" ? "later" : k;
  ok(norm(a.kind) === b.kind, "parity " + JSON.stringify(t) + " " + a.kind + "/" + b.kind);
}
for (const d of ["2026-12-05", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-07"]) ok(M.weekStart(d) === H.weekStart(d), "weekStart " + d);
const base = { household: [], subjects: [], members: [], tasks: [], setup: {} };
ok(M.buildDigest("morning", base, today) === null, "nothing to say → no message");
let d1 = Object.assign({}, base, { household: [{ title: "ملي خزان الماء", every_days: 3, last_done_on: "2026-12-01" }, { title: "تنظيف", every_days: 7, last_done_on: "2026-12-03" }, { title: "غاز", every_days: 30, last_done_on: "2026-12-10" }] });
let g = M.buildDigest("morning", d1, today); ok(g && /1 مهمة بيت متأخرة: ملي خزان/.test(g.body) && /1 مهمة بيت مستحقة اليوم/.test(g.body) && !/غاز/.test(g.body), "late count " + (g && g.body));
let d2 = Object.assign({}, base, { household: [{ title: "x", every_days: 7, last_done_on: "2026-12-03" }] }); g = M.buildDigest("morning", d2, today); ok(g && /مستحقة اليوم/.test(g.body), "due today");
let d3 = Object.assign({}, base, { tasks: [{ scheduled_date: today, status: "todo" }, { scheduled_date: today, status: "done" }, { scheduled_date: "2026-12-11", status: "todo" }] }); g = M.buildDigest("morning", d3, today); ok(g && /1 مهمة بجدولك/.test(g.body), "my tasks");
let d4 = Object.assign({}, base, { members: [{ id: "m", name: "محمد" }], subjects: [{ member_id: "m", name: "رياضيات", exam_date: "2026-12-11" }, { member_id: "m", name: "عربي", exam_date: "2026-12-20" }, { member_id: "m", name: "قديم", exam_date: "2026-12-01" }] });
g = M.buildDigest("morning", d4, today); ok(g && /امتحان رياضيات \(محمد\) باجر/.test(g.body) && !/عربي|قديم/.test(g.body), "exam soon only " + (g && g.body));
ok(M.buildDigest("morning", Object.assign({}, d1, { setup: { push: { morning: false } } }), today) === null, "morning pref off");
ok(M.buildDigest("morning", Object.assign({}, d1, { household: d1.household.map(x => Object.assign({ deleted_at: "x" }, x)) }), today) === null, "deleted ignored");
// review
const fam = { setup: { family: { role: "father" } } };
ok(M.buildDigest("review", Object.assign({}, base, fam), today) !== null, "review Thursday");
ok(M.buildDigest("review", Object.assign({}, base, fam), "2026-12-11") === null, "no review Friday");
ok(M.buildDigest("review", Object.assign({}, base, { setup: { family: { role: "father", reviewed: "2026-12-05" } } }), today) === null, "already reviewed");
ok(M.buildDigest("review", base, today) === null, "no role → no review");
ok(M.buildDigest("review", Object.assign({}, base, { setup: { family: { role: "father" }, push: { review: false } } }), today) === null, "review pref off");
ok(M.buildDigest("bogus", d1, today) === null, "unknown kind");
console.log(n - f + "/" + n + " digest checks passed"); process.exit(f ? 1 : 0);
