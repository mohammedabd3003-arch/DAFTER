/* node tests/day.test.js — «شنو عندك اليوم؟» and «خلّينا نرتّب باچر». Invented data. Today = Friday 4 December 2026 */
const Y = require("../app/day.js"), T = require("../app/tasks.js"); let n = 0, f = 0;
const eq = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { f++; console.log("FAIL", m, "\n  got ", JSON.stringify(a), "\n  want", JSON.stringify(b)); } };
const TODAY = "2026-12-04", TOM = "2026-12-05", base = (x) => Object.assign({ today: TODAY, parent: true, tasks: [], cm: [], cp: [], pl: [], fm: [], fs: [], events: [], schedule: [], career: null, contacts: [], ht: [] }, x), ti = (l) => l.map((x) => x.title);
const week = { patterns: [{ mode: "week", weekdays: [6, 0, 1, 2, 3], start_time: "08:00", end_time: "15:00", valid_from: "2026-01-01" }], overrides: [], tracks: [] };
eq("empty", [Y.items(base(), TOM), Y.soon(base(), TOM, 3)], [[], []]);
/* the example of the brief */
const kid = { id: "k", kind: "child", name: "علي", life_stage: "school" }, me = { id: "me", kind: "self", name: "أنا", life_stage: "uni" };
const d = base({ career: week, fm: [kid, me], fs: [{ id: "s", member_id: "k", name: "الرياضيات", exam_date: TOM }], events: [{ id: "e", member_id: "k", kind: "checkup", title: "مراجعة الطبيب", event_date: TOM, event_time: "18:30:00", place: "مركز الحي" }], tasks: [{ id: "t", title: "موعد مهم", status: "todo", priority: 2, scheduled_date: TOM, scheduled_time: "17:00" }, { id: "u", title: "بدون ساعة", status: "todo", scheduled_date: TOM }, { id: "x", title: "خلصانة", status: "done", scheduled_date: TOM, scheduled_time: "09:00" }], pl: [{ id: "p", name: "القسط", status: "planned", expected_date: "2026-12-06", target_amount: 750000 }], schedule: [{ member_id: "me", day: 6, start_time: "16:00", end_time: "17:00", title: "إحصاء" }, { member_id: "k", day: 6, start_time: "08:00", title: "درس علي" }] });
eq("tomorrow in the order of the day", ti(Y.items(d, TOM)), ["عندك دوام الساعة 8 صباحاً", "عندك محاضرة", "موعد مهم", "مراجعة الطبيب لعلي", "امتحان الرياضيات لعلي"]);
eq("two days left for the instalment", ti(Y.soon(d, TOM, 3)), ["باقي يومين على القسط"]); eq("task without an hour is only a number", Y.untimed(d, TOM).map((t) => t.id), ["u"]);
eq("no amount anywhere", /750|750,000|\d{5}/.test(JSON.stringify([Y.items(d, "2026-12-06"), Y.soon(d, TODAY, 7)])), false);
eq("not a parent: nothing about the child", ti(Y.items(Object.assign({}, d, { parent: false }), TOM)).filter((x) => /علي|الطبيب/.test(x)), []);
eq("money on its day", ti(Y.items(d, "2026-12-06")).filter((x) => /القسط/.test(x)), ["موعد القسط"]); eq("paid is gone", Y.money(base({ pl: [{ name: "a", status: "paid", expected_date: TOM }, { name: "b", status: "cancelled", expected_date: TOM }, { name: "c", status: "planned", expected_date: TOM, deleted_at: "x" }] }), TOM, TOM), []);
/* monthly commitments: due once, not before they were added, not after they are paid */
const cm = { id: "c", name: "الإيجار", is_active: true, expected_amount: 300000, frequency: "monthly", interval: 1, due_day: 5, created_at: "2026-11-20T10:00:00Z" };
eq("rent tomorrow", ti(Y.items(base({ cm: [cm] }), TOM)), ["موعد الإيجار"]); eq("paid rent", Y.items(base({ cm: [cm], cp: [{ commitment_id: "c", due_date: TOM, status: "paid", actual_amount: 1 }] }), TOM), []);
eq("nothing owed before it was added", Y.unmarked(base({ cm: [cm] })), []); eq("passed and not marked", Y.unmarked(base({ cm: [Object.assign({}, cm, { due_day: 2 })] })).map((x) => x.date), ["2026-12-02"]);
/* duty */
const h24 = { patterns: [{ mode: "cycle", work_days: 1, rest_days: 3, anchor: "2026-12-03", start_time: "08:00", end_time: "08:00", valid_from: "2026-01-01" }], overrides: [], tracks: [] };
eq("24h shift ends this morning", ti(Y.items(base({ career: h24 }), TODAY, { now: "06:30" })), ["خفارتك تخلص الساعة 8 صباحاً"]); eq("and is gone after", Y.items(base({ career: h24 }), TODAY, { now: "09:00" }), []);
const sat = (now) => ti(Y.items(base({ career: week }), TOM, { now })); eq("before, during, after", [sat("07:00"), sat("10:00"), sat("15:30")], [["عندك دوام الساعة 8 صباحاً"], ["إنت بالدوام هسه"], []]);
eq("leave", ti(Y.items(base({ career: Object.assign({}, week, { overrides: [{ day: TOM, kind: "leave" }] }) }), TOM)), ["إجازة من الدوام"]);
const tr = (next_date, remind_days, status) => base({ career: { patterns: [], overrides: [], tracks: [{ kind: "raise", next_date, remind_days, status }] } });
eq("raise: on a reminder day", ti(Y.soon(tr("2027-01-03", [90, 30, 7]), TODAY, 3)), ["باقي 30 يوم على موعد العلاوة"]); eq("raise: quiet on other days", Y.soon(tr("2027-01-04", [90, 30, 7]), TODAY, 3), []); eq("raise: finished", Y.soon(tr("2026-12-06", [7], "done"), TODAY, 3), []); eq("raise: the day itself", ti(Y.items(tr(TODAY, [7]), TODAY)), ["موعد العلاوة"]);
/* today: what has passed is not repeated */
const now = base({ tasks: [{ id: "a", title: "الصبح", status: "todo", scheduled_date: TODAY, scheduled_time: "09:00" }, { id: "b", title: "العصر", status: "todo", scheduled_date: TODAY, scheduled_time: "17:00", priority: 1 }], fm: [me], schedule: [{ member_id: "me", day: 5, start_time: "08:00", end_time: "10:00", title: "أ" }, { member_id: "me", day: 5, start_time: "12:00", end_time: "14:00", title: "ب" }] });
eq("at 11:00", ti(Y.items(now, TODAY, { now: "11:00" })), ["باقي محاضرة", "العصر"]); eq("a reminder without a date has its day", ti(Y.items(base({ tasks: [{ id: "r", title: "اتصال", status: "todo", remind_at: "2026-12-04T22:30:00Z" }] }), TOM)), ["اتصال"]);
/* people: only on their day, in their own wording */
eq("birthday tomorrow", Y.items(base({ contacts: [{ id: "c", name: "حيدر", birthday: "1995-12-05" }, { id: "z", name: "زيد", birthday: "1995-12-07" }] }), TOM).map((x) => [x.title, x.sub]), [["عيد ميلاد حيدر", "لا تنسى تباركله"]]);
/* evening */
const t = (id, o) => Object.assign({ id, title: id, status: "todo", priority: 2, created_at: "2026-12-01T08:00:00Z" }, o), org = T.organize([t("late", { scheduled_date: "2026-12-02" }), t("now", { scheduled_date: TODAY }), t("urgent", { scheduled_date: TODAY, priority: 1 }), t("done", { scheduled_date: TODAY, status: "done" }), t("next", { scheduled_date: TOM })], TODAY, "Asia/Baghdad");
eq("left over: once each, today first", Y.leftover(org).map((x) => x.id), ["urgent", "now", "late"]); eq("wording", [1, 2, 3, 12].map(Y.leftText), ["عندك مهمة وحدة بعدك ما كملتها", "عندك مهمتين بعدك ما كملتهن", "عندك 3 مهام بعدك ما كملتهن", "عندك 12 مهمة بعدك ما كملتهن"]);
const ev = (s, hour) => Y.evening({ evening: s }, { ymd: TODAY, hour }); eq("evening", [ev(undefined, 17), ev(undefined, 18), ev({ off: true }, 20), ev({ done: TODAY }, 20), ev({ done: "2026-12-03" }, 20)], ["", "ask", "", "done", "ask"]);
eq("one line", [Y.line([], 0, 0), Y.line([], 2, 1), Y.line([], 0, 2), Y.line([{ title: "عندك دوام" }, {}, {}], 1, 1)], ["باچر فارغ لحد الآن", "مهمتين لباچر", "عندك مهمتين بعدك ما كملتهن", "عندك دوام، وياها شيئين"]);
console.log(n - f + "/" + n + " day checks passed"); process.exit(f ? 1 : 0);
