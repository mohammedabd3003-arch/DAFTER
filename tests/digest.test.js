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
let g = M.buildDigest("morning", d1, today); ok(g && /بيت متأخر \(1\): ملي خزان/.test(g.body) && /بيت مستحق اليوم \(1\): تنظيف/.test(g.body) && !/غاز/.test(g.body), "late count " + (g && g.body));
let d2 = Object.assign({}, base, { household: [{ title: "x", every_days: 7, last_done_on: "2026-12-03" }] }); g = M.buildDigest("morning", d2, today); ok(g && /مستحق اليوم \(1\): x/.test(g.body), "due today");
let d3 = Object.assign({}, base, { tasks: [
  { title: "اتصل بأبو علي", scheduled_date: today, scheduled_time: "16:00:00", status: "todo", priority: 2 },
  { title: "شراء خبز", scheduled_date: today, status: "todo", priority: 3 },
  { title: "اجتماع", scheduled_date: today, scheduled_time: "09:30:00", status: "in_progress", priority: 1 },
  { title: "منجزة", scheduled_date: today, status: "done" },
  { title: "باجر", scheduled_date: "2026-12-11", status: "todo" },
  { title: "قديمة", scheduled_date: "2026-12-08", status: "todo" },
  { title: "ملغية", scheduled_date: "2026-12-08", status: "dropped" },
  { title: "محذوفة", scheduled_date: today, status: "todo", deleted_at: "x" }] });
g = M.buildDigest("morning", d3, today);
ok(g && /مهامك اليوم \(3\):/.test(g.body), "my tasks count " + (g && g.body));
ok(g && g.body.indexOf("• 09:30 اجتماع") < g.body.indexOf("• 16:00 اتصل بأبو علي") && g.body.indexOf("• 16:00 اتصل بأبو علي") < g.body.indexOf("• شراء خبز"), "tasks sorted: timed first by time, then untimed");
ok(g && !/منجزة|باجر|ملغية|محذوفة/.test(g.body), "done/future/dropped/deleted excluded");
ok(g && /متأخرة من قبل \(1\): قديمة/.test(g.body), "earlier open task shown as late");
let many = Object.assign({}, base, { tasks: [1, 2, 3, 4, 5, 6].map(i => ({ title: "م" + i, scheduled_date: today, status: "todo", priority: 2 })) });
g = M.buildDigest("morning", many, today); ok(g && /\(6\)/.test(g.body) && /… و2 غيرها/.test(g.body) && !/م5|م6/.test(g.body), "more than 4 → summarized");
let manyHouse = Object.assign({}, base, { household: [1, 2, 3, 4, 5].map(i => ({ title: "ب" + i, every_days: 7, last_done_on: "2026-12-03" })) });
g = M.buildDigest("morning", manyHouse, today); ok(g && /\(5\): ب1، ب2، ب3 و2 غيرها/.test(g.body), "house list capped " + (g && g.body));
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
