const fs = require("fs"), H = require("../app/household.js");
const src = fs.readFileSync(__dirname + "/../supabase/functions/send-reminders/index.ts", "utf8");
const block = src.split("// BEGIN DIGEST")[1].split("\n").slice(1).join("\n").split("// END DIGEST")[0];
const M = new Function(block + "; return { buildDigest, hStatus, weekStart, nextRemind };")();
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

// ---- phase 3: family dates, instalments, birthdays (one and the same morning message)
let d5 = Object.assign({}, base, { members: [{ id: "m", name: "علي" }], subjects: [{ id: "s", member_id: "m", name: "رياضيات", exam_date: "2026-12-11" }],
  events: [{ member_id: "m", kind: "checkup", title: "مراجعة الطبيب", event_date: today, event_time: "10:30:00", note: "سري" }, { member_id: "m", kind: "exam", subject_id: "s", title: "امتحان رياضيات", event_date: "2026-12-11" }, { member_id: "m", kind: "other", title: "بعيد", event_date: "2026-12-20" }, { member_id: "m", kind: "other", title: "خلص", event_date: today, done: true }, { member_id: "gone", kind: "other", title: "محذوف", event_date: today }],
  planned: [{ member_id: "m", name: "قسط 2 من 4 · الجامعة", status: "planned", expected_date: "2026-12-12", target_amount: 750000 }, { member_id: "m", name: "مدفوع", status: "paid", expected_date: today }, { member_id: null, name: "سيارة", status: "planned", expected_date: today }],
  contacts: [{ name: "أم حسن", birthday: "1970-12-10" }, { name: "خالي", birthday: "1970-12-10", paused: true }, { name: "أحمد", occasion: "ذكرى زواجهم", occasion_on: "2015-12-10" }, { name: "بعيد", birthday: "1970-12-11" }] });
g = M.buildDigest("morning", d5, today);
ok(g && /مراجعة الطبيب \(علي\) اليوم 10:30/.test(g.body) && /قسط 2 من 4 · الجامعة \(علي\) بعد يومين/.test(g.body), "family lines " + (g && g.body));
ok((g.body.match(/امتحان رياضيات/g) || []).length === 1, "an exam is mentioned once"); ok(!/بعيد|خلص|محذوف|مدفوع|سيارة|خالي|سري|750|undefined/.test(g.body), "nothing far, done, paid, unlinked or private"); ok(/🎂 اليوم عيد ميلاد أم حسن/.test(g.body) && /💐 اليوم ذكرى زواجهم \(أحمد\)/.test(g.body), "birthday and occasion on the day");
ok(M.buildDigest("morning", Object.assign({}, base, { events: null, planned: null, contacts: null }), today) === null, "before migration 0017: no crash");

// ---- per-task reminders + evening digest
const B = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h - 3, mi || 0);   // Baghdad wall-clock → UTC ms
const loc = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 16);
ok(M.nextRemind(B(2026, 12, 10, 10, 0), 120) === B(2026, 12, 10, 12, 0), "repeat 2h at 10:00 → 12:00");
ok(M.nextRemind(B(2026, 12, 10, 21, 0), 120) === B(2026, 12, 11, 7, 0), "repeat landing 23:00 → next morning 07:00 " + loc(M.nextRemind(B(2026, 12, 10, 21, 0), 120)));
ok(M.nextRemind(B(2026, 12, 10, 21, 30), 60) === B(2026, 12, 11, 7, 0), "22:30 is night → 07:00 next day");
ok(M.nextRemind(B(2026, 12, 10, 3, 0), 60) === B(2026, 12, 10, 7, 0), "04:00 is night → 07:00 same day");
ok(M.nextRemind(B(2026, 12, 10, 6, 30), 30) === B(2026, 12, 10, 7, 0), "07:00 sharp is allowed");
ok(M.nextRemind(B(2026, 12, 10, 20, 0), 120) === B(2026, 12, 11, 7, 0), "22:00 exactly is night");
ok(M.nextRemind(B(2026, 12, 31, 21, 0), 180) === B(2027, 1, 1, 7, 0), "year rollover");
const evBase = Object.assign({}, base, { tasks: [
  { title: "أ", scheduled_date: today, status: "todo" }, { title: "ب", scheduled_date: "2026-12-08", status: "in_progress" },
  { title: "ج", scheduled_date: today, status: "done" }, { title: "د", scheduled_date: "2026-12-11", status: "todo" },
  { title: "هـ", scheduled_date: today, status: "dropped" }, { title: "و", scheduled_date: today, status: "todo", deleted_at: "x" }, { title: "ز", status: "todo" }] });
