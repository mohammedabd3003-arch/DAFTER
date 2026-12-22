const N = require("../app/nasi.js"), T = require("../app/daytags.js"); let n = 0, bad = 0;
function ok(c, m) { n++; if (!c) { bad++; console.log("FAIL", m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + " → got " + JSON.stringify(a)); }
const today = "2026-12-23";
const mom = { id: "m", name: "أم محمد", relation: "أمي", circle: "family", every_days: 3, created_at: "2026-12-01T10:00:00Z" };
const uncle = { id: "u", name: "خالي أبو علي", relation: "خالي", circle: "relatives", every_days: 15, created_at: "2026-11-01T10:00:00Z" };
const friend = { id: "f", name: "أحمد", relation: "صديق", circle: "friends", every_days: 30, created_at: "2026-11-01T10:00:00Z" };
const L = (id, d, kind) => ({ contact_id: id, logged_on: d, kind: kind || "call" });

// ---- status
eq(N.status(mom, [L("m", "2026-12-22")], today).state, "later", "called yesterday, every 3 → later"); eq(N.status(mom, [L("m", "2026-12-21")], today).state, "soon", "2 days ago, every 3 → soon (due tomorrow)");
eq(N.status(mom, [L("m", "2026-12-20")], today).state, "today", "3 days ago → due today");
let s = N.status(mom, [L("m", "2026-12-15")], today); eq([s.state, s.lateDays, s.since], ["late", 5, 8], "8 days ago → 5 late");
eq(N.status(mom, [L("m", "2026-12-15"), L("m", "2026-12-21", "postpone")], today).last, "2026-12-15", "postpone is not a contact");
eq(N.status(Object.assign({}, mom, { snooze_until: "2026-12-26" }), [L("m", "2026-12-15")], today).state, "later", "snoozed until 26th → not late");
eq(N.status(Object.assign({}, mom, { snooze_until: "2026-12-23" }), [L("m", "2026-12-15")], today).state, "today", "snooze ends today → today");
eq(N.status(Object.assign({}, mom, { snooze_until: "2026-12-20" }), [L("m", "2026-12-15")], today).state, "late", "old snooze ignored");
eq(N.status(Object.assign({}, mom, { created_at: "2026-12-23T08:00:00Z" }), [], today).state, "today", "just added → due today, not late");
eq(N.status(Object.assign({}, mom, { paused: true, pause_reason: "deceased" }), [], today).state, "paused", "paused");
eq(N.status(Object.assign({}, friend, { every_days: null }), [L("f", "2026-12-01")], today).state, "free", "occasions only → free");
eq(N.status(Object.assign({}, mom, { last_contact_on: "2026-12-21" }), [], today).last, "2026-12-21", "stored last_contact_on used");
ok(N.status(mom, [L("m", "2026-12-23")], today).warm === 1 && N.status(mom, [L("m", "2026-12-20")], today).warm === 0, "warmth 1 after call → 0 when due");

// ---- gendered text
ok(N.isFem(mom) && !N.isFem(uncle) && N.isFem({ name: "بنت خالتي سارة" }) && N.isFem({ relation: "خالتي" }), "feminine detection");
ok(N.whenText(N.status(mom, [L("m", "2026-12-20")], today), mom).indexOf("دورها اليوم") === 0, "دورها for mother");
ok(N.whenText(N.status(uncle, [L("u", "2026-12-08")], today), uncle).indexOf("دوره اليوم") === 0, "دوره for uncle");
ok(N.whenText(N.status(mom, [L("m", "2026-12-15")], today), mom).indexOf("تأخرت 5 أيام") === 0, "late text");
ok(N.whenText({ state: "paused", reason: "deceased" }, mom) === "الله يرحمها", "deceased mother text");

// ---- report
const r = N.report([mom, uncle, friend], [L("m", "2026-12-12"), L("m", "2026-12-20"), L("u", "2026-12-18"), L("f", "2026-12-22")], "2026-12-10", today, today);
eq([r.expected, r.done], [5 + 1 + 0, 2 + 1 + 0], "expected/done counts (14 days: mom 5, uncle 1, friend 0)");
ok(r.lines[0].id === "m" && r.lines[0].kind === "short", "family shortfall first");
ok(r.lines.find(x => x.id === "u").kind === "great", "uncle complete");
ok(r.lines.find(x => x.id === "f").kind === "great", "friend contacted though not required");
ok(r.score === 50 && r.headline.indexOf("قصّرت") === 0, "score 50% → strong headline");
const r2 = N.report([mom, uncle], [], "2026-12-10", today, today);
ok(r2.lines.every(x => x.kind === "none") && r2.lines[0].circle === "family", "nobody called → family line first");
ok(/(صوتك|تنطر|قصّرت)/.test(r2.lines[0].text) && !/\{/.test(r2.lines[0].text), "family reproach filled, no leftover tokens");
ok(r2.lines[0].text.indexOf("يسمع") < 0 && (r2.lines[0].text.indexOf("قلبها") >= 0 || r2.lines[0].text.indexOf("سمعت") >= 0 || r2.lines[0].text.indexOf("قصّرت") >= 0), "mother line uses feminine forms");
const r3 = N.report([Object.assign({}, mom, { paused: true })], [], "2026-12-10", today, today);
ok(r3.lines.length === 0 && r3.score === null, "paused person never reproached");
const added = Object.assign({}, uncle, { created_at: "2026-12-20T10:00:00Z" });
eq(N.report([added], [], "2026-12-10", today, today).expected, 0, "added 4 days ago, every 15 → nothing expected yet");
eq(N.expectedIn(7, 14), 2, "weekly in 14 days = 2"); eq(N.expectedIn(15, 14), 1, "twice-monthly in 14 days = 1"); eq(N.expectedIn(30, 14), 0, "monthly in 14 days = 0"); eq(N.expectedIn(0, 30), 0, "occasions = 0");
eq(N.periods(today), { two: ["2026-12-10", today], month: ["2026-12-01", today], last: ["2026-11-01", "2026-11-30"] }, "periods");
eq(N.periods("2026-03-02").last, ["2026-02-01", "2026-02-28"], "last month February");
eq([N.reportDue("2026-12-02"), N.reportDue("2026-12-15"), N.reportDue("2026-12-10")], ["last", "two", null], "report nudge days");

// ---- debts
const debts = [{ id: "d1", contact_id: "u", direction: "owed_to_me", principal: 100000 }, { id: "d2", contact_id: "f", direction: "i_owe", principal: 50000 }, { id: "d3", contact_id: "u", direction: "i_owe", principal: 20000, is_closed: true }];
const pays = [{ debt_id: "d1", amount: 30000 }, { debt_id: "d1", amount: 20000 }, { debt_id: "d2", amount: 50000 }];
eq(N.debtLeft(debts[0], pays), 50000, "partial payments");
const ds = N.debtSummary(debts, pays); eq([ds.owedToMe, ds.iOwe, ds.open.length], [50000, 0, 1], "summary: paid-off and closed debts dropped");
eq(N.debtSummary(debts, [], "f").iOwe, 50000, "per person");

// ---- day tags
const tags = [{ tag_date: "2026-01-31", kind: "allowance", repeat: "monthly" }, { tag_date: "2026-12-20", kind: "travel", repeat: "none" }, { tag_date: "2024-02-29", kind: "custom", label: "ذكرى", repeat: "yearly" }];
eq(T.inMonth(tags[0], "2026-02"), "2026-02-28", "monthly on 31st → Feb 28");
eq(T.inMonth(tags[0], "2026-04"), "2026-04-30", "monthly on 31st → Apr 30");
eq(T.inMonth(tags[0], "2025-12"), null, "monthly not before start");
eq(T.inMonth(tags[2], "2027-02"), "2027-02-28", "yearly Feb 29 → 28");
eq(T.inMonth(tags[2], "2028-02"), "2028-02-29", "yearly leap year");
eq(T.inMonth(tags[2], "2027-03"), null, "yearly only its month");
eq(Object.keys(T.forMonth(tags, "2026-12")).sort(), ["2026-12-20", "2026-12-31"], "December map");
eq(T.info(tags[2]).label, "ذكرى", "custom label"); eq(T.info(tags[1]).label, "سفر", "preset label");
const big = T.biggestDay([{ spent_on: "2026-12-20", amount: 300000 }, { spent_on: "2026-12-05", amount: 40000 }, { spent_on: "2026-12-20", amount: 25000 }, { spent_on: "2026-11-20", amount: 900000 }], tags, "2026-12");
eq([big.ymd, big.amount, big.tags[0].kind], ["2026-12-20", 325000, "travel"], "biggest day explained by its tag");
eq(T.biggestDay([], tags, "2026-12"), null, "no spending → null");

eq(N.ymdOf("2026-12-22T22:30:00.000Z"), "2026-12-23", "added 01:30 Baghdad counts as Baghdad today"); eq(N.status(Object.assign({}, mom, { created_at: "2026-12-22T22:30:00Z" }), [], today).state, "today", "late-night add is not late");
console.log(bad ? `${bad}/${n} FAILED` : `nasi: ${n}/${n} passed`); process.exit(bad ? 1 : 0);