let ev = M.buildDigest("evening", evBase, today);
ok(ev && /عندك 2 مهام ما انجزتها/.test(ev.title) && /• أ/.test(ev.body) && /• ب/.test(ev.body) && !/ج|د|هـ|و/.test(ev.body.replace(/اضغط وراجعها\./, "")), "evening counts only open ≤ today: " + JSON.stringify(ev));
ok(ev && ev.url === "#/daily?f=overdue", "mixed → overdue filter");
ev = M.buildDigest("evening", Object.assign({}, base, { tasks: [{ title: "أ", scheduled_date: today, status: "todo" }] }), today);
ok(ev && /عندك 1 مهمة/.test(ev.title) && ev.url === "#/daily?f=today", "single, today only");
ok(M.buildDigest("evening", Object.assign({}, evBase, { setup: { push: { evening: false } } }), today) === null, "evening opt-out");
ok(M.buildDigest("evening", Object.assign({}, base, { tasks: [{ title: "x", scheduled_date: today, status: "done" }] }), today) === null, "all done → silent");
ok(M.buildDigest("evening", base, today) === null, "no tasks → silent");
const many12 = Object.assign({}, base, { tasks: Array.from({ length: 12 }, (_, i) => ({ title: "m" + i, scheduled_date: today, status: "todo" })) });
ev = M.buildDigest("evening", many12, today); ok(ev && /عندك 12 مهمة/.test(ev.title) && /و9 غيرها/.test(ev.body), "12 tasks wording + overflow line: " + (ev && ev.title));
// raises and promotions: on the chosen days only, never an amount
const car = (next, o) => M.buildDigest("morning", Object.assign({}, base, { career: [Object.assign({ kind: "raise", next_date: next, remind_days: [90, 30, 7], status: "papers" }, o)] }), today);
ok(/💼 موعد العلاوة بعد 30 يوم$/.test((car("2027-01-09") || {}).body), "raise 30 days"); ok(/بعد 90 يوم/.test((car("2027-03-10") || {}).body) && /بعد 7 أيام/.test((car("2026-12-17") || {}).body) && /الترفيع اليوم/.test((car(today, { kind: "promotion" }) || {}).body), "90, 7 and the day itself");
ok(!car("2027-01-08") && !car("2026-12-09") && !car("2027-01-09", { status: "done" }) && !car("2027-01-09", { deleted_at: "x" }) && !car("2027-01-09", { remind_days: [] }) && !car(null), "silent on every other day, after it, when done, removed or not wanted");
// evening: the owner's own lectures tomorrow, never a child's; the owner is not named in the third person
const sch = { members: [{ id: "me", name: "أنا", kind: "self" }, { id: "k", name: "علي", kind: "child" }], schedule: [{ member_id: "me", day: new Date(today + "T12:00:00Z").getUTCDay() === 6 ? 0 : new Date(today + "T12:00:00Z").getUTCDay() + 1, start_time: "10:00:00", title: "إحصاء" }, { member_id: "me", day: new Date(today + "T12:00:00Z").getUTCDay() === 6 ? 0 : new Date(today + "T12:00:00Z").getUTCDay() + 1, start_time: "08:30:00", title: "محاسبة" }, { member_id: "me", day: new Date(today + "T12:00:00Z").getUTCDay(), title: "اليوم" }, { member_id: "k", day: new Date(today + "T12:00:00Z").getUTCDay() === 6 ? 0 : new Date(today + "T12:00:00Z").getUTCDay() + 1, title: "درس علي" }] };
ev = M.buildDigest("evening", Object.assign({}, base, sch), today); ok(ev && ev.title === "جدولك باچر" && ev.body === "🎓 08:30 محاسبة\n🎓 10:00 إحصاء" && ev.url === "#/study", "lectures tomorrow: " + JSON.stringify(ev));
ev = M.buildDigest("evening", Object.assign({}, base, sch, { tasks: [{ title: "أ", scheduled_date: today, status: "todo" }] }), today); ok(ev && /• أ\nجدولك باچر:\n🎓 08:30 محاسبة/.test(ev.body) && !/درس علي/.test(ev.body), "with an open task");
ok(M.buildDigest("evening", Object.assign({}, base, sch, { setup: { push: { evening: false } } }), today) === null, "lectures respect the evening switch");
const own1 = M.buildDigest("morning", Object.assign({}, base, sch, { subjects: [{ id: "s", member_id: "me", name: "محاسبة", exam_date: today }] }), today); ok(own1 && /امتحان محاسبة اليوم/.test(own1.body) && !/أنا/.test(own1.body), "own exam without «أنا»: " + JSON.stringify(own1));
console.log(n - f + "/" + n + " digest checks passed"); process.exit(f ? 1 : 0);
